/**
 * Ingestão de marcações (equipamento, importação, demonstração).
 * 1. grava o evento ORIGINAL em device_events (imutável);
 * 2. deduplica por (empresa, chave) — reprocessar o mesmo evento não duplica nada (idempotente);
 * 3. identifica o colaborador pelo ID externo (Hikvision) ou matrícula;
 * 4. cria a marcação normalizada (time_records) com o dia de referência.
 */
import type { EventSource, Prisma, PrismaClient, TimeRecordOrigin } from '../../generated/prisma/client';
import { computeReferenceDate } from './recalc';

type Db = PrismaClient | Prisma.TransactionClient;

export interface PunchEvent {
  companyId: string;
  source: EventSource;
  deviceId?: string | null;
  importId?: string | null;
  externalEventId?: string | null;
  externalEmployeeId?: string | null;
  registration?: string | null;
  employeeId?: string | null;
  eventTime: Date;
  raw: Prisma.InputJsonValue;
  nsr?: string | null;
}

export type IngestStatus = 'INSERTED' | 'DUPLICATE' | 'UNMATCHED';

export function dedupKeyFor(e: Pick<PunchEvent, 'deviceId' | 'externalEventId' | 'externalEmployeeId' | 'registration' | 'employeeId' | 'eventTime'>): string {
  if (e.deviceId && e.externalEventId) return `dev:${e.deviceId}:${e.externalEventId}`;
  const who = e.externalEmployeeId ?? e.registration ?? e.employeeId ?? 'desconhecido';
  return `emp:${who}:${e.eventTime.toISOString()}`;
}

const ORIGIN: Record<EventSource, TimeRecordOrigin> = { DEVICE: 'DEVICE', IMPORT: 'IMPORT', DEMO: 'DEMO' };

export async function ingestPunch(db: Db, e: PunchEvent, tz: string): Promise<{ status: IngestStatus; employeeId?: string; referenceDate?: string; eventId?: string }> {
  const dedupKey = dedupKeyFor(e);
  const existing = await db.deviceEvent.findUnique({ where: { companyId_dedupKey: { companyId: e.companyId, dedupKey } } });
  if (existing) return { status: 'DUPLICATE', employeeId: existing.employeeId ?? undefined, eventId: existing.id };

  let employeeId = e.employeeId ?? null;
  if (!employeeId && (e.externalEmployeeId || e.registration)) {
    const emp = await db.employee.findFirst({
      where: {
        companyId: e.companyId,
        OR: [...(e.externalEmployeeId ? [{ externalDeviceId: e.externalEmployeeId }] : []), ...(e.registration ? [{ registration: e.registration }] : [])],
      },
      select: { id: true },
    });
    employeeId = emp?.id ?? null;
  }

  const event = await db.deviceEvent.create({
    data: {
      companyId: e.companyId,
      deviceId: e.deviceId ?? null,
      importId: e.importId ?? null,
      source: e.source,
      externalEventId: e.externalEventId ?? null,
      externalEmployeeId: e.externalEmployeeId ?? e.registration ?? null,
      employeeId,
      eventTime: e.eventTime,
      dedupKey,
      rawPayload: e.raw,
      processingStatus: employeeId ? 'PROCESSED' : 'UNMATCHED',
      processingError: employeeId ? null : 'Colaborador não identificado pelo ID externo/matrícula.',
      processedAt: new Date(),
    },
  });
  if (!employeeId) return { status: 'UNMATCHED', eventId: event.id };

  const referenceDate = await computeReferenceDate(db, employeeId, e.eventTime, tz);
  await db.timeRecord.create({
    data: {
      companyId: e.companyId,
      employeeId,
      deviceEventId: event.id,
      recordedAt: e.eventTime,
      referenceDate: new Date(referenceDate),
      origin: ORIGIN[e.source],
      nsr: e.nsr ?? null,
    },
  });
  return { status: 'INSERTED', employeeId, referenceDate, eventId: event.id };
}
