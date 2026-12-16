/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * API SIMULADA — usada somente na build de demonstração (VITE_DEMO=true).
 * Os dados vêm de /demo/data.json, gravado a partir do sistema real com dados FICTÍCIOS.
 * Alterações feitas na demonstração ficam apenas na memória do navegador.
 */
import { ApiError } from '@/services/api';

type Q = Record<string, any>;
let F: any = null;
let loading: Promise<any> | null = null;
const KEY = 'wtp-demo-role';

async function data() {
  if (F) return F;
  loading ??= fetch(`${import.meta.env.BASE_URL}demo/data.json`).then((r) => r.json()).then((j) => (F = j));
  return loading;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const page = (rows: any[], q: Q) => {
  const p = Number(q.page ?? 1), s = Number(q.pageSize ?? 20);
  return { data: rows.slice((p - 1) * s, p * s), meta: { page: p, pageSize: s, total: rows.length, totalPages: Math.max(1, Math.ceil(rows.length / s)) } };
};
const has = (v: any) => v !== undefined && v !== null && v !== '';
const norm = (s: string) => (s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const store = {
  get: () => { try { return sessionStorage.getItem(KEY); } catch { return memRole; } },
  set: (v: string | null) => { memRole = v; try { if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); } catch { /* indisponível */ } },
};
let memRole: string | null = null;
const role = () => store.get() as 'ADMIN' | 'RH' | null;
const me = () => (role() === 'RH' ? F.meRh : F.meAdmin);
const err = (status: number, message: string, code?: string) => new ApiError(status, message, code);
const uid = () => crypto.randomUUID();
const nowIso = () => new Date().toISOString();
const deptOf = (employeeId: string) => F.employees.find((e: any) => e.id === employeeId)?.department?.id;
function audit(action: string, entity: string, after?: any, justification?: string) {
  F.audit.unshift({ id: uid(), companyId: me().company.id, userId: me().id, action, entity, entityId: null, before: null, after: after ?? null, justification: justification ?? null, ipAddress: 'demonstração', userAgent: navigator.userAgent, createdAt: nowIso(), user: { id: me().id, name: me().name, email: me().email } });
}
const toMin = (v?: string) => (v ? Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5)) : 0);

/** Verificação 5x2 (espelha a regra do servidor) para a criação de jornadas na demonstração. */
function laborCheck(body: any) {
  const labor = F.settings.labor;
  const len = body.days.length;
  const exp = (d: any) => {
    if (!d.isWorkday) return 0;
    if (d.expectedMinutes) return Number(d.expectedMinutes);
    const s = toMin(d.start), e = toMin(d.end);
    const span = e > s ? e - s : 1440 - s + e;
    return span - (d.breakStart && d.breakEnd ? (toMin(d.breakEnd) - toMin(d.breakStart) + 1440) % 1440 : 0);
  };
  let maxW = 0, minRest = 7;
  for (let st = 0; st < len; st++) {
    let w = 0, r = 0;
    for (let k = 0; k < 7; k++) { const m = exp(body.days[(st + k) % len]); if (m > 0) w += m; else r++; }
    maxW = Math.max(maxW, w); minRest = Math.min(minRest, r);
  }
  const v: string[] = [];
  if (maxW > labor.maxWeeklyMinutes) v.push(`Carga semanal de ${Math.floor(maxW / 60)}h excede o máximo configurado de ${labor.maxWeeklyMinutes / 60}h.`);
  if (minRest < labor.minWeeklyRestDays) v.push(`Há semanas com apenas ${minRest} dia(s) de descanso; o mínimo configurado é ${labor.minWeeklyRestDays} (escala 5x2).`);
  return { weeklyMinutes: maxW, minRestDaysIn7: minRest, violations: v, days: body.days.map((d: any) => ({ ...d, expectedMinutes: exp(d) })) };
}

function parseFile(text: string) {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).filter((l) => l.trim());
  const delim = [';', ',', '\t', '|'].sort((a, b) => lines[0].split(b).length - lines[0].split(a).length)[0];
  const headers = lines[0].split(delim).map((h) => h.trim());
  return { headers, rows: lines.slice(1).map((l) => Object.fromEntries(l.split(delim).map((c, i) => [headers[i], c.trim()]))) };
}

export async function demoRequest(method: string, path: string, query: Q = {}, body?: any): Promise<any> {
  // Sem sessão: responde de imediato (a tela de login abre sem esperar os dados).
  if (path === '/auth/refresh' && !role()) { void data(); throw err(401, 'Sessão não encontrada.', 'NO_SESSION'); }
  await data();
  await sleep(120 + Math.random() * 180);
  const seg = path.split('/').filter(Boolean);
  const m = method.toUpperCase();
  const q = query;

  // ---------------- Autenticação ----------------
  if (path === '/auth/login') {
    const r = /rh/i.test(body?.email ?? '') ? 'RH' : 'ADMIN';
    if (!body?.password) throw err(401, 'E-mail ou senha inválidos.', 'INVALID_CREDENTIALS');
    store.set(r);
    audit('LOGIN', 'session');
    return { accessToken: 'demo', expiresIn: 900, user: me() };
  }
  if (path === '/auth/refresh') {
    if (!role()) throw err(401, 'Sessão não encontrada.', 'NO_SESSION');
    return { accessToken: 'demo', expiresIn: 900, user: me() };
  }
  if (path === '/auth/logout') { store.set(null); return { success: true }; }
  if (!role()) throw err(401, 'Sessão encerrada.', 'SESSION_INVALID');
  if (path === '/auth/me') return me();
  if (path === '/auth/forgot-password') return { message: 'Se o e-mail estiver cadastrado, você receberá as instruções de redefinição em instantes.' };
  if (path === '/auth/change-password') return me();
  if (path.startsWith('/auth/sessions')) return m === 'GET' ? F.sessions.map((s: any, i: number) => ({ ...s, current: i === 0 })) : { revoked: 0, current: false };
  if (path === '/health') return { ...F.health, time: nowIso() };

  // ---------------- Notificações ----------------
  if (seg[0] === 'notifications') {
    if (m === 'GET') return { ...F.notifications, unread: F.notifications.items.filter((n: any) => !n.readAt).length };
    F.notifications.items.forEach((n: any) => { if (seg[2] === 'read' ? n.id === seg[1] : true) n.readAt ??= nowIso(); });
    return { updated: 1 };
  }

  // ---------------- Dashboard ----------------
  if (path === '/dashboard') {
    const k = `${q.from}|${q.to}|${q.departmentId ?? ''}`;
    return F.dashboard[k] ?? F.dashboard[`2026-12-01|2026-12-15|${q.departmentId ?? ''}`] ?? F.dashboard['2026-12-01|2026-12-15|'];
  }

  // ---------------- Cadastros ----------------
  if (seg[0] === 'departments' || seg[0] === 'positions') {
    const list = F[seg[0]];
    if (m === 'GET') return list;
    if (m === 'POST') { const it = { id: uid(), name: body.name, description: body.description ?? null, active: true, isSystem: false, employees: 0 }; list.push(it); audit('CREATE', seg[0] === 'departments' ? 'department' : 'position', it); return it; }
    const it = list.find((x: any) => x.id === seg[1]); Object.assign(it, body); return it;
  }

  // ---------------- Colaboradores ----------------
  if (seg[0] === 'employees') {
    if (m === 'GET' && seg.length === 1) {
      const s = norm(q.search ?? '');
      let rows = F.employees.filter((e: any) =>
        (!has(q.status) || e.status === q.status) && (!has(q.departmentId) || e.department.id === q.departmentId) && (!has(q.positionId) || e.position.id === q.positionId) &&
        (!s || norm(e.fullName).includes(s) || norm(e.registration).includes(s) || (e.email ?? '').includes(s) || e.cpf.includes(s.replace(/\D/g, '') || '§')));
      rows = rows.sort((a: any, b: any) => (a.status === b.status ? a.fullName.localeCompare(b.fullName) : a.status.localeCompare(b.status)));
      return page(rows, q);
    }
    const id = seg[1];
    const emp = F.employees.find((e: any) => e.id === id);
    if (m === 'GET' && seg.length === 2) return F.employee[id] ?? emp;
    if (seg[2] === 'summary') return F.summary[`${id}|${String(q.from).slice(0, 7)}`] ?? F.summary[`${id}|2026-12`];
    if (seg[2] === 'history') return F.history[id] ?? [];
    if (m === 'POST' && seg.length === 1) {
      if (F.employees.some((e: any) => e.cpf === body.cpf)) throw err(409, 'Já existe colaborador com este CPF.', 'DUPLICATE');
      const pos = F.positions.find((p: any) => p.id === body.positionId), dep = F.departments.find((d: any) => d.id === body.departmentId);
      const sch = F.schedules.find((s: any) => s.id === body.scheduleId);
      const e = { id: uid(), ...body, position: { id: pos.id, name: pos.name }, department: { id: dep.id, name: dep.name }, status: 'ACTIVE', terminationDate: null, isDemo: true, currentSchedule: sch ? { id: sch.id, name: sch.name, type: sch.type, effectiveFrom: body.admissionDate } : null, scheduleHistory: sch ? [{ id: uid(), schedule: { id: sch.id, name: sch.name }, effectiveFrom: body.admissionDate, effectiveTo: null, reason: 'Vínculo no cadastro' }] : [] };
      F.employees.push(e); F.employee[e.id] = e; F.history[e.id] = []; audit('CREATE', 'employee', { fullName: e.fullName });
      return e;
    }
    const target = F.employee[id] ?? emp;
    if (m === 'PATCH') { Object.assign(target, body); Object.assign(emp, body); audit('UPDATE', 'employee', body, body.justification); return target; }
    if (seg[2] === 'deactivate') { target.status = emp.status = 'INACTIVE'; target.terminationDate = body.terminationDate ?? '2026-12-15'; audit('DEACTIVATE', 'employee', null, body.reason); return target; }
    if (seg[2] === 'reactivate') { target.status = emp.status = 'ACTIVE'; target.terminationDate = null; audit('REACTIVATE', 'employee', null, body.reason); return target; }
    if (seg[2] === 'schedule') {
      const sch = F.schedules.find((s: any) => s.id === body.scheduleId);
      target.scheduleHistory.unshift({ id: uid(), schedule: { id: sch.id, name: sch.name }, effectiveFrom: body.effectiveFrom, effectiveTo: null, reason: body.reason ?? null });
      target.currentSchedule = { id: sch.id, name: sch.name, type: sch.type, effectiveFrom: body.effectiveFrom };
      audit('SCHEDULE_CHANGE', 'employee', { schedule: sch.name }, body.reason);
      return target;
    }
  }

  // ---------------- Jornadas ----------------
  if (seg[0] === 'schedules') {
    if (m === 'GET') return seg[1] ? F.schedule[seg[1]] : F.schedules;
    if (m === 'PATCH') { const s = F.schedules.find((x: any) => x.id === seg[1]); Object.assign(s, body); return s; }
    const check = laborCheck(body);
    if (check.violations.length && F.settings.labor.enforcement === 'BLOCK') throw new ApiError(400, `Jornada fora dos parâmetros legais configurados: ${check.violations.join(' ')}`, 'LABOR_RULES', check.violations);
    const version = { id: uid(), version: 1, effectiveFrom: body.effectiveFrom, effectiveTo: null, weeklyMinutes: check.weeklyMinutes, ...body, days: check.days, changeReason: body.changeReason ?? 'Versão inicial' };
    if (seg[2] === 'versions') {
      const s = F.schedules.find((x: any) => x.id === seg[1]);
      version.version = (s.versionsCount ?? 1) + 1; s.current = version; s.versionsCount = version.version; s.labor = check;
      F.schedule[s.id] = { ...F.schedule[s.id], versions: [version, ...(F.schedule[s.id]?.versions ?? [])] };
      audit('SCHEDULE_CHANGE', 'schedule', { name: s.name }, body.changeReason);
      return F.schedule[s.id];
    }
    const s = { id: uid(), name: body.name, description: body.description ?? null, type: body.type, active: true, employees: 0, versionsCount: 1, current: version, labor: check };
    F.schedules.push(s); F.schedule[s.id] = { ...s, versions: [version] }; audit('CREATE', 'schedule', { name: s.name });
    return F.schedule[s.id];
  }

  // ---------------- Controle de ponto ----------------
  if (seg[0] === 'attendance') {
    if (seg[1] === 'days' && seg.length === 2) {
      const rows = F.days.filter((d: any) => d.date >= q.from && d.date <= q.to && (!has(q.employeeId) || d.employeeId === q.employeeId) && (!has(q.departmentId) || deptOf(d.employeeId) === q.departmentId) && (!has(q.status) || d.status === q.status) && (!has(q.origin) || d.columns.origins.includes(q.origin)));
      return page(rows, q);
    }
    if (seg[1] === 'month') {
      const r = F.month[`${q.employeeId}|${q.month}`];
      if (r) return r;
      const e = F.employees.find((x: any) => x.id === q.employeeId);
      return { employee: { fullName: e?.fullName, registration: e?.registration, department: e?.department?.name, position: e?.position?.name }, days: [], totals: { expectedMinutes: 0, workedMinutes: 0, lateMinutes: 0, earlyLeaveMinutes: 0, overtimeMinutes: 0, nightMinutes: 0, balanceMinutes: 0 }, today: '2026-12-15' };
    }
    if (seg[1] === 'days' && seg.length === 4) {
      const k = `${seg[2]}|${seg[3]}`;
      if (F.dayDetail[k]) return F.dayDetail[k];
      const d = F.days.find((x: any) => x.employeeId === seg[2] && x.date === seg[3]);
      const e = F.employees.find((x: any) => x.id === seg[2]);
      return { employee: { id: e.id, fullName: e.fullName, registration: e.registration }, date: seg[3], timezone: 'America/Manaus', planned: null, result: d ? { ...d, notes: ['Demonstração: detalhes completos disponíveis para os dias a partir de 25/11.'] } : null, records: [], adjustments: [] };
    }
    if (seg[1] === 'adjustments') {
      if (seg[3] === 'revoke') { for (const det of Object.values(F.dayDetail) as any[]) det.adjustments.forEach((a: any) => { if (a.id === seg[2]) a.revokedAt = nowIso(); }); return { success: true }; }
      const det = F.dayDetail[`${body.employeeId}|${body.date}`];
      const adj = { id: uid(), type: body.type, punchTime: body.type === 'ADD_PUNCH' ? `${body.date}T${body.time}:00-04:00` : null, minutes: body.minutes ?? null, reason: body.reason, status: 'APPROVED', revokedAt: null, createdAt: nowIso(), createdBy: me().name, timeRecordId: body.timeRecordId ?? null };
      if (det) {
        det.adjustments.push(adj);
        if (body.type === 'ADD_PUNCH') det.records.push({ id: uid(), recordedAt: adj.punchTime, origin: 'MANUAL', nsr: null, disregarded: false, device: null, rawPayload: null, receivedAt: nowIso() });
        if (body.type === 'DISREGARD_PUNCH') det.records.forEach((r: any) => { if (r.id === body.timeRecordId) r.disregarded = true; });
        if (body.type === 'ALLOWANCE' && det.result) { det.result.allowanceMinutes += body.minutes; det.result.balanceMinutes = Math.min(0, det.result.balanceMinutes + body.minutes) || det.result.balanceMinutes; }
      }
      audit('ATTENDANCE_ADJUSTMENT', 'attendance', adj, body.reason);
      return adj;
    }
    if (seg[1] === 'recalculate') return { employees: F.employees.length, days: F.days.length };
  }

  // ---------------- Ocorrências ----------------
  if (seg[0] === 'occurrences') {
    if (m === 'GET' && seg.length === 1) {
      const rows = F.occurrences.filter((o: any) => (!has(q.status) || o.status === q.status) && (!has(q.type) || o.type === q.type) && (!has(q.origin) || o.origin === q.origin) && (!has(q.employeeId) || o.employeeId === q.employeeId) && (!has(q.departmentId) || deptOf(o.employeeId) === q.departmentId) && (!has(q.from) || o.startDate >= q.from) && (!has(q.to) || o.startDate <= q.to));
      const counts: any = {};
      F.occurrences.forEach((o: any) => (counts[o.status] = (counts[o.status] ?? 0) + 1));
      return { ...page(rows, q), counts };
    }
    const o = F.occurrence[seg[1]] ?? F.occurrences.find((x: any) => x.id === seg[1]);
    const sync = () => { const l = F.occurrences.find((x: any) => x.id === o.id); if (l) Object.assign(l, { status: o.status, type: o.type, justifications: o.justifications }); };
    if (m === 'GET') return o;
    if (seg.length === 1) {
      const e = F.employees.find((x: any) => x.id === body.employeeId);
      const n = { id: uid(), employeeId: e.id, type: body.type, origin: 'MANUAL', startDate: body.startDate, endDate: body.endDate, minutes: body.minutes ?? null, description: body.description, status: 'PENDING', reviewNotes: null, reviewedAt: null, createdAt: nowIso(), createdBy: me().name, employee: { id: e.id, fullName: e.fullName, registration: e.registration, department: { name: e.department.name } }, justifications: [] };
      F.occurrences.unshift(n); F.occurrence[n.id] = n; audit('CREATE', 'occurrence', { type: n.type });
      return n;
    }
    if (seg[2] === 'justifications') {
      const text = body instanceof FormData ? String(body.get('text')) : body.text;
      const file = body instanceof FormData ? (body.get('file') as File | null) : null;
      o.justifications.push({ id: uid(), text, attachmentName: file?.name ?? null, attachmentMime: file?.type ?? null, attachmentSize: file?.size ?? null, createdAt: nowIso(), createdBy: me().name });
      if (o.status === 'PENDING') o.status = 'IN_REVIEW';
      sync(); audit('JUSTIFICATION', 'occurrence', { text });
      return { id: uid() };
    }
    if (seg[2] === 'review') {
      if (body.decision === 'APPROVED' && o.type === 'ABSENCE' && !body.finalType) throw err(400, 'Classifique a falta (justificada, injustificada, atestado ou folga) antes de aprovar.', 'CLASSIFICATION_REQUIRED');
      Object.assign(o, { status: body.decision, type: body.finalType ?? o.type, reviewNotes: body.notes, reviewedAt: nowIso(), reviewedBy: me().name });
      sync(); audit(body.decision === 'APPROVED' ? 'APPROVE' : 'REJECT', 'occurrence', { type: o.type }, body.notes);
      return o;
    }
  }

  // ---------------- Horas extras e banco de horas ----------------
  if (seg[0] === 'overtime') {
    if (m === 'GET') {
      const rows = F.overtime.filter((o: any) => (!has(q.status) || o.status === q.status) && (!has(q.employeeId) || o.employee.id === q.employeeId));
      const totals: any = {};
      rows.forEach((o: any) => { totals[o.status] ??= { count: 0, minutes: 0 }; totals[o.status].count++; totals[o.status].minutes += o.minutes; });
      return { ...page(rows, q), totals };
    }
    const o = F.overtime.find((x: any) => x.id === seg[1]);
    if (body.destination === 'TIME_BANK') throw err(400, 'A jornada vigente nesta data não tem banco de horas habilitado. Habilite-o na jornada apenas se houver acordo ou instrumento coletivo que o permita.', 'TIME_BANK_NOT_ENABLED');
    Object.assign(o, { status: body.decision, destination: body.decision === 'APPROVED' ? body.destination : 'UNDEFINED', ratePercent: body.ratePercent ?? null, notes: body.notes });
    audit(body.decision === 'APPROVED' ? 'APPROVE' : 'REJECT', 'overtime', null, body.notes);
    return o;
  }
  if (seg[0] === 'time-bank') {
    if (seg[1] === 'balances') return F.balances[q.departmentId ?? ''] ?? F.balances[''];
    if (seg[2] === 'statement') return F.statement[seg[1]];
    if (seg[1] === 'transactions' && seg.length === 2) {
      const sign = ['DEBIT', 'COMPENSATION', 'ADJUSTMENT_DEBIT'].includes(body.kind) ? -1 : 1;
      const type = body.kind.startsWith('ADJUSTMENT') ? 'ADJUSTMENT' : body.kind;
      const st = F.statement[body.employeeId];
      const minutes = sign * body.minutes;
      st.closingBalanceMinutes += minutes;
      st.transactions.push({ id: uid(), date: body.date, minutes, type, origin: 'MANUAL', description: body.description, balanceAfter: st.closingBalanceMinutes, responsible: me().name, reversed: false, reversesId: null });
      const b = F.balances[''].employees.find((x: any) => x.id === body.employeeId);
      if (b) { b.balanceMinutes += minutes; if (minutes > 0) b.creditMinutes += minutes; else b.debitMinutes += minutes; F.balances[''].totals.balanceMinutes += minutes; }
      audit('CREATE', 'time_bank', { minutes }, body.description);
      return { id: uid() };
    }
    if (seg[3] === 'reverse') {
      for (const st of Object.values(F.statement) as any[]) {
        const t = st.transactions.find((x: any) => x.id === seg[2]);
        if (!t) continue;
        if (t.reversed) throw err(400, 'Movimentação já estornada.');
        t.reversed = true; st.closingBalanceMinutes -= t.minutes;
        st.transactions.push({ id: uid(), date: '2026-12-15', minutes: -t.minutes, type: 'REVERSAL', origin: 'MANUAL', description: `Estorno: ${body.reason}`, balanceAfter: st.closingBalanceMinutes, responsible: me().name, reversed: false, reversesId: t.id });
      }
      return { id: uid() };
    }
  }

  // ---------------- Relatórios ----------------
  if (seg[0] === 'reports') {
    if (seg.length === 1) return F.reportCatalog;
    const r = F.reports[`${seg[1]}|${q.from}|${q.to}`] ?? F.reports[`${seg[1]}|2026-12-01|2026-12-15`];
    return { ...r, meta: { ...r.meta, generatedAt: nowIso(), generatedBy: me().name } };
  }

  // ---------------- Importações ----------------
  if (seg[0] === 'imports') {
    if (m === 'GET' && seg.length === 1) return page(F.imports, q);
    if (m === 'GET' && seg.length === 2) return F.import[seg[1]];
    if (seg[2] === 'items') return page((F.importItems[seg[1]] ?? []).filter((i: any) => !has(q.status) || i.status === q.status), q);
    if (seg[1] === 'upload') {
      const file = (body as FormData).get('file') as File;
      if (!/\.(csv|txt)$/i.test(file.name)) throw err(400, 'Na demonstração online, envie um arquivo CSV ou TXT (o sistema completo também aceita XLSX).');
      const parsed = parseFile(await file.text());
      const id = uid();
      const rows = parsed.rows.map((r, i) => ({ id: uid(), rowNumber: i + 2, rawData: r, status: 'PENDING', errors: [], eventTime: null, employee: null }));
      const find = (re: RegExp) => parsed.headers.find((h) => re.test(norm(h)));
      const job = { id, fileName: file.name, fileType: 'CSV', status: 'UPLOADED', totalRows: rows.length, importedRows: 0, ignoredRows: 0, errorRows: 0, createdAt: nowIso(), confirmedAt: null, responsible: me().name, headers: parsed.headers, sample: parsed.rows.slice(0, 10), counts: { PENDING: rows.length },
        suggestion: { employeeColumn: find(/matric|id|cpf/) ?? null, employeeKey: find(/matric/) ? 'REGISTRATION' : find(/cpf/) ? 'CPF' : 'EXTERNAL_ID', dateColumn: find(/data|date/) ?? null, timeColumn: find(/hora|time/) ?? null, dateFormat: 'DMY' } };
      F.imports.unshift(job); F.import[id] = job; F.importItems[id] = rows;
      return job;
    }
    const job = F.import[seg[1]];
    const items = F.importItems[seg[1]];
    if (seg[2] === 'validate') {
      const seen = new Set();
      for (const it of items) {
        const key = (it.rawData[body.employeeColumn] ?? '').trim();
        const emp = F.employees.find((e: any) => (body.employeeKey === 'REGISTRATION' ? e.registration : body.employeeKey === 'CPF' ? e.cpf : e.externalDeviceId) === key.replace(body.employeeKey === 'CPF' ? /\D/g : /$^/, ''));
        const ds = `${it.rawData[body.dateColumn] ?? ''} ${body.timeColumn ? it.rawData[body.timeColumn] ?? '' : ''}`.trim();
        const mt = /^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/.exec(ds);
        const errors: string[] = [];
        if (!emp) errors.push(`Colaborador não encontrado ("${key}").`);
        const valid = mt && !Number.isNaN(Date.parse(`${mt[3]}-${mt[2]}-${mt[1]}T00:00:00Z`)) && new Date(`${mt[3]}-${mt[2]}-${mt[1]}T00:00:00Z`).getUTCDate() === Number(mt[1]) && Number(mt[4]) < 24;
        if (!valid) errors.push(`Data/hora "${ds}" inválida.`);
        it.employee = emp ? { fullName: emp.fullName, registration: emp.registration } : null;
        it.errors = errors;
        it.status = errors.length ? 'ERROR' : seen.has(`${key}${ds}`) ? 'DUPLICATE' : 'VALID';
        if (it.status === 'DUPLICATE') it.errors = ['Duplicada dentro do próprio arquivo.'];
        seen.add(`${key}${ds}`);
      }
      job.status = 'VALIDATED';
      job.counts = items.reduce((c: any, i: any) => ((c[i.status] = (c[i.status] ?? 0) + 1), c), {});
      job.errorRows = job.counts.ERROR ?? 0; job.ignoredRows = job.counts.DUPLICATE ?? 0;
      return job;
    }
    if (seg[2] === 'confirm') {
      items.forEach((i: any) => { if (i.status === 'VALID') i.status = 'IMPORTED'; });
      job.status = 'CONFIRMED'; job.confirmedAt = nowIso(); job.importedRows = items.filter((i: any) => i.status === 'IMPORTED').length;
      job.counts = items.reduce((c: any, i: any) => ((c[i.status] = (c[i.status] ?? 0) + 1), c), {});
      audit('IMPORT', 'import', { file: job.fileName, imported: job.importedRows });
      return job;
    }
    if (seg[2] === 'cancel') { job.status = 'CANCELLED'; return { success: true }; }
  }

  // ---------------- Equipamentos ----------------
  if (seg[0] === 'devices') {
    if (m === 'GET' && seg.length === 1) return F.devices;
    const d = F.device[seg[1]] ?? F.devices.find((x: any) => x.id === seg[1]);
    if (m === 'GET' && seg.length === 2) return d;
    if (seg[2] === 'events') return page(F.deviceEvents[seg[1]] ?? [], q);
    if (seg[2] === 'sync-logs') return F.deviceLogs[seg[1]] ?? [];
    if (m === 'POST' && seg.length === 1) {
      const labels: any = { ISAPI: 'Hikvision ISAPI (consulta direta)', PUSH_SDK: 'Push HTTP (o equipamento envia os eventos)', HIKCENTRAL_OPENAPI: 'HikCentral Professional OpenAPI', MANUAL_IMPORT: 'Importação manual de arquivos', DEMO: 'Demonstração (eventos simulados)' };
      const n = { id: uid(), ...body, manufacturer: body.manufacturer ?? 'Hikvision', model: body.model ?? null, serialNumber: null, connectorLabel: labels[body.connector], status: body.connector === 'MANUAL_IMPORT' ? 'NOT_CONFIGURED' : 'UNKNOWN', lastCommunicationAt: null, lastSyncAt: null, lastError: null, active: true, isDemo: body.connector === 'DEMO', hasPassword: !!body.password, password: undefined, pushUrl: body.connector === 'PUSH_SDK' ? `${location.origin}/api/v1/device-push/${uid()}/••••••••` : null, events: 0, unmatched: 0, errors: 0 };
      F.devices.push(n); F.device[n.id] = n; F.deviceEvents[n.id] = []; F.deviceLogs[n.id] = []; audit('CREATE', 'device', { name: n.name });
      return n;
    }
    if (m === 'PATCH') { Object.assign(d, { ...body, password: undefined, hasPassword: d.hasPassword || !!body.password }); return d; }
    if (seg[2] === 'test') {
      if (d.connector === 'DEMO') return { ok: true, message: 'Adaptador de DEMONSTRAÇÃO: nenhuma conexão real é feita.' };
      if (d.connector === 'ISAPI') { d.status = 'OFFLINE'; return { ok: false, message: `Sem comunicação com o equipamento em ${d.host}: na demonstração online não há rede local do escritório.` }; }
      return { ok: false, message: d.connector === 'PUSH_SDK' ? 'Modo push: configure no equipamento o endereço de recebimento exibido nesta tela.' : 'Este equipamento não tem conexão direta. Envie os registros em Importações.' };
    }
    if (seg[2] === 'sync') {
      if (d.connector !== 'DEMO') throw err(400, d.connector === 'ISAPI' ? 'Sem comunicação com o equipamento (demonstração online).' : 'Sincronização indisponível para este tipo de integração.', 'SYNC_FAILED');
      const message = '3 recebido(s): 3 novo(s), 0 duplicado(s), 0 sem colaborador identificado.';
      d.status = 'ONLINE'; d.lastSyncAt = d.lastCommunicationAt = nowIso();
      (F.deviceLogs[d.id] ??= []).unshift({ id: uid(), startedAt: nowIso(), finishedAt: nowIso(), status: 'SUCCESS', received: 3, inserted: 3, duplicates: 0, failed: 0, message });
      return { status: 'SUCCESS', message };
    }
    if (seg[2] === 'reprocess') return { pending: d.unmatched ?? 0, processed: 0, remaining: d.unmatched ?? 0 };
    if (seg[2] === 'push-token') return d;
  }

  // ---------------- Usuários e auditoria ----------------
  if (seg[0] === 'users') {
    if (seg[1] === 'roles') return F.roles;
    if (m === 'GET' && seg.length === 1) {
      const s = norm(q.search ?? '');
      return page(F.users.filter((u: any) => (!s || norm(u.name).includes(s) || u.email.includes(s)) && (!has(q.status) || u.status === q.status) && (!has(q.roleCode) || u.role.code === q.roleCode)), q);
    }
    if (seg[2] === 'sessions') return m === 'GET' ? F.userSessions[seg[1]] ?? [] : { revoked: 1 };
    if (seg[2] === 'login-history') return F.loginHistory[seg[1]] ?? [];
    if (m === 'POST' && seg.length === 1) {
      const r = F.roles.find((x: any) => x.code === body.roleCode);
      const u = { id: uid(), name: body.name, email: body.email.toLowerCase(), status: 'ACTIVE', mustChangePassword: true, lastLoginAt: null, lockedUntil: null, locked: false, createdAt: nowIso(), updatedAt: nowIso(), deactivatedAt: null, role: { id: r.id, code: r.code, name: r.name } };
      F.users.push(u); audit('CREATE', 'user', { email: u.email });
      return u;
    }
    const u = F.users.find((x: any) => x.id === seg[1]);
    if (m === 'PATCH') { if (body.roleCode) { const r = F.roles.find((x: any) => x.code === body.roleCode); u.role = { id: r.id, code: r.code, name: r.name }; } Object.assign(u, { name: body.name ?? u.name, status: body.status ?? u.status }); return u; }
    return { success: true };
  }
  if (seg[0] === 'audit-logs') {
    if (seg[1] === 'facets') return F.auditFacets;
    return page(F.audit.filter((a: any) => (!has(q.action) || a.action === q.action) && (!has(q.entity) || a.entity === q.entity) && (!has(q.from) || a.createdAt >= q.from) && (!has(q.to) || a.createdAt <= q.to)), q);
  }

  // ---------------- Configurações ----------------
  if (seg[0] === 'settings') {
    if (m === 'GET') return F.settings;
    if (seg[1] === 'company') { Object.assign(F.settings.company, body); audit('SETTINGS_CHANGE', 'company', body, body.justification); return F.settings.company; }
    if (seg[1] === 'labor-rules') { Object.assign(F.settings.labor, body); audit('SETTINGS_CHANGE', 'labor_rules', body, body.justification); return F.settings.labor; }
    return { success: true };
  }

  throw err(501, 'Função indisponível na demonstração online.');
}

/** Downloads na demonstração: arquivos gerados pelo sistema real para o período de dezembro/2026. */
export async function demoDownload(path: string, query: Q = {}) {
  if (window.self !== window.top) throw err(400, 'Nesta visualização online os downloads ficam bloqueados pelo navegador. No sistema instalado, o arquivo é baixado normalmente.');
  await data();
  const seg = path.split('/').filter(Boolean);
  let url: string;
  let name: string;
  if (seg[0] === 'reports') {
    url = `${import.meta.env.BASE_URL}demo/exports/${seg[1]}.${query.format}`;
    name = `wisetech-point_${seg[1]}_2026-12-01_2026-12-15.${query.format}`;
  } else throw err(404, 'Na demonstração, os anexos enviados não são armazenados.');
  const blob = await (await fetch(url)).blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}
