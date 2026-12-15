import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditService } from '../audit/audit.service';
import { isValidCpf } from '../../common/validation/cpf';
import { addDays, isoDate, todayIn } from '../../common/time/tz';
import { paginate, skipTake } from '../../common/http/pagination';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { recalculateRange } from '../attendance/recalc';
import type { AssignScheduleDto, CreateEmployeeDto, DeactivateEmployeeDto, EmployeesQueryDto, UpdateEmployeeDto } from './dto/employees.dto';

export const employeeInclude = {
  position: { select: { id: true, name: true } },
  department: { select: { id: true, name: true } },
  scheduleAssignments: { orderBy: { effectiveFrom: 'desc' }, include: { schedule: { select: { id: true, name: true, type: true } } } },
} satisfies Prisma.EmployeeInclude;

type EmployeeRow = Prisma.EmployeeGetPayload<{ include: typeof employeeInclude }>;

function present(e: EmployeeRow, today: string) {
  const current = e.scheduleAssignments.find((a) => isoDate(a.effectiveFrom) <= today && (!a.effectiveTo || isoDate(a.effectiveTo) >= today));
  const { scheduleAssignments, ...rest } = e;
  return {
    ...rest,
    admissionDate: isoDate(e.admissionDate),
    terminationDate: e.terminationDate ? isoDate(e.terminationDate) : null,
    currentSchedule: current ? { ...current.schedule, effectiveFrom: isoDate(current.effectiveFrom) } : null,
    scheduleHistory: scheduleAssignments.map((a) => ({
      id: a.id,
      schedule: a.schedule,
      effectiveFrom: isoDate(a.effectiveFrom),
      effectiveTo: a.effectiveTo ? isoDate(a.effectiveTo) : null,
      reason: a.reason,
    })),
  };
}

/** Colaboradores — desativação sempre lógica; histórico preservado. */
@Injectable()
export class EmployeesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async tz(companyId: string) {
    return (await this.prisma.company.findUniqueOrThrow({ where: { id: companyId }, select: { timezone: true } })).timezone;
  }

  async list(actor: AuthUser, q: EmployeesQueryDto) {
    const today = todayIn(await this.tz(actor.companyId));
    const s = q.search?.replace(/[.\-]/g, '');
    const where: Prisma.EmployeeWhereInput = {
      companyId: actor.companyId,
      ...(q.status ? { status: q.status } : {}),
      ...(q.departmentId ? { departmentId: q.departmentId } : {}),
      ...(q.positionId ? { positionId: q.positionId } : {}),
      ...(q.scheduleId
        ? { scheduleAssignments: { some: { scheduleId: q.scheduleId, effectiveFrom: { lte: new Date(today) }, OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date(today) } }] } } }
        : {}),
      ...(q.search
        ? {
            OR: [
              { fullName: { contains: q.search, mode: 'insensitive' } },
              { registration: { contains: q.search, mode: 'insensitive' } },
              { email: { contains: q.search, mode: 'insensitive' } },
              ...(s && /^\d+$/.test(s) ? [{ cpf: { contains: s } }] : []),
            ],
          }
        : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.employee.findMany({ where, include: employeeInclude, orderBy: [{ status: 'asc' }, { fullName: 'asc' }], ...skipTake(q.page, q.pageSize) }),
      this.prisma.employee.count({ where }),
    ]);
    return paginate(rows.map((r) => present(r, today)), total, q.page, q.pageSize);
  }

  async get(actor: AuthUser, id: string) {
    const e = await this.prisma.employee.findFirst({ where: { id, companyId: actor.companyId }, include: employeeInclude });
    if (!e) throw new NotFoundException('Colaborador não encontrado.');
    return present(e, todayIn(await this.tz(actor.companyId)));
  }

  private async validateRefs(companyId: string, dto: { positionId?: string; departmentId?: string; cpf?: string }) {
    if (dto.cpf !== undefined && !isValidCpf(dto.cpf)) throw new BadRequestException({ message: 'CPF inválido (dígitos verificadores não conferem).', code: 'INVALID_CPF', details: [{ field: 'cpf', messages: ['CPF inválido'] }] });
    if (dto.positionId && !(await this.prisma.position.count({ where: { id: dto.positionId, companyId, active: true } })))
      throw new BadRequestException({ message: 'Cargo inválido ou inativo.', details: [{ field: 'positionId', messages: ['Cargo inválido'] }] });
    if (dto.departmentId && !(await this.prisma.department.count({ where: { id: dto.departmentId, companyId, active: true } })))
      throw new BadRequestException({ message: 'Departamento inválido ou inativo.', details: [{ field: 'departmentId', messages: ['Departamento inválido'] }] });
  }

  private async assertUnique(companyId: string, dto: { cpf?: string; registration?: string; externalDeviceId?: string | null }, exceptId?: string) {
    const checks: [keyof typeof dto, string][] = [
      ['cpf', 'CPF'],
      ['registration', 'matrícula'],
      ['externalDeviceId', 'identificador Hikvision'],
    ];
    for (const [field, label] of checks) {
      const value = dto[field];
      if (!value) continue;
      const dup = await this.prisma.employee.findFirst({ where: { companyId, [field]: value, ...(exceptId ? { NOT: { id: exceptId } } : {}) }, select: { fullName: true } });
      if (dup) throw new ConflictException({ message: `Já existe colaborador com este ${label} (${dup.fullName}).`, code: 'DUPLICATE', details: [{ field, messages: [`${label} já cadastrado`] }] });
    }
  }

  async create(actor: AuthUser, dto: CreateEmployeeDto, ctx: RequestContext) {
    await this.validateRefs(actor.companyId, dto);
    await this.assertUnique(actor.companyId, dto);
    if (dto.scheduleId && !(await this.prisma.workSchedule.count({ where: { id: dto.scheduleId, companyId: actor.companyId, active: true } })))
      throw new BadRequestException('Jornada inválida ou inativa.');
    const created = await this.prisma.$transaction(async (tx) => {
      const e = await tx.employee.create({
        data: {
          companyId: actor.companyId,
          fullName: dto.fullName,
          cpf: dto.cpf,
          registration: dto.registration,
          email: dto.email ?? null,
          phone: dto.phone || null,
          positionId: dto.positionId,
          departmentId: dto.departmentId,
          admissionDate: new Date(dto.admissionDate),
          externalDeviceId: dto.externalDeviceId ?? null,
          administrativeNotes: dto.administrativeNotes,
        },
      });
      if (dto.scheduleId)
        await tx.scheduleAssignment.create({
          data: { companyId: actor.companyId, employeeId: e.id, scheduleId: dto.scheduleId, effectiveFrom: new Date(dto.admissionDate), reason: 'Vínculo no cadastro', createdById: actor.id },
        });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.CREATE, entity: 'employee', entityId: e.id, after: e, context: ctx }, tx);
      return e;
    });
    return this.get(actor, created.id);
  }

  async update(actor: AuthUser, id: string, dto: UpdateEmployeeDto, ctx: RequestContext) {
    const before = await this.prisma.employee.findFirst({ where: { id, companyId: actor.companyId } });
    if (!before) throw new NotFoundException('Colaborador não encontrado.');
    if (before.status === 'INACTIVE') throw new BadRequestException({ message: 'Reative o colaborador antes de editar.', code: 'EMPLOYEE_INACTIVE' });
    await this.validateRefs(actor.companyId, dto);
    await this.assertUnique(actor.companyId, dto, id);
    const { justification, admissionDate, ...rest } = dto;
    const after = await this.prisma.$transaction(async (tx) => {
      const e = await tx.employee.update({
        where: { id },
        data: { ...rest, phone: rest.phone === '' ? null : rest.phone, ...(admissionDate ? { admissionDate: new Date(admissionDate) } : {}) },
      });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.UPDATE, entity: 'employee', entityId: id, before, after: e, justification, context: ctx }, tx);
      return e;
    });
    return this.get(actor, after.id);
  }

  /** Desativação lógica: marcações, apurações e histórico permanecem. */
  async deactivate(actor: AuthUser, id: string, dto: DeactivateEmployeeDto, ctx: RequestContext) {
    const before = await this.prisma.employee.findFirst({ where: { id, companyId: actor.companyId } });
    if (!before) throw new NotFoundException('Colaborador não encontrado.');
    if (before.status === 'INACTIVE') throw new BadRequestException('Colaborador já está inativo.');
    const termination = dto.terminationDate ?? todayIn(await this.tz(actor.companyId));
    if (termination < isoDate(before.admissionDate)) throw new BadRequestException('O desligamento não pode ser anterior à admissão.');
    await this.prisma.$transaction(async (tx) => {
      const e = await tx.employee.update({ where: { id }, data: { status: 'INACTIVE', deactivatedAt: new Date(), terminationDate: new Date(termination) } });
      await tx.scheduleAssignment.updateMany({ where: { employeeId: id, effectiveTo: null }, data: { effectiveTo: new Date(termination) } });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.DEACTIVATE, entity: 'employee', entityId: id, before, after: e, justification: dto.reason, context: ctx }, tx);
    });
    return this.get(actor, id);
  }

  async reactivate(actor: AuthUser, id: string, reason: string, ctx: RequestContext) {
    const before = await this.prisma.employee.findFirst({ where: { id, companyId: actor.companyId } });
    if (!before) throw new NotFoundException('Colaborador não encontrado.');
    if (before.status !== 'INACTIVE') throw new BadRequestException('Colaborador já está ativo.');
    const e = await this.prisma.employee.update({ where: { id }, data: { status: 'ACTIVE', deactivatedAt: null, terminationDate: null } });
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.REACTIVATE, entity: 'employee', entityId: id, before, after: e, justification: reason, context: ctx });
    return this.get(actor, id);
  }

  /** Nova jornada a partir de uma data: encerra o vínculo vigente no dia anterior e recalcula. */
  async assignSchedule(actor: AuthUser, id: string, dto: AssignScheduleDto, ctx: RequestContext) {
    const e = await this.prisma.employee.findFirst({ where: { id, companyId: actor.companyId } });
    if (!e) throw new NotFoundException('Colaborador não encontrado.');
    if (dto.effectiveFrom < isoDate(e.admissionDate)) throw new BadRequestException('A vigência não pode ser anterior à admissão.');
    const schedule = await this.prisma.workSchedule.findFirst({ where: { id: dto.scheduleId, companyId: actor.companyId, active: true } });
    if (!schedule) throw new BadRequestException('Jornada inválida ou inativa.');
    const tz = await this.tz(actor.companyId);
    await this.prisma.$transaction(async (tx) => {
      const later = await tx.scheduleAssignment.count({ where: { employeeId: id, effectiveFrom: { gte: new Date(dto.effectiveFrom) } } });
      if (later) throw new BadRequestException('Já existe vínculo com vigência igual ou posterior a esta data.');
      await tx.scheduleAssignment.updateMany({
        where: { employeeId: id, OR: [{ effectiveTo: null }, { effectiveTo: { gte: new Date(dto.effectiveFrom) } }] },
        data: { effectiveTo: new Date(addDays(dto.effectiveFrom, -1)) },
      });
      const a = await tx.scheduleAssignment.create({
        data: { companyId: actor.companyId, employeeId: id, scheduleId: dto.scheduleId, effectiveFrom: new Date(dto.effectiveFrom), reason: dto.reason, createdById: actor.id },
      });
      await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.SCHEDULE_CHANGE, entity: 'employee', entityId: id, after: { scheduleId: schedule.id, schedule: schedule.name, effectiveFrom: dto.effectiveFrom, assignmentId: a.id }, justification: dto.reason, context: ctx }, tx);
    });
    await recalculateRange(this.prisma, actor.companyId, [id], dto.effectiveFrom, todayIn(tz));
    return this.get(actor, id);
  }

  async history(actor: AuthUser, id: string) {
    await this.get(actor, id);
    return this.prisma.auditLog.findMany({
      where: { companyId: actor.companyId, entity: 'employee', entityId: id },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { user: { select: { id: true, name: true } } },
    });
  }

  /** Resumo para o perfil individual (período). */
  async summary(actor: AuthUser, id: string, from: string, to: string) {
    await this.get(actor, id);
    const days = await this.prisma.attendanceDay.findMany({ where: { employeeId: id, date: { gte: new Date(from), lte: new Date(to) } } });
    const sum = (k: 'workedMinutes' | 'lateMinutes' | 'overtimeMinutes' | 'balanceMinutes' | 'expectedMinutes' | 'earlyLeaveMinutes') => days.reduce((s, d) => s + d[k], 0);
    const [bank, occurrences] = await Promise.all([
      this.prisma.timeBankTransaction.aggregate({ where: { employeeId: id }, _sum: { minutes: true } }),
      this.prisma.absence.groupBy({ by: ['status'], where: { employeeId: id }, _count: true }),
    ]);
    return {
      from,
      to,
      workedMinutes: sum('workedMinutes'),
      expectedMinutes: sum('expectedMinutes'),
      lateMinutes: sum('lateMinutes'),
      earlyLeaveMinutes: sum('earlyLeaveMinutes'),
      overtimeMinutes: sum('overtimeMinutes'),
      balanceMinutes: sum('balanceMinutes'),
      lateDays: days.filter((d) => d.lateMinutes > 0).length,
      absentDays: days.filter((d) => d.status === 'ABSENT').length,
      incompleteDays: days.filter((d) => d.status === 'INCOMPLETE').length,
      workedDays: days.filter((d) => d.workedMinutes > 0).length,
      timeBankBalanceMinutes: bank._sum.minutes ?? 0,
      occurrences: Object.fromEntries(occurrences.map((o) => [o.status, o._count])),
    };
  }
}
