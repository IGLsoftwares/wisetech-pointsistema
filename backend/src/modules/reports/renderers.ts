import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { formatMinutes } from '../../common/time/tz';
import type { Column, ReportData } from './report-types';

/** Formata uma célula para exibição (PDF/CSV). Nenhum valor ausente é inventado: vazio vira "—". */
export function display(v: unknown, c: Column, tz: string): string {
  if (v === null || v === undefined || v === '') return '—';
  switch (c.format) {
    case 'minutes':
      return formatMinutes(Number(v));
    case 'signedMinutes':
      return (Number(v) > 0 ? '+' : '') + formatMinutes(Number(v));
    case 'date': {
      const [y, m, d] = String(v).slice(0, 10).split('-');
      return `${d}/${m}/${y}`;
    }
    case 'datetime':
      return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'medium', timeZone: tz }).format(new Date(String(v)));
    default:
      return String(v);
  }
}

const csvEscape = (s: string) => (/[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
/** Impede injeção de fórmulas ao abrir o arquivo em planilhas. */
const neutralize = (s: string) => (/^[=+\-@\t\r]/.test(s) && !/^[+-]?\d/.test(s) ? `'${s}` : s);

export function toCsv(r: ReportData): Buffer {
  const lines: string[] = [];
  lines.push(`WiseTech Point — ${r.title}`);
  lines.push(`Empresa;${csvEscape(r.meta.company)}`);
  lines.push(`Gerado em;${csvEscape(display(r.meta.generatedAt, { key: '', label: '', format: 'datetime' }, r.meta.timezone))};Por;${csvEscape(r.meta.generatedBy)}`);
  for (const f of r.meta.filters) lines.push(`${csvEscape(f.label)};${csvEscape(f.value)}`);
  lines.push('');
  const multi = r.sections.length > 1 || !!r.sections[0]?.title;
  lines.push([...(multi ? ['Seção'] : []), ...r.columns.map((c) => c.label)].map(csvEscape).join(';'));
  for (const s of r.sections) {
    for (const row of s.rows) lines.push([...(multi ? [s.title ?? ''] : []), ...r.columns.map((c) => display(row[c.key], c, r.meta.timezone))].map((x) => csvEscape(neutralize(x))).join(';'));
    if (s.totals) lines.push([...(multi ? [`${s.title ?? ''} — Totais`] : []), ...r.columns.map((c) => (s.totals![c.key] !== undefined ? display(s.totals![c.key], c, r.meta.timezone) : ''))].map(csvEscape).join(';'));
  }
  return Buffer.from('﻿' + lines.join('\r\n'), 'utf8'); // BOM: acentuação correta no Excel
}

export async function toXlsx(r: ReportData): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'WiseTech Point';
  wb.created = new Date(r.meta.generatedAt);
  const ws = wb.addWorksheet(r.title.slice(0, 31));
  const multi = r.sections.length > 1 || !!r.sections[0]?.title;
  const cols = [...(multi ? [{ key: '__section', label: 'Seção' } as Column] : []), ...r.columns];
  ws.addRow([`WiseTech Point — ${r.title}`]).font = { bold: true, size: 14, color: { argb: 'FF2563EB' } };
  ws.addRow([r.meta.company]);
  ws.addRow([`Gerado em ${display(r.meta.generatedAt, { key: '', label: '', format: 'datetime' }, r.meta.timezone)} por ${r.meta.generatedBy}`]);
  ws.addRow([r.meta.filters.map((f) => `${f.label}: ${f.value}`).join(' · ')]);
  ws.addRow([]);
  const header = ws.addRow(cols.map((c) => c.label));
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF151F30' } }));
  const cell = (v: unknown, c: Column) => {
    if (v === null || v === undefined || v === '') return null;
    if (c.format === 'minutes' || c.format === 'signedMinutes') return Number(v) / 1440; // duração do Excel
    if (c.format === 'number') return Number(v);
    if (c.format === 'date') return display(v, c, r.meta.timezone);
    if (c.format === 'datetime') return display(v, c, r.meta.timezone);
    return neutralize(String(v));
  };
  for (const s of r.sections) {
    for (const row of s.rows) ws.addRow(cols.map((c) => (c.key === '__section' ? s.title ?? '' : cell(row[c.key], c))));
    if (s.totals) {
      const t = ws.addRow(cols.map((c) => (c.key === '__section' ? `${s.title ?? ''} — Totais` : s.totals![c.key] !== undefined ? cell(s.totals![c.key], c) : null)));
      t.font = { bold: true };
    }
  }
  cols.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = Math.max(10, Math.min(40, c.label.length + 6, (c.width ?? 1) * 14));
    if (c.format === 'minutes' || c.format === 'signedMinutes') col.numFmt = '[h]:mm;-[h]:mm';
    if (c.align === 'right') col.alignment = { horizontal: 'right' };
  });
  ws.views = [{ state: 'frozen', ySplit: 6 }];
  if (r.meta.notes.length) {
    ws.addRow([]);
    for (const n of r.meta.notes) ws.addRow([n]).font = { italic: true, color: { argb: 'FF64748B' } };
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function toPdf(r: ReportData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', layout: r.columns.length > 7 ? 'landscape' : 'portrait', margins: { top: 40, bottom: 40, left: 36, right: 36 }, bufferPages: true, info: { Title: `WiseTech Point — ${r.title}`, Author: 'WiseTech Point', Creator: 'WiseTech Point' } });
    const chunks: Buffer[] = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const W = doc.page.width - 72;
    const totalW = r.columns.reduce((s, c) => s + (c.width ?? 1), 0);
    const widths = r.columns.map((c) => ((c.width ?? 1) / totalW) * W);
    const blue = '#2563EB';
    const ink = '#0F172A';
    const muted = '#64748B';

    const header = () => {
      doc.save().roundedRect(36, 30, 22, 22, 5).fill(blue).restore();
      doc.circle(54, 35, 2.6).fill('#22C55E');
      doc.fillColor(ink).font('Helvetica-Bold').fontSize(13).text('WiseTech ', 66, 32, { continued: true }).fillColor(blue).text('Point');
      doc.fillColor(muted).font('Helvetica').fontSize(8).text(r.meta.company, 66, 47);
      doc.fillColor(ink).font('Helvetica-Bold').fontSize(15).text(r.title, 36, 68);
      doc.fillColor(muted).font('Helvetica').fontSize(8).text(
        `Gerado em ${display(r.meta.generatedAt, { key: '', label: '', format: 'datetime' }, r.meta.timezone)} por ${r.meta.generatedBy} · ${r.meta.filters.map((f) => `${f.label}: ${f.value}`).join(' · ')}`,
        36,
        88,
        { width: W },
      );
      doc.moveTo(36, doc.y + 6).lineTo(36 + W, doc.y + 6).strokeColor('#E2E8F0').stroke();
      doc.y += 14;
    };
    const tableHeader = () => {
      const y = doc.y;
      doc.rect(36, y, W, 18).fill('#151F30');
      let x = 36;
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#F8FAFC');
      r.columns.forEach((c, i) => {
        doc.text(c.label, x + 4, y + 5, { width: widths[i] - 8, align: c.align ?? 'left', lineBreak: false, ellipsis: true });
        x += widths[i];
      });
      doc.y = y + 20;
    };
    const ensure = (h: number) => {
      if (doc.y + h > doc.page.height - 50) {
        doc.addPage();
        header();
        tableHeader();
      }
    };
    const row = (values: string[], bold = false, zebra = false) => {
      ensure(16);
      const y = doc.y;
      if (zebra) doc.rect(36, y - 1, W, 15).fill('#F1F5F9');
      let x = 36;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.5).fillColor(ink);
      values.forEach((v, i) => {
        doc.text(v, x + 4, y + 3, { width: widths[i] - 8, align: r.columns[i].align ?? 'left', lineBreak: false, ellipsis: true });
        x += widths[i];
      });
      doc.y = y + 15;
    };

    header();
    if (!r.sections.some((s) => s.rows.length)) {
      doc.font('Helvetica').fontSize(10).fillColor(muted).text('Nenhum registro encontrado para os filtros informados.', 36, doc.y + 10);
    }
    r.sections.forEach((s, si) => {
      if (si > 0 && s.signature) {
        doc.addPage();
        header();
      }
      if (s.title) {
        ensure(40);
        doc.font('Helvetica-Bold').fontSize(10).fillColor(ink).text(s.title, 36, doc.y + 4);
        if (s.subtitle) doc.font('Helvetica').fontSize(8).fillColor(muted).text(s.subtitle, 36);
        doc.y += 4;
      }
      tableHeader();
      s.rows.forEach((rw, i) => row(r.columns.map((c) => display(rw[c.key], c, r.meta.timezone)), false, i % 2 === 1));
      if (s.totals) row(r.columns.map((c, i) => (i === 0 ? 'Totais' : s.totals![c.key] !== undefined ? display(s.totals![c.key], c, r.meta.timezone) : '')), true);
      if (s.signature) {
        ensure(70);
        const y = doc.y + 40;
        doc.moveTo(36, y).lineTo(36 + W / 2 - 20, y).moveTo(36 + W / 2 + 20, y).lineTo(36 + W, y).strokeColor('#94A3B8').stroke();
        doc.font('Helvetica').fontSize(8).fillColor(muted).text('Assinatura do colaborador', 36, y + 4, { width: W / 2 - 20, align: 'center' });
        doc.text('Assinatura do responsável', 36 + W / 2 + 20, y + 4, { width: W / 2 - 20, align: 'center' });
        doc.y = y + 20;
      }
    });
    if (r.meta.notes.length) {
      ensure(30);
      doc.font('Helvetica-Oblique').fontSize(7.5).fillColor(muted).text(r.meta.notes.join('  '), 36, doc.y + 8, { width: W });
    }
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      doc.font('Helvetica').fontSize(7).fillColor(muted).text(`WiseTech Point · ${r.title} · Página ${i + 1} de ${range.count}`, 36, doc.page.height - 28, { width: W, align: 'right', lineBreak: false });
    }
    doc.end();
  });
}
