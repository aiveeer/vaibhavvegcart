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
import { generateExcelReport } from '../export-utils';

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

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadExcel = async () => {
    try {
      setExportingExcel(true);
      if (format === 'challan') {
        // Excel for Delivery Challan (No prices/amounts, only S.No, Item, Weight/Quantity)
        const titleRows: (string | number)[][] = [
          [`${shopSettings.name} - डिलिव्हरी चालान (Delivery Challan)`],
          [`पत्ता: ${shopSettings.address} | संपर्क: ${shopSettings.phone}`],
          [`चालान क्र.: #CH-${order.id} | दिनांक: ${dateFormatted}`],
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
          fileName: `Challan-${order.id}.xlsx`,
        });
      } else {
        // Excel for Main Invoice Bill (Includes items, rates, totals, and pending status)
        const titleRows: (string | number)[][] = [
          [`${shopSettings.name} - भाजीपाला बिल (Invoice)`],
          [`${shopSettings.subtitle || 'ताजा भाजीपाला, इंग्लिश व्हेजिटेबल्स व फळे पुरवठादार'}`],
          [`पत्ता: ${shopSettings.address} | संपर्क: ${shopSettings.phone}`],
          [`बिल क्र.: #${order.id} | दिनांक: ${dateFormatted}`],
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
          fileName: `Bill-${order.id}.xlsx`,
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

              {/* Excel Download Button */}
              <button
                type="button"
                onClick={handleDownloadExcel}
                disabled={exportingExcel}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-green-700 hover:bg-green-600 text-white text-xs font-bold shadow transition-all active:scale-95"
                title="Excel फाईल डाऊनलोड करा"
              >
                <Download size={13} />
                <span>{exportingExcel ? 'डाऊनलोड...' : 'Excel'}</span>
              </button>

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

              {/* Print Button */}
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/20 transition-all active:scale-95"
                title="बिल प्रिंट करा"
              >
                <Printer size={14} />
                <span>प्रिंट / PDF</span>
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
          className="p-4 sm:p-6 md:p-8 overflow-y-auto print:p-0 print:m-0 bg-white flex-1"
        >
          {/* ========================================================================= */}
          {/* FORMAT 1: मुख्य A4 इनव्हॉइस (Standard A4 Invoice with Pending Details) */}
          {/* ========================================================================= */}
          {format === 'standard' && (
            <div className="max-w-3xl mx-auto">
              {/* Header: Company & Supplier Details */}
              <div className="border-b-2 border-slate-900 pb-5 mb-5">
                <div className="flex items-start justify-between flex-wrap gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="text-3xl">🥬</span>
                      <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                        {shopSettings.name}
                      </h1>
                      <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-900 text-[10px] font-extrabold uppercase tracking-wider">
                        भाजीपाला व फळे
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-emerald-800">
                      {shopSettings.subtitle || 'ताजा भाजीपाला, इंग्लिश व्हेजिटेबल्स व फळे अधिकृत पुरवठादार'}
                    </p>
                    <p className="text-xs text-slate-700 font-medium max-w-md flex items-center gap-1.5">
                      <MapPin size={13} className="text-emerald-700 flex-shrink-0" />
                      <span><strong>पत्ता:</strong> {shopSettings.address}</span>
                    </p>
                    <p className="text-xs text-slate-700 font-semibold flex items-center gap-3">
                      <span>📞 <strong>संपर्क:</strong> {shopSettings.phone} {shopSettings.phone2 ? `/ ${shopSettings.phone2}` : ''}</span>
                    </p>
                  </div>

                  <div className="text-left sm:text-right border-l-2 sm:border-l-0 pl-3 sm:pl-0 border-emerald-500">
                    <div className="inline-block px-3 py-1 rounded-lg bg-emerald-700 text-white text-xs font-black tracking-wider uppercase mb-2">
                      भाजीपाला बिल / INVOICE
                    </div>
                    <p className="text-xs text-slate-500">बिल क्रमांक (Bill No):</p>
                    <p className="text-base sm:text-lg font-black font-mono text-emerald-700">#{order.id}</p>
                    <p className="text-xs text-slate-500 mt-1">दिनांक (Date):</p>
                    <p className="text-xs font-bold text-slate-800">{dateFormatted}</p>
                    <div className="mt-2">
                      {isCurrentPaid ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-black">
                          ✓ रक्कम जमा (PAID)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-800 text-[11px] font-black">
                          ⏳ बाकी (UNPAID)
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Bill To & QR Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 mb-6 text-xs">
                {/* Customer Details */}
                <div className="space-y-1.5">
                  <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    बिल कोणास (Billed To):
                  </p>
                  <p className="text-slate-900 text-sm font-extrabold">
                    👤 ग्राहक नाव: <span className="text-slate-950 font-black">{customerName}</span>
                  </p>
                  {hotelName && (
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
                      <Building2 size={14} className="text-emerald-600 flex-shrink-0" />
                      <span>हॉटेल / फर्म: {hotelName}</span>
                    </div>
                  )}
                  <p className="text-slate-700 flex items-center gap-1.5">
                    <Phone size={13} className="text-slate-400" />
                    <span>मोबाईल: <span className="font-semibold text-slate-900">{phone}</span></span>
                  </p>
                  <p className="text-slate-600 flex items-start gap-1.5">
                    <MapPin size={13} className="text-slate-400 mt-0.5 flex-shrink-0" />
                    <span>पत्ता: {address}</span>
                  </p>
                </div>

                {/* QR Code section */}
                <div className="sm:border-l sm:border-slate-200 sm:pl-4 flex items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                      <QrCode size={12} className="text-emerald-600" />
                      <span>डिजिटल पेमेंट (UPI Payment):</span>
                    </p>
                    <p className="text-slate-700 font-medium">गुगल पे / फोनपे / पेटीएम द्वारे स्कॅन करून पेमेंट करू शकता.</p>
                    {shopSettings.upiId && (
                      <p className="text-slate-600 pt-0.5">UPI ID: <span className="font-mono font-bold text-emerald-800">{shopSettings.upiId}</span></p>
                    )}
                  </div>

                  {showQRCode && qrCodeUrl && (
                    <div className="text-center flex-shrink-0">
                      <img
                        src={qrCodeUrl}
                        alt="Payment QR Code"
                        className="w-20 h-20 rounded-lg border border-slate-300 p-0.5 bg-white shadow-sm mx-auto object-contain"
                      />
                      <span className="text-[9px] font-extrabold text-emerald-800 block mt-0.5">
                        स्कॅन करून भरा
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Items Table */}
              <div className="rounded-xl border border-slate-300 overflow-hidden mb-5">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                      <th className="py-2.5 px-3 text-center w-12 border-r border-slate-200">अ.क्र.</th>
                      <th className="py-2.5 px-3 border-r border-slate-200">भाजीपाला / मालाचे नाव (Description)</th>
                      <th className="py-2.5 px-3 text-center border-r border-slate-200">वर्गवारी</th>
                      <th className="py-2.5 px-3 text-right border-r border-slate-200">प्रमाण (Qty)</th>
                      <th className="py-2.5 px-3 text-right border-r border-slate-200">दर ₹ (Rate)</th>
                      <th className="py-2.5 px-3 text-right">एकूण रक्कम ₹ (Amount)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {order.items.map((item, idx) => {
                      const p = productsCatalog.find(x => x.id === item.itemId);
                      const unit = item.unit || p?.unit || 'kg';
                      const mrUnit = getMarathiUnit(unit, 'mr');
                      const cat = p?.category || 'vegetables';
                      const catText = cat === 'vegetables' ? 'भाजीपाला' : cat === 'englishVegetables' ? 'इंग्लिश व्हेजिटेबल' : 'फळे';

                      return (
                        <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/60'}>
                          <td className="py-2 px-3 text-center font-mono text-slate-500 border-r border-slate-200">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-900 border-r border-slate-200">
                            <span className="mr-1.5">{p?.emoji || '🥬'}</span>
                            <span>{item.name?.mr || item.name?.en}</span>
                            {item.name?.en && item.name?.mr && (
                              <span className="text-[10px] text-slate-400 font-normal ml-1.5">
                                ({item.name.en})
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-center text-slate-500 text-[11px] border-r border-slate-200">
                            {catText}
                          </td>
                          <td className="py-2 px-3 text-right font-medium text-slate-800 border-r border-slate-200">
                            {item.quantity} {mrUnit}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-700 border-r border-slate-200">
                            ₹{item.price}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">
                            ₹{item.total.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Outstanding / Pending Balance Summary Card */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-2xl bg-slate-50 border border-slate-200 mb-5 text-xs">
                <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-sm">
                  <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">चालू बिल रक्कम</p>
                  <p className="text-base font-extrabold text-slate-900 mt-0.5">₹{currentBillAmount.toLocaleString('en-IN')}</p>
                  <span className={`inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded ${isCurrentPaid ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                    {isCurrentPaid ? '✓ जमा (PAID)' : '⏳ बाकी (UNPAID)'}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-white border border-slate-200 shadow-sm">
                  <p className="text-[10px] font-bold text-amber-700 uppercase tracking-wider flex items-center gap-1">
                    <AlertCircle size={12} className="text-amber-600" /> मागील जुनी बाकी (Pending)
                  </p>
                  <p className="text-base font-extrabold text-amber-900 mt-0.5">
                    ₹{previousPendingAmount.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[10px] text-slate-500 mt-1">
                    {previousPendingAmount > 0 ? `${prevUnpaidOrders.length} जुनी बिले बाकी` : 'मागील बाकी नाही ✓'}
                  </p>
                </div>

                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-300 shadow-sm">
                  <p className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider flex items-center gap-1">
                    <CheckCircle2 size={12} className="text-emerald-700" /> एकूण देय बाकी रक्कम
                  </p>
                  <p className="text-lg font-black text-emerald-950 mt-0.5">
                    ₹{totalOutstandingDue.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[10px] text-emerald-800 font-semibold mt-1">
                    {totalOutstandingDue === 0 ? 'पूर्ण रक्कम जमा झाली आहे' : 'देय बाकी रक्कम'}
                  </p>
                </div>
              </div>

              {/* Total & Summary Block */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 mb-6">
                <div className="space-y-1.5 text-xs text-slate-700">
                  <p>📦 एकूण माल प्रकार (Total Items): <span className="font-bold text-slate-900">{order.items.length}</span></p>
                  <p>⚖️ एकूण वजन/नग (Total Quantity): <span className="font-bold text-slate-900">{order.items.reduce((sum, i) => sum + i.quantity, 0)}</span></p>
                  <p className="text-emerald-950 font-semibold pt-1">
                    📝 अक्षरी: <span className="font-bold">{numberToMarathiWords(order.totalAmount)}</span>
                  </p>
                </div>

                <div className="text-left sm:text-right border-t sm:border-t-0 pt-2 sm:pt-0">
                  <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    चालू बिल एकूण (Current Total)
                  </p>
                  <p className="text-2xl sm:text-3xl font-black text-emerald-800 tracking-tight">
                    ₹{order.totalAmount.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>

              {/* Simplified Footer */}
              <div className="border-t border-slate-300 pt-4 flex items-end justify-between text-xs text-slate-600">
                <div className="space-y-1 max-w-sm">
                  <p className="font-bold text-emerald-800 text-sm">
                    🙏 आपल्या विश्वासाबद्दल व सहकार्याबद्दल मनःपूर्वक धन्यवाद!
                  </p>
                  <p className="text-slate-500 text-[11px]">
                    {shopSettings.name} — {shopSettings.address}
                  </p>
                </div>

                <div className="text-center">
                  <div className="h-10 border-b border-dashed border-slate-400 mb-1 w-44 mx-auto" />
                  <p className="font-bold text-slate-900">{shopSettings.name}</p>
                  <p className="text-[10px] text-slate-400">अधिकृत स्वाक्षरी / शिक्का</p>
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
            <div className="max-w-3xl mx-auto">
              {/* Challan Header Banner */}
              <div className="border-b-2 border-emerald-700 pb-4 mb-4">
                <div className="flex justify-between items-start flex-wrap gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">🚚</span>
                      <h1 className="text-2xl font-black text-slate-900">{shopSettings.name}</h1>
                    </div>
                    <p className="text-xs font-bold text-emerald-800">
                      भाजीपाला व फळे डिलिव्हरी चालान
                    </p>
                    <p className="text-[11px] text-slate-500">{shopSettings.address} | संपर्क: {shopSettings.phone}</p>
                  </div>

                  <div className="text-right">
                    <span className="inline-block px-3 py-1 rounded-lg bg-emerald-700 text-white text-xs font-black uppercase tracking-wider">
                      डिलिव्हरी चालान / DELIVERY CHALLAN
                    </span>
                    <p className="text-xs font-mono font-bold mt-1 text-slate-800">चालान क्र.: #CH-{order.id}</p>
                    <p className="text-xs text-slate-600">दिनांक: {dateFormatted}</p>
                  </div>
                </div>
              </div>

              {/* Customer Info (Clean: No Hotel Name, No Driver Name, No Vehicle No) */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 mb-5 text-xs flex justify-between items-center flex-wrap gap-2">
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">ग्राहक तपशील (Customer Info):</p>
                  <p className="text-sm font-black text-slate-900 mt-0.5">👤 {customerName}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-400 font-bold uppercase">संपर्क मोबाईल:</p>
                  <p className="font-bold text-slate-800 mt-0.5">📞 {phone}</p>
                </div>
              </div>

              {/* Challan Goods Table: EXACTLY S.No, Item Description, and Weight/Quantity */}
              <div className="rounded-xl border border-slate-300 overflow-hidden mb-5 text-xs">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                      <th className="py-2.5 px-3 text-center w-14 border-r border-slate-200">अ.क्र.</th>
                      <th className="py-2.5 px-4 border-r border-slate-200">भाजीपाला / मालाचा तपशील (Item Description)</th>
                      <th className="py-2.5 px-4 text-right border-r border-slate-200 w-36">वजन / प्रमाण (Weight / Qty)</th>
                      <th className="py-2.5 px-3 text-center w-20">पोच (✓)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {order.items.map((item, idx) => {
                      const p = productsCatalog.find(x => x.id === item.itemId);
                      const unit = item.unit || p?.unit || 'kg';
                      const mrUnit = getMarathiUnit(unit, 'mr');
                      return (
                        <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                          <td className="py-2.5 px-3 text-center font-mono text-slate-500 border-r border-slate-200">
                            {idx + 1}
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-slate-900 border-r border-slate-200">
                            <span className="mr-2">{p?.emoji || '🥬'}</span>
                            <span className="text-sm">{item.name?.mr || item.name?.en}</span>
                            {item.name?.en && item.name?.mr && (
                              <span className="text-[10px] text-slate-400 font-normal ml-2">
                                ({item.name.en})
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-4 text-right font-bold text-slate-900 text-sm border-r border-slate-200">
                            {item.quantity} {mrUnit}
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-300 font-mono">
                            [ &nbsp; ]
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Challan Summary (NO amounts or prices) */}
              <div className="flex justify-between items-center p-3.5 rounded-xl bg-slate-100 border border-slate-300 mb-6 text-xs">
                <div>
                  <p className="font-bold text-slate-800">एकूण मालाचे प्रकार: {order.items.length} प्रकार</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-extrabold text-slate-900">
                    एकूण प्रमाण: {order.items.reduce((s, i) => s + i.quantity, 0)}
                  </p>
                </div>
              </div>

              {/* Signatures for Confirmation */}
              <div className="grid grid-cols-2 gap-8 border-t border-slate-300 pt-6 text-xs">
                <div className="text-center">
                  <div className="h-12 border-b border-dashed border-slate-400 mb-1 max-w-[200px] mx-auto" />
                  <p className="font-bold text-slate-900">{shopSettings.name}</p>
                  <p className="text-[10px] text-slate-500">माल रवाना करणारा (Dispatched By)</p>
                </div>

                <div className="text-center">
                  <div className="h-12 border-b border-dashed border-slate-400 mb-1 max-w-[200px] mx-auto" />
                  <p className="font-bold text-slate-900">ग्राहक स्वाक्षरी / शिक्का</p>
                  <p className="text-[10px] text-slate-500">माल सुस्थितीत मिळाला (Receiver's Signature)</p>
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
              onClick={handleDownloadExcel}
              disabled={exportingExcel}
              className="px-3.5 py-2 rounded-xl bg-green-700 hover:bg-green-600 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
            >
              <Download size={14} />
              <span>Excel डाऊनलोड</span>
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
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm active:scale-95"
            >
              <Printer size={14} />
              <span>प्रिंट / सेव्ह</span>
            </button>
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
