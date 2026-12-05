import React, { useState } from 'react';
import { Heart, ArrowRight, X, CheckCircle2, ShieldCheck, ExternalLink } from 'lucide-react';
import { formatExternalUrl } from '../utils/linkUtils';

interface GoogleReaderRevenueDonationProps {
  variant?: 'banner' | 'card';
  title?: string;
  description?: string;
  className?: string;
}

export const GoogleReaderRevenueDonation: React.FC<GoogleReaderRevenueDonationProps> = ({
  variant = 'banner',
  title = 'Apoie o Conhecimento Livre (Google Reader Revenue Manager)',
  description = 'Mantenha a biblioteca científica no ar, rápida e sem anúncios. Clique para abrir o botão de doação oficial do Google.',
  className = '',
}) => {
  const [isRevealed, setIsRevealed] = useState(false);

  const handleOpenCTA = () => {
    setIsRevealed(true);
  };

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsRevealed(false);
  };

  return (
    <div className={`w-full ${className}`}>
      {!isRevealed ? (
        <div
          role="button"
          tabIndex={0}
          onClick={handleOpenCTA}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleOpenCTA();
            }
          }}
          className={`group relative overflow-hidden rounded-xl cursor-pointer transition-all duration-300 ${
            variant === 'banner'
              ? 'p-4 bg-gradient-to-r from-blue-700 via-indigo-700 to-blue-800 text-white shadow-md hover:shadow-lg border border-blue-500/30'
              : 'p-4 sm:p-5 bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 text-white shadow-md hover:shadow-xl border border-blue-400/40 hover:-translate-y-0.5'
          }`}
          title="Clique para abrir o botão de doação oficial do Google"
        >
          <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-white/20 backdrop-blur-xs flex items-center justify-center shrink-0 border border-white/30 shadow-inner group-hover:scale-105 transition-transform">
                <Heart className="w-5 h-5 text-rose-300 fill-rose-300" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-sm sm:text-base tracking-tight leading-tight text-white">
                    {title}
                  </h3>
                  <span className="text-[11px] font-semibold text-blue-100">
                    · CTA Doação
                  </span>
                </div>
                <p className="text-xs text-blue-100/90 leading-relaxed max-w-xl">
                  {description}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
              <span className="px-3.5 py-2 rounded-lg bg-white hover:bg-blue-50 text-blue-700 font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 group-hover:shadow-md whitespace-nowrap">
                <span>Fazer Doação</span>
                <ArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="relative p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border-2 border-blue-500 dark:border-blue-600 shadow-xl space-y-4 text-left">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center font-bold text-base shadow-sm shrink-0">
                G
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                    Google Reader Revenue Manager
                  </h4>
                  <span className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                    · Oficial Google
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Subscribe with Google (SwG) • Doações e Contribuições Seguras
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title="Fechar painel de doação"
            >
              <X size={16} />
            </button>
          </div>

          <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2">
            <p>
              Clique no botão abaixo para concluir sua contribuição voluntária para o ecossistema{' '}
              <strong>WazzimaGiygg / WikiWorldWeb</strong>. O pagamento é processado com segurança e transparência.
            </p>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
              <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                <CheckCircle2 size={13} />
                Sem taxas abusivas
              </span>
              <span className="flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium">
                <ShieldCheck size={13} />
                Proteção de dados Google
              </span>
            </div>
          </div>

          <div className="pt-2 pb-1 flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-50 dark:bg-slate-800/60 p-4 rounded-lg border border-slate-200 dark:border-slate-700/80">
            <div className="flex flex-col gap-1.5 w-full sm:w-auto">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Botão Oficial de Contribuição:
              </span>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  {...{ 'swg-standard-button': 'contribution' }}
                  id="swg-contribution-standard-button"
                  href={formatExternalUrl('https://wazzimagiygg.com/donate/')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="swg-standard-button-btn inline-flex items-center justify-center gap-2.5 px-6 py-2.5 rounded-lg bg-[#1a73e8] hover:bg-[#1557b0] active:bg-[#174ea6] text-white font-medium text-sm shadow-md hover:shadow-lg transition-all cursor-pointer border border-[#174ea6]"
                  title="Contribuir via Google Reader Revenue Manager"
                >
                  <svg className="w-4 h-4 text-white shrink-0" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
                  </svg>
                  <span>Doar com Google</span>
                </a>
                <a
                  href={formatExternalUrl('https://wazzimagiygg.com/donate/')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <span>Página de doações WazzimaGiygg</span>
                  <ExternalLink size={12} />
                </a>
                <div {...{ 'swg-standard-button': 'contribution' }} className="hidden" />
              </div>
            </div>

            <div className="text-right text-[10px] text-slate-400 font-mono hidden sm:block">
              <span className="block text-slate-500 font-bold uppercase tracking-wider">Atributo Integrado</span>
              <code>swg-standard-button="contribution"</code>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 text-[11px] text-slate-400">
            <span>Para fechar a qualquer momento, clique no botão fechar ou recolher.</span>
            <button
              type="button"
              onClick={handleClose}
              className="text-blue-600 dark:text-blue-400 hover:underline font-semibold cursor-pointer"
            >
              Recolher CTA
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
