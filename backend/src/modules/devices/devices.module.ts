import { BadRequestException, Body, Controller, Get, HttpCode, Injectable, Logger, Module, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query, Req, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { Request } from 'express';
import { DeviceConnector as ConnectorType, EventProcessingStatus, Prisma } from '../../generated/prisma/client';
import { CurrentUser, Public, ReqContext, RequirePermissions } from '../../common/decorators';
import { PERMISSIONS } from '../../common/security/permissions.catalog';
import type { AuthUser, RequestContext } from '../../common/types/auth-user';
import { decryptSecret, encryptSecret, generateToken, safeEqual } from '../../common/security/crypto.util';
import { PaginationQueryDto, paginate, skipTake } from '../../common/http/pagination';
import { isoDate, todayIn } from '../../common/time/tz';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditAction, AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { computeReferenceDate, recalculateRange } from '../attendance/recalc';
import { ingestPunch } from '../attendance/ingest';
import { IsapiConnector } from './connectors/isapi';
import { DemoConnector, HikCentralConnector, ManualImportConnector, PushHttpConnector } from './connectors/others';
import { ConnectorNotSupportedError, minimizePayload, type DeviceConfig, type DeviceConnector } from './connectors/types';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const HOST = /^(?=.{1,255}$)([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)*[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/;

class DeviceDto {
  @ApiProperty() @Transform(trim) @IsString() @MinLength(2, { message: 'Informe o nome.' }) @MaxLength(100) name: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(60) manufacturer?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80) model?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80) serialNumber?: string;
  @ApiProperty({ enum: ConnectorType }) @IsEnum(ConnectorType) connector: ConnectorType;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(255) host?: string;
  @ApiPropertyOptional() @IsOptional() @IsInt() @Min(1) @Max(65535) port?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() useHttps?: boolean;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(100) username?: string;
  @ApiPropertyOptional({ description: 'Gravada criptografada no servidor; nunca é devolvida' }) @IsOptional() @IsString() @MaxLength(200) password?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) timezone?: string;
}
class UpdateDeviceDto extends DeviceDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
}
class EventsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: EventProcessingStatus }) @IsOptional() @IsEnum(EventProcessingStatus) status?: EventProcessingStatus;
}

interface Secrets { password?: string; pushToken?: string }

@Injectable()
export class DevicesService {
  private readonly logger = new Logger(DevicesService.name);
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, private readonly config: ConfigService, private readonly notifications: NotificationsService) {}

  private key() { return this.config.getOrThrow<string>('DATA_ENCRYPTION_KEY'); }
  private secrets(enc: string | null): Secrets {
    if (!enc) return {};
    try { return JSON.parse(decryptSecret(enc, this.key())); } catch { return {}; }
  }
  private seal(s: Secrets) { return encryptSecret(JSON.stringify(s), this.key()); }

  connectorFor(type: ConnectorType, companyId: string): DeviceConnector {
    switch (type) {
      case 'ISAPI': return new IsapiConnector();
      case 'PUSH_SDK': return new PushHttpConnector();
      case 'HIKCENTRAL_OPENAPI': return new HikCentralConnector();
      case 'DEMO': return new DemoConnector(async () => (await this.prisma.employee.findMany({ where: { companyId, status: 'ACTIVE', externalDeviceId: { not: null } }, select: { externalDeviceId: true }, take: 5 })).map((e) => e.externalDeviceId!));
      default: return new ManualImportConnector();
    }
  }

  /** Nunca expõe credenciais: apenas indica se estão configuradas. */
  private present(d: Prisma.DeviceGetPayload<object> & { _count?: { events: number } }, publicUrl?: string) {
    const { credentialsEncrypted, ...rest } = d;
    const s = this.secrets(credentialsEncrypted);
    return {
      ...rest,
      hasPassword: !!s.password,
      pushUrl: d.connector === 'PUSH_SDK' && s.pushToken ? `${publicUrl ?? ''}/api/v1/device-push/${d.id}/${s.pushToken}` : null,
      events: d._count?.events,
      connectorLabel: this.connectorFor(d.connector, d.companyId).label,
    };
  }
  private publicUrl() { return this.config.get<string>('APP_PUBLIC_URL'); }

  async list(actor: AuthUser) {
    const rows = await this.prisma.device.findMany({ where: { companyId: actor.companyId }, include: { _count: { select: { events: true } } }, orderBy: [{ active: 'desc' }, { name: 'asc' }] });
    return rows.map((r) => this.present(r, this.publicUrl()));
  }

  async get(actor: AuthUser, id: string) {
    const d = await this.prisma.device.findFirst({ where: { id, companyId: actor.companyId }, include: { _count: { select: { events: true } } } });
    if (!d) throw new NotFoundException('Equipamento não encontrado.');
    const [unmatched, errors] = await Promise.all([
      this.prisma.deviceEvent.count({ where: { deviceId: id, processingStatus: 'UNMATCHED' } }),
      this.prisma.deviceEvent.count({ where: { deviceId: id, processingStatus: 'ERROR' } }),
    ]);
    return { ...this.present(d, this.publicUrl()), unmatched, errors };
  }

  private validateConn(dto: Partial<DeviceDto>) {
    if (dto.host && !HOST.test(dto.host)) throw new BadRequestException('Host/IP inválido (sem protocolo ou caminho).');
    if (dto.connector === 'ISAPI' && !dto.host) throw new BadRequestException('Informe o IP/host para o conector ISAPI.');
    if (dto.timezone) {
      try { new Intl.DateTimeFormat('pt-BR', { timeZone: dto.timezone }); } catch { throw new BadRequestException('Fuso horário inválido.'); }
    }
  }

  async create(actor: AuthUser, dto: DeviceDto, ctx: RequestContext) {
    this.validateConn(dto);
    const company = await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } });
    const secrets: Secrets = { ...(dto.password ? { password: dto.password } : {}), ...(dto.connector === 'PUSH_SDK' ? { pushToken: generateToken(24) } : {}) };
    const { password: _p, ...data } = dto;
    const d = await this.prisma.device.create({
      data: {
        ...data, companyId: actor.companyId, manufacturer: dto.manufacturer || 'Hikvision', timezone: dto.timezone ?? company.timezone,
        credentialsEncrypted: Object.keys(secrets).length ? this.seal(secrets) : null,
        status: dto.connector === 'MANUAL_IMPORT' ? 'NOT_CONFIGURED' : 'UNKNOWN', isDemo: dto.connector === 'DEMO',
      },
    });
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.CREATE, entity: 'device', entityId: d.id, after: { ...data, password: dto.password ? '[definida]' : undefined }, context: ctx });
    return this.get(actor, d.id);
  }

  async update(actor: AuthUser, id: string, dto: Partial<UpdateDeviceDto>, ctx: RequestContext) {
    const before = await this.prisma.device.findFirst({ where: { id, companyId: actor.companyId } });
    if (!before) throw new NotFoundException('Equipamento não encontrado.');
    this.validateConn({ ...dto, connector: dto.connector ?? before.connector, host: dto.host ?? before.host ?? undefined });
    const secrets = this.secrets(before.credentialsEncrypted);
    if (dto.password) secrets.password = dto.password;
    if ((dto.connector ?? before.connector) === 'PUSH_SDK' && !secrets.pushToken) secrets.pushToken = generateToken(24);
    const { password: _p, ...data } = dto;
    const changedConn = ['host', 'port', 'useHttps', 'username', 'connector'].some((k) => (dto as Record<string, unknown>)[k] !== undefined) || !!dto.password;
    await this.prisma.device.update({
      where: { id },
      data: { ...data, credentialsEncrypted: Object.keys(secrets).length ? this.seal(secrets) : null, ...(changedConn ? { status: 'UNKNOWN', lastError: null } : {}), ...(dto.connector ? { isDemo: dto.connector === 'DEMO' } : {}) },
    });
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: dto.active === false ? AuditAction.DEACTIVATE : AuditAction.UPDATE, entity: 'device', entityId: id, before, after: { ...data, password: dto.password ? '[alterada]' : undefined }, context: ctx });
    return this.get(actor, id);
  }

  async rotatePushToken(actor: AuthUser, id: string, ctx: RequestContext) {
    const d = await this.prisma.device.findFirst({ where: { id, companyId: actor.companyId } });
    if (!d) throw new NotFoundException('Equipamento não encontrado.');
    if (d.connector !== 'PUSH_SDK') throw new BadRequestException('Disponível apenas no modo push.');
    const s = this.secrets(d.credentialsEncrypted);
    s.pushToken = generateToken(24);
    await this.prisma.device.update({ where: { id }, data: { credentialsEncrypted: this.seal(s) } });
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: AuditAction.UPDATE, entity: 'device', entityId: id, after: { pushToken: 'rotacionado' }, context: ctx });
    return this.get(actor, id);
  }

  private cfg(d: Prisma.DeviceGetPayload<object>, tz: string): DeviceConfig {
    return { id: d.id, host: d.host, port: d.port, useHttps: d.useHttps, username: d.username, password: this.secrets(d.credentialsEncrypted).password ?? null, timezone: d.timezone ?? tz, isDemo: d.isDemo };
  }

  /** Teste de conexão: o status só fica "Online" com resposta real do equipamento. */
  async test(actor: AuthUser, id: string, ctx: RequestContext) {
    const d = await this.prisma.device.findFirst({ where: { id, companyId: actor.companyId } });
    if (!d) throw new NotFoundException('Equipamento não encontrado.');
    const tz = (await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } })).timezone;
    const result = await this.connectorFor(d.connector, d.companyId).testConnection(this.cfg(d, tz));
    const pushOrManual = d.connector === 'PUSH_SDK' || d.connector === 'MANUAL_IMPORT' || d.connector === 'HIKCENTRAL_OPENAPI';
    await this.prisma.device.update({
      where: { id },
      data: pushOrManual
        ? { lastError: result.ok ? null : result.message }
        : { status: result.ok ? 'ONLINE' : 'OFFLINE', lastError: result.ok ? null : result.message, ...(result.ok ? { lastCommunicationAt: new Date(), ...(result.info?.model && !d.model ? { model: result.info.model } : {}), ...(result.info?.serialNumber && !d.serialNumber ? { serialNumber: result.info.serialNumber } : {}) } : {}) },
    });
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: 'DEVICE_TEST', entity: 'device', entityId: id, after: { ok: result.ok, message: result.message }, context: ctx });
    return result;
  }

  private async ingestEvents(d: Prisma.DeviceGetPayload<object>, tz: string, events: { externalEventId: string | null; employeeNo: string | null; time: Date; payload: Record<string, unknown> }[]) {
    let inserted = 0, duplicates = 0, unmatched = 0;
    const touched = new Map<string, { min: string; max: string }>();
    for (const ev of events) {
      const r = await ingestPunch(this.prisma, { companyId: d.companyId, source: d.isDemo ? 'DEMO' : 'DEVICE', deviceId: d.id, externalEventId: ev.externalEventId, externalEmployeeId: ev.employeeNo, eventTime: ev.time, raw: minimizePayload(ev.payload) as Prisma.InputJsonValue, nsr: ev.externalEventId }, tz);
      if (r.status === 'INSERTED') {
        inserted++;
        const t = touched.get(r.employeeId!) ?? { min: r.referenceDate!, max: r.referenceDate! };
        touched.set(r.employeeId!, { min: r.referenceDate! < t.min ? r.referenceDate! : t.min, max: r.referenceDate! > t.max ? r.referenceDate! : t.max });
      } else if (r.status === 'DUPLICATE') duplicates++;
      else unmatched++;
    }
    const today = todayIn(tz);
    for (const [emp, r] of touched) await recalculateRange(this.prisma, d.companyId, [emp], r.min, r.max > today ? today : r.max);
    return { inserted, duplicates, unmatched };
  }

  /** Sincronização incremental e idempotente, com registro de cada execução. */
  async sync(actor: AuthUser | null, companyId: string, id: string, ctx?: RequestContext) {
    const d = await this.prisma.device.findFirst({ where: { id, companyId } });
    if (!d) throw new NotFoundException('Equipamento não encontrado.');
    if (!d.active) throw new BadRequestException('Equipamento inativo.');
    const tz = (await this.prisma.company.findUniqueOrThrow({ where: { id: companyId } })).timezone;
    const log = await this.prisma.deviceSyncLog.create({ data: { deviceId: id, triggeredById: actor?.id } });
    const until = new Date();
    try {
      const res = await this.connectorFor(d.connector, companyId).fetchEvents(this.cfg(d, tz), d.syncCursor, until);
      const r = await this.ingestEvents(d, tz, res.events);
      const status = r.unmatched ? 'PARTIAL' : 'SUCCESS';
      const message = `${res.events.length} recebido(s): ${r.inserted} novo(s), ${r.duplicates} duplicado(s), ${r.unmatched} sem colaborador identificado.`;
      await this.prisma.$transaction([
        this.prisma.deviceSyncLog.update({ where: { id: log.id }, data: { finishedAt: new Date(), status, received: res.events.length, inserted: r.inserted, duplicates: r.duplicates, failed: r.unmatched, message } }),
        this.prisma.device.update({ where: { id }, data: { status: 'ONLINE', lastCommunicationAt: new Date(), lastSyncAt: new Date(), syncCursor: res.nextCursor ?? d.syncCursor, lastError: r.unmatched ? message : null } }),
      ]);
      if (actor) await this.audit.record({ companyId, userId: actor.id, action: 'DEVICE_SYNC', entity: 'device', entityId: id, after: { ...r, received: res.events.length }, context: ctx });
      return { status, message, ...r, received: res.events.length };
    } catch (e) {
      const message = (e as Error).message;
      const unsupported = e instanceof ConnectorNotSupportedError;
      await this.prisma.$transaction([
        this.prisma.deviceSyncLog.update({ where: { id: log.id }, data: { finishedAt: new Date(), status: 'FAILED', message } }),
        this.prisma.device.update({ where: { id }, data: { lastError: message, ...(unsupported ? {} : { status: 'ERROR' }) } }),
      ]);
      if (!unsupported) await this.notifications.notifyByPermission(companyId, 'devices.read', { type: 'SYNC_FAILED', severity: 'ERROR', title: `Falha na sincronização: ${d.name}`, message, link: '/equipamentos' });
      throw new BadRequestException({ message, code: unsupported ? 'SYNC_UNSUPPORTED' : 'SYNC_FAILED' });
    }
  }

  /** Reprocessa eventos sem colaborador identificado (ex.: após cadastrar o ID Hikvision). Idempotente. */
  async reprocess(actor: AuthUser, id: string, ctx: RequestContext) {
    const d = await this.prisma.device.findFirst({ where: { id, companyId: actor.companyId } });
    if (!d) throw new NotFoundException('Equipamento não encontrado.');
    const tz = (await this.prisma.company.findUniqueOrThrow({ where: { id: actor.companyId } })).timezone;
    const pending = await this.prisma.deviceEvent.findMany({ where: { deviceId: id, processingStatus: { in: ['UNMATCHED', 'ERROR'] } } });
    let fixed = 0;
    for (const ev of pending) {
      const emp = ev.externalEmployeeId ? await this.prisma.employee.findFirst({ where: { companyId: actor.companyId, OR: [{ externalDeviceId: ev.externalEmployeeId }, { registration: ev.externalEmployeeId }] } }) : null;
      if (!emp) continue;
      const ref = await computeReferenceDate(this.prisma, emp.id, ev.eventTime, tz);
      await this.prisma.$transaction([
        this.prisma.deviceEvent.update({ where: { id: ev.id }, data: { employeeId: emp.id, processingStatus: 'PROCESSED', processingError: null, processedAt: new Date() } }),
        this.prisma.timeRecord.create({ data: { companyId: actor.companyId, employeeId: emp.id, deviceEventId: ev.id, recordedAt: ev.eventTime, referenceDate: new Date(ref), origin: ev.source === 'DEMO' ? 'DEMO' : 'DEVICE', nsr: ev.externalEventId } }),
      ]);
      await recalculateRange(this.prisma, actor.companyId, [emp.id], ref, ref);
      fixed++;
    }
    await this.audit.record({ companyId: actor.companyId, userId: actor.id, action: 'DEVICE_REPROCESS', entity: 'device', entityId: id, after: { pending: pending.length, fixed }, context: ctx });
    return { pending: pending.length, processed: fixed, remaining: pending.length - fixed };
  }

  async events(actor: AuthUser, id: string, q: EventsQueryDto) {
    await this.get(actor, id);
    const where = { deviceId: id, ...(q.status ? { processingStatus: q.status } : {}) };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.deviceEvent.findMany({ where, orderBy: { eventTime: 'desc' }, include: { employee: { select: { fullName: true } } }, ...skipTake(q.page, q.pageSize) }),
      this.prisma.deviceEvent.count({ where }),
    ]);
    return paginate(rows, total, q.page, q.pageSize);
  }

  async syncLogs(actor: AuthUser, id: string) {
    await this.get(actor, id);
    return this.prisma.deviceSyncLog.findMany({ where: { deviceId: id }, orderBy: { startedAt: 'desc' }, take: 50 });
  }

  /** Recebimento push (ISAPI HTTP Listening). Autenticado pelo token secreto do equipamento. */
  async receivePush(id: string, token: string, req: Request) {
    const d = await this.prisma.device.findUnique({ where: { id } }).catch(() => null);
    const s = d ? this.secrets(d.credentialsEncrypted) : {};
    if (!d || d.connector !== 'PUSH_SDK' || !d.active || !s.pushToken || !safeEqual(s.pushToken, token)) throw new UnauthorizedException('Equipamento não autorizado.');
    const tz = (await this.prisma.company.findUniqueOrThrow({ where: { id: d.companyId } })).timezone;
    const body = req.body as Record<string, unknown> | undefined;
    let raw: Record<string, unknown> = body ?? {};
    if (typeof raw.event_log === 'string') raw = JSON.parse(raw.event_log); // multipart: JSON no campo event_log
    const ace = (raw.AccessControllerEvent ?? {}) as Record<string, unknown>;
    const minor = Number(ace.subEventType ?? ace.minor);
    const employeeNo = (ace.employeeNoString ?? ace.employeeNo ?? null) as string | null;
    const time = raw.dateTime ? new Date(String(raw.dateTime)) : null;
    await this.prisma.device.update({ where: { id }, data: { status: 'ONLINE', lastCommunicationAt: new Date() } });
    if (!employeeNo || !time || Number.isNaN(time.getTime()) || ![0x01, 0x26, 0x4b].includes(minor)) return { accepted: false, reason: 'Evento sem marcação de ponto (ignorado).' };
    const r = await this.ingestEvents(d, tz, [{ externalEventId: ace.serialNo !== undefined ? String(ace.serialNo) : null, employeeNo: String(employeeNo), time, payload: raw }]);
    await this.prisma.device.update({ where: { id }, data: { lastSyncAt: new Date() } });
    return { accepted: true, ...r };
  }
}

@ApiTags('Equipamentos')
@ApiBearerAuth()
@Controller('devices')
export class DevicesController {
  constructor(private readonly svc: DevicesService) {}

  @Get() @RequirePermissions(PERMISSIONS.DEVICES_READ) @ApiOperation({ summary: 'Equipamentos (credenciais nunca são retornadas)' })
  list(@CurrentUser() u: AuthUser) { return this.svc.list(u); }

  @Get(':id') @RequirePermissions(PERMISSIONS.DEVICES_READ) @ApiOperation({ summary: 'Equipamento com contagem de eventos pendentes' })
  get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.get(u, id); }

  @Post() @RequirePermissions(PERMISSIONS.DEVICES_MANAGE) @ApiOperation({ summary: 'Cadastrar equipamento' })
  create(@CurrentUser() u: AuthUser, @Body() dto: DeviceDto, @ReqContext() c: RequestContext) { return this.svc.create(u, dto, c); }

  @Patch(':id') @RequirePermissions(PERMISSIONS.DEVICES_MANAGE) @ApiOperation({ summary: 'Editar equipamento / credenciais' })
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateDeviceDto, @ReqContext() c: RequestContext) { return this.svc.update(u, id, dto, c); }

  @Post(':id/test') @HttpCode(200) @RequirePermissions(PERMISSIONS.DEVICES_MANAGE) @ApiOperation({ summary: 'Testar conexão' })
  test(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqContext() c: RequestContext) { return this.svc.test(u, id, c); }

  @Post(':id/sync') @HttpCode(200) @RequirePermissions(PERMISSIONS.DEVICES_MANAGE) @ApiOperation({ summary: 'Sincronizar registros (incremental, idempotente)' })
  sync(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqContext() c: RequestContext) { return this.svc.sync(u, u.companyId, id, c); }

  @Post(':id/reprocess') @HttpCode(200) @RequirePermissions(PERMISSIONS.DEVICES_MANAGE) @ApiOperation({ summary: 'Reprocessar eventos sem colaborador identificado' })
  reprocess(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqContext() c: RequestContext) { return this.svc.reprocess(u, id, c); }

  @Post(':id/push-token') @HttpCode(200) @RequirePermissions(PERMISSIONS.DEVICES_MANAGE) @ApiOperation({ summary: 'Gerar novo endereço de recebimento push' })
  rotate(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqContext() c: RequestContext) { return this.svc.rotatePushToken(u, id, c); }

  @Get(':id/events') @RequirePermissions(PERMISSIONS.DEVICES_READ) @ApiOperation({ summary: 'Eventos recebidos (originais)' })
  events(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: EventsQueryDto) { return this.svc.events(u, id, q); }

  @Get(':id/sync-logs') @RequirePermissions(PERMISSIONS.DEVICES_READ) @ApiOperation({ summary: 'Histórico de sincronizações e falhas' })
  logs(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) { return this.svc.syncLogs(u, id); }
}

@ApiTags('Equipamentos')
@Controller('device-push')
export class DevicePushController {
  constructor(private readonly svc: DevicesService) {}

  @Post(':id/:token') @Public() @SkipThrottle() @HttpCode(200) @ApiOperation({ summary: 'Recebimento de eventos enviados pelo equipamento (ISAPI HTTP Listening)' })
  push(@Param('id', ParseUUIDPipe) id: string, @Param('token') token: string, @Req() req: Request) { return this.svc.receivePush(id, token, req); }
}

@Module({ controllers: [DevicesController, DevicePushController], providers: [DevicesService], exports: [DevicesService] })
export class DevicesModule {}
