import { useState, useEffect } from 'react';
import { Shield, SlidersHorizontal, Check, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { getStoredCookieConsent, storeCookieConsent } from '../context/AuthContext';
import { useToast } from './ToastContainer';

interface CookieConsentBannerProps {
  onOpenPrivacy: () => void;
  forceMobile?: boolean;
}

export function CookieConsentBanner({ onOpenPrivacy, forceMobile = false }: CookieConsentBannerProps) {
  const { t } = useI18n();
  const { showToast } = useToast();
  const [visible, setVisible] = useState(false);
  // LGPD Art. 7º, I / Art. 8º: cookies não essenciais começam desmarcados (opt-in explícito)
  const [analytics, setAnalytics] = useState(false);
  const [advertising, setAdvertising] = useState(false);

  useEffect(() => {
    const existing = getStoredCookieConsent();
    if (!existing) {
      const timer = setTimeout(() => setVisible(true), 250);
      return () => clearTimeout(timer);
    }
  }, []);

  if (!visible) return null;

  const handleAcceptAll = () => {
    storeCookieConsent({ essential: true, analytics: true, advertising: true });
    setVisible(false);
    showToast(t.cookie.accepted, 'success');
  };

  const handleRejectAll = () => {
    storeCookieConsent({ essential: true, analytics: false, advertising: false });
    setVisible(false);
    showToast(t.cookie.rejected, 'info');
  };

  const handleCustomize = () => {
    storeCookieConsent({ essential: true, analytics, advertising });
    setVisible(false);
    showToast(t.cookie.saved, 'success');
  };

  return (
    <div
      className={`fixed ${
        forceMobile ? 'bottom-14' : 'bottom-14 md:bottom-0'
      } left-0 right-0 z-[90] bg-slate-950/95 backdrop-blur-md text-white border-t-2 border-[#61a5c2] shadow-2xl px-3.5 sm:px-4 py-3.5 sm:py-5 no-print`}
    >
      <div className="max-w-[1200px] mx-auto flex flex-col gap-3 sm:gap-4">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2 mb-1">
            <Shield className="w-4 h-4 text-[#61a5c2] shrink-0" />
            <span>{t.cookie.title}</span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {t.cookie.message}
            <button
              type="button"
              onClick={onOpenPrivacy}
              className="text-[#61a5c2] underline underline-offset-2 hover:text-white transition-colors cursor-pointer"
            >
              {t.cookie.privacy}
            </button>
            .
          </p>
        </div>

        <div className="flex flex-wrap gap-3 sm:gap-4 text-xs sm:text-sm text-slate-200">
          <label className="inline-flex items-center gap-2 opacity-75 cursor-not-allowed min-h-[32px]">
            <input type="checkbox" checked disabled className="accent-[#61a5c2] w-4 h-4" />
            <span>{t.cookie.essential}</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer min-h-[32px]">
            <input
              type="checkbox"
              checked={analytics}
              onChange={(e) => setAnalytics(e.target.checked)}
              className="accent-[#61a5c2] w-4 h-4"
            />
            <span>{t.cookie.analytics}</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer min-h-[32px]">
            <input
              type="checkbox"
              checked={advertising}
              onChange={(e) => setAdvertising(e.target.checked)}
              className="accent-[#61a5c2] w-4 h-4"
            />
            <span>{t.cookie.advertising}</span>
          </label>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0 sm:flex-wrap">
          <button
            type="button"
            onClick={handleAcceptAll}
            className="inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 min-h-[40px] rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Check className="w-4 h-4" />
            {t.cookie.acceptAll}
          </button>
          <button
            type="button"
            onClick={handleRejectAll}
            className="inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 min-h-[40px] rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <X className="w-4 h-4" />
            {t.cookie.rejectAll}
          </button>
          <button
            type="button"
            onClick={handleCustomize}
            className="inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 min-h-[40px] rounded-full border border-slate-600 hover:bg-white/10 text-slate-200 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-4 h-4" />
            {t.cookie.customize}
          </button>
        </div>
      </div>
    </div>
  );
}
