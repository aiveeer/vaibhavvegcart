import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { loadDevanagariFont, addDevanagariFont } from './pdf-font';
import type { Language } from './i18n';

export interface ExportColumn {
  key: string;
  label: string;
  width: number;
  align: 'left' | 'center' | 'right';
}

export interface ExportRow {
  [key: string]: string | number;
}

interface DocFrontOptions {
  title: string;
  subtitle?: string;
  meta?: string;
  lang: Language;
  kpis: [string, string | number][];
}

async function createPdfDoc(opts: DocFrontOptions) {
  const fontData = await loadDevanagariFont();
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  if (fontData) addDevanagariFont(doc, fontData);
  const font = fontData ? 'NotoDevnagari' : 'helvetica';
  doc.setFont(font);

  // Header
  doc.setFontSize(18);
  doc.setTextColor(16, 185, 129);
  doc.setFont(fontData ? 'NotoDevnagari' : 'helvetica', 'bold');
  doc.text('Vaibhav Fruit & Vegetable Supplier', 14, 14);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.6);
  doc.line(14, 17.5, 283, 17.5);

  // Title
  doc.setFontSize(12);
  doc.setTextColor(30, 41, 59);
  const label = opts.subtitle ? `${opts.title} — ${opts.subtitle}` : opts.title;
  doc.text(label, 14, 24);

  // Meta
  if (opts.meta) {
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(opts.meta, 14, 29.5);
  }

  // KPI Box
  const boxY = opts.meta ? 34 : 30;
  doc.setFillColor(240, 249, 244);
  doc.setDrawColor(186, 247, 208);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, boxY, 269, opts.kpis.length > 2 ? 15 : 9, 2, 2, 'FD');

  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  const kpiText = opts.kpis.map(([l, v]) => `${l}: ${typeof v === 'number' ? 'Rs. ' + v.toLocaleString('en-IN') : v}`).join('    |    ');
  doc.text(kpiText, 20, boxY + 5.5);

  const startY = boxY + (opts.kpis.length > 2 ? 20 : 13);
  return { doc, font, startY, useLangDevnagari: !!(fontData) };
}

/** Generates a clean PDF table and saves the file. */
export async function generatePdfReport(
  opts: DocFrontOptions & {
    columns: ExportColumn[];
    rows: ExportRow[];
    fileName: string;
  }
) {
  const { doc, font, startY } = await createPdfDoc(opts as DocFrontOptions);

  const headers = opts.columns.map(c => c.label);
  const body = opts.rows.map(row => opts.columns.map(c => String(row[c.key] ?? '')));

  const colWidthSumm = opts.columns.reduce((s, c) => s + c.width, 0);
  const maxTableWidth = 269;
  const ratio = Math.min(1, maxTableWidth / colWidthSumm);
  const columnStyles: Record<number, any> = {};
  opts.columns.forEach((c, i) => {
    columnStyles[i] = { cellWidth: c.width * ratio, halign: c.align, nowrap: false };
  });

  autoTable(doc, {
    head: [headers],
    body,
    foot: [['', '', '', 'GRAND TOTAL', 'Rs.' + (opts.kpis.find(([l]) => l.toLowerCase().includes('total'))?.[1] || 0).toLocaleString('en-IN'), '', '', '', '', '', '', '']],
    startY,
    styles: {
      font,
      fontSize: 7.5,
      cellPadding: 2.2,
      lineColor: [203, 208, 213],
      lineWidth: 0.15,
      minCellHeight: 5.5,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [16, 185, 129],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'center',
      minCellHeight: 6.5,
    },
    footStyles: {
      fillColor: [240, 249, 244],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.5,
    },
    alternateRowStyles: { fillColor: [248, 252, 248] },
    columnStyles,
    margin: { left: 14, right: 14, top: startY },
    didDrawPage: () => {
      const pageW = doc.internal.pageSize.width;
      doc.setFontSize(6.5);
      doc.setTextColor(148, 163, 184);
      doc.text(`Vaibhav Fruit & Vegetable Supplier  |  Page ${doc.getCurrentPageInfo().pageNumber}`, 14, doc.internal.pageSize.height - 6);
      doc.text(`Generated: ${new Date().toLocaleDateString('en-IN')}`, pageW - 14, doc.internal.pageSize.height - 6, { align: 'right' });
    },
  });

  doc.save(opts.fileName);
}

/** Generates a styled XLSX workbook with filters, bold headers and summary footer. */
export async function generateExcelReport(opts: {
  sheetName: string;
  titleRows: (string | number)[][];
  headerLabels: string[];
  dataRows: (string | number)[][];
  summaryFooter: [string, number | string][];
  columnWidths: number[];
  fileName: string;
}) {
  // Dynamically load xlsx library with proper TypeScript support
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const XLSX = (await import('xlsx-js-style' as any)).default || (await import('xlsx-js-style' as any));

  const { sheetName, titleRows, headerLabels, dataRows, summaryFooter, columnWidths, fileName } = opts;
  const totalCols = headerLabels.length;

  const ws: any = XLSX.utils.aoa_to_sheet([]);
  ws['!cols'] = columnWidths.map(w => ({ wch: w }));

  let currentRow = 0;

  // ---- Title rows ----
  const thin = { style: 'thin' };
  titleRows.forEach((tr, rIdx) => {
    tr.forEach((v, cIdx) => {
      const cellRef = XLSX.utils.encode_cell({ r: currentRow + rIdx, c: cIdx });
      if (!ws[cellRef]) ws[cellRef] = { v: v, t: typeof v === 'number' ? 'n' : 's' };
      ws[cellRef].s = {
        font: { bold: rIdx === 0, sz: rIdx === 0 ? 14 : 10, color: { rgb: rIdx === 0 ? 'FF10B981' : 'FF1F2937' } },
        alignment: { horizontal: 'left', vertical: 'center' },
        fill: rIdx === 0 ? { fgColor: { rgb: 'FFFFFFFF' } } : undefined,
      };
    });
    currentRow++;
  });

  // Blank row
  currentRow++;

  // ---- Header row ----
  const headerRowIdx = currentRow;
  headerLabels.forEach((label, c) => {
    const cellRef = XLSX.utils.encode_cell({ r: headerRowIdx, c });
    ws[cellRef] = { v: label, t: 's', s: {
      fill: { fgColor: { rgb: 'FF10B981' } },
      font: { bold: true, color: { rgb: 'FFFFFFFF' }, sz: 10 },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: { top: thin, bottom: thin, left: thin, right: thin },
    } };
  });
  ws['!rows'] = ws['!rows'] || [];
  ws['!rows'][headerRowIdx] = { hpt: 20 };
  currentRow++;

  // ---- Data rows (alternate shading + borders) ----
  dataRows.forEach((dr, rIdx) => {
    const isAlt = rIdx % 2 === 1;
    dr.forEach((v, c) => {
      const cellRef = XLSX.utils.encode_cell({ r: currentRow + rIdx, c });
      const isNum = typeof v === 'number';
      ws[cellRef] = {
        v: v === null || v === undefined ? '' : v,
        t: isNum ? 'n' : 's',
        z: isNum ? '#,##0.00' : undefined,
        s: {
          fill: { fgColor: { rgb: isAlt ? 'FFF8FCFF' : 'FFFFFFFF' } },
          font: { sz: 9, color: { rgb: 'FF1F2937' } },
          alignment: { horizontal: isNum ? 'right' : (c === totalCols - 1 ? 'center' : 'left'), vertical: 'center' },
          border: { top: thin, bottom: thin, left: thin, right: thin },
        },
      };
    });
  });
  currentRow += dataRows.length;

  // Blank row before footer
  currentRow += 2;

  // ---- Footer row: grand totals summary ----
  const footerRowIdx = currentRow;
  const totalKey = summaryFooter.find(([l]) => l.includes('TOTAL'))?.[0];
  const totalValue = summaryFooter.find(([l]) => l.includes('TOTAL'))?.[1] || 0;

  headerLabels.forEach((_, c) => {
    const cellRef = XLSX.utils.encode_cell({ r: footerRowIdx, c });
    let cellVal: string | number = '';
    if (c === totalCols - 3) cellVal = 'GRAND ' + (totalKey || 'TOTAL');
    else if (c === totalCols - 1) cellVal = Number(totalValue) || 0;
    const isNumVal = typeof cellVal === 'number' && cellVal !== 0 && cellVal !== null;
    ws[cellRef] = { v: cellVal, t: isNumVal ? 'n' : 's', z: isNumVal ? '#,##0.00' : undefined, s: {
      fill: { fgColor: { rgb: 'FFF0F9F4' } },
      font: { bold: true, color: { rgb: 'FF1F2937' }, sz: 10 },
      alignment: { horizontal: c === totalCols - 1 ? 'right' : 'left', vertical: 'center' },
      border: { top: thin, bottom: thin, left: thin, right: thin },
    } };
  });

  // ---- Header freeze + Auto Filter ----
  ws['!freeze'] = { xSplit: 0, ySplit: headerRowIdx + 1 };
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ r: headerRowIdx, c: 0, e: { r: footerRowIdx - 1, c: totalCols - 1 } }) };

  // ---- Workbook ----
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, fileName);
}
