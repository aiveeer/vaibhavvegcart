import React, { useState, useEffect } from 'react';
import {
  X,
  Printer,
  Copy,
  Check,
  Building2,
  Phone,
  IndianRupee,
  MapPin,
  MessageCircle,
  QrCode,
  Receipt,
  Truck,
  FileSpreadsheet,
  BadgeCheck,
  CreditCard,
  SlidersHorizontal,
  ChevronDown
} from 'lucide-react';
import QRCode from 'qrcode';
import { Order, User, products as allProducts } from '../store';

export type BillFormatType = 'standard' | 'thermal' | 'challan';

interface MarathiInvoiceModalProps {
  order: Order;
  customer?: User;
  onClose: () => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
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
export function getWhatsAppBillText(order: Order, customer?: User, format: BillFormatType = 'standard'): string {
  const hotelName = order.hotelName || customer?.hotelName || '—';
  const customerName = order.userName || customer?.name || 'ग्राहक';
  const phone = order.userPhone || customer?.phone || '—';
  const dateFormatted = formatMarathiDate(order.date);
  const paymentText = order.paymentStatus === 'paid' ? '✅ जमा (PAID)' : '⏳ बाकी (UNPAID)';

  const itemsList = order.items
    .map((item, idx) => {
      const p = allProducts.find(x => x.id === item.itemId);
      const unit = p?.unit || 'kg';
      const mrUnit = unit === 'kg' ? 'किलो' : unit === 'bunch' ? 'जुडी' : unit === 'piece' ? 'नग' : unit;
      const mrName = item.name?.mr || item.name?.en || 'भाजी';
      return `${idx + 1}. *${mrName}* - ${item.quantity} ${mrUnit} × ₹${item.price} = *₹${item.total}*`;
    })
    .join('\n');

  if (format === 'challan') {
    return `🚚 *फ्रेशव्हेजकार्ट - डिलिव्हरी चालान / पोच पावती* 🚚
━━━━━━━━━━━━━━━━━━━━
📄 *चालान क्र.:* #CH-${order.id}
📅 *दिनांक:* ${dateFormatted}
🏨 *हॉटेलचे नाव:* *${hotelName}*
👤 *ग्राहक:* ${customerName}
📱 *मोबाईल:* ${phone}
━━━━━━━━━━━━━━━━━━━━
📦 *डिलिव्हरी माल यादी:*

${itemsList}

━━━━━━━━━━━━━━━━━━━━
📦 *एकूण आयटम्स:* ${order.items.length}
⚖️ *एकूण नग/वजन:* ${order.items.reduce((s, i) => s + i.quantity, 0)}
💰 *एकूण रक्कम:* *₹${order.totalAmount.toLocaleString('en-IN')}*
━━━━━━━━━━━━━━━━━━━━
🚚 *डिलिव्हरी सुस्थितीत मिळाली.*
🙏 *धन्यवाद! - फ्रेशव्हेजकार्ट पुणे*`;
  }

  return `🥬 *फ्रेशव्हेजकार्ट - भाजीपाला बिल* 🥬
ताजा भाजीपाला, इंग्लिश व्हेजिटेबल्स व फळे घाऊक पुरवठादार
━━━━━━━━━━━━━━━━━━━━
📄 *बिल क्र.:* #${order.id}
📅 *दिनांक:* ${dateFormatted}
🏨 *हॉटेलचे नाव:* *${hotelName}*
👤 *ग्राहक:* ${customerName}
📱 *मोबाईल:* ${phone}
━━━━━━━━━━━━━━━━━━━━
🛒 *मालाची सविस्तर यादी:*

${itemsList}

━━━━━━━━━━━━━━━━━━━━
📦 *एकूण आयटम्स:* ${order.items.length}
💰 *एकूण बिल रक्कम:* *₹${order.totalAmount.toLocaleString('en-IN')}*
💳 *पेमेंट स्थिती:* ${paymentText}
📝 *अक्षरी:* ${numberToMarathiWords(order.totalAmount)}
━━━━━━━━━━━━━━━━━━━━
🏦 *बँक तपशील:*
बँक: स्टेट बँक ऑफ इंडिया (SBI)
खाते क्र.: 987654321012 | IFSC: SBIN0001234
UPI ID: freshvegekart@upi
━━━━━━━━━━━━━━━━━━━━
🙏 *आपल्या सहकार्याबद्दल मनःपूर्वक धन्यवाद!*
📞 *संपर्क:* 9876543210 (मार्केट यार्ड, पुणे)`;
}

export default function MarathiInvoiceModal({
  order,
  customer,
  onClose,
  showToast
}: MarathiInvoiceModalProps) {
  // Available Bill Formats
  const [format, setFormat] = useState<BillFormatType>('standard');
  const [showBankDetails, setShowBankDetails] = useState<boolean>(true);
  const [showQRCode, setShowQRCode] = useState<boolean>(true);
  const [vehicleNo, setVehicleNo] = useState<string>('MH-12-AB-5678');
  const [driverName, setDriverName] = useState<string>('संतोष शिंदे');
  const [cratesCount, setCratesCount] = useState<number>(Math.ceil(order.items.length * 1.5));
  const [copied, setCopied] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');

  const hotelName = order.hotelName || customer?.hotelName || 'हॉटेल ग्राहक';
  const customerName = order.userName || customer?.name || 'ग्राहक';
  const phone = order.userPhone || customer?.phone || '—';
  const address = customer?.address || 'मार्केट यार्ड परिसर, पुणे';
  const dateFormatted = formatMarathiDate(order.date);

  // Generate UPI QR Code URL
  useEffect(() => {
    const upiUri = `upi://pay?pa=freshvegekart@upi&pn=Freshvegekart&am=${order.totalAmount}&cu=INR&tn=Bill-${order.id}`;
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
  }, [order.id, order.totalAmount]);

  const waText = getWhatsAppBillText(order, customer, format);
  const cleanPhone = phone.replace(/[^0-9]/g, '');
  const waUrl = cleanPhone.length === 10
    ? `https://api.whatsapp.com/send?phone=91${cleanPhone}&text=${encodeURIComponent(waText)}`
    : `https://api.whatsapp.com/send?text=${encodeURIComponent(waText)}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(waText);
    setCopied(true);
    if (showToast) {
      showToast('📋 बिल मेसेज कॉपी झाला!', 'success');
    }
    setTimeout(() => setCopied(false), 2500);
  };

  const handlePrint = () => {
    window.print();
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
                  <span>बिल व इनव्हॉइस व्यवस्थापन</span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                    #{order.id}
                  </span>
                </h2>
                <p className="text-xs text-slate-400">{hotelName} • {dateFormatted}</p>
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
                <span className="hidden sm:inline">व्हॉट्सॲपवर पाठवा</span>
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

          {/* Format Selector Tabs */}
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
                <span>१. व्यावसायिक इनव्हॉइस (A4)</span>
              </button>

              <button
                type="button"
                onClick={() => setFormat('thermal')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                  format === 'thermal'
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
              >
                <Receipt size={13} />
                <span>२. थर्मल पावती (80mm)</span>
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
                <span>३. डिलिव्हरी चालान (Challan)</span>
              </button>
            </div>

            {/* Format Customization Switches */}
            <div className="flex items-center gap-3 text-xs text-slate-300">
              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showBankDetails}
                  onChange={(e) => setShowBankDetails(e.target.checked)}
                  className="rounded accent-emerald-500 w-3.5 h-3.5"
                />
                <span>बँक तपशील</span>
              </label>

              <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showQRCode}
                  onChange={(e) => setShowQRCode(e.target.checked)}
                  className="rounded accent-emerald-500 w-3.5 h-3.5"
                />
                <span>UPI QR कोड</span>
              </label>
            </div>
          </div>
        </div>

        {/* Printable Bill Area */}
        <div
          id="printable-bill"
          className={`p-4 sm:p-6 md:p-8 overflow-y-auto print:p-0 print:m-0 bg-white flex-1 ${
            format === 'thermal' ? 'thermal-print-mode max-w-md mx-auto' : ''
          }`}
        >
          {/* ========================================================================= */}
          {/* FORMAT 1: व्यावसायिक A4 टॅक्स इनव्हॉइस (Standard A4 GST / Commercial Tax Invoice) */}
          {/* ========================================================================= */}
          {format === 'standard' && (
            <div className="max-w-3xl mx-auto">
              {/* Header: Company & Tax Details */}
              <div className="border-b-2 border-slate-900 pb-5 mb-5">
                <div className="flex items-start justify-between flex-wrap gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                      <span className="text-3xl">🥬</span>
                      <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                        फ्रेशव्हेजकार्ट
                      </h1>
                      <span className="px-2.5 py-0.5 rounded-md bg-emerald-100 border border-emerald-300 text-emerald-900 text-[10px] font-extrabold uppercase tracking-wider">
                        घाऊक पुरवठा
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm font-bold text-emerald-800">
                      ताजा भाजीपाला, इंग्लिश व्हेजिटेबल्स व फळे अधिकृत पुरवठादार
                    </p>
                    <p className="text-xs text-slate-600 max-w-md">
                      पत्ता: शॉप नं. २४, मुख्य मार्केट यार्ड, गेट क्र. २ जवळ, गुलटेकडी, पुणे - ४११०३७
                    </p>
                    <p className="text-xs text-slate-700 font-semibold flex items-center gap-3">
                      <span>📞 ९८७६५४३२१० / ९८२२००११२२</span>
                      <span>•</span>
                      <span>GSTIN: 27AABCF1234F1Z8</span>
                    </p>
                  </div>

                  <div className="text-left sm:text-right border-l-2 sm:border-l-0 pl-3 sm:pl-0 border-emerald-500">
                    <div className="inline-block px-3 py-1 rounded-lg bg-slate-900 text-white text-xs font-black tracking-wider uppercase mb-2">
                      टॅक्स इनव्हॉइस / TAX INVOICE
                    </div>
                    <p className="text-xs text-slate-500">बिल क्रमांक (Invoice No):</p>
                    <p className="text-base sm:text-lg font-black font-mono text-emerald-700">#{order.id}</p>
                    <p className="text-xs text-slate-500 mt-1">बिल दिनांक (Date):</p>
                    <p className="text-xs font-bold text-slate-800">{dateFormatted}</p>
                    <div className="mt-2">
                      {order.paymentStatus === 'paid' ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 text-[11px] font-black">
                          ✓ देय रक्कम जमा (PAID)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-800 text-[11px] font-black">
                          ⏳ देय बाकी (UNPAID)
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Bill To & Supplier Bank / QR Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 mb-6 text-xs">
                {/* Customer / Hotel Details */}
                <div className="space-y-1.5">
                  <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                    बिल कोणास (Billed To):
                  </p>
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                    <Building2 size={16} className="text-emerald-600 flex-shrink-0" />
                    <span>{hotelName}</span>
                  </div>
                  <p className="text-slate-700">
                    👤 ग्राहक प्रतिनिधी: <span className="font-bold text-slate-900">{customerName}</span>
                  </p>
                  <p className="text-slate-700 flex items-center gap-1.5">
                    <Phone size={13} className="text-slate-400" />
                    <span>मोबाईल: <span className="font-semibold text-slate-900">{phone}</span></span>
                  </p>
                  <p className="text-slate-600 flex items-start gap-1.5">
                    <MapPin size={13} className="text-slate-400 mt-0.5 flex-shrink-0" />
                    <span>पत्ता: {address}</span>
                  </p>
                </div>

                {/* Bank Details & QR */}
                <div className="sm:border-l sm:border-slate-200 sm:pl-4 flex items-start justify-between gap-3">
                  {showBankDetails && (
                    <div className="space-y-1">
                      <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider flex items-center gap-1">
                        <CreditCard size={11} className="text-emerald-600" />
                        <span>बँक व पेमेंट माहिती (Bank & UPI):</span>
                      </p>
                      <p className="font-bold text-slate-800">स्टेट बँक ऑफ इंडिया (SBI)</p>
                      <p className="text-slate-600">खाते क्र.: <span className="font-mono font-bold text-slate-900">987654321012</span></p>
                      <p className="text-slate-600">IFSC कोड: <span className="font-mono font-bold text-slate-900">SBIN0001234</span></p>
                      <p className="text-slate-600">UPI ID: <span className="font-mono font-bold text-emerald-800">freshvegekart@upi</span></p>
                      <p className="text-[10px] text-slate-400 pt-0.5">गुगल पे / फोनपे / पेटीएम द्वारे पेमेंट स्वीकारले जाते.</p>
                    </div>
                  )}

                  {showQRCode && qrCodeUrl && (
                    <div className="text-center flex-shrink-0">
                      <img
                        src={qrCodeUrl}
                        alt="UPI Payment QR Code"
                        className="w-20 h-20 rounded-lg border border-slate-300 p-0.5 bg-white shadow-sm mx-auto"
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
                      const p = allProducts.find(x => x.id === item.itemId);
                      const unit = p?.unit || 'kg';
                      const mrUnit = unit === 'kg' ? 'किलो' : unit === 'bunch' ? 'जुडी' : unit === 'piece' ? 'नग' : unit;
                      const cat = p?.category || 'vegetables';
                      const catText = cat === 'vegetables' ? 'रेग्युलर' : cat === 'englishVegetables' ? 'इंग्लिश व्हेजिटेबल' : 'फळे';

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
                    एकूण देय रक्कम (Grand Total)
                  </p>
                  <p className="text-2xl sm:text-3xl font-black text-emerald-800 tracking-tight">
                    ₹{order.totalAmount.toLocaleString('en-IN')}
                  </p>
                  <p className="text-[10px] text-slate-500 italic">* सर्व कर समाविष्ट (All taxes inclusive)</p>
                </div>
              </div>

              {/* Terms & Authorized Signatory */}
              <div className="border-t border-slate-300 pt-4 grid grid-cols-2 gap-4 text-xs text-slate-600">
                <div className="space-y-1">
                  <p className="font-bold text-slate-800">नियम व अटी:</p>
                  <p>१. माल डिलिव्हरीच्या वेळी तपासून स्वीकारणे आवश्यक आहे.</p>
                  <p>२. नंतर मालाच्या वजनाची वा गुणवत्तेची तक्रार ग्राह्य धरली जाणार नाही.</p>
                  <p>३. पेमेंट ठरलेल्या मुदतीत बँक किंवा UPI द्वारे करावे.</p>
                  <p className="mt-2 font-bold text-emerald-800">
                    🙏 आपल्या विश्वासाबद्दल धन्यवाद!
                  </p>
                </div>

                <div className="text-center self-end">
                  <div className="h-12 border-b border-dashed border-slate-400 mb-1 max-w-[200px] mx-auto" />
                  <p className="font-bold text-slate-900">फ्रेशव्हेजकार्ट पुणे</p>
                  <p className="text-[10px] text-slate-400">अधिकृत स्वाक्षरी व शिक्का (Authorized Signatory)</p>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* FORMAT 2: थर्मल स्लिप / POS पावती (Thermal 80mm POS Slip) */}
          {/* ========================================================================= */}
          {format === 'thermal' && (
            <div className="w-full max-w-[340px] mx-auto font-mono text-[11px] leading-tight text-slate-900 bg-white p-3 border border-slate-300 rounded-xl shadow-sm">
              {/* Slip Header */}
              <div className="text-center pb-2 border-b border-dashed border-slate-400 space-y-0.5">
                <p className="text-base font-black tracking-tight">*** फ्रेशव्हेजकार्ट ***</p>
                <p className="text-[10px]">भाजीपाला व फळे घाऊक पुरवठादार</p>
                <p className="text-[10px]">मार्केट यार्ड, गेट क्र. २, पुणे</p>
                <p className="text-[10px] font-bold">मोबा: 9876543210</p>
              </div>

              {/* Slip Meta */}
              <div className="py-2 border-b border-dashed border-slate-400 space-y-1 text-[10px]">
                <div className="flex justify-between">
                  <span>बिल क्र.: #{order.id}</span>
                  <span>{order.date}</span>
                </div>
                <div className="font-bold text-[11px]">
                  हॉटेल: {hotelName}
                </div>
                <div>ग्राहक: {customerName} ({phone})</div>
                <div>पत्ता: {address}</div>
                <div className="flex justify-between items-center pt-0.5 font-bold">
                  <span>स्थिती:</span>
                  <span>{order.paymentStatus === 'paid' ? '[ जमा / PAID ]' : '[ बाकी / UNPAID ]'}</span>
                </div>
              </div>

              {/* Slip Items Table */}
              <div className="py-2 border-b border-dashed border-slate-400">
                <div className="flex justify-between font-bold border-b border-slate-400 pb-1 mb-1 text-[10px]">
                  <span className="w-1/2">भाजी नाव</span>
                  <span className="w-1/4 text-center">प्रमाण</span>
                  <span className="w-1/4 text-right">रक्कम</span>
                </div>

                <div className="space-y-1 text-[11px]">
                  {order.items.map((item, idx) => {
                    const p = allProducts.find(x => x.id === item.itemId);
                    const unit = p?.unit || 'kg';
                    const mrUnit = unit === 'kg' ? 'kg' : unit === 'bunch' ? 'जुडी' : 'नग';
                    return (
                      <div key={idx} className="flex justify-between items-start">
                        <div className="w-1/2 pr-1 font-semibold truncate">
                          {item.name?.mr || item.name?.en}
                        </div>
                        <div className="w-1/4 text-center text-slate-700">
                          {item.quantity}{mrUnit}
                        </div>
                        <div className="w-1/4 text-right font-bold">
                          ₹{item.total}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Slip Total */}
              <div className="py-2 border-b border-dashed border-slate-400 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span>एकूण आयटम्स:</span>
                  <span className="font-bold">{order.items.length}</span>
                </div>
                <div className="flex justify-between">
                  <span>एकूण वजन/नग:</span>
                  <span className="font-bold">{order.items.reduce((s, i) => s + i.quantity, 0)}</span>
                </div>
                <div className="flex justify-between text-sm font-black pt-1 border-t border-slate-300">
                  <span>एकूण देय रक्कम:</span>
                  <span>₹{order.totalAmount.toLocaleString('en-IN')}/-</span>
                </div>
                <div className="text-[9px] text-slate-600 italic">
                  {numberToMarathiWords(order.totalAmount)}
                </div>
              </div>

              {/* UPI QR Code on Thermal */}
              {showQRCode && qrCodeUrl && (
                <div className="py-2 text-center border-b border-dashed border-slate-400">
                  <p className="text-[9px] font-bold mb-1">GPay/PhonePe द्वारे पेमेंट करा:</p>
                  <img
                    src={qrCodeUrl}
                    alt="UPI QR"
                    className="w-24 h-24 mx-auto border border-slate-300 p-1"
                  />
                  <p className="text-[9px] font-bold mt-1">freshvegekart@upi</p>
                </div>
              )}

              {/* Slip Footer */}
              <div className="text-center pt-2 text-[9px] text-slate-600 space-y-0.5">
                <p>माल तपासून घ्यावा. तक्रार नंतर चालणार नाही.</p>
                <p className="font-bold text-[10px] text-slate-900 pt-1">*** धन्यवाद! पुन्हा या! ***</p>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* FORMAT 3: मार्केट यार्ड डिलिव्हरी चालान / पोच पावती (Delivery Challan) */}
          {/* ========================================================================= */}
          {format === 'challan' && (
            <div className="max-w-3xl mx-auto">
              {/* Challan Banner */}
              <div className="border-b-2 border-emerald-700 pb-4 mb-4">
                <div className="flex justify-between items-start flex-wrap gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">🚚</span>
                      <h1 className="text-2xl font-black text-slate-900">फ्रेशव्हेजकार्ट</h1>
                    </div>
                    <p className="text-xs font-bold text-emerald-800">
                      भाजीपाला डिलिव्हरी चालान व पोच पावती (Goods Delivery Challan)
                    </p>
                    <p className="text-[11px] text-slate-500">मार्केट यार्ड, पुणे | संपर्क: 9876543210</p>
                  </div>

                  <div className="text-right">
                    <span className="inline-block px-3 py-1 rounded bg-amber-100 text-amber-900 border border-amber-300 text-xs font-black uppercase">
                      डिलिव्हरी चालान / DELIVERY CHALLAN
                    </span>
                    <p className="text-xs font-mono font-bold mt-1 text-slate-800">चालान क्र.: #CH-{order.id}</p>
                    <p className="text-xs text-slate-600">दिनांक: {dateFormatted}</p>
                  </div>
                </div>
              </div>

              {/* Logistics & Vehicle Information Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-slate-100 border border-slate-200 mb-4 text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 font-extrabold uppercase">गाडी / टेम्पो क्रमांक:</span>
                  <p className="font-bold text-slate-900">{vehicleNo}</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-extrabold uppercase">डिलिव्हरी प्रतिनिधी / ड्रायव्हर:</span>
                  <p className="font-bold text-slate-900">{driverName}</p>
                </div>
                <div>
                  <span className="text-[10px] text-slate-400 font-extrabold uppercase">क्रेट्स / पोती संख्या:</span>
                  <p className="font-bold text-slate-900">{cratesCount} क्रेट्स / पिशव्या</p>
                </div>
              </div>

              {/* Delivery Hotel Destination */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 mb-4 text-xs flex justify-between items-start flex-wrap gap-2">
                <div>
                  <p className="text-[10px] text-slate-400 font-bold uppercase">डिलिव्हरी ठिकाण (Destination):</p>
                  <p className="text-sm font-black text-slate-900">{hotelName}</p>
                  <p className="text-slate-600">पत्ता: {address}</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] text-slate-400 font-bold uppercase">संपर्क व्यक्ती:</p>
                  <p className="font-bold text-slate-800">{customerName}</p>
                  <p className="text-slate-600">मोबाईल: {phone}</p>
                </div>
              </div>

              {/* Challan Goods Table */}
              <div className="rounded-xl border border-slate-300 overflow-hidden mb-5 text-xs">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                      <th className="py-2 px-3 text-center w-12 border-r border-slate-200">क्र.</th>
                      <th className="py-2 px-3 border-r border-slate-200">भाजीपाला / मालाचा तपशील</th>
                      <th className="py-2 px-3 text-right border-r border-slate-200">रवाना प्रमाण (वजन/नग)</th>
                      <th className="py-2 px-3 text-right border-r border-slate-200">दर (₹)</th>
                      <th className="py-2 px-3 text-right border-r border-slate-200">रक्कम (₹)</th>
                      <th className="py-2 px-3 text-center">तपासणी खूण (✓)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {order.items.map((item, idx) => {
                      const p = allProducts.find(x => x.id === item.itemId);
                      const unit = p?.unit || 'kg';
                      const mrUnit = unit === 'kg' ? 'किलो' : unit === 'bunch' ? 'जुडी' : 'नग';
                      return (
                        <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                          <td className="py-2 px-3 text-center font-mono text-slate-500 border-r border-slate-200">{idx + 1}</td>
                          <td className="py-2 px-3 font-semibold text-slate-900 border-r border-slate-200">
                            {p?.emoji || '🥬'} {item.name?.mr || item.name?.en}
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-slate-800 border-r border-slate-200">
                            {item.quantity} {mrUnit}
                          </td>
                          <td className="py-2 px-3 text-right font-mono text-slate-700 border-r border-slate-200">
                            ₹{item.price}
                          </td>
                          <td className="py-2 px-3 text-right font-mono font-bold text-slate-900 border-r border-slate-200">
                            ₹{item.total}
                          </td>
                          <td className="py-2 px-3 text-center text-slate-300 font-mono">
                            [ &nbsp; &nbsp; ]
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Challan Summary */}
              <div className="flex justify-between items-center p-3 rounded-xl bg-slate-100 border border-slate-300 mb-6 text-xs">
                <div>
                  <p className="font-bold text-slate-800">एकूण मालाचे प्रकार: {order.items.length} आयटम्स</p>
                  <p className="text-slate-600">एकूण प्रमाण: {order.items.reduce((s, i) => s + i.quantity, 0)} युनिट्स</p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-bold text-slate-400 uppercase">एकूण बिल मूल्य</p>
                  <p className="text-xl font-black text-slate-900">₹{order.totalAmount.toLocaleString('en-IN')}</p>
                </div>
              </div>

              {/* Dual Signatures for Challan */}
              <div className="grid grid-cols-2 gap-8 border-t border-slate-300 pt-6 text-xs">
                <div className="text-center">
                  <div className="h-12 border-b border-dashed border-slate-400 mb-1 max-w-[200px] mx-auto" />
                  <p className="font-bold text-slate-900">{driverName} (ड्रायव्हर)</p>
                  <p className="text-[10px] text-slate-400">माल रवाना करणारा (Dispatched By)</p>
                </div>

                <div className="text-center">
                  <div className="h-12 border-b border-dashed border-slate-400 mb-1 max-w-[200px] mx-auto" />
                  <p className="font-bold text-slate-900">हॉटेल व्यवस्थापक / शेफ सही</p>
                  <p className="text-[10px] text-slate-400">माल सुस्थितीत मिळाला (Receiver's Stamp & Sign)</p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Modal Bottom Footer Actions */}
        <div className="print:hidden p-3 sm:p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between flex-wrap gap-3">
          <div className="text-xs text-slate-500 flex items-center gap-2">
            <span className="font-semibold text-slate-700">सध्याचा फॉरमॅट:</span>
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold">
              {format === 'standard' ? '१. व्यावसायिक इनव्हॉइस' : format === 'thermal' ? '२. थर्मल पावती' : '३. डिलिव्हरी चालान'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
            >
              <MessageCircle size={14} />
              <span>व्हॉट्सॲप पाठवा</span>
            </a>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition-all flex items-center gap-1.5 shadow-sm"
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
