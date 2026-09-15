import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import XLSX from 'xlsx-js-style';
import html2canvas from 'html2canvas';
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

/** Directly downloads any HTML DOM element (like an invoice, receipt, challan or report) as a pixel-perfect PDF file */
export async function downloadElementAsPdf(elementId: string, fileName: string): Promise<void> {
  const element = document.getElementById(elementId);
  if (!element) {
    throw new Error('प्रिंट किंवा पीडीएफ घटक सापडला नाही (Element not found)');
  }

  // Temporary styling adjustments for crisp print render
  const originalBackground = element.style.backgroundColor;
  element.style.backgroundColor = '#ffffff';

  // Render element to high-res canvas
  const canvas = await html2canvas(element, {
    scale: 2.5, // Ultra-crisp print resolution
    useCORS: true,
    allowTaint: true,
    logging: false,
    backgroundColor: '#ffffff',
    windowWidth: Math.max(element.scrollWidth, 900),
  });

  element.style.backgroundColor = originalBackground;

  const imgData = canvas.toDataURL('image/png', 1.0);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = 210; // A4 mm
  const pageHeight = 297; // A4 mm
  const margin = 6; // 6mm margin
  const imgWidth = pageWidth - (margin * 2);
  const imgHeight = (canvas.height * imgWidth) / canvas.width;

  let heightLeft = imgHeight;
  let position = margin;

  pdf.addImage(imgData, 'PNG', margin, position, imgWidth, imgHeight, undefined, 'FAST');
  heightLeft -= (pageHeight - (margin * 2));

  while (heightLeft > 0) {
    pdf.addPage();
    position = heightLeft - imgHeight + margin;
    pdf.addImage(imgData, 'PNG', margin, position, imgWidth, imgHeight, undefined, 'FAST');
    heightLeft -= (pageHeight - (margin * 2));
  }

  pdf.save(fileName);
}

/** Triggers clean printing of a specific element using an isolated iframe */
export function printElement(elementId: string, title?: string): void {
  const element = document.getElementById(elementId);
  if (!element) {
    window.print();
    return;
  }

  // Create or reuse hidden print iframe for print isolation
  let printFrame = document.getElementById('app-print-frame') as HTMLIFrameElement | null;
  if (!printFrame) {
    printFrame = document.createElement('iframe');
    printFrame.id = 'app-print-frame';
    printFrame.style.position = 'fixed';
    printFrame.style.right = '0';
    printFrame.style.bottom = '0';
    printFrame.style.width = '0';
    printFrame.style.height = '0';
    printFrame.style.border = '0';
    document.body.appendChild(printFrame);
  }

  const doc = printFrame.contentWindow?.document;
  if (!doc) {
    window.print();
    return;
  }

  // Collect style tags
  const styles = Array.from(document.querySelectorAll('style, link[rel="stylesheet"]'))
    .map(el => el.outerHTML)
    .join('\n');

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8">
        <title>${title || 'Print'}</title>
        ${styles}
        <style>
          @page { size: A4; margin: 6mm; }
          body { background: white !important; padding: 0 !important; margin: 0 !important; color: black !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          #${elementId} { width: 100% !important; max-width: 100% !important; margin: 0 auto !important; box-shadow: none !important; border: 2px solid #0f172a !important; }
        </style>
      </head>
      <body>
        <div style="padding: 0;">
          ${element.outerHTML}
        </div>
      </body>
    </html>
  `);
  doc.close();

  setTimeout(() => {
    try {
      printFrame?.contentWindow?.focus();
      printFrame?.contentWindow?.print();
    } catch {
      window.print();
    }
  }, 400);
}

async function createPdfDoc(opts: DocFrontOptions) {
  let fontData: string | null = null;
  try {
    fontData = await loadDevanagariFont();
  } catch (err) {
    console.warn('Devanagari font load failed:', err);
  }

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  if (fontData) {
    try {
      addDevanagariFont(doc, fontData);
    } catch (e) {
      console.warn('addDevanagariFont error:', e);
    }
  }
  const font = fontData ? 'NotoDevnagari' : 'helvetica';
  doc.setFont(font);

  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const year = now.getFullYear();
  const downloadDateStr = `${day}/${month}/${year}`;
  const downloadTimeStr = now.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

  // Main Shop Header Banner (Deep Emerald with High Contrast White text)
  doc.setFillColor(6, 95, 70); // deep emerald-800
  doc.roundedRect(14, 8, 269, 18, 2, 2, 'F');

  // Left Title
  doc.setFontSize(15);
  doc.setTextColor(255, 255, 255);
  doc.setFont(font, 'bold');
  const shopName = opts.lang === 'mr'
    ? 'वैभव फ्रुट & व्हेजीटेबल सप्लायर, मानवत'
    : 'Vaibhav Fruit & Vegetable Supplier, Manwat';
  doc.text(shopName, 18, 16);

  doc.setFontSize(8.5);
  doc.setFont(font, 'normal');
  doc.setTextColor(209, 250, 229); // emerald-100
  const shopSub = opts.lang === 'mr'
    ? 'मोबा. ९८२२८५१४१० / ९४२२८७७५४३  |  हॉटेल, मेस व केटरर्स अधिकृत भाजीपाला पुरवठादार'
    : 'Mob: 9822851410 / 9422877543  |  Hotel, Mess & Caterers Vegetable Supplies';
  doc.text(shopSub, 18, 22);

  // Right Download Date & Time Badge in Header
  doc.setFontSize(8);
  doc.setFont(font, 'bold');
  doc.setTextColor(255, 255, 255);
  const downloadBadge = opts.lang === 'mr'
    ? `डाऊनलोड दिनांक: ${downloadDateStr}  ${downloadTimeStr}`
    : `Downloaded: ${downloadDateStr}  ${downloadTimeStr}`;
  doc.text(downloadBadge, 279, 16, { align: 'right' });

  // Report Title Bar
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42); // slate-900
  doc.setFont(font, 'bold');
  const label = opts.subtitle ? `${opts.title} (${opts.subtitle})` : opts.title;
  doc.text(label, 14, 33);

  // Meta / Sub-info
  if (opts.meta) {
    doc.setFontSize(8);
    doc.setFont(font, 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(opts.meta, 14, 37.5);
  }

  // Summary KPI Cards Box
  const boxY = opts.meta ? 41 : 37;
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.35);
  doc.roundedRect(14, boxY, 269, 10, 2, 2, 'FD');

  doc.setFontSize(9);
  doc.setFont(font, 'bold');
  doc.setTextColor(6, 95, 70);
  const kpiText = opts.kpis
    .map(([l, v]) => `${l}: ${typeof v === 'number' ? '₹' + v.toLocaleString('en-IN') : v}`)
    .join('      |      ');
  doc.text(kpiText, 18, boxY + 6.8);

  const startY = boxY + 14;
  return { doc, font, startY, downloadDateStr, downloadTimeStr };
}

/** Generates a clean, ready-to-use PDF table and saves the file. */
export async function generatePdfReport(
  opts: DocFrontOptions & {
    columns: ExportColumn[];
    rows: ExportRow[];
    fileName: string;
    grandTotal?: number;
    paidTotal?: number;
    unpaidTotal?: number;
  }
) {
  const { doc, font, startY, downloadDateStr, downloadTimeStr } = await createPdfDoc(opts as DocFrontOptions);

  const headers = opts.columns.map(c => c.label);
  const body = opts.rows.map(row => opts.columns.map(c => String(row[c.key] ?? '')));

  const colWidthSumm = opts.columns.reduce((s, c) => s + c.width, 0);
  const maxTableWidth = 269;
  const ratio = Math.min(1, maxTableWidth / colWidthSumm);
  const columnStyles: Record<number, any> = {};
  opts.columns.forEach((c, i) => {
    columnStyles[i] = { cellWidth: c.width * ratio, halign: c.align, nowrap: false };
  });

  const grandTotal = opts.grandTotal ?? (opts.kpis.find(([l]) => l.toLowerCase().includes('total') || l.toLowerCase().includes('एकूण'))?.[1] || 0);

  autoTable(doc, {
    head: [headers],
    body,
    foot: [[
      '',
      '',
      '',
      opts.lang === 'mr' ? 'एकूण (Grand Total):' : 'GRAND TOTAL:',
      typeof grandTotal === 'number' ? '₹' + grandTotal.toLocaleString('en-IN') : String(grandTotal),
      opts.paidTotal !== undefined ? (opts.lang === 'mr' ? `जमा: ₹${opts.paidTotal.toLocaleString('en-IN')}` : `Paid: ₹${opts.paidTotal.toLocaleString('en-IN')}`) : '',
      opts.unpaidTotal !== undefined ? (opts.lang === 'mr' ? `बाकी: ₹${opts.unpaidTotal.toLocaleString('en-IN')}` : `Pending: ₹${opts.unpaidTotal.toLocaleString('en-IN')}`) : '',
      '',
      '',
      '',
    ]],
    startY,
    styles: {
      font,
      fontSize: 8,
      cellPadding: 2.5,
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      minCellHeight: 6,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [6, 95, 70],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center',
      minCellHeight: 7.5,
    },
    footStyles: {
      fillColor: [236, 253, 245],
      textColor: [6, 95, 70],
      fontStyle: 'bold',
      fontSize: 8.5,
      lineColor: [16, 185, 129],
      lineWidth: 0.35,
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles,
    margin: { left: 14, right: 14, top: startY, bottom: 18 },
    didDrawPage: () => {
      const pageW = doc.internal.pageSize.width;
      const pageH = doc.internal.pageSize.height;
      doc.setFontSize(7.5);
      doc.setFont(font, 'normal');
      doc.setTextColor(100, 116, 139);
      doc.text(
        `वैभव फ्रुट & व्हेजीटेबल सप्लायर, मानवत  |  पान ${doc.getCurrentPageInfo().pageNumber}`,
        14,
        pageH - 6
      );
      doc.text(
        `डाऊनलोड दिनांक व वेळ: ${downloadDateStr} ${downloadTimeStr}`,
        pageW - 14,
        pageH - 6,
        { align: 'right' }
      );
    },
  });

  doc.save(opts.fileName);
}

/** Helper function to download array buffer as file using Blob and object URL */
function triggerFileDownload(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 300);
}

/** Generates a fully styled, beautifully bordered XLSX table with professional headers, alternating row colors, cell formatting and summary totals */
export async function generateExcelReport(opts: {
  sheetName: string;
  titleRows: (string | number)[][];
  headerLabels: string[];
  dataRows: (string | number)[][];
  summaryFooter: [string, number | string][];
  columnWidths: number[];
  fileName: string;
}) {
  const { sheetName, titleRows, headerLabels, dataRows, summaryFooter, columnWidths, fileName } = opts;
  const totalCols = headerLabels.length;

  // Build complete table matrix
  const allRows: (string | number)[][] = [];

  // Track key row indices
  let headerRowIndex = -1;
  const dataRowIndices: number[] = [];
  const footerRowIndices: number[] = [];

  // Title rows
  titleRows.forEach(tr => {
    allRows.push(tr);
  });

  // Empty separator
  allRows.push([]);

  // Header row
  headerRowIndex = allRows.length;
  allRows.push(headerLabels);

  // Data rows
  dataRows.forEach(dr => {
    dataRowIndices.push(allRows.length);
    allRows.push(dr);
  });

  // Empty separator before footer if footer exists
  if (summaryFooter.length > 0) {
    allRows.push([]);
    summaryFooter.forEach(([lbl, val]) => {
      const footerRow: (string | number)[] = new Array(totalCols).fill('');
      const labelPos = totalCols >= 4 ? totalCols - 3 : 0;
      footerRow[labelPos] = lbl;
      footerRow[totalCols - 1] = val;
      footerRowIndices.push(allRows.length);
      allRows.push(footerRow);
    });
  }

  // Convert matrix to sheet
  const ws = XLSX.utils.aoa_to_sheet(allRows);

  // Merge title rows across all columns
  ws['!merges'] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: Math.max(0, totalCols - 1) } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: Math.max(0, totalCols - 1) } },
  ];

  // Define styling primitives
  const thinBorder = {
    top: { style: 'thin', color: { rgb: 'CBD5E1' } },
    bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
    left: { style: 'thin', color: { rgb: 'CBD5E1' } },
    right: { style: 'thin', color: { rgb: 'CBD5E1' } },
  };

  const headerBorder = {
    top: { style: 'medium', color: { rgb: '047857' } },
    bottom: { style: 'medium', color: { rgb: '047857' } },
    left: { style: 'thin', color: { rgb: '065F46' } },
    right: { style: 'thin', color: { rgb: '065F46' } },
  };

  const footerBorder = {
    top: { style: 'thin', color: { rgb: '059669' } },
    bottom: { style: 'double', color: { rgb: '047857' } },
    left: { style: 'thin', color: { rgb: 'CBD5E1' } },
    right: { style: 'thin', color: { rgb: 'CBD5E1' } },
  };

  // Apply rich styling to every cell in worksheet
  const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:A1');

  for (let R = range.s.r; R <= range.e.r; ++R) {
    for (let C = range.s.c; C <= range.e.c; ++C) {
      const cellAddress = XLSX.utils.encode_cell({ r: R, c: C });
      let cell = ws[cellAddress];
      if (!cell) {
        // If cell is undefined but in a styled row, create an empty cell
        if (R === 0 || R === 1 || R === headerRowIndex || dataRowIndices.includes(R) || footerRowIndices.includes(R)) {
          ws[cellAddress] = { t: 's', v: '' };
          cell = ws[cellAddress];
        } else {
          continue;
        }
      }

      // 1. TOP TITLE ROWS (Company name & meta)
      if (R === 0) {
        cell.s = {
          font: { name: 'Arial', sz: 14, bold: true, color: { rgb: 'FFFFFF' } },
          fill: { fgColor: { rgb: '059669' } },
          alignment: { horizontal: 'center', vertical: 'center' },
        };
      } else if (R === 1) {
        cell.s = {
          font: { name: 'Arial', sz: 10, bold: true, color: { rgb: 'ECFDF5' } },
          fill: { fgColor: { rgb: '047857' } },
          alignment: { horizontal: 'center', vertical: 'center' },
        };
      } else if (R < headerRowIndex - 1) {
        const valStr = String(cell.v || '');
        if (valStr.includes('--- सारांश') || valStr.includes('SUMMARY')) {
          cell.s = {
            font: { name: 'Arial', sz: 10, bold: true, color: { rgb: '065F46' } },
            fill: { fgColor: { rgb: 'D1FAE5' } },
            alignment: { horizontal: 'left', vertical: 'center' },
          };
        } else if (valStr) {
          cell.s = {
            font: { name: 'Arial', sz: 9.5, bold: typeof cell.v === 'number' || valStr.includes(':'), color: { rgb: '1E293B' } },
            alignment: { horizontal: 'left', vertical: 'center' },
          };
        }
      }

      // 2. MAIN TABLE HEADER ROW (Clean, dark emerald, bold white text)
      else if (R === headerRowIndex) {
        cell.s = {
          font: { name: 'Arial', sz: 10.5, bold: true, color: { rgb: 'FFFFFF' } },
          fill: { fgColor: { rgb: '047857' } },
          alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
          border: headerBorder,
        };
      }

      // 3. TABLE DATA ROWS (Clean grid borders, alternate shading, proper alignments)
      else if (dataRowIndices.includes(R)) {
        const isAlternate = (R - headerRowIndex) % 2 === 0;
        const val = cell.v;
        const isNumber = typeof val === 'number';
        const strVal = String(val ?? '');

        // Determine alignment
        let align: 'left' | 'center' | 'right' = 'left';
        if (C === 0 || strVal.includes(':') || strVal.match(/^\d{2}\/\d{2}\/\d{4}$/) || strVal === 'जमा' || strVal === 'बाकी' || strVal === 'मंजूर' || strVal === 'नाकारली' || strVal === 'Paid' || strVal === 'Unpaid') {
          align = 'center';
        } else if (isNumber || strVal.startsWith('₹') || C >= totalCols - 3) {
          align = 'right';
        }

        // Status highlight colors
        let fontColor = { rgb: '1E293B' };
        if (strVal === 'जमा' || strVal === 'Paid' || strVal === 'मंजूर' || strVal === 'Approved') {
          fontColor = { rgb: '059669' };
        } else if (strVal === 'बाकी' || strVal === 'Unpaid' || strVal === 'नाकारली' || strVal === 'Rejected') {
          fontColor = { rgb: 'DC2626' };
        }

        cell.s = {
          font: { name: 'Arial', sz: 9.5, color: fontColor, bold: strVal === 'जमा' || strVal === 'बाकी' || C === totalCols - 1 },
          fill: { fgColor: { rgb: isAlternate ? 'F8FAFC' : 'FFFFFF' } },
          alignment: { horizontal: align, vertical: 'center', wrapText: true },
          border: thinBorder,
        };
      }

      // 4. SUMMARY / FOOTER ROWS (Mint green fill, double bottom border, bold total)
      else if (footerRowIndices.includes(R)) {
        cell.s = {
          font: { name: 'Arial', sz: 10.5, bold: true, color: { rgb: '065F46' } },
          fill: { fgColor: { rgb: 'D1FAE5' } },
          alignment: { horizontal: C === totalCols - 1 ? 'right' : 'left', vertical: 'center' },
          border: footerBorder,
        };
      }
    }
  }

  // Set explicit column widths with extra padding
  ws['!cols'] = columnWidths.map(w => ({ wch: Math.max(w + 3, 14) }));

  // Set row heights for better legibility
  ws['!rows'] = allRows.map((_, idx) => {
    if (idx === 0) return { hpt: 28 };
    if (idx === 1) return { hpt: 20 };
    if (idx === headerRowIndex) return { hpt: 26 };
    if (dataRowIndices.includes(idx)) return { hpt: 22 };
    if (footerRowIndices.includes(idx)) return { hpt: 24 };
    return { hpt: 18 };
  });

  // Enable gridlines display explicitly
  ws['!views'] = [{ showGridLines: true }];

  // Create workbook
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.substring(0, 31));

  // Write file as binary buffer and trigger download
  const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const blob = new Blob([wbout], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  triggerFileDownload(blob, fileName);
}

