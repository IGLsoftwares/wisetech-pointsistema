import ExcelJS from 'exceljs';

export interface ParsedFile {
  headers: string[];
  rows: Record<string, string>[];
  delimiter?: string;
}

export const MAX_ROWS = 20_000;

/** Detecta o separador mais frequente na primeira linha (; , tab |). */
export function detectDelimiter(line: string): string {
  const candidates = [';', ',', '\t', '|'];
  return candidates.map((d) => ({ d, n: line.split(d).length })).sort((a, b) => b.n - a.n)[0].d;
}

/** Parser CSV/TXT delimitado com suporte a aspas (RFC 4180). */
export function parseDelimited(text: string): ParsedFile {
  const clean = text.replace(/^﻿/, '');
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
  const delimiter = detectDelimiter(firstLine);
  const records: string[][] = [];
  let field = '';
  let row: string[] = [];
  let quoted = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (quoted) {
      if (c === '"' && clean[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"' && field === '') quoted = true;
    else if (c === delimiter) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && clean[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.some((x) => x.trim() !== '')) records.push(row);
      row = [];
      if (records.length > MAX_ROWS + 1) break;
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); if (row.some((x) => x.trim() !== '')) records.push(row); }
  if (!records.length) throw new Error('Arquivo vazio.');
  const headers = uniqueHeaders(records[0]);
  return { headers, delimiter, rows: records.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()]))) };
}

function uniqueHeaders(raw: string[]): string[] {
  const seen = new Map<string, number>();
  return raw.map((h, i) => {
    const base = h.trim() || `Coluna ${i + 1}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base} (${n + 1})` : base;
  });
}

export async function parseXlsx(buffer: Buffer): Promise<ParsedFile> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('Planilha sem abas.');
  const toText = (v: ExcelJS.CellValue): string => {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) {
      // Excel guarda data/hora "local" como UTC; preserva o valor exibido.
      const iso = v.toISOString();
      return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, 10) : `${iso.slice(0, 10)} ${iso.slice(11, 19)}`;
    }
    if (typeof v === 'object' && 'text' in v) return String(v.text);
    if (typeof v === 'object' && 'result' in v) return toText(v.result as ExcelJS.CellValue);
    if (typeof v === 'number' && v > 0 && v < 1) {
      const m = Math.round(v * 1440);
      return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    }
    return String(v);
  };
  const records: string[][] = [];
  ws.eachRow({ includeEmpty: false }, (row) => {
    if (records.length > MAX_ROWS + 1) return;
    const values = (row.values as ExcelJS.CellValue[]).slice(1).map(toText);
    if (values.some((x) => x.trim())) records.push(values);
  });
  if (!records.length) throw new Error('Planilha vazia.');
  const headers = uniqueHeaders(records[0]);
  return { headers, rows: records.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] ?? '').trim()]))) };
}

/** Converte data + hora do arquivo em data local (AAAA-MM-DD) e minutos. Retorna erro descritivo. */
export function parseDateTime(dateStr: string, timeStr: string | undefined, format: 'DMY' | 'YMD'): { date: string; minutes: number; seconds: number } | { error: string } {
  const s = `${dateStr} ${timeStr ?? ''}`.trim().replace('T', ' ');
  const re = format === 'DMY' ? /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/ : /^(\d{4})-(\d{1,2})-(\d{1,2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?/;
  const m = re.exec(s);
  if (!m) return { error: `Data/hora "${s}" fora do formato ${format === 'DMY' ? 'DD/MM/AAAA HH:MM' : 'AAAA-MM-DD HH:MM'}.` };
  const [y, mo, d] = format === 'DMY' ? [m[3], m[2], m[1]] : [m[1], m[2], m[3]];
  const date = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
  const dt = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(dt.getTime()) || dt.toISOString().slice(0, 10) !== date) return { error: `Data inexistente: ${dateStr}.` };
  const h = Number(m[4]);
  const mi = Number(m[5]);
  const sec = Number(m[6] ?? 0);
  if (h > 23 || mi > 59 || sec > 59) return { error: `Hora inválida: ${timeStr ?? s}.` };
  return { date, minutes: h * 60 + mi, seconds: sec };
}
