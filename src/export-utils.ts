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
  doc.text('Vaibhav Fruit & Vegetable Supplier, Manwat', 14, 14);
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
    doc.setFontSize(8);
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
  const kpiText = opts.kpis.map(([l, v]) => `${l}: ${typeof v === 'number' ? '₹' + v.toLocaleString('en-IN') : v}`).join('    |    ');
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

  const grandTotal = opts.kpis.find(([l]) => l.toLowerCase().includes('total') || l.toLowerCase().includes('एकूण'))?.[1] || 0;

  autoTable(doc, {
    head: [headers],
    body,
    foot: [['', '', '', 'GRAND TOTAL / एकूण:', '₹' + (typeof grandTotal === 'number' ? grandTotal.toLocaleString('en-IN') : grandTotal), '', '', '', '', '', '', '']],
    startY,
    styles: {
      font,
      fontSize: 8,
      cellPadding: 2.5,
      lineColor: [203, 208, 213],
      lineWidth: 0.15,
      minCellHeight: 6,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [16, 185, 129],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'center',
      minCellHeight: 7,
    },
    footStyles: {
      fillColor: [240, 249, 244],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: { fillColor: [248, 252, 248] },
    columnStyles,
    margin: { left: 14, right: 14, top: startY },
    didDrawPage: () => {
      const pageW = doc.internal.pageSize.width;
      doc.setFontSize(7);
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
        font: { bold: rIdx === 0, sz: rIdx === 0 ? 14 : 10, color: { rgb: rIdx === 0 ? 'FF059669' : 'FF1F2937' } },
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
      fill: { fgColor: { rgb: 'FF059669' } },
      font: { bold: true, color: { rgb: 'FFFFFFFF' }, sz: 10 },
      alignment: { horizontal: 'center', vertical: 'center' },
      border: { top: thin, bottom: thin, left: thin, right: thin },
    } };
  });
  ws['!rows'] = ws['!rows'] || [];
  ws['!rows'][headerRowIdx] = { hpt: 24 };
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
          fill: { fgColor: { rgb: isAlt ? 'FFF0FDF4' : 'FFFFFFFF' } },
          font: { sz: 9.5, color: { rgb: 'FF1F2937' } },
          alignment: { horizontal: isNum ? 'right' : (c === 0 ? 'center' : 'left'), vertical: 'center' },
          border: { top: thin, bottom: thin, left: thin, right: thin },
        },
      };
    });
  });
  currentRow += dataRows.length;

  // Blank row before footer
  currentRow += 1;

  // ---- Footer summary rows ----
  summaryFooter.forEach(([lbl, val]) => {
    const fIdx = currentRow;
    const isNumVal = typeof val === 'number';
    
    // Label cell
    const labelRef = XLSX.utils.encode_cell({ r: fIdx, c: totalCols >= 4 ? totalCols - 3 : 0 });
    ws[labelRef] = {
      v: lbl,
      t: 's',
      s: {
        fill: { fgColor: { rgb: 'FFE6F4EA' } },
        font: { bold: true, color: { rgb: 'FF065F46' }, sz: 10 },
        alignment: { horizontal: 'right', vertical: 'center' },
        border: { top: thin, bottom: thin, left: thin, right: thin }
      }
    };

    // Value cell
    const valRef = XLSX.utils.encode_cell({ r: fIdx, c: totalCols - 1 });
    ws[valRef] = {
      v: val,
      t: isNumVal ? 'n' : 's',
      z: isNumVal ? '#,##0.00' : undefined,
      s: {
        fill: { fgColor: { rgb: 'FFE6F4EA' } },
        font: { bold: true, color: { rgb: 'FF065F46' }, sz: 11 },
        alignment: { horizontal: 'right', vertical: 'center' },
        border: { top: thin, bottom: thin, left: thin, right: thin }
      }
    };
    currentRow++;
  });

  // ---- Header freeze + Auto Filter ----
  ws['!freeze'] = { xSplit: 0, ySplit: headerRowIdx + 1 };
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ r: headerRowIdx, c: 0, e: { r: headerRowIdx + dataRows.length, c: totalCols - 1 } }) };

  // ---- Workbook ----
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, fileName);
}
