import React, { useState } from 'react';
import {
  X,
  Printer,
  Share2,
  Copy,
  Check,
  Building2,
  Phone,
  Calendar,
  IndianRupee,
  FileText,
  MapPin,
  MessageCircle
} from 'lucide-react';
import { Order, User, products as allProducts } from '../store';

interface MarathiInvoiceModalProps {
  order: Order;
  customer?: User;
  onClose: () => void;
  showToast?: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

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
      return `${d} ${months[monthIdx] || m} ${y}`;
    }
  } catch {
    // fallback
  }
  return dateStr;
}

export function getWhatsAppBillText(order: Order, customer?: User): string {
  const hotelName = order.hotelName || customer?.hotelName || '—';
  const customerName = order.userName || customer?.name || 'ग्राहक';
  const phone = order.userPhone || customer?.phone || '—';
  const dateFormatted = formatMarathiDate(order.date);
  const paymentText = order.paymentStatus === 'paid' ? '✅ जमा (Paid)' : '⏳ बाकी (Pending)';

  const itemsList = order.items
    .map((item, idx) => {
      const p = allProducts.find(x => x.id === item.itemId);
      const unit = p?.unit || 'किलो';
      const mrUnit = unit === 'kg' ? 'किलो' : unit === 'bunch' ? 'जुडी' : unit === 'piece' ? 'नग' : unit;
      const mrName = item.name?.mr || item.name?.en || 'भाजी';
      return `${idx + 1}. *${mrName}* - ${item.quantity} ${mrUnit} × ₹${item.price} = *₹${item.total}*`;
    })
    .join('\n');

  return `🥬 *फ्रेशव्हेजकार्ट - भाजीपाला बिल* 🥬
भाजीपाला व फळे पुरवठादार
━━━━━━━━━━━━━━━━━━
📄 *बिल क्र.:* #${order.id}
📅 *दिनांक:* ${dateFormatted}
🏨 *हॉटेलचे नाव:* *${hotelName}*
👤 *ग्राहक:* ${customerName}
📱 *मोबाईल:* ${phone}
━━━━━━━━━━━━━━━━━━
🛒 *मालाची सविस्तर यादी:*

${itemsList}

━━━━━━━━━━━━━━━━━━
📦 *एकूण आयटम्स:* ${order.items.length}
💰 *एकूण बिल रक्कम:* *₹${order.totalAmount.toLocaleString('en-IN')}*
💳 *पेमेंट स्थिती:* ${paymentText}
━━━━━━━━━━━━━━━━━━
🙏 *आपल्या सहकार्याबद्दल मनःपूर्वक धन्यवाद!*
📞 *ऑर्डर व चौकशीसाठी संपर्क:* 9876543210 (फ्रेशव्हेजकार्ट)`;
}

export default function MarathiInvoiceModal({
  order,
  customer,
  onClose,
  showToast
}: MarathiInvoiceModalProps) {
  const [copied, setCopied] = useState(false);

  const hotelName = order.hotelName || customer?.hotelName || 'हॉटेल ग्राहक';
  const customerName = order.userName || customer?.name || 'ग्राहक';
  const phone = order.userPhone || customer?.phone || '—';
  const address = customer?.address || 'पुणे';
  const dateFormatted = formatMarathiDate(order.date);

  const waText = getWhatsAppBillText(order, customer);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-900/70 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white w-full max-w-3xl rounded-3xl shadow-2xl overflow-hidden my-auto border border-slate-200 flex flex-col max-h-[92vh]">
        {/* Header Action Bar (Hidden on Print) */}
        <div className="print:hidden bg-gradient-to-r from-emerald-600 via-emerald-700 to-teal-800 text-white px-5 py-4 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center text-xl">
              🥬
            </div>
            <div>
              <h2 className="text-base md:text-lg font-extrabold tracking-tight">मराठी बिल व यादी (Tax Invoice)</h2>
              <p className="text-xs text-emerald-100">बिल क्र: #{order.id} | {hotelName}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* WhatsApp Share Button */}
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-green-500 hover:bg-green-600 text-white text-xs font-bold shadow-md transition-all active:scale-95"
              title="व्हॉट्सॲपवर शेअर करा"
            >
              <MessageCircle size={15} />
              <span>व्हॉट्सॲपवर पाठवा</span>
            </a>

            {/* Copy Button */}
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold transition-all active:scale-95"
              title="बिल मजकूर कॉपी करा"
            >
              {copied ? <Check size={14} className="text-emerald-200" /> : <Copy size={14} />}
              <span>{copied ? 'कॉपी झाले' : 'कॉपी'}</span>
            </button>

            {/* Print Button */}
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/20 hover:bg-white/30 text-white text-xs font-bold transition-all active:scale-95"
              title="बिल प्रिंट करा"
            >
              <Printer size={15} />
              <span>प्रिंट</span>
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center transition-all ml-1"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Printable Bill Area */}
        <div className="p-6 md:p-8 overflow-y-auto print:p-0 print:m-0 bg-white" id="printable-bill">
          {/* Shop / Supplier Brand Banner */}
          <div className="border-b-2 border-slate-800 pb-4 mb-4">
            <div className="flex items-start justify-between flex-wrap gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-3xl">🥬</span>
                  <h1 className="text-2xl md:text-3xl font-black text-slate-900 tracking-tight">
                    फ्रेशव्हेजकार्ट
                  </h1>
                </div>
                <p className="text-xs md:text-sm font-semibold text-emerald-800 mt-0.5">
                  ताजा भाजीपाला, इंग्लिश व्हेजिटेबल्स व फळे घाऊक पुरवठादार
                </p>
                <p className="text-xs text-slate-600 mt-1">
                  पत्ता: मुख्य मार्केट यार्ड, गेट क्र. २ जवळ, पुणे - ४११०३७
                </p>
                <p className="text-xs text-slate-600 font-medium">
                  मोबाईल / संपर्क: ९८७६५४३२१० | ईमेल: freshvegekart@gmail.com
                </p>
              </div>

              <div className="text-right sm:self-center">
                <span className="inline-block px-3 py-1 rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-300 text-xs font-extrabold uppercase tracking-wider mb-1">
                  भाजीपाला डिलिव्हरी बिल
                </span>
                <p className="font-mono text-sm font-bold text-slate-800">
                  बिल क्र.: <span className="text-emerald-700 font-black">#{order.id}</span>
                </p>
                <p className="text-xs text-slate-600">
                  दिनांक: <span className="font-semibold text-slate-800">{dateFormatted}</span>
                </p>
              </div>
            </div>
          </div>

          {/* Hotel & Customer Details Card */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-4 rounded-2xl bg-slate-50 border border-slate-200 mb-5 text-xs">
            <div className="space-y-1.5">
              <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                हॉटेल / ग्राहक तपशील
              </p>
              <div className="flex items-center gap-1.5 text-sm font-extrabold text-emerald-900">
                <Building2 size={16} className="text-emerald-600 flex-shrink-0" />
                <span>{hotelName}</span>
              </div>
              <div className="text-slate-700 font-medium">
                👤 ग्राहक नाव: <span className="font-bold text-slate-900">{customerName}</span>
              </div>
              <div className="flex items-center gap-1.5 text-slate-600">
                <Phone size={13} className="text-slate-400" />
                <span>मोबाईल: <span className="font-semibold text-slate-800">{phone}</span></span>
              </div>
            </div>

            <div className="space-y-1.5 md:border-l md:border-slate-200 md:pl-4">
              <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">
                डिलिव्हरी व पेमेंट तपशील
              </p>
              <div className="flex items-start gap-1.5 text-slate-700">
                <MapPin size={14} className="text-slate-400 mt-0.5 flex-shrink-0" />
                <span>डिलिव्हरी पत्ता: <span className="font-semibold">{address}</span></span>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <span className="text-slate-600">पेमेंट स्थिती:</span>
                {order.paymentStatus === 'paid' ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 border border-emerald-300 text-emerald-800 font-extrabold text-xs">
                    ✓ जमा (PAID)
                  </span>
                ) : (
                  <span className="px-2.5 py-0.5 rounded-full bg-rose-100 border border-rose-300 text-rose-800 font-extrabold text-xs">
                    ⏳ बाकी (UNPAID)
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Items Table in Marathi */}
          <div className="overflow-x-auto rounded-xl border border-slate-300 mb-5">
            <table className="w-full text-left border-collapse text-xs md:text-sm">
              <thead>
                <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-300">
                  <th className="py-2.5 px-3 text-center w-12 border-r border-slate-200">अ.क्र.</th>
                  <th className="py-2.5 px-3 border-r border-slate-200">भाजीपाला / मालाचे नाव</th>
                  <th className="py-2.5 px-3 text-center border-r border-slate-200">प्रकार</th>
                  <th className="py-2.5 px-3 text-right border-r border-slate-200">प्रमाण (वजन)</th>
                  <th className="py-2.5 px-3 text-right border-r border-slate-200">दर (₹)</th>
                  <th className="py-2.5 px-3 text-right">एकूण रक्कम (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {order.items.map((item, idx) => {
                  const p = allProducts.find(x => x.id === item.itemId);
                  const unit = p?.unit || 'kg';
                  const mrUnit = unit === 'kg' ? 'किलो' : unit === 'bunch' ? 'जुडी' : unit === 'piece' ? 'नग' : unit;
                  const cat = p?.category || 'vegetables';
                  const catText = cat === 'vegetables' ? 'रेग्युलर भाजी' : cat === 'englishVegetables' ? 'इंग्लिश भाजी' : 'फळे';

                  return (
                    <tr key={idx} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                      <td className="py-2.5 px-3 text-center font-mono text-slate-500 border-r border-slate-200">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-800 border-r border-slate-200">
                        <span className="mr-1.5">{p?.emoji || '🥬'}</span>
                        <span>{item.name?.mr || item.name?.en}</span>
                        {item.name?.en && item.name?.mr && (
                          <span className="text-[11px] text-slate-400 font-normal ml-1.5">
                            ({item.name.en})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center text-xs text-slate-500 border-r border-slate-200">
                        {catText}
                      </td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-700 border-r border-slate-200">
                        {item.quantity} {mrUnit}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-700 border-r border-slate-200">
                        ₹{item.price}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                        ₹{item.total.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Grand Total & Summary Box */}
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 mb-6">
            <div className="space-y-1 text-xs text-slate-700">
              <p>📦 एकूण मालाचे प्रकार (Items): <span className="font-bold text-slate-900">{order.items.length}</span></p>
              <p>⚖️ एकूण वजन/नग (Total Qty): <span className="font-bold text-slate-900">{order.items.reduce((sum, i) => sum + i.quantity, 0)}</span></p>
              <p className="text-[11px] text-slate-500 italic mt-1">
                * मालाचे दर रोजच्या बाजारभावानुसार निश्चित केले आहेत.
              </p>
            </div>

            <div className="text-right w-full sm:w-auto border-t sm:border-t-0 pt-2 sm:pt-0">
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                एकूण निव्वळ देय रक्कम (Grand Total)
              </p>
              <p className="text-2xl md:text-3xl font-black text-emerald-700 tracking-tight">
                ₹{order.totalAmount.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          {/* Signature & Note Footer */}
          <div className="border-t border-slate-200 pt-4 flex items-end justify-between text-xs text-slate-500">
            <div>
              <p className="font-bold text-slate-700">नियम व अटी:</p>
              <p>१. माल पोहोचल्यावर लगेच तपासून घ्यावा.</p>
              <p>२. पेमेंट दिलेल्या मुदतीत करणे आवश्यक आहे.</p>
              <p className="mt-1 font-semibold text-emerald-800">
                🙏 आपल्या सहकार्याबद्दल धन्यवाद! पुन्हा भेट द्या.
              </p>
            </div>

            <div className="text-center min-w-[140px]">
              <div className="h-10 border-b border-dashed border-slate-400 mb-1" />
              <p className="font-bold text-slate-800">फ्रेशव्हेजकार्ट</p>
              <p className="text-[10px] text-slate-400">अधिकृत स्वाक्षरी (Authorized Signatory)</p>
            </div>
          </div>
        </div>

        {/* Modal Bottom Controls */}
        <div className="print:hidden p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <p className="text-xs text-slate-500 hidden sm:block">
            💡 हे बिल तुम्ही व्हॉट्सॲपवर पाठवू शकता किंवा थेट A4 आकारावर प्रिंट करू शकता.
          </p>
          <div className="flex gap-2 w-full sm:w-auto justify-end">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary !bg-gradient-to-r !from-green-600 !to-emerald-600 text-xs py-2 px-4 flex items-center gap-1.5"
            >
              <MessageCircle size={14} /> व्हॉट्सॲपवर शेअर करा
            </a>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border-2 border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-100 transition-all"
            >
              बंद करा
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
