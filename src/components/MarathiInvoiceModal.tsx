import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  Copy,
  Check,
  Building2,
  Phone,
  MapPin,
  MessageCircle,
  FileSpreadsheet,
  Truck,
  QrCode,
  Download,
  AlertCircle,
  CheckCircle2
} from 'lucide-react';
import QRCode from 'qrcode';
import {
  Order,
  User,
  VegetableItem,
  getStoredProductsLocal,
  getStoredShopSettingsLocal,
  getStoredOrdersLocal,
  getMarathiUnit,
  ShopSettings
} from '../store';
import { generateExcelReport, downloadElementAsPdf, printElement } from '../export-utils';

export type BillFormatType = 'standard' | 'challan';

interface MarathiInvoiceModalProps {
  order: Order;
  customer?: User;
  allOrders?: Order[];
  onClose: () => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
  customShopSettings?: ShopSettings;
  productsCatalog?: VegetableItem[];
}

// Convert date YYYY-MM-DD to Marathi date string
export function formatMarathiDate(dateStr: string): string {
  try {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const [y, m, d] = parts;
      const months = [
        'जानेवारी', 'फेब्रुवारी', 'मार्च', 'एप्रिल', 'मे', 'जून',
        'जुलै', 'ऑगस्ट', 'सप्टेंबर', 'ऑक्टोबर', 'नोव्हेंबर', 'डिसेंबर'
      ];
      const monthIdx = parseInt(m, 10) - 1;
      return `${parseInt(d, 10)} ${months[monthIdx] || m} ${y}`;
    }
  } catch {
    // fallback
  }
  return dateStr;
}

// Marathi Number to Words Converter
export function numberToMarathiWords(n: number): string {
  if (n === 0) return 'शून्य रुपये फक्त';
  const ones = ['', 'एक', 'दोन', 'तीन', 'चार', 'पाच', 'सहा', 'सात', 'आठ', 'नऊ', 'दहा',
    'अकरा', 'बारा', 'तेरा', 'चौदा', 'पंधरा', 'सोळा', 'सतरा', 'अठरा', 'एकोणीस'];
  const tens = ['', '', 'वीस', 'तीस', 'चाळीस', 'पन्नास', 'साठ', 'सत्तर', 'ऐंशी', 'नव्वद'];

  function belowHundred(num: number): string {
    if (num < 20) return ones[num];
    const t = Math.floor(num / 10);
    const r = num % 10;
    return r === 0 ? tens[t] : `${tens[t]} ${ones[r]}`;
  }

  function convert(num: number): string {
    if (num === 0) return '';
    if (num < 100) return belowHundred(num);
    if (num < 1000) {
      const h = Math.floor(num / 100);
      const rem = num % 100;
      return `${ones[h]} शे ${rem > 0 ? convert(rem) : ''}`.trim();
    }
    if (num < 100000) {
      const th = Math.floor(num / 1000);
      const rem = num % 1000;
      return `${belowHundred(th)} हजार ${rem > 0 ? convert(rem) : ''}`.trim();
    }
    if (num < 10000000) {
      const lk = Math.floor(num / 100000);
      const rem = num % 100000;
      return `${belowHundred(lk)} लाख ${rem > 0 ? convert(rem) : ''}`.trim();
    }
    const cr = Math.floor(num / 10000000);
    const rem = num % 10000000;
    return `${belowHundred(cr)} कोटी ${rem > 0 ? convert(rem) : ''}`.trim();
  }

  return `रुपये ${convert(Math.floor(n))} फक्त`;
}

// WhatsApp Bill Text Generator
export function getWhatsAppBillText(
  order: Order,
  customer?: User,
  format: BillFormatType = 'standard',
  customSettings?: ShopSettings,
  productsCatalog?: VegetableItem[],
  allOrders?: Order[]
): string {
  const shop = customSettings || getStoredShopSettingsLocal();
  const allProducts = productsCatalog || getStoredProductsLocal();
  const hotelName = order.hotelName || customer?.hotelName || '';
  const customerName = order.userName || customer?.name || 'ग्राहक';
  const phone = order.userPhone || customer?.phone || '—';
  const dateFormatted = formatMarathiDate(order.date);
  const paymentText = order.paymentStatus === 'paid' ? '✅ जमा (PAID)' : '⏳ बाकी (UNPAID)';

  // Calculate previous pending and total balance
  const ordersList = allOrders || getStoredOrdersLocal();
  const prevUnpaidOrders = ordersList.filter(
    o => o.id !== order.id && o.userId === order.userId && o.paymentStatus === 'unpaid'
  );
  const previousPending = prevUnpaidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const totalPayable = order.paymentStatus === 'paid' ? previousPending : order.totalAmount + previousPending;

  if (format === 'challan') {
    // Delivery Challan WhatsApp Text: ONLY S.No, Item Description & Weight/Quantity
    // (NO prices/rates, NO amounts, NO driver, NO hotel, NO vehicle)
    const challanItemsList = order.items
      .map((item, idx) => {
        const p = allProducts.find(x => x.id === item.itemId);
        const unit = item.unit || p?.unit || 'kg';
        const mrUnit = getMarathiUnit(unit, 'mr');
        const mrName = item.name?.mr || item.name?.en || 'भाजी';
        return `${idx + 1}. *${mrName}* - ${item.quantity} ${mrUnit}`;
      })
      .join('\n');

    return `🚚 *${shop.name} - डिलिव्हरी चालान* 🚚
📍 *पत्ता:* ${shop.address} | 📞 *संपर्क:* ${shop.phone}
━━━━━━━━━━━━━━━━━━━━
📄 *चालान क्र.:* #CH-${order.id}
📅 *दिनांक:* ${dateFormatted}
👤 *ग्राहक:* ${customerName}
📱 *मोबाईल:* ${phone}
━━━━━━━━━━━━━━━━━━━━
📦 *भाजीपाला / मालाचा तपशील व वजन:*

${challanItemsList}

━━━━━━━━━━━━━━━━━━━━
📦 *एकूण माल प्रकार:* ${order.items.length}
⚖️ *एकूण वजन/प्रमाण:* ${order.items.reduce((s, i) => s + i.quantity, 0)}
━━━━━━━━━━━━━━━━━━━━
🚚 *माल सुस्थितीत पोहोचवला गेला.*
🙏 *धन्यवाद! - ${shop.name}*`;
  }

  // Standard Invoice WhatsApp Text
  const itemsList = order.items
    .map((item, idx) => {
      const p = allProducts.find(x => x.id === item.itemId);
      const unit = item.unit || p?.unit || 'kg';
      const mrUnit = getMarathiUnit(unit, 'mr');
      const mrName = item.name?.mr || item.name?.en || 'भाजी';
      return `${idx + 1}. *${mrName}* - ${item.quantity} ${mrUnit} × ₹${item.price} = *₹${item.total}*`;
    })
    .join('\n');

  return `🥬 *${shop.name} - भाजीपाला बिल* 🥬
${shop.subtitle || 'ताजा भाजीपाला, इंग्लिश व्हेजिटेबल्स व फळे अधिकृत पुरवठादार'}
📍 *पत्ता:* ${shop.address} | 📞 *संपर्क:* ${shop.phone}
━━━━━━━━━━━━━━━━━━━━
📄 *बिल क्र.:* #${order.id}
📅 *दिनांक:* ${dateFormatted}
👤 *ग्राहक:* ${customerName}${hotelName ? `\n🏨 *हॉटेल/फर्म:* ${hotelName}` : ''}
📱 *मोबाईल:* ${phone}
━━━━━━━━━━━━━━━━━━━━
🛒 *मालाची सविस्तर यादी:*

${itemsList}

━━━━━━━━━━━━━━━━━━━━
📦 *एकूण आयटम्स:* ${order.items.length}
💰 *चालू बिल रक्कम:* *₹${order.totalAmount.toLocaleString('en-IN')}*
${previousPending > 0
  ? `⏳ *मागील बाकी (Pending):* *₹${previousPending.toLocaleString('en-IN')}*\n🔴 *एकूण देय बाकी रक्कम:* *₹${totalPayable.toLocaleString('en-IN')}*`
  : `✅ *मागील बाकी:* ₹० (निरंक)`}
💳 *चालू पेमेंट स्थिती:* ${paymentText}
📝 *अक्षरी:* ${numberToMarathiWords(order.totalAmount)}
━━━━━━━━━━━━━━━━━━━━
🙏 *आपल्या सहकार्याबद्दल मनःपूर्वक धन्यवाद!*`;
}

export default function MarathiInvoiceModal({
  order,
  customer,
  allOrders,
  onClose,
  showToast,
  customShopSettings,
  productsCatalog: propProductsCatalog
}: MarathiInvoiceModalProps) {
  const [shopSettings, setShopSettings] = useState<ShopSettings>(() => customShopSettings || getStoredShopSettingsLocal());
  const [productsCatalog, setProductsCatalog] = useState(() => propProductsCatalog || getStoredProductsLocal());
  const [format, setFormat] = useState<BillFormatType>('standard');
  const [showQRCode, setShowQRCode] = useState<boolean>(true);
  const [copied, setCopied] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  useEffect(() => {
    if (customShopSettings) {
      setShopSettings(customShopSettings);
    } else {
      setShopSettings(getStoredShopSettingsLocal());
    }
    if (propProductsCatalog && propProductsCatalog.length > 0) {
      setProductsCatalog(propProductsCatalog);
    } else {
      setProductsCatalog(getStoredProductsLocal());
    }
  }, [customShopSettings, propProductsCatalog]);

  const hotelName = order.hotelName || customer?.hotelName || '';
  const customerName = order.userName || customer?.name || 'ग्राहक';
  const phone = order.userPhone || customer?.phone || '—';
  const address = customer?.address || shopSettings.address || 'तालुका मानवत जिल्हा परभणी';
  const dateFormatted = formatMarathiDate(order.date);

  // Calculate Pending Balance
  const ordersList = allOrders || getStoredOrdersLocal();
  const prevUnpaidOrders = ordersList.filter(
    o => o.id !== order.id && o.userId === order.userId && o.paymentStatus === 'unpaid'
  );
  const previousPendingAmount = prevUnpaidOrders.reduce((sum, o) => sum + o.totalAmount, 0);
  const currentBillAmount = order.totalAmount;
  const isCurrentPaid = order.paymentStatus === 'paid';
  const totalOutstandingDue = isCurrentPaid ? previousPendingAmount : currentBillAmount + previousPendingAmount;

  // Generate UPI QR Code URL if custom uploaded QR not provided
  useEffect(() => {
    if (shopSettings.qrCodeUrl) {
      setQrCodeUrl(shopSettings.qrCodeUrl);
      return;
    }
    const upiId = shopSettings.upiId || 'vaibhav@upi';
    const upiUri = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(shopSettings.name)}&am=${order.totalAmount}&cu=INR&tn=Bill-${order.id}`;
    QRCode.toDataURL(upiUri, {
      width: 140,
      margin: 1,
      color: {
        dark: '#064e3b',
        light: '#ffffff'
      }
    })
      .then(url => setQrCodeUrl(url))
      .catch(err => console.warn('QR Code generation error:', err));
  }, [order.id, order.totalAmount, shopSettings]);

  const waText = getWhatsAppBillText(order, customer, format, shopSettings, productsCatalog, ordersList);
  const cleanPhone = phone.replace(/[^0-9]/g, '');
  const waUrl = cleanPhone.length === 10
    ? `https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${encodeURIComponent(waText)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(waText)}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(waText);
    setCopied(true);
    if (showToast) {
      showToast('📋 मेसेज व्हॉट्सॲपसाठी कॉपी झाला!', 'success');
    }
    setTimeout(() => setCopied(false), 2500);
  };

  const handleDownloadPdf = async () => {
    try {
      setExportingPdf(true);
      const now = new Date();
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      const todayDateStr = `${day}-${month}-${year}`;

      const filename = format === 'challan'
        ? `Challan-${order.id}-${todayDateStr}.pdf`
        : `Bill-${order.id}-${todayDateStr}.pdf`;
      await downloadElementAsPdf('printable-bill', filename);
      if (showToast) {
        showToast('✅ बिल PDF डाऊनलोड झाले!', 'success');
      }
    } catch (err) {
      console.error('PDF download error:', err);
      if (showToast) {
        showToast('PDF डाऊनलोड करताना त्रुटी आली, कृपया प्रिंट पर्यायाचा वापर करा', 'error');
      }
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrint = () => {
    printElement('printable-bill', format === 'challan' ? `डिलिव्हरी चालान #${order.id}` : `भाजीपाला बिल #${order.id}`);
  };

  const handleDownloadExcel = async () => {
    try {
      setExportingExcel(true);
      const now = new Date();
      const day = String(now.getDate()).padStart(2, '0');
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const year = now.getFullYear();
      const todayDateStr = `${day}-${month}-${year}`;

      if (format === 'challan') {
        // Excel for Delivery Challan (No prices/amounts, only S.No, Item, Weight/Quantity)
        const titleRows: (string | number)[][] = [
          [`${shopSettings.name} - डिलिव्हरी चालान (Delivery Challan)`],
          [`पत्ता: ${shopSettings.address} | संपर्क: ${shopSettings.phone}`],
          [`चालान क्र.: #CH-${order.id} | ऑर्डर दिनांक: ${dateFormatted} | डाऊनलोड दिनांक: ${day}/${month}/${year}`],
          [`ग्राहक नाव: ${customerName} | संपर्क: ${phone}`],
          [],
        ];

        const headerLabels = ['अ.क्र.', 'भाजीपाला / मालाचा तपशील', 'वजन / प्रमाण', 'एकक'];
        const dataRows: (string | number)[][] = order.items.map((item, idx) => {
          const p = productsCatalog.find(x => x.id === item.itemId);
          const unit = item.unit || p?.unit || 'kg';
          const mrUnit = getMarathiUnit(unit, 'mr');
          const mrName = item.name?.mr || item.name?.en || 'भाजी';
          return [idx + 1, mrName, item.quantity, mrUnit];
        });

        const totalQty = order.items.reduce((s, i) => s + i.quantity, 0);

        await generateExcelReport({
          sheetName: 'डिलिव्हरी चालान',
          titleRows,
          headerLabels,
          dataRows,
          summaryFooter: [
            ['एकूण माल प्रकार (Items):', order.items.length],
            ['एकूण वजन/प्रमाण (Total Qty):', totalQty]
          ],
          columnWidths: [10, 35, 18, 12],
          fileName: `Challan-${order.id}-${todayDateStr}.xlsx`,
        });
      } else {
        // Excel for Main Invoice Bill (Includes items, rates, totals, and pending status)
        const titleRows: (string | number)[][] = [
          [`${shopSettings.name} - भाजीपाला बिल (Invoice)`],
          [`${shopSettings.subtitle || 'ताजा भाजीपाला, इंग्लिश व्हेजिटेबल्स व फळे पुरवठादार'}`],
          [`पत्ता: ${shopSettings.address} | संपर्क: ${shopSettings.phone}`],
          [`बिल क्र.: #${order.id} | ऑर्डर दिनांक: ${dateFormatted} | डाऊनलोड दिनांक: ${day}/${month}/${year}`],
          [`ग्राहक: ${customerName} ${hotelName ? `(${hotelName})` : ''} | मोबाईल: ${phone}`],
          [`पेमेंट स्थिती: ${isCurrentPaid ? 'जमा (PAID)' : 'बाकी (UNPAID)'}`],
          [],
        ];

        const headerLabels = ['अ.क्र.', 'भाजीपाला / मालाचे नाव', 'वर्गवारी', 'प्रमाण (Qty)', 'एकक', 'दर (₹)', 'रक्कम (₹)'];
        const dataRows: (string | number)[][] = order.items.map((item, idx) => {
          const p = productsCatalog.find(x => x.id === item.itemId);
          const unit = item.unit || p?.unit || 'kg';
          const mrUnit = getMarathiUnit(unit, 'mr');
          const cat = p?.category || 'vegetables';
          const catText = cat === 'vegetables' ? 'भाजीपाला' : cat === 'englishVegetables' ? 'इंग्लिश व्हेजिटेबल' : 'फळे';
          const mrName = item.name?.mr || item.name?.en || 'भाजी';
          return [
            idx + 1,
            mrName,
            catText,
            item.quantity,
            mrUnit,
            item.price,
            item.total
          ];
        });

        const summaryFooter: [string, number | string][] = [
          ['चालू बिल रक्कम (₹):', currentBillAmount],
          ['मागील बाकी रक्कम (₹):', previousPendingAmount],
          ['एकूण देय बाकी रक्कम (₹):', totalOutstandingDue],
        ];

        await generateExcelReport({
          sheetName: 'भाजीपाला बिल',
          titleRows,
          headerLabels,
          dataRows,
          summaryFooter,
          columnWidths: [10, 30, 20, 14, 10, 14, 16],
          fileName: `Bill-${order.id}-${todayDateStr}.xlsx`,
        });
      }
      if (showToast) {
        showToast('✅ Excel फाईल डाऊनलोड झाली!', 'success');
      }
    } catch (err) {
      console.error('Excel download error:', err);
      if (showToast) {
        showToast('Excel डाऊनलोड करताना त्रुटी आली', 'error');
      }
    } finally {
      setExportingExcel(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-slate-950/75 backdrop-blur-md overflow-y-auto">
      <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden my-auto border border-slate-200 flex flex-col max-h-[95vh]">
        
        {/* Header Action & Format Navigation Bar (Hidden on Print) */}
        <div className="print:hidden bg-slate-900 text-white border-b border-slate-800">
          <div className="px-4 py-3 sm:px-6 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center text-lg">
                🥬
              </div>
              <div>
                <h2 className="text-sm sm:text-base font-extrabold tracking-tight flex items-center gap-2">
                  <span>{shopSettings.name}</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                    #{order.id}
                  </span>
                </h2>
                <p className="text-xs text-slate-400">{customerName} {hotelName ? `(${hotelName})` : ''} • {dateFormatted}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* PDF Download Button */}
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={exportingPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-rose-400 text-white text-xs font-bold shadow transition-all active:scale-95"
                title="बिल PDF फाईल डाऊनलोड करा"
              >
                <Download size={14} className={exportingPdf ? 'animate-bounce' : ''} />
                <span>{exportingPdf ? 'PDF तयार होत आहे...' : 'PDF डाऊनलोड'}</span>
              </button>

              {/* Excel Download Button */}
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={exportingExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-green-700 hover:bg-green-600 disabled:bg-green-500 text-white text-xs font-bold shadow transition-all active:scale-95"
                title="Excel फाईल डाऊनलोड करा"
              >
                <Download size={13} />
                <span>{exportingExcel ? 'Excel तयार होत आहे...' : 'Excel'}</span>
              </button>

              {/* Print Button */}
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/20 transition-all active:scale-95"
                title="बिल प्रिंट करा"
              >
                <Printer size={14} />
                <span>प्रिंट</span>
              </button>

              {/* WhatsApp Share */}
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow transition-all active:scale-95"
                title="व्हॉट्सॲपवर पाठवा"
              >
                <MessageCircle size={14} />
                <span className="hidden sm:inline">व्हॉट्सॲप पाठवा</span>
                <span className="sm:hidden">WhatsApp</span>
              </a>

              {/* Copy Button */}
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition-all active:scale-95"
                title="बिल मजकूर कॉपी करा"
              >
                {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                <span>{copied ? 'कॉपी झाले' : 'कॉपी'}</span>
              </button>

              {/* Close Button */}
              <button
                type="button"
                onClick={onClose}
                className="w-7 h-7 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white flex items-center justify-center transition-all ml-1"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Format Selector Tabs: Only 2 options (1. मुख्य इनव्हॉइस बिल, 2. डिलिव्हरी चालान) */}
          <div className="px-4 sm:px-6 py-2 bg-slate-950/60 border-t border-slate-800/80 flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-slate-900 border border-slate-800">
              <button
                type="button"
                onClick={() => setFormat('standard')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  format === 'standard'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <FileSpreadsheet size={13} />
                <span>१. मुख्य इनव्हॉइस बिल (A4)</span>
              </button>

              <button
                type="button"
                onClick={() => setFormat('challan')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  format === 'challan'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Truck size={13} />
                <span>२. डिलिव्हरी चालान (Challan)</span>
              </button>
            </div>

            {/* Customization Switches */}
            {format === 'standard' && (
              <div className="flex items-center gap-3 text-xs text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={showQRCode}
                    onChange={(e) => setShowQRCode(e.target.checked)}
                    className="rounded accent-emerald-500 w-3.5 h-3.5"
                  />
                  <span>QR कोड दाखवा</span>
                </label>
              </div>
            )}
          </div>
        </div>

        {/* Printable Bill Area */}
        <div
          id="printable-bill"
          className="p-3 sm:p-5 md:p-6 overflow-y-auto print:p-0 print:m-0 bg-white flex-1 text-slate-950 font-sans"
        >
          {/* ========================================================================= */}
          {/* FORMAT 1: मुख्य A4 इनव्हॉइस (Standard A4 Invoice with Pending Details) */}
          {/* ========================================================================= */}
          {format === 'standard' && (
            <div className="max-w-3xl mx-auto border-2 border-slate-900 p-4 sm:p-6 rounded-lg bg-white shadow-sm print:border-2 print:border-black">
              
              {/* Main Shop Title Banner */}
              <div className="border-b-2 border-slate-900 pb-3 mb-3 text-center">
                <div className="flex items-center justify-center gap-2 mb-1">
                  <span className="text-2xl sm:text-3xl">🥬</span>
                  <h1 className="text-xl sm:text-3xl font-black text-emerald-900 tracking-tight">
                    {shopSettings.name}
                  </h1>
                </div>
                <p className="text-xs sm:text-sm font-extrabold text-emerald-800 tracking-wide">
                  {shopSettings.subtitle || 'सर्व प्रकारचे ताजे भाजीपाला, फळे, इंग्लिश व्हेजिटेबल्सचे होलसेल व्यापारी व अधिकृत पुरवठादार'}
                </p>
                <div className="flex items-center justify-center flex-wrap gap-x-4 gap-y-1 text-xs text-slate-700 font-semibold mt-1">
                  <span>📍 <strong>पत्ता:</strong> {shopSettings.address || 'जुना मोंढा / भाजी मार्केट, मानवत, जि. परभणी - ४३१५०५'}</span>
                  <span>📞 <strong>मोबाईल:</strong> {shopSettings.phone || '९८२२८५१४१०'} {shopSettings.phone2 ? `/ ${shopSettings.phone2}` : '/ ९४२२८७७५४३'}</span>
                </div>
              </div>

              {/* Bill Type & Details Ribbon */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-slate-800 rounded-lg p-3 bg-slate-50 mb-3 text-xs">
                {/* Left: Customer / Hotel Info */}
                <div className="space-y-1">
                  <div className="text-[10px] font-black text-emerald-900 uppercase tracking-wider border-b border-slate-300 pb-0.5">
                    बिल कोणास (BILLED TO / CUSTOMER DETAILS):
                  </div>
                  <p className="text-sm font-black text-slate-950">
                    👤 श्री. {customerName}
                  </p>
                  {hotelName && (
                    <p className="text-xs font-bold text-emerald-800 flex items-center gap-1">
                      🏨 हॉटेल / मेस / फर्म: <span className="font-extrabold">{hotelName}</span>
                    </p>
                  )}
                  <p className="text-slate-800">
                    📞 मोबाईल: <span className="font-bold font-mono text-slate-950">{phone}</span>
                  </p>
                  <p className="text-slate-700">
                    📍 पत्ता: <span className="font-medium">{address}</span>
                  </p>
                </div>

                {/* Right: Bill Info & Status */}
                <div className="space-y-1 sm:border-l sm:border-slate-300 sm:pl-3">
                  <div className="text-[10px] font-black text-emerald-900 uppercase tracking-wider border-b border-slate-300 pb-0.5 flex justify-between items-center">
                    <span>बिल माहिती (INVOICE DETAILS):</span>
                    <span className="font-bold px-2 py-0.2 bg-emerald-800 text-white rounded text-[10px]">
                      भाजीपाला बिल
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 font-semibold">बिल क्रमांक (Bill No):</span>
                    <span className="font-black font-mono text-sm text-emerald-900">#{order.id}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 font-semibold">तारीख (Date):</span>
                    <span className="font-bold text-slate-900">{dateFormatted}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-600 font-semibold">वेळ (Time):</span>
                    <span className="font-bold font-mono text-slate-800">
                      {new Date(order.createdAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-0.5">
                    <span className="text-slate-600 font-semibold">पेमेंट स्थिती:</span>
                    {isCurrentPaid ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-100 border border-emerald-400 text-emerald-900 text-[11px] font-black">
                        ✓ रक्कम जमा (PAID)
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded bg-rose-100 border border-rose-400 text-rose-900 text-[11px] font-black">
                        ⏳ बाकी (UNPAID)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Main Items Table */}
              <div className="border border-slate-800 rounded-lg overflow-hidden mb-3">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-emerald-800 text-white font-bold border-b border-slate-800 text-[11px]">
                      <th className="py-2 px-2.5 text-center w-10 border-r border-emerald-700">अ.क्र.</th>
                      <th className="py-2 px-3 border-r border-emerald-700">भाजीपाला / मालाचे नाव (Description)</th>
                      <th className="py-2 px-2.5 text-center border-r border-emerald-700 w-24">वर्गवारी</th>
                      <th className="py-2 px-3 text-right border-r border-emerald-700 w-24">प्रमाण (Qty)</th>
                      <th className="py-2 px-3 text-right border-r border-emerald-700 w-20">दर ₹</th>
                      <th className="py-2 px-3 text-right w-24">रक्कम ₹</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300">
                    {order.items.map((item, idx) => {
                      const p = productsCatalog.find(x => x.id === item.itemId);
                      const unit = item.unit || p?.unit || 'kg';
                      const mrUnit = getMarathiUnit(unit, 'mr');
                      const cat = p?.category || 'vegetables';
                      const catText = cat === 'vegetables' ? 'भाजीपाला' : cat === 'englishVegetables' ? 'इंग्लिश व्हेजिटेबल' : 'फळे';

                      return (
                        <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                          <td className="py-1.5 px-2.5 text-center font-mono text-slate-700 font-bold border-r border-slate-300">
                            {idx + 1}
                          </td>
                          <td className="py-1.5 px-3 font-bold text-slate-950 border-r border-slate-300">
                            <span className="mr-1.5">{p?.emoji || '🥬'}</span>
                            <span>{item.name?.mr || item.name?.en}</span>
                            {item.name?.en && item.name?.mr && (
                              <span className="text-[10px] text-slate-500 font-normal ml-1.5">
                                ({item.name.en})
                              </span>
                            )}
                          </td>
                          <td className="py-1.5 px-2.5 text-center text-slate-600 text-[11px] font-medium border-r border-slate-300">
                            {catText}
                          </td>
                          <td className="py-1.5 px-3 text-right font-bold text-slate-900 border-r border-slate-300">
                            {item.quantity} {mrUnit}
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono text-slate-800 border-r border-slate-300 font-semibold">
                            ₹{item.price}
                          </td>
                          <td className="py-1.5 px-3 text-right font-mono font-black text-slate-950">
                            ₹{item.total.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  {/* Table Total Summary Row */}
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-800 font-black text-slate-900">
                      <td colSpan={3} className="py-2 px-3 text-left border-r border-slate-300">
                        एकूण माल प्रकार: <span className="text-emerald-900">{order.items.length} आयटम्स</span>
                      </td>
                      <td className="py-2 px-3 text-right border-r border-slate-300">
                        {order.items.reduce((sum, i) => sum + i.quantity, 0)} नग/कि.
                      </td>
                      <td className="py-2 px-3 text-right border-r border-slate-300 text-[11px]">
                        चालू बिल:
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-black text-sm text-emerald-900">
                        ₹{currentBillAmount.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Financial Calculation & Ledger (ताळेबंद व हिशोब सारांश) */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-lg bg-emerald-50/70 border border-emerald-300 mb-3 text-xs">
                <div className="p-2 rounded bg-white border border-slate-300">
                  <p className="text-[10px] font-bold text-slate-600 uppercase">१. चालू बिल रक्कम (Current Bill)</p>
                  <p className="text-base font-black text-slate-950 mt-0.5">₹{currentBillAmount.toLocaleString('en-IN')}</p>
                  <p className="text-[10px] font-bold text-emerald-800 mt-0.5">
                    {isCurrentPaid ? '✓ भरणा जमा' : '⏳ चालू बाकी'}
                  </p>
                </div>

                <div className="p-2 rounded bg-white border border-slate-300">
                  <p className="text-[10px] font-bold text-amber-800 uppercase flex items-center gap-1">
                    <AlertCircle size={12} className="text-amber-600" /> २. मागील जुनी बाकी (Previous Due)
                  </p>
                  <p className="text-base font-black text-amber-950 mt-0.5">
                    ₹{previousPendingAmount.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    {previousPendingAmount > 0 ? `${prevUnpaidOrders.length} जुनी बिले बाकी` : 'मागील बाकी निरंक (Nil)'}
                  </p>
                </div>

                <div className="p-2 rounded bg-emerald-800 text-white border border-emerald-900 shadow-sm">
                  <p className="text-[10px] font-bold text-emerald-100 uppercase flex items-center gap-1">
                    <CheckCircle2 size={12} className="text-emerald-300" /> ३. एकूण देय बाकी (Total Outstanding)
                  </p>
                  <p className="text-lg font-black text-white mt-0.5">
                    ₹{totalOutstandingDue.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[10px] text-emerald-200 font-semibold mt-0.5">
                    {totalOutstandingDue === 0 ? 'खाते पूर्ण जमा आहे ✓' : 'अंतिम देय येणेबाकी रक्कम'}
                  </p>
                </div>
              </div>

              {/* Amount in Words & QR Code Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center border border-slate-300 rounded-lg p-3 bg-white mb-3 text-xs">
                <div className="sm:col-span-2 space-y-1.5">
                  <p className="text-slate-900 font-bold">
                    📝 अक्षरी रक्कम: <span className="font-extrabold text-emerald-900">{numberToMarathiWords(order.totalAmount)}</span>
                  </p>
                  <p className="text-[11px] text-slate-600 font-medium">
                    🙏 आपल्या सहकार्याबद्दल व विश्वासाबद्दल मनःपूर्वक धन्यवाद!
                  </p>
                </div>

                {/* QR Code / Payment Box */}
                {showQRCode && qrCodeUrl && (
                  <div className="sm:border-l sm:border-slate-300 sm:pl-3 text-center flex flex-col items-center justify-center">
                    <p className="text-[10px] font-black text-emerald-900 uppercase mb-1">
                      📱 UPI ने पेमेंट करा
                    </p>
                    <img
                      src={qrCodeUrl}
                      alt="Payment QR Code"
                      className="w-20 h-20 rounded border border-slate-400 p-0.5 bg-white shadow-sm"
                    />
                    <p className="text-[9px] font-bold text-slate-700 mt-1 font-mono">
                      {shopSettings.upiId || 'vaibhav@upi'}
                    </p>
                  </div>
                )}
              </div>

              {/* Signatures & Stamp Section */}
              <div className="border-t-2 border-slate-900 pt-4 flex items-end justify-between text-xs text-slate-800">
                <div className="text-center w-40">
                  <div className="h-10 border-b border-dashed border-slate-400 mb-1" />
                  <p className="font-bold text-slate-900">ग्राहकाची सही</p>
                  <p className="text-[10px] text-slate-500">(Customer's Signature)</p>
                </div>

                <div className="text-center w-52">
                  <div className="h-10 border-b border-dashed border-slate-400 mb-1" />
                  <p className="font-extrabold text-emerald-900">{shopSettings.name}</p>
                  <p className="text-[10px] text-slate-600 font-bold">अधिकृत स्वाक्षरी / प्रोप्रायटर</p>
                </div>
              </div>

            </div>
          )}

          {/* ========================================================================= */}
          {/* FORMAT 2: डिलिव्हरी चालान (Delivery Challan) */}
          {/* STRICT REQUIREMENT: Only S.No (अ.क्र.), Item Description (भाजीपाला/मालाचा तपशील), */}
          {/* and Weight/Quantity (वजन/प्रमाण). NO Prices/Rates, NO Driver, NO Hotel, NO Vehicle! */}
          {/* ========================================================================= */}
          {format === 'challan' && (
            <div className="max-w-3xl mx-auto border-2 border-slate-900 p-4 sm:p-6 rounded-lg bg-white shadow-sm print:border-2 print:border-black">
              
              {/* Challan Header Banner */}
              <div className="border-b-2 border-slate-900 pb-3 mb-3">
                <div className="flex justify-between items-start flex-wrap gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">🚚</span>
                      <h1 className="text-2xl font-black text-emerald-900">{shopSettings.name}</h1>
                    </div>
                    <p className="text-xs font-bold text-emerald-800">
                      भाजीपाला व फळे डिलिव्हरी चालान (Delivery Challan)
                    </p>
                    <p className="text-[11px] text-slate-600 font-medium">
                      📍 {shopSettings.address} | 📞 संपर्क: {shopSettings.phone}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="inline-block px-3 py-1 rounded bg-slate-900 text-white text-xs font-black uppercase tracking-wider">
                      डिलिव्हरी चालान
                    </span>
                    <p className="text-xs font-mono font-bold mt-1 text-slate-900">चालान क्र.: #CH-{order.id}</p>
                    <p className="text-xs text-slate-700 font-semibold">दिनांक: {dateFormatted}</p>
                  </div>
                </div>
              </div>

              {/* Customer Info (Clean: No Hotel Name, No Driver Name, No Vehicle No) */}
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-300 mb-3 text-xs flex justify-between items-center flex-wrap gap-2">
                <div>
                  <p className="text-[10px] text-slate-500 font-bold uppercase">ग्राहक नाव (Customer Name):</p>
                  <p className="text-sm font-black text-slate-950 mt-0.5">👤 {customerName}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-500 font-bold uppercase">संपर्क मोबाईल:</p>
                  <p className="font-bold text-slate-900 mt-0.5 font-mono">📞 {phone}</p>
                </div>
              </div>

              {/* Challan Goods Table: EXACTLY S.No, Item Description, and Weight/Quantity */}
              <div className="border border-slate-800 rounded-lg overflow-hidden mb-3 text-xs">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-900 text-white font-bold border-b border-slate-800 text-[11px]">
                      <th className="py-2 px-3 text-center w-12 border-r border-slate-700">अ.क्र.</th>
                      <th className="py-2 px-4 border-r border-slate-700">भाजीपाला / मालाचा तपशील (Item Description)</th>
                      <th className="py-2 px-4 text-right border-r border-slate-700 w-36">वजन / प्रमाण (Weight / Qty)</th>
                      <th className="py-2 px-3 text-center w-20">पोच (✓)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-300">
                    {order.items.map((item, idx) => {
                      const p = productsCatalog.find(x => x.id === item.itemId);
                      const unit = item.unit || p?.unit || 'kg';
                      const mrUnit = getMarathiUnit(unit, 'mr');
                      return (
                        <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                          <td className="py-2 px-3 text-center font-mono text-slate-700 font-bold border-r border-slate-300">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-4 font-bold text-slate-950 border-r border-slate-300">
                            <span className="mr-2">{p?.emoji || '🥬'}</span>
                            <span className="text-sm">{item.name?.mr || item.name?.en}</span>
                            {item.name?.en && item.name?.mr && (
                              <span className="text-[10px] text-slate-500 font-normal ml-2">
                                ({item.name.en})
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-4 text-right font-black text-slate-950 text-sm border-r border-slate-300">
                            {item.quantity} {mrUnit}
                          </td>
                          <td className="py-2 px-3 text-center text-slate-400 font-mono">
                            [ &nbsp; ]
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 border-t-2 border-slate-800 font-black text-slate-900">
                      <td colSpan={2} className="py-2 px-4 text-left border-r border-slate-300">
                        एकूण माल प्रकार: <span className="text-emerald-900">{order.items.length} आयटम्स</span>
                      </td>
                      <td className="py-2 px-4 text-right border-r border-slate-300 text-sm">
                        एकूण प्रमाण: {order.items.reduce((s, i) => s + i.quantity, 0)} नग/कि.
                      </td>
                      <td className="py-2 px-3 text-center text-[10px]">
                        ✓
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Signatures for Confirmation */}
              <div className="grid grid-cols-2 gap-8 border-t-2 border-slate-900 pt-5 text-xs">
                <div className="text-center">
                  <div className="h-10 border-b border-dashed border-slate-400 mb-1 max-w-[200px] mx-auto" />
                  <p className="font-extrabold text-slate-900">{shopSettings.name}</p>
                  <p className="text-[10px] text-slate-600">माल रवाना करणारा (Dispatched By)</p>
                </div>

                <div className="text-center">
                  <div className="h-10 border-b border-dashed border-slate-400 mb-1 max-w-[200px] mx-auto" />
                  <p className="font-extrabold text-slate-900">ग्राहक स्वाक्षरी / शिक्का</p>
                  <p className="text-[10px] text-slate-600 font-bold">माल सुस्थितीत मिळाला (Receiver's Signature)</p>
                </div>
              </div>

            </div>
          )}
        </div>

        {/* Modal Bottom Footer Actions */}
        <div className="print:hidden p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between flex-wrap gap-3">
          <div className="text-xs text-slate-500 flex items-center gap-2">
            <span className="font-semibold text-slate-700">सध्याचा फॉरमॅट:</span>
            <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold">
              {format === 'standard' ? '१. मुख्य इनव्हॉइस बिल' : '२. डिलिव्हरी चालान'}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={exportingPdf}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-rose-400 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
            >
              <Download size={14} className={exportingPdf ? 'animate-bounce' : ''} />
              <span>{exportingPdf ? 'PDF तयार होत आहे...' : 'PDF डाऊनलोड'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadExcel}
              disabled={exportingExcel}
              className="px-3.5 py-2 rounded-xl bg-green-700 hover:bg-green-600 disabled:bg-green-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
            >
              <Download size={14} />
              <span>{exportingExcel ? 'Excel तयार होत आहे...' : 'Excel डाऊनलोड'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
            >
              <Printer size={14} />
              <span>प्रिंट</span>
            </button>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
            >
              <MessageCircle size={14} />
              <span>व्हॉट्सॲप पाठवा</span>
            </a>
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-bold transition-all"
            >
              बंद करा
            </button>
          </div>
        </div>

      </div>
    </div>
  );
}
