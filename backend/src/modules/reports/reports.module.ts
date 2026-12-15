import { BadRequestException, Controller, Get, Injectable, Module, Param, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';
import type { Response } from 'express';
import type { Prisma } from '../../generated/prisma/client';
import { CurrentUser, ReqContext, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { daysBetween, isoDate, todayIn, weekday } from '../../common/time/tz';
import { formatCpf } from '../../common/validation/cpf';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditService } from '../audit/audit.service';
import { columnsOf } from '../attendance/attendance.service';
import { recalculateRange } from '../attendance/recalc';
import { toCsv, toPdf, toXlsx } from './renderers';
import { REPORT_CATALOG, type Column, type ReportData, type ReportSection, type ReportType } from './report-types';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TYPES = REPORT_CATALOG.map((r) => r.type);
const WEEK = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const STATUS: Record<string, string> = {
  NORMAL: 'Normal', LATE: 'Atrasado', ABSENT: 'Falta', INCOMPLETE: 'Incompleto', EARLY_LEAVE: 'Saída antecipada', OVERTIME: 'Hora extra',
  PENDING_REVIEW: 'Pendente de análise', DAY_OFF: 'Folga', HOLIDAY: 'Feriado',
};
const REVIEW: Record<string, string> = { PENDING: 'Pendente', IN_REVIEW: 'Em análise', APPROVED: 'Aprovada', REJECTED: 'Rejeitada' };
const OCC: Record<string, string> = {
  ABSENCE: 'Falta (a classificar)', JUSTIFIED_ABSENCE: 'Falta justificada', UNJUSTIFIED_ABSENCE: 'Falta injustificada', LATE: 'Atraso', EARLY_LEAVE: 'Saída antecipada',
  PARTIAL_ABSENCE: 'Ausência parcial', MEDICAL_CERTIFICATE: 'Atestado', AUTHORIZED_DAY_OFF: 'Folga autorizada', INCOMPLETE_RECORD: 'Registro incompleto', OTHER: 'Outras',
};
const ORIGIN: Record<string, string> = { DEVICE: 'Equipamento', IMPORT: 'Importação', MANUAL: 'Inclusão manual', DEMO: 'Demonstração' };
const TX: Record<string, string> = { CREDIT: 'Crédito', DEBIT: 'Débito', COMPENSATION: 'Compensação', ADJUSTMENT: 'Ajuste', EXPIRATION: 'Expiração', REVERSAL: 'Estorno' };
const DEST: Record<string, string> = { UNDEFINED: '—', PAYROLL: 'Pagamento', TIME_BANK: 'Banco de horas' };

export class ReportQueryDto {
  @ApiProperty({ example: '2026-12-01' }) @Matches(DATE, { message: 'Data inicial inválida.' }) from: string;
  @ApiProperty({ example: '2026-12-31' }) @Matches(DATE, { message: 'Data final inválida.' }) to: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() employeeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() positionId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() scheduleId?: string;
}
class ExportQueryDto extends ReportQueryDto {
  @ApiProperty({ enum: ['pdf', 'xlsx', 'csv'] }) @IsIn(['pdf', 'xlsx', 'csv']) format: 'pdf' | 'xlsx' | 'csv';
}

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  catalog() {
    return REPORT_CATALOG;
  }

  private async employees(actor: AuthUser, q: ReportQueryDto) {
    const where: Prisma.EmployeeWhereInput = {
      companyId: actor.companyId,
      admissionDate: { lte: new Date(q.to) },
      OR: [{ terminationDate: null }, { terminationDate: { gte: new Date(q.from) } }],
      ...(q.employeeId ? { id: q.employeeId } : {}),
      ...(q.departmentId ? { departmentId: q.departmentId } : {}),
      ...(q.positionId ? { positionId: q.positionId } : {}),
      ...(q.scheduleId ? { scheduleAssignments: { some: { scheduleId: q.scheduleId, effectiveFrom: { lte: new Date(q.to) }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date(q.from) } }] } } } : {}),
    };
    return this.prisma.employee.findMany({ where, include: { department: true, position: true }, orderBy: { fullName: 'asc' } });
  }

  private async filterLabels(actor: AuthUser, q: ReportQueryDto) {
    const f = [{ label: 'Período', value: `${q.from.split('-').reverse().join('/')} a ${q.to.split('-').reverse().join('/')}` }];
    const name = async (kind: 'employee' | 'department' | 'position' | 'workSchedule', id?: string) => {
      if (!id) return null;
      const r = (await (this.prisma[kind] as unknown as { findFirst: (a: unknown) => Promise<{ name?: string; fullName?: string } | null> }).findFirst({ where: { id, companyId: actor.companyId } })) ?? null;
      return r?.fullName ?? r?.name ?? null;
    };
    const pairs: [string, string | null][] = [
      ['Colaborador', await name('employee', q.employeeId)],
      ['Departamento', await name('department', q.departmentId)],
      ['Cargo', await name('position', q.positionId)],
      ['Jornada', await name('workSchedule', q.scheduleId)],
    ];
    for (const [label, value] of pairs) if (value) f.push({ label, value });
    return f;
  }

  async build(actor: AuthUser, type: ReportType, q: ReportQueryDto): Promise<ReportData> {
    if (!TYPES.includes(type)) throw new BadRequestException('Relatório inexistente.');
    if (q.from > q.to) throw new BadRequestException('A data inicial deve ser anterior à final.');
    if (daysBetween(q.from, q.to) > 366) throw new BadRequestException('Período máximo: 1 ano.');
    const company = await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } });
    const tz = company.timezone;
    const today = todayIn(tz);
    const emps = await this.employees(actor, q);
    const ids = emps.map((e) => e.id);
    if (ids.length && q.to >= today) await recalculateRange(this.prisma, actor.companyId, ids, today, today);
    const empName = new Map(emps.map((e) => [e.id, e]));
    const notes: string[] = [];
    if (company.isDemo) notes.push('Ambiente de demonstração: dados fictícios.');
    const cat = REPORT_CATALOG.find((r) => r.type === type)!;
    const range = { gte: new Date(q.from), lte: new Date(q.to) };
    let columns: Column[] = [];
    let sections: ReportSection[] = [];

    const days = ['espelho', 'frequencia-individual', 'frequencia-mensal', 'faltas', 'atrasos', 'saidas-antecipadas', 'geral'].includes(type)
      ? await this.prisma.attendanceDay.findMany({ where: { employeeId: { in: ids }, date: range }, orderBy: [{ date: 'asc' }] })
      : [];
    const dayRow = (d: (typeof days)[number]) => {
      const c = columnsOf(d.punches);
      const date = isoDate(d.date);
      return {
        date, weekday: WEEK[weekday(date)], entry: c.entry, breakOut: c.breakOut, breakIn: c.breakIn, exit: c.exit,
        expected: d.expectedMinutes, worked: d.workedMinutes, late: d.lateMinutes, early: d.earlyLeaveMinutes, overtime: d.overtimeMinutes, balance: d.balanceMinutes,
        status: STATUS[d.status] + (c.inProgress ? ' (em andamento)' : ''), origin: c.origins.map((o) => ORIGIN[o] ?? o).join(', '),
      };
    };
    const sumBy = (rows: Record<string, unknown>[], keys: string[]) => Object.fromEntries(keys.map((k) => [k, rows.reduce((s, r) => s + (Number(r[k]) || 0), 0)]));

    switch (type) {
      case 'espelho':
      case 'frequencia-individual': {
        if (type === 'frequencia-individual' && !q.employeeId) throw new BadRequestException('Selecione o colaborador.');
        columns = [
          { key: 'date', label: 'Data', format: 'date', width: 1.1 }, { key: 'weekday', label: 'Dia', width: 0.6 },
          { key: 'entry', label: 'Entrada', align: 'center', width: 0.9 }, { key: 'breakOut', label: 'Saída int.', align: 'center', width: 0.9 },
          { key: 'breakIn', label: 'Retorno', align: 'center', width: 0.9 }, { key: 'exit', label: 'Saída', align: 'center', width: 0.9 },
          { key: 'expected', label: 'Previsto', format: 'minutes', align: 'right', width: 0.9 }, { key: 'worked', label: 'Trabalhado', format: 'minutes', align: 'right', width: 0.9 },
          { key: 'balance', label: 'Saldo', format: 'signedMinutes', align: 'right', width: 0.9 }, { key: 'status', label: 'Situação', width: 1.6 },
        ];
        sections = emps.map((e) => {
          const rows = days.filter((d) => d.employeeId === e.id).map(dayRow);
          return {
            title: `${e.fullName} — matrícula ${e.registration}`,
            subtitle: `CPF ${formatCpf(e.cpf)} · ${e.position.name} · ${e.department.name}`,
            rows,
            totals: sumBy(rows, ['expected', 'worked', 'balance']),
            signature: type === 'espelho',
          };
        });
        notes.push('Horários no fuso ' + tz + '. Marcações originais preservadas; correções constam na auditoria.');
        break;
      }
      case 'frequencia-mensal':
      case 'geral': {
        columns = [
          { key: 'name', label: 'Colaborador', width: 2.4 }, { key: 'registration', label: 'Matrícula', width: 0.9 }, { key: 'department', label: 'Departamento', width: 1.3 },
          { key: 'expectedDays', label: 'Dias previstos', format: 'number', align: 'right' }, { key: 'workedDays', label: 'Dias trabalhados', format: 'number', align: 'right' },
          { key: 'absences', label: 'Faltas', format: 'number', align: 'right', width: 0.7 }, { key: 'lateDays', label: 'Atrasos', format: 'number', align: 'right', width: 0.7 },
          { key: 'worked', label: 'Trabalhado', format: 'minutes', align: 'right' }, { key: 'expected', label: 'Previsto', format: 'minutes', align: 'right' },
          ...(type === 'geral'
            ? ([{ key: 'late', label: 'Min. atraso', format: 'minutes', align: 'right' }, { key: 'overtime', label: 'Extras', format: 'minutes', align: 'right' }, { key: 'bank', label: 'Banco', format: 'signedMinutes', align: 'right' }] as Column[])
            : []),
          { key: 'balance', label: 'Saldo', format: 'signedMinutes', align: 'right' }, { key: 'rate', label: 'Frequência', align: 'right', width: 0.8 },
        ];
        const banks = type === 'geral' ? await this.prisma.timeBankTransaction.groupBy({ by: ['employeeId'], where: { employeeId: { in: ids } }, _sum: { minutes: true } }) : [];
        const rows = emps.map((e) => {
          const ds = days.filter((d) => d.employeeId === e.id);
          const exp = ds.filter((d) => d.expectedMinutes > 0);
          const worked = exp.filter((d) => d.workedMinutes > 0).length;
          return {
            name: e.fullName, registration: e.registration, department: e.department.name, expectedDays: exp.length, workedDays: ds.filter((d) => d.workedMinutes > 0).length,
            absences: ds.filter((d) => d.status === 'ABSENT').length, lateDays: ds.filter((d) => d.lateMinutes > 0).length,
            worked: ds.reduce((s, d) => s + d.workedMinutes, 0), expected: ds.reduce((s, d) => s + d.expectedMinutes, 0), late: ds.reduce((s, d) => s + d.lateMinutes, 0),
            overtime: ds.reduce((s, d) => s + d.overtimeMinutes, 0), balance: ds.reduce((s, d) => s + d.balanceMinutes, 0),
            bank: banks.find((b) => b.employeeId === e.id)?._sum.minutes ?? 0, rate: exp.length ? `${((worked / exp.length) * 100).toFixed(1).replace('.', ',')}%` : '—',
          };
        });
        sections = [{ rows, totals: sumBy(rows, ['expectedDays', 'workedDays', 'absences', 'lateDays', 'worked', 'expected', 'late', 'overtime', 'balance', 'bank']) }];
        break;
      }
      case 'faltas':
      case 'atrasos':
      case 'saidas-antecipadas': {
        const pred = { faltas: (d: (typeof days)[number]) => d.status === 'ABSENT', atrasos: (d: (typeof days)[number]) => d.lateMinutes > 0, 'saidas-antecipadas': (d: (typeof days)[number]) => d.earlyLeaveMinutes > 0 }[type];
        const occType = { faltas: ['ABSENCE', 'JUSTIFIED_ABSENCE', 'UNJUSTIFIED_ABSENCE', 'MEDICAL_CERTIFICATE', 'AUTHORIZED_DAY_OFF'], atrasos: ['LATE'], 'saidas-antecipadas': ['EARLY_LEAVE'] }[type];
        const occs = await this.prisma.absence.findMany({ where: { employeeId: { in: ids }, startDate: range, type: { in: occType as never } } });
        columns = [
          { key: 'date', label: 'Data', format: 'date' }, { key: 'name', label: 'Colaborador', width: 2.4 }, { key: 'department', label: 'Departamento', width: 1.3 },
          ...(type === 'faltas'
            ? ([{ key: 'expected', label: 'Previsto', format: 'minutes', align: 'right' }] as Column[])
            : ([{ key: 'entry', label: 'Entrada', align: 'center' }, { key: 'exit', label: 'Saída', align: 'center' }, { key: 'minutes', label: type === 'atrasos' ? 'Atraso' : 'Antecipação', format: 'minutes', align: 'right' }] as Column[])),
          { key: 'analysis', label: 'Análise', width: 1.6 },
        ];
        const rows = days.filter(pred).map((d) => {
          const r = dayRow(d);
          const e = empName.get(d.employeeId)!;
          const o = occs.find((x) => x.employeeId === d.employeeId && isoDate(x.startDate) === r.date);
          return { ...r, name: e.fullName, department: e.department.name, minutes: type === 'atrasos' ? d.lateMinutes : d.earlyLeaveMinutes, analysis: o ? `${OCC[o.type]} — ${REVIEW[o.status]}` : 'Sem ocorrência registrada' };
        });
        sections = [{ rows, totals: { ...sumBy(rows, ['minutes', 'expected']), name: `${rows.length} registro(s)` } }];
        if (type === 'faltas') notes.push('Faltas não são classificadas como injustificadas sem análise do RH.');
        break;
      }
      case 'horas-extras': {
        const ots = await this.prisma.overtimeEntry.findMany({ where: { employeeId: { in: ids }, date: range }, orderBy: { date: 'asc' } });
        columns = [
          { key: 'date', label: 'Data', format: 'date' }, { key: 'name', label: 'Colaborador', width: 2.4 }, { key: 'minutes', label: 'Horas extras', format: 'minutes', align: 'right' },
          { key: 'night', label: 'Noturnas', format: 'minutes', align: 'right' }, { key: 'status', label: 'Análise' }, { key: 'destination', label: 'Destino', width: 1.2 }, { key: 'rate', label: 'Adicional', align: 'right', width: 0.7 },
        ];
        const rows = ots.map((o) => ({ date: isoDate(o.date), name: empName.get(o.employeeId)!.fullName, minutes: o.minutes, night: o.nightMinutes, status: REVIEW[o.status], destination: DEST[o.destination], rate: o.ratePercent !== null ? `${o.ratePercent}%` : null }));
        sections = [{ rows, totals: sumBy(rows, ['minutes', 'night']) }];
        notes.push('Destinação a banco de horas somente após aprovação e quando a jornada possui banco habilitado (instrumento aplicável).');
        break;
      }
      case 'banco-de-horas': {
        const txs = await this.prisma.timeBankTransaction.findMany({ where: { employeeId: { in: ids }, date: { lte: new Date(q.to) } }, orderBy: [{ date: 'asc' }, { createdAt: 'asc' }] });
        const users = await this.prisma.user.findMany({ where: { companyId: actor.companyId }, select: { id: true, name: true } });
        columns = [
          { key: 'date', label: 'Data', format: 'date' }, { key: 'type', label: 'Tipo' }, { key: 'description', label: 'Descrição', width: 3 },
          { key: 'minutes', label: 'Quantidade', format: 'signedMinutes', align: 'right' }, { key: 'balance', label: 'Saldo', format: 'signedMinutes', align: 'right' }, { key: 'responsible', label: 'Responsável', width: 1.4 },
        ];
        sections = emps.map((e) => {
          let bal = 0;
          const mine = txs.filter((t) => t.employeeId === e.id);
          const rows = mine
            .map((t) => ({ t, bal: (bal += t.minutes) }))
            .filter(({ t }) => isoDate(t.date) >= q.from)
            .map(({ t, bal }) => ({ date: isoDate(t.date), type: TX[t.type], description: t.description, minutes: t.minutes, balance: bal, responsible: users.find((u) => u.id === t.createdById)?.name ?? 'Sistema' }));
          return { title: `${e.fullName} — matrícula ${e.registration}`, rows, totals: { minutes: rows.reduce((s, r) => s + r.minutes, 0), balance: bal } };
        }).filter((s) => s.rows.length || q.employeeId);
        break;
      }
      case 'ocorrencias': {
        const occs = await this.prisma.absence.findMany({ where: { employeeId: { in: ids }, startDate: range }, orderBy: { startDate: 'asc' }, include: { _count: { select: { justifications: true } } } });
        columns = [
          { key: 'start', label: 'Início', format: 'date' }, { key: 'end', label: 'Fim', format: 'date' }, { key: 'name', label: 'Colaborador', width: 2.2 }, { key: 'type', label: 'Tipo', width: 1.5 },
          { key: 'origin', label: 'Origem' }, { key: 'minutes', label: 'Minutos', format: 'minutes', align: 'right' }, { key: 'status', label: 'Situação' }, { key: 'justifications', label: 'Justificativas', format: 'number', align: 'right' }, { key: 'notes', label: 'Parecer', width: 2 },
        ];
        const rows = occs.map((o) => ({ start: isoDate(o.startDate), end: isoDate(o.endDate), name: empName.get(o.employeeId)!.fullName, type: OCC[o.type], origin: o.origin === 'SYSTEM' ? 'Automática' : 'Manual', minutes: o.minutes, status: REVIEW[o.status], justifications: o._count.justifications, notes: o.reviewNotes }));
        sections = [{ rows, totals: { name: `${rows.length} ocorrência(s)` } }];
        break;
      }
      case 'comprovantes': {
        const recs = await this.prisma.timeRecord.findMany({ where: { employeeId: { in: ids }, referenceDate: range }, orderBy: { recordedAt: 'asc' }, include: { deviceEvent: { include: { device: { select: { name: true } } } } } });
        columns = [
          { key: 'at', label: 'Data e hora da marcação', format: 'datetime', width: 1.6 }, { key: 'reference', label: 'Dia de apuração', format: 'date' }, { key: 'origin', label: 'Origem' },
          { key: 'device', label: 'Equipamento', width: 1.4 }, { key: 'nsr', label: 'NSR' }, { key: 'id', label: 'Identificador', width: 2.2 },
        ];
        sections = emps.map((e) => ({
          title: `${e.fullName} — matrícula ${e.registration}`,
          subtitle: `CPF ${formatCpf(e.cpf)}`,
          rows: recs.filter((r) => r.employeeId === e.id).map((r) => ({ at: r.recordedAt.toISOString(), reference: isoDate(r.referenceDate), origin: ORIGIN[r.origin], device: r.deviceEvent?.device?.name ?? null, nsr: r.nsr, id: r.id })),
          signature: true,
        }));
        notes.push('Documento informativo emitido pelo programa de tratamento de ponto. Não substitui comprovante emitido por REP quando exigido pela Portaria MTP 671/2021.');
        break;
      }
    }

    return {
      type,
      title: cat.title,
      description: cat.description,
      columns,
      sections,
      meta: { company: company.name, generatedAt: new Date().toISOString(), generatedBy: actor.name, timezone: tz, filters: await this.filterLabels(actor, q), notes },
    };
  }

  async export(actor: AuthUser, type: ReportType, q: ExportQueryDto, ctx: RequestContext) {
    const data = await this.build(actor, type, q);
    const body = q.format === 'pdf' ? await toPdf(data) : q.format === 'xlsx' ? await toXlsx(data) : toCsv(data);
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.EXPORT, entity: 'report', entityId: type, after: { format: q.format, filters: data.meta.filters, rows: data.sections.reduce((s, x) => s + x.rows.length, 0) }, context: ctx });
    const mime = { pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv; charset=utf-8' }[q.format];
    return { body, mime, filename: `wisetech-point_${type}_${q.from}_${q.to}.${q.format}` };
  }
}

@ApiTags('Relatórios')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly svc: ReportsService) {}

  @Get() @RequirePermissions(PERMISSIONS.REPORTS_GENERATE) @ApiOperation({ summary: 'Catálogo de relatórios' })
  catalog() { return this.svc.catalog(); }

  @Get(':type/preview') @RequirePermissions(PERMISSIONS.REPORTS_GENERATE) @ApiOperation({ summary: 'Pré-visualização (JSON)' })
  async preview(@CurrentUser() u: AuthUser, @Param('type') type: ReportType, @Query() q: ReportQueryDto) {
    const r = await this.svc.build(u, type, q);
    let budget = 300;
    return { ...r, truncated: r.sections.some((s) => s.rows.length > 0) && r.sections.reduce((n, s) => n + s.rows.length, 0) > 300, sections: r.sections.map((s) => ({ ...s, rows: s.rows.slice(0, Math.max(0, (budget -= s.rows.length) + s.rows.length)) })) };
  }

  @Get(':type/export') @RequirePermissions(PERMISSIONS.REPORTS_GENERATE) @ApiOperation({ summary: 'Exportar em PDF, XLSX ou CSV (registrado na auditoria)' })
  async export(@CurrentUser() u: AuthUser, @Param('type') type: ReportType, @Query() q: ExportQueryDto, @ReqContext() c: RequestContext, @Res() res: Response) {
    const f = await this.svc.export(u, type, q, c);
    res.setHeader('Content-Type', f.mime);
    res.setHeader('Content-Disposition', `attachment; filename="${f.filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.end(f.body);
  }
}

@Module({ controllers: [ReportsController], providers: [ReportsService] })
export class ReportsModule {}
