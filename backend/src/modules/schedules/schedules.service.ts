import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditService } from '../audit/audit.service';
import { addDays, formatMinutes, isoDate, parseHHMM, todayIn } from '../../common/time/tz';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { recalculateRange } from '../attendance/recalc';
import { checkLaborRules, getLaborRules } from './labor-rules';
import type { CreateScheduleDto, NewVersionDto, ScheduleDayDto, ScheduleRulesDto, UpdateScheduleMetaDto } from './dto/schedules.dto';

const hhmm = (m: number | null) => (m === null ? null : formatMinutes(m));

/** Converte e valida os dias informados, calculando a carga prevista (em minutos) no servidor. */
export function buildDays(type: string, days: ScheduleDayDto[], cycleLength?: number) {
  const seen = new Set<number>();
  return days.map((d) => {
    if (seen.has(d.dayIndex)) throw new BadRequestException(`Dia ${d.dayIndex} informado mais de uma vez.`);
    seen.add(d.dayIndex);
    if (type !== 'ROTATION' && d.dayIndex > 6) throw new BadRequestException('Para jornadas fixas, use dias da semana de 0 (domingo) a 6 (sábado).');
    if (type === 'ROTATION' && cycleLength && d.dayIndex >= cycleLength) throw new BadRequestException('Dia fora do ciclo da escala.');
    if (!d.isWorkday) return { dayIndex: d.dayIndex, isWorkday: false, startMinute: null, endMinute: null, breakStartMinute: null, breakEndMinute: null, expectedMinutes: 0 };
    if (type === 'FLEXIBLE') {
      if (!d.expectedMinutes) throw new BadRequestException('Jornada flexível: informe a carga do dia.');
      return { dayIndex: d.dayIndex, isWorkday: true, startMinute: d.start ? parseHHMM(d.start) : null, endMinute: d.end ? parseHHMM(d.end) : null, breakStartMinute: null, breakEndMinute: null, expectedMinutes: d.expectedMinutes };
    }
    if (!d.start || !d.end) throw new BadRequestException('Informe entrada e saída dos dias de trabalho.');
    const s = parseHHMM(d.start);
    const e = parseHHMM(d.end);
    const span = e > s ? e - s : 1440 - s + e; // e <= s: atravessa a meia-noite
    let br = 0;
    let bs: number | null = null;
    let be: number | null = null;
    if (d.breakStart || d.breakEnd) {
      if (!d.breakStart || !d.breakEnd) throw new BadRequestException('Informe início e fim do intervalo.');
      bs = parseHHMM(d.breakStart);
      be = parseHHMM(d.breakEnd);
      br = be > bs ? be - bs : 1440 - bs + be;
      const rel = (m: number) => (m >= s ? m - s : m + 1440 - s);
      if (rel(bs) <= 0 || rel(bs) + br >= span) throw new BadRequestException('O intervalo deve estar dentro do horário da jornada.');
    }
    if (span - br <= 0 || span - br > 1440) throw new BadRequestException('Carga diária inválida.');
    return { dayIndex: d.dayIndex, isWorkday: true, startMinute: s, endMinute: e, breakStartMinute: bs, breakEndMinute: be, expectedMinutes: span - br };
  });
}

function rulesData(r: ScheduleRulesDto) {
  return {
    toleranceEntryMinutes: r.toleranceEntryMinutes,
    toleranceExitMinutes: r.toleranceExitMinutes,
    dailyToleranceMinutes: r.dailyToleranceMinutes,
    minBreakMinutes: r.minBreakMinutes,
    nightStartMinute: r.nightStart ? parseHHMM(r.nightStart) : 1320,
    nightEndMinute: r.nightEnd ? parseHHMM(r.nightEnd) : 300,
    reducedNightHour: r.reducedNightHour,
    overtimePolicy: r.overtimePolicy,
    timeBankEnabled: r.timeBankEnabled,
    timeBankExpirationDays: r.timeBankExpirationDays ?? null,
    legalInstrument: r.legalInstrument ?? null,
    cycleLengthDays: r.cycleLengthDays ?? null,
    cycleAnchorDate: r.cycleAnchorDate ? new Date(r.cycleAnchorDate) : null,
  };
}

function weekly(type: string, days: { expectedMinutes: number }[], cycle?: number | null) {
  const total = days.reduce((s, d) => s + d.expectedMinutes, 0);
  return type === 'ROTATION' && cycle ? Math.round((total * 7) / cycle) : total;
}

const versionInclude = { days: { orderBy: { dayIndex: 'asc' } } } satisfies Prisma.WorkScheduleVersionInclude;

@Injectable()
export class SchedulesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private present(v: Prisma.WorkScheduleVersionGetPayload<{ include: typeof versionInclude }>) {
    return {
      ...v,
      effectiveFrom: isoDate(v.effectiveFrom),
      effectiveTo: v.effectiveTo ? isoDate(v.effectiveTo) : null,
      cycleAnchorDate: v.cycleAnchorDate ? isoDate(v.cycleAnchorDate) : null,
      nightStart: hhmm(v.nightStartMinute),
      nightEnd: hhmm(v.nightEndMinute),
      days: v.days.map((d) => ({ ...d, start: hhmm(d.startMinute), end: hhmm(d.endMinute), breakStart: hhmm(d.breakStartMinute), breakEnd: hhmm(d.breakEndMinute) })),
    };
  }

  /** Aplica os parâmetros legais (5x2, carga semanal). Em modo WARN, devolve avisos sem bloquear. */
  private async enforceLabor(companyId: string, type: string, days: ReturnType<typeof buildDays>, cycle?: number | null) {
    const rules = await getLaborRules(this.prisma, companyId);
    const check = checkLaborRules(type, days, cycle, rules);
    if (check.violations.length && rules.enforcement === 'BLOCK')
      throw new BadRequestException({ message: `Jornada fora dos parâmetros legais configurados: ${check.violations.join(' ')}`, code: 'LABOR_RULES', details: check.violations });
    return check;
  }

  async list(actor: AuthUser) {
    const today = todayIn((await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } })).timezone);
    const rows = await this.prisma.workSchedule.findMany({
      where: { companyId: actor.companyId },
      include: { versions: { include: versionInclude, orderBy: { effectiveFrom: 'desc' } } },
      orderBy: [{ active: 'desc' }, { name: 'asc' }],
    });
    const labor = await getLaborRules(this.prisma, actor.companyId);
    const counts = await this.prisma.scheduleAssignment.groupBy({
      by: ['scheduleId'],
      where: { companyId: actor.companyId, effectiveFrom: { lte: new Date(today) }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date(today) } }] },
      _count: true,
    });
    return rows.map(({ versions, ...s }) => {
      const current = versions.find((v) => isoDate(v.effectiveFrom) <= today) ?? versions[versions.length - 1];
      return {
        ...s,
        employees: counts.find((c) => c.scheduleId === s.id)?._count ?? 0,
        versionsCount: versions.length,
        current: current ? this.present(current) : null,
        labor: current ? checkLaborRules(s.type, current.days, current.cycleLengthDays, labor) : null,
      };
    });
  }

  async get(actor: AuthUser, id: string) {
    const s = await this.prisma.workSchedule.findFirst({
      where: { id, companyId: actor.companyId },
      include: { versions: { include: versionInclude, orderBy: { version: 'desc' } } },
    });
    if (!s) throw new NotFoundException('Jornada não encontrada.');
    return { ...s, versions: s.versions.map((v) => this.present(v)) };
  }

  async create(actor: AuthUser, dto: CreateScheduleDto, ctx: RequestContext) {
    if (dto.type === 'ROTATION' && (!dto.cycleLengthDays || !dto.cycleAnchorDate)) throw new BadRequestException('Escala: informe o tamanho do ciclo e a data de início do ciclo.');
    if (await this.prisma.workSchedule.count({ where: { companyId: actor.companyId, name: dto.name } })) throw new ConflictException({ message: 'Já existe jornada com este nome.', code: 'DUPLICATE' });
    const days = buildDays(dto.type, dto.days, dto.cycleLengthDays);
    await this.enforceLabor(actor.companyId, dto.type, days, dto.cycleLengthDays);
    const s = await this.prisma.$transaction(async (tx) => {
      const s = await tx.workSchedule.create({ data: { companyId: actor.companyId, name: dto.name, description: dto.description, type: dto.type } });
      await tx.workScheduleVersion.create({
        data: {
          scheduleId: s.id,
          version: 1,
          effectiveFrom: new Date(dto.effectiveFrom),
          weeklyMinutes: weekly(dto.type, days, dto.cycleLengthDays),
          changeReason: 'Versão inicial',
          createdById: actor.id,
          ...rulesData(dto),
          days: { create: days },
        },
      });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.CREATE, entity: 'schedule', entityId: s.id, after: { ...dto }, context: ctx }, tx);
      return s;
    });
    return this.get(actor, s.id);
  }

  /** Alteração de regras/horários: cria nova versão vigente a partir da data informada. */
  async newVersion(actor: AuthUser, id: string, dto: NewVersionDto, ctx: RequestContext) {
    const s = await this.get(actor, id);
    const last = s.versions[0];
    if (dto.effectiveFrom <= last.effectiveFrom) throw new BadRequestException(`A nova vigência deve ser posterior a ${last.effectiveFrom} (vigência da versão atual).`);
    if (s.type === 'ROTATION' && (!dto.cycleLengthDays || !dto.cycleAnchorDate)) throw new BadRequestException('Escala: informe o ciclo.');
    const days = buildDays(s.type, dto.days, dto.cycleLengthDays);
    await this.enforceLabor(actor.companyId, s.type, days, dto.cycleLengthDays);
    await this.prisma.$transaction(async (tx) => {
      await tx.workScheduleVersion.update({ where: { id: last.id }, data: { effectiveTo: new Date(addDays(dto.effectiveFrom, -1)) } });
      await tx.workScheduleVersion.create({
        data: {
          scheduleId: id,
          version: last.version + 1,
          effectiveFrom: new Date(dto.effectiveFrom),
          weeklyMinutes: weekly(s.type, days, dto.cycleLengthDays),
          changeReason: dto.changeReason,
          createdById: actor.id,
          ...rulesData(dto),
          days: { create: days },
        },
      });
      await this.audit.record(
        { companyId: actor.companyId, userId: actor.id, action: AuditAction.SCHEDULE_CHANGE, entity: 'schedule', entityId: id, before: last, after: { ...dto, version: last.version + 1 }, justification: dto.changeReason, context: ctx },
        tx,
      );
    });
    const tz = (await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } })).timezone;
    const affected = await this.prisma.scheduleAssignment.findMany({ where: { scheduleId: id, OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date(dto.effectiveFrom) } }] }, select: { employeeId: true } });
    await recalculateRange(this.prisma, actor.companyId, [...new Set(affected.map((a) => a.employeeId))], dto.effectiveFrom, todayIn(tz));
    return this.get(actor, id);
  }

  async updateMeta(actor: AuthUser, id: string, dto: UpdateScheduleMetaDto, ctx: RequestContext) {
    const before = await this.prisma.workSchedule.findFirst({ where: { id, companyId: actor.companyId } });
    if (!before) throw new NotFoundException('Jornada não encontrada.');
    const after = await this.prisma.workSchedule.update({ where: { id }, data: dto });
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: dto.active === false ? AuditAction.DEACTIVATE : AuditAction.UPDATE, entity: 'schedule', entityId: id, before, after, context: ctx });
    return this.get(actor, id);
  }
}
