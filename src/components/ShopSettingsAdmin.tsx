import React, { useState, useEffect } from 'react';
import {
  Store,
  MapPin,
  Phone,
  QrCode,
  Upload,
  Save,
  CheckCircle,
  Eye,
  RefreshCw,
  Image as ImageIcon,
  Trash2,
  Building2,
  FileSpreadsheet
} from 'lucide-react';
import {
  ShopSettings,
  defaultShopSettings,
  saveShopSettingsDB,
  getStoredShopSettingsLocal
} from '../store';
import { Language } from '../i18n';
import QRCode from 'qrcode';

interface ShopSettingsAdminProps {
  lang: Language;
  t: (k: string) => string;
  navigate: (tab: string) => void;
  showToast: (msg: string, type?: 'success' | 'error' | 'info') => void;
  onSettingsUpdated?: (settings: ShopSettings) => void;
}

export default function ShopSettingsAdmin({
  lang,
  navigate,
  showToast,
  onSettingsUpdated
}: ShopSettingsAdminProps) {
  const [settings, setSettings] = useState<ShopSettings>(() => getStoredShopSettingsLocal());
  const [saving, setSaving] = useState(false);
  const [previewQr, setPreviewQr] = useState<string>('');

  useEffect(() => {
    if (settings.qrCodeUrl) {
      setPreviewQr(settings.qrCodeUrl);
    } else if (settings.upiId) {
      QRCode.toDataURL(`upi://pay?pa=${settings.upiId}&pn=${encodeURIComponent(settings.name)}&am=100&cu=INR`, {
        width: 160,
        margin: 1,
        color: { dark: '#064e3b', light: '#ffffff' }
      }).then(url => setPreviewQr(url)).catch(() => {});
    }
  }, [settings.qrCodeUrl, settings.upiId, settings.name]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('⚠️ कृपया फक्त फोटो (JPG / PNG) निवडा', 'error');
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      showToast('⚠️ फोटो साईझ २ MB पेक्षा कमी असावी', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      setSettings(prev => ({ ...prev, qrCodeUrl: result }));
      showToast('✅ QR कोड फोटो निवडला! कृपया "बदल जतन करा" वर क्लिक करा.', 'info');
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings.name.trim()) {
      showToast('⚠️ दुकानाचे नाव आवश्यक आहे', 'error');
      return;
    }
    if (!settings.address.trim()) {
      showToast('⚠️ पत्ता आवश्यक आहे', 'error');
      return;
    }

    setSaving(true);
    try {
      await saveShopSettingsDB(settings);
      if (onSettingsUpdated) onSettingsUpdated(settings);
      showToast('✅ दुकानाची माहिती व QR कोड यशस्वीरित्या जतन झाले!', 'success');
    } catch {
      showToast('⚠️ जतन करताना त्रुटी आली', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    if (window.confirm('तुम्हाला मूळ माहितीवर रीसेट करायचे आहे का?')) {
      setSettings(defaultShopSettings);
      showToast('डिफॉल्ट माहिती लोड केली. जतन करा बटण दाबा.', 'info');
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20 flex-shrink-0">
            <Store size={20} />
          </div>
          <div>
            <h2 className="text-xl md:text-2xl font-extrabold text-slate-800 tracking-tight">
              दुकान, पत्ता व QR कोड सेटिंग्ज
            </h2>
            <p className="text-xs text-slate-500 font-medium">
              येथून दुकानाचे नाव, मानवत-परभणी पत्ता, संपर्क आणि पेमेंट QR कोड बदला
            </p>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleResetDefaults}
            className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-all flex items-center gap-1.5"
          >
            <RefreshCw size={13} /> मूळ माहिती भरा
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Form: 7 Cols */}
        <form onSubmit={handleSave} className="lg:col-span-7 glass-card rounded-2xl p-5 md:p-6 space-y-4 anim-fadeUp">
          <h3 className="text-base font-bold text-slate-800 border-b border-slate-100 pb-3 flex items-center gap-2">
            <Building2 size={18} className="text-emerald-600" />
            <span>दुकानाचे मुख्य तपशील (Shop Details)</span>
          </h3>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              दुकानाचे नाव (Shop Name) *
            </label>
            <input
              type="text"
              value={settings.name}
              onChange={e => setSettings(prev => ({ ...prev, name: e.target.value }))}
              placeholder="उदा. वैभव फ्रुट & व्हेजीटेबल सप्लायर"
              className="input-modern font-bold text-emerald-900"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              टॅगलाईन / उपशीर्षक (Tagline / Subtitle)
            </label>
            <input
              type="text"
              value={settings.subtitle}
              onChange={e => setSettings(prev => ({ ...prev, subtitle: e.target.value }))}
              placeholder="उदा. ताजा भाजीपाला, इंग्लिश व्हेजिटेबल्स व फळे अधिकृत पुरवठादार"
              className="input-modern text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">
              पत्ता (Full Address) *
            </label>
            <textarea
              rows={2}
              value={settings.address}
              onChange={e => setSettings(prev => ({ ...prev, address: e.target.value }))}
              placeholder="उदा. तालुका मानवत जिल्हा परभणी"
              className="input-modern text-xs font-medium"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                मुख्य मोबाईल (Phone 1) *
              </label>
              <input
                type="text"
                value={settings.phone}
                onChange={e => setSettings(prev => ({ ...prev, phone: e.target.value }))}
                placeholder="उदा. ९८७६५४३२१०"
                className="input-modern font-mono text-xs"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                पर्यायी मोबाईल (Phone 2)
              </label>
              <input
                type="text"
                value={settings.phone2 || ''}
                onChange={e => setSettings(prev => ({ ...prev, phone2: e.target.value }))}
                placeholder="उदा. ९८२२००११२२ (ऐच्छिक)"
                className="input-modern font-mono text-xs"
              />
            </div>
          </div>

          {/* QR Code & Payment Section */}
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <QrCode size={16} className="text-emerald-600" />
              <span>डिजिटल पेमेंट व QR कोड (UPI & Payment QR)</span>
            </h3>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                UPI ID (Google Pay / PhonePe / Paytm)
              </label>
              <input
                type="text"
                value={settings.upiId || ''}
                onChange={e => setSettings(prev => ({ ...prev, upiId: e.target.value }))}
                placeholder="उदा. vaibhav@upi किंवा 9876543210@ybl"
                className="input-modern font-mono text-xs"
              />
              <p className="text-[10px] text-slate-400 mt-1">
                हा UPI ID टाकल्यास थेट स्कॅन करून पेमेंट करता येणारा QR कोड आपोआप तयार होतो.
              </p>
            </div>

            {/* Upload Custom QR */}
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                किंवा स्वतःचा QR कोड फोटो अपलोड करा (Upload Custom QR Image)
              </label>
              <div className="flex items-center gap-3">
                <label className="flex-1 cursor-pointer flex items-center justify-center gap-2 px-4 py-3 rounded-xl border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/40 hover:bg-emerald-50 transition-all text-xs font-bold text-emerald-800">
                  <Upload size={16} />
                  <span>{settings.qrCodeUrl ? 'नवीन QR फोटो निवडा' : 'QR कोड फोटो सिलेक्ट करा'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </label>

                {settings.qrCodeUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setSettings(prev => ({ ...prev, qrCodeUrl: '' }));
                      showToast('अपलोड केलेला फोटो काढला, आपोआप UPI QR कोड वापरला जाईल', 'info');
                    }}
                    className="p-3 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 text-xs font-bold transition-all"
                    title="फोटो काढा"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="pt-4">
            <button
              type="submit"
              disabled={saving}
              className="btn-primary w-full py-3.5 text-sm font-bold flex items-center justify-center gap-2 shadow-lg shadow-emerald-600/25"
            >
              {saving ? <RefreshCw size={18} className="animate-spin" /> : <Save size={18} />}
              <span>{saving ? 'जतन होत आहे...' : 'बदल त्वरित जतन करा (Save Settings)'}</span>
            </button>
          </div>
        </form>

        {/* Right Live Preview: 5 Cols */}
        <div className="lg:col-span-5 space-y-4">
          <div className="glass-card rounded-2xl p-5 border border-emerald-200/80 anim-fadeUp">
            <div className="flex items-center justify-between mb-3 border-b border-slate-100 pb-2">
              <span className="text-xs font-extrabold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                <Eye size={14} /> बिलावर असे दिसेल (Live Bill Header)
              </span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                थेट प्रीव्ह्यू
              </span>
            </div>

            {/* Bill Header Mock */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xl">🥬</span>
                    <h4 className="text-base font-black text-slate-900 leading-tight">
                      {settings.name || 'दुकान नाव'}
                    </h4>
                  </div>
                  <p className="text-[11px] font-bold text-emerald-800">
                    {settings.subtitle}
                  </p>
                  <p className="text-[10px] text-slate-600 flex items-start gap-1 pt-0.5">
                    <MapPin size={11} className="text-emerald-700 flex-shrink-0 mt-0.5" />
                    <span><strong>पत्ता:</strong> {settings.address}</span>
                  </p>
                  <p className="text-[10px] text-slate-700 font-semibold flex items-center gap-1">
                    <Phone size={10} className="text-slate-500" />
                    <span><strong>संपर्क:</strong> {settings.phone} {settings.phone2 ? `/ ${settings.phone2}` : ''}</span>
                  </p>
                </div>

                <div className="text-right flex-shrink-0">
                  <div className="px-2 py-0.5 rounded bg-emerald-700 text-white text-[9px] font-black uppercase">
                    इनव्हॉइस
                  </div>
                  <p className="text-[9px] text-slate-400 mt-1">बिल क्र: #1001</p>
                </div>
              </div>

              {/* QR Preview Block */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider flex items-center gap-1">
                    <QrCode size={11} className="text-emerald-600" />
                    <span>पेमेंट QR कोड:</span>
                  </p>
                  <p className="text-[11px] font-bold text-slate-800">
                    {settings.qrCodeUrl ? 'कस्टम अपलोड केलेला QR' : 'UPI ऑटो QR कोड'}
                  </p>
                  {settings.upiId && (
                    <p className="text-[10px] font-mono text-emerald-700">
                      {settings.upiId}
                    </p>
                  )}
                </div>

                {previewQr ? (
                  <div className="text-center flex-shrink-0">
                    <img
                      src={previewQr}
                      alt="QR Code"
                      className="w-16 h-16 rounded-lg border border-slate-300 p-0.5 bg-white shadow-xs object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-16 h-16 rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-slate-300 bg-white">
                    <ImageIcon size={20} />
                  </div>
                )}
              </div>

              <div className="text-center pt-2 text-[10px] text-slate-500 border-t border-dashed border-slate-200">
                🙏 आपल्या विश्वासाबद्दल धन्यवाद! - <strong>{settings.name}</strong>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-900 space-y-1.5">
            <p className="font-bold flex items-center gap-1.5">
              <CheckCircle size={14} className="text-emerald-600" />
              <span>सर्व बिलांवर आपोआप लागू:</span>
            </p>
            <ul className="list-disc list-inside text-[11px] space-y-0.5 text-emerald-800 pl-1">
              <li>ग्राहक आणि प्रशासक दोघांच्याही A4 इनव्हॉइसवर नवीन पत्ता व नाव दिसेल.</li>
              <li>थर्मल प्रिंट पावती व डिलिव्हरी चालानवर अपडेट होईल.</li>
              <li>व्हॉट्सॲपवर पाठवल्या जाणाऱ्या बिलामध्ये नवीन माहिती जाईल.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
