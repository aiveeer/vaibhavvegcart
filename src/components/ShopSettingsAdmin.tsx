import React, { useState } from 'react';
import {
  Store,
  Phone,
  QrCode,
  Upload,
  Save,
  CheckCircle,
  RefreshCw,
  Trash2,
  Building2,
  Clock,
  Lock,
  Unlock,
  AlertCircle,
  Sparkles
} from 'lucide-react';
import {
  ShopSettings,
  defaultShopSettings,
  saveShopSettingsDB,
  getStoredShopSettingsLocal,
  isOrderWindowOpen,
  formatTime12h
} from '../store';
import { Language } from '../i18n';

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

          {/* ═══════════════════════════════════════════
              ADMIN ORDER ACCEPTANCE TIME LOCK SECTION
             ═══════════════════════════════════════════ */}
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
                  <Clock size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-800">
                    ऑर्डर स्वीकारण्याचा वेळ / टाइम लॉक (Order Time Lock)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    ग्राहक कोणत्या वेळेत ऑर्डर देऊ शकतात ते नियंत्रित करा (बाय डिफॉल्ट: संध्याकाळी १८:०० ते २३:५९)
                  </p>
                </div>
              </div>

              {/* Status Pill */}
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-full text-[11px] font-extrabold flex items-center gap-1 ${
                  (settings.orderTimeLock?.enabled ?? true)
                    ? isOrderWindowOpen(settings)
                      ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                      : 'bg-rose-100 text-rose-800 border border-rose-300'
                    : 'bg-slate-100 text-slate-700 border border-slate-300'
                }`}>
                  {!(settings.orderTimeLock?.enabled ?? true) ? (
                    <>
                      <Unlock size={12} /> २४ तास चालू (Lock Off)
                    </>
                  ) : isOrderWindowOpen(settings) ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                      सध्या ऑर्डर चालू आहे
                    </>
                  ) : (
                    <>
                      <Lock size={12} /> सध्या ऑर्डर बंद आहे
                    </>
                  )}
                </span>
              </div>
            </div>

            {/* Enable/Disable Switch */}
            <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200/80">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-slate-800">टाइम लॉक चालू ठेवा (Enable Time Lock)</p>
                <p className="text-[10px] text-slate-500">
                  चालू असताना ग्राहक फक्त ठरवलेल्या वेळेतच ऑर्डर देऊ शकतील
                </p>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.orderTimeLock?.enabled ?? true}
                  onChange={e => {
                    const enabled = e.target.checked;
                    setSettings(prev => ({
                      ...prev,
                      orderTimeLock: {
                        enabled,
                        startTime: prev.orderTimeLock?.startTime || '18:00',
                        endTime: prev.orderTimeLock?.endTime || '23:59',
                        customMessage: prev.orderTimeLock?.customMessage || '',
                      }
                    }));
                  }}
                  className="sr-only peer"
                />
                <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-600" />
              </label>
            </div>

            {(settings.orderTimeLock?.enabled ?? true) && (
              <div className="space-y-3 bg-amber-50/60 p-3.5 rounded-xl border border-amber-200/80 anim-fadeIn">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                      <Clock size={12} className="text-amber-700" />
                      <span>ऑर्डर सुरू होण्याची वेळ (Start Time) *</span>
                    </label>
                    <input
                      type="time"
                      value={settings.orderTimeLock?.startTime || '18:00'}
                      onChange={e => {
                        const val = e.target.value;
                        setSettings(prev => ({
                          ...prev,
                          orderTimeLock: {
                            enabled: prev.orderTimeLock?.enabled ?? true,
                            startTime: val,
                            endTime: prev.orderTimeLock?.endTime || '23:59',
                            customMessage: prev.orderTimeLock?.customMessage || '',
                          }
                        }));
                      }}
                      className="input-modern font-mono text-sm font-bold bg-white"
                      required
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      वेळ: {formatTime12h(settings.orderTimeLock?.startTime || '18:00', lang)}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
                      <Lock size={12} className="text-amber-700" />
                      <span>ऑर्डर बंद होण्याची वेळ (End Time) *</span>
                    </label>
                    <input
                      type="time"
                      value={settings.orderTimeLock?.endTime || '23:59'}
                      onChange={e => {
                        const val = e.target.value;
                        setSettings(prev => ({
                          ...prev,
                          orderTimeLock: {
                            enabled: prev.orderTimeLock?.enabled ?? true,
                            startTime: prev.orderTimeLock?.startTime || '06:00',
                            endTime: val,
                            customMessage: prev.orderTimeLock?.customMessage || '',
                          }
                        }));
                      }}
                      className="input-modern font-mono text-sm font-bold bg-white"
                      required
                    />
                    <p className="text-[10px] text-slate-500 mt-1">
                      रात्री: {formatTime12h(settings.orderTimeLock?.endTime || '23:59', lang)}
                    </p>
                  </div>
                </div>

                {/* Quick Preset Buttons */}
                <div className="pt-2 border-t border-amber-200/60">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-amber-900 mb-1.5">
                    ⚡ जलद निवड (Quick Presets):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setSettings(prev => ({
                          ...prev,
                          orderTimeLock: {
                            enabled: true,
                            startTime: '06:00',
                            endTime: '23:59',
                            customMessage: prev.orderTimeLock?.customMessage || '',
                          }
                        }));
                        showToast('बाय डिफॉल्ट (सकाळी ६:०० ते रात्री ११:५९) निवडले', 'info');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-bold transition-all shadow-2xs"
                    >
                      🌟 सकाळी ०६:०० ते रात्री ११:५९ (Default)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSettings(prev => ({
                          ...prev,
                          orderTimeLock: {
                            enabled: true,
                            startTime: '07:00',
                            endTime: '23:00',
                            customMessage: prev.orderTimeLock?.customMessage || '',
                          }
                        }));
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 hover:bg-amber-100 text-slate-700 text-xs font-semibold transition-all shadow-2xs"
                    >
                      सकाळी ०७:०० ते रात्री ११:००
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSettings(prev => ({
                          ...prev,
                          orderTimeLock: {
                            enabled: false,
                            startTime: '00:00',
                            endTime: '23:59',
                            customMessage: '',
                          }
                        }));
                        showToast('२४ तास ऑर्डर चालू ठेवली', 'info');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-all shadow-2xs"
                    >
                      🔓 २४ तास चालू (No Limit)
                    </button>
                  </div>
                </div>

                {/* Custom Message input */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    ग्राहकांसाठी ऐच्छिक संदेश (Custom Notification Message)
                  </label>
                  <input
                    type="text"
                    value={settings.orderTimeLock?.customMessage || ''}
                    onChange={e => {
                      const msg = e.target.value;
                      setSettings(prev => ({
                        ...prev,
                        orderTimeLock: {
                          enabled: prev.orderTimeLock?.enabled ?? true,
                          startTime: prev.orderTimeLock?.startTime || '06:00',
                          endTime: prev.orderTimeLock?.endTime || '23:59',
                          customMessage: msg,
                        }
                      }));
                    }}
                    placeholder="उदा. ऑर्डर स्वीकारण्याची वेळ सकाळी ६ ते रात्री ११:५९ आहे."
                    className="input-modern text-xs bg-white"
                  />
                </div>
              </div>
            )}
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

        {/* Right Info Cards: 5 Cols */}
        <div className="lg:col-span-5 space-y-4">
          {/* Time Lock Preview Card */}
          <div className="glass-card rounded-2xl p-5 border border-amber-200/80 anim-fadeUp bg-amber-50/40 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-amber-900 flex items-center gap-1.5">
                <Clock size={16} className="text-amber-700" />
                <span>ऑर्डर टाइम लॉक स्थिती (Time Lock Status)</span>
              </span>
              <span className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                !(settings.orderTimeLock?.enabled ?? true)
                  ? 'bg-slate-200 text-slate-700'
                  : isOrderWindowOpen(settings)
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
              }`}>
                {!(settings.orderTimeLock?.enabled ?? true)
                  ? 'अमर्याद (२४ तास)'
                  : isOrderWindowOpen(settings)
                    ? 'सध्या सुरू आहे'
                    : 'सध्या बंद आहे'}
              </span>
            </div>

            <div className="p-3.5 bg-white rounded-xl border border-amber-200 text-xs space-y-2">
              <div className="flex justify-between text-slate-700 items-center">
                <span>ऑर्डर स्वीकारण्याची वेळ:</span>
                <strong className="text-slate-900 font-mono bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                  {formatTime12h(settings.orderTimeLock?.startTime || '06:00', lang)} ते {formatTime12h(settings.orderTimeLock?.endTime || '23:59', lang)}
                </strong>
              </div>
              <p className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                {settings.orderTimeLock?.customMessage || `ऑर्डर वेळ सकाळी ०६:०० ते रात्री ११:५९ पर्यंत चालू राहील.`}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50/80 border border-emerald-200 text-xs text-emerald-900 space-y-2">
            <p className="font-bold flex items-center gap-1.5">
              <CheckCircle size={15} className="text-emerald-600" />
              <span>सर्व बिलांवर आपोआप लागू:</span>
            </p>
            <ul className="list-disc list-inside text-[11px] space-y-1 text-emerald-800 pl-1">
              <li>ग्राहक आणि ॲडमिन दोघांच्याही A4 इनव्हॉइसवर नवीन पत्ता व नाव दिसेल.</li>
              <li>डिलिव्हरी चालान व बिलावर हे तपशील अपडेट राहतील.</li>
              <li>व्हॉट्सॲपवर पाठवल्या जाणाऱ्या बिलामध्ये नवीन माहिती जाईल.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
