import React, { useState, useEffect } from 'react';
import { Smartphone, Check, Copy, ExternalLink, X, Sparkles, Plus, Share2, ArrowRight } from 'lucide-react';
import { Language } from '../i18n';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function useAndroidInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    // Check if app is already running in standalone mode (installed)
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = navigator.userAgent.toLowerCase();
    setIsAndroid(/android/i.test(ua));

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const triggerInstall = async (): Promise<boolean> => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        return true;
      }
    } catch (err) {
      console.warn('Install prompt error:', err);
    }
    return false;
  };

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isAndroid,
    triggerInstall,
  };
}

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  lang: Language;
  onInstallDirectly?: () => void;
  isInstallable?: boolean;
}

export const AndroidShortcutModal: React.FC<ModalProps> = ({
  isOpen,
  onClose,
  lang,
  onInstallDirectly,
  isInstallable,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const currentUrl = window.location.origin;

  const handleCopy = () => {
    navigator.clipboard.writeText(currentUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const texts = {
    mr: {
      title: 'मोबाईल स्क्रीनवर शॉर्टकट / ॲप तयार करा',
      sub: 'एका क्लिकवर "वैभव फ्रुट & व्हेजीटेबल सप्लायर" थेट तुमच्या मोबाईलवर उघडा',
      instantBtn: '📲 आत्ताच शॉर्टकट बनवा (Install App)',
      stepTitle: 'Android Chrome मध्ये शॉर्टकट कसा तयार करायचा?',
      step1: 'तुमच्या Chrome ब्राउझरमध्ये उजव्या बाजूला वर ३ डॉट्स (⋮) वर टॅप करा.',
      step2: 'खाली दिलेल्या पर्यायांपैकी "Add to Home screen" (होम स्क्रीनवर जोडा) किंवा "Install app" वर क्लिक करा.',
      step3: '"Add" वर क्लिक करा. तुमच्या मोबाईलच्या होम स्क्रीनवर "वैभव फ्रुट & व्हेजीटेबल सप्लायर" चे चिन्ह तयार होईल!',
      benefit: 'फायदा: दरवेळी लिंक शोधण्याची गरज नाही, मोबाईल ॲपप्रमाणे एका क्लिकवर थेट चालू होईल.',
      copyUrl: 'साइटची लिंक कॉपी करा',
      copied: 'लिंक कॉपी झाली!',
      close: 'बंद करा',
    },
    hi: {
      title: 'मोबाइल स्क्रीन पर शॉर्टकट / ऐप बनाएं',
      sub: 'एक क्लिक में "वैभव फ्रूट & वेजिटेबल सप्लायर" सीधे अपने मोबाइल पर खोलें',
      instantBtn: '📲 अभी शॉर्टकट बनाएं (Install App)',
      stepTitle: 'Android Chrome में शॉर्टकट कैसे बनाएं?',
      step1: 'अपने Chrome ब्राउज़र में ऊपर दाईं ओर ३ डॉट्स (⋮) पर टैप करें।',
      step2: 'विकल्पों में से "Add to Home screen" (होम स्क्रीन पर जोड़ें) या "Install app" चुनें।',
      step3: '"Add" पर क्लिक करें। आपके मोबाइल के होम स्क्रीन पर "वैभव फ्रूट" का आइकॉन बन जाएगा!',
      benefit: 'लाभ: बार-बार लिंक ढूंढने की जरूरत नहीं, मोबाइल ऐप की तरह सीधे खुलेगा।',
      copyUrl: 'साइट लिंक कॉपी करें',
      copied: 'लिंक कॉपी हो गई!',
      close: 'बंद करें',
    },
    en: {
      title: 'Add Shortcut / App to Mobile Screen',
      sub: 'Open Vaibhav Fruit & Vegetable Supplier directly with a single tap on your phone',
      instantBtn: '📲 Install Shortcut Now',
      stepTitle: 'How to add to Android Home Screen?',
      step1: 'Tap the 3 dots (⋮) in the top-right corner of Google Chrome.',
      step2: 'Select "Add to Home screen" or "Install app" from the menu.',
      step3: 'Tap "Add". The shortcut icon will appear on your phone screen!',
      benefit: 'Benefit: No need to type URL or search links. Opens instantly like a native mobile app.',
      copyUrl: 'Copy Website Link',
      copied: 'Link Copied!',
      close: 'Close',
    },
  }[lang];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 anim-fadeIn">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden anim-scaleIn border border-emerald-100 flex flex-col max-h-[90vh]">
        {/* Header with App Logo */}
        <div className="bg-gradient-to-br from-emerald-600 via-emerald-700 to-green-800 p-5 text-white relative">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 flex items-center justify-center text-white transition-colors"
          >
            <X size={18} />
          </button>

          <div className="flex items-center gap-3.5 pr-8">
            <div className="w-14 h-14 rounded-2xl bg-white p-1.5 shadow-lg shadow-black/20 flex-shrink-0 flex items-center justify-center">
              <img
                src="/pwa-192x192.png"
                alt="वैभव फ्रुट & व्हेजीटेबल सप्लायर"
                className="w-full h-full object-contain rounded-xl"
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
              <span className="text-2xl hidden" id="fallback-icon">🍎</span>
            </div>
            <div>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-400/30 text-emerald-100 text-[10px] font-black uppercase tracking-wider mb-1">
                <Smartphone size={10} /> Android Shortcut
              </span>
              <h3 className="text-lg font-bold leading-snug">{texts.title}</h3>
              <p className="text-xs text-emerald-100/90 mt-0.5">{texts.sub}</p>
            </div>
          </div>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Direct Instant Action Button (if supported by browser) */}
          {isInstallable && onInstallDirectly && (
            <div className="bg-gradient-to-r from-emerald-50 to-green-50 border-2 border-emerald-400 p-3.5 rounded-2xl shadow-sm text-center">
              <p className="text-xs font-bold text-emerald-900 mb-2">
                ✨ तुमचा ब्राउझर डायरेक्ट इन्स्टॉल सपोर्ट करतो!
              </p>
              <button
                type="button"
                onClick={() => {
                  onInstallDirectly();
                  onClose();
                }}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white font-bold text-sm shadow-md active:scale-95 transition-all flex items-center justify-center gap-2"
              >
                <Plus size={18} /> {texts.instantBtn}
              </button>
            </div>
          )}

          {/* Step by Step Guide for Android Chrome */}
          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4">
            <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 mb-3 flex items-center gap-1.5">
              <Sparkles size={14} className="text-emerald-600" /> {texts.stepTitle}
            </h4>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-black text-[11px] flex items-center justify-center flex-shrink-0 mt-0.5 shadow-sm">
                  1
                </span>
                <p className="leading-relaxed font-medium">
                  {texts.step1}
                </p>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-black text-[11px] flex items-center justify-center flex-shrink-0 mt-0.5 shadow-sm">
                  2
                </span>
                <p className="leading-relaxed font-medium">
                  {texts.step2}
                </p>
              </div>

              <div className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white font-black text-[11px] flex items-center justify-center flex-shrink-0 mt-0.5 shadow-sm">
                  3
                </span>
                <p className="leading-relaxed font-medium">
                  {texts.step3}
                </p>
              </div>
            </div>
          </div>

          {/* Benefit pill */}
          <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-[11px] text-amber-900 leading-normal flex items-start gap-2">
            <span className="text-base flex-shrink-0">💡</span>
            <span>{texts.benefit}</span>
          </div>

          {/* Copy Link Action */}
          <div className="pt-1 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="flex-1 py-2.5 px-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition-all flex items-center justify-center gap-1.5 active:scale-95"
            >
              {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
              {copied ? texts.copied : texts.copyUrl}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 px-5 rounded-xl bg-slate-800 text-white text-xs font-bold hover:bg-slate-900 transition-all"
            >
              {texts.close}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const AndroidShortcutBanner: React.FC<{
  lang: Language;
  onOpenGuide: () => void;
  onInstall?: () => void;
  isInstallable?: boolean;
}> = ({ lang, onOpenGuide, onInstall, isInstallable }) => {
  const label = lang === 'mr'
    ? '📲 Android मोबाईलवर शॉर्टकट बनवा'
    : lang === 'hi'
    ? '📲 Android मोबाइल पर शॉर्टकट बनाएं'
    : '📲 Add Android Mobile Shortcut';

  const sub = lang === 'mr'
    ? 'एका क्लिकवर उघडण्यासाठी स्क्रीनवर जोडा'
    : lang === 'hi'
    ? 'एक क्लिक में खोलने के लिए स्क्रीन पर जोड़ें'
    : 'Open directly with 1 tap';

  return (
    <div className="mb-4 bg-gradient-to-r from-emerald-500 via-emerald-600 to-green-600 rounded-2xl p-3 text-white shadow-lg shadow-emerald-600/20 border border-emerald-400/40 flex items-center justify-between gap-3 anim-fadeIn">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center text-xl shadow flex-shrink-0">
          📱
        </div>
        <div className="min-w-0">
          <p className="text-xs md:text-sm font-bold truncate leading-tight">{label}</p>
          <p className="text-[10px] md:text-[11px] text-emerald-100 truncate">{sub}</p>
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          if (isInstallable && onInstall) {
            onInstall();
          } else {
            onOpenGuide();
          }
        }}
        className="flex-shrink-0 px-3 py-1.5 md:px-4 md:py-2 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 font-black text-xs shadow-md active:scale-95 transition-all flex items-center gap-1"
      >
        <span>शॉर्टकट जोडा</span>
        <ArrowRight size={13} />
      </button>
    </div>
  );
};
