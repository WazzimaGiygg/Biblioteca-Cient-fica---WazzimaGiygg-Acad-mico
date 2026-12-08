import { Smartphone, Monitor, Tv, Palette } from 'lucide-react';
import type { AppRoute } from '../types/academico';
import { FooterBadges } from './FooterBadges';
import { GoogleReaderRevenueDonation } from './GoogleReaderRevenueDonation';
import {
  formatExternalUrl,
  isSupportTicketsEnabled,
  getSupportTicketsUrl,
} from '../utils/linkUtils';

export type DeviceMode = 'auto' | 'mobile' | 'desktop' | 'tv';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
  deviceMode: DeviceMode;
  onToggleDeviceMode: (mode: DeviceMode) => void;
  onOpenAppearance: () => void;
}

export function Footer({
  onNavigate,
  deviceMode,
  onToggleDeviceMode,
  onOpenAppearance,
}: FooterProps) {
  return (
    <footer className="mt-12 bg-[#f8f9fa] dark:bg-[#0b0f17] border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 py-6 pb-20 md:pb-6 transition-colors select-none font-sans no-print w-full max-w-full overflow-x-clip">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 space-y-4 min-w-0">
        {/* Official Wikimedia-style Mobile / Desktop View Selector Bar */}
        <div className="bg-slate-200/70 dark:bg-slate-900 p-2 rounded-lg flex flex-wrap items-center justify-between gap-2 border border-slate-300/80 dark:border-slate-800">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
              Modo de Exibição:
            </span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">
              (Escolha como deseja visualizar a biblioteca)
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              id="btn-footer-mobile-view"
              type="button"
              onClick={() => onToggleDeviceMode(deviceMode === 'mobile' ? 'auto' : 'mobile')}
              className={`px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                deviceMode === 'mobile'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700'
              }`}
              title="Ativar layout e navegação otimizados para smartphones e telas touch"
            >
              <Smartphone size={13} />
              <span>Versão móvel</span>
              {deviceMode === 'mobile' && (
                <span className="text-[9px] bg-blue-500 text-white px-1 rounded-xs uppercase">
                  Ativo
                </span>
              )}
            </button>

            <button
              id="btn-footer-desktop-view"
              type="button"
              onClick={() => onToggleDeviceMode(deviceMode === 'desktop' ? 'auto' : 'desktop')}
              className={`px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                deviceMode === 'desktop'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700'
              }`}
              title="Ativar layout completo e painéis de computador"
            >
              <Monitor size={13} />
              <span>Versão para computador</span>
              {deviceMode === 'desktop' && (
                <span className="text-[9px] bg-blue-500 text-white px-1 rounded-xs uppercase">
                  Ativo
                </span>
              )}
            </button>

            <button
              id="btn-footer-tv-view"
              type="button"
              onClick={() => onToggleDeviceMode(deviceMode === 'tv' ? 'auto' : 'tv')}
              className={`px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                deviceMode === 'tv'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700'
              }`}
              title="Ativar interface 10-foot otimizada para Smart TVs e controle remoto"
            >
              <Tv size={13} />
              <span>Modo Smart TV</span>
              {deviceMode === 'tv' && (
                <span className="text-[9px] bg-indigo-500 text-white px-1 rounded-xs uppercase">
                  Ativo
                </span>
              )}
            </button>

            <button
              id="btn-footer-appearance-page"
              type="button"
              onClick={onOpenAppearance}
              className="px-3 py-1 rounded text-xs font-semibold flex items-center gap-1.5 transition bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 hover:text-blue-600 dark:hover:text-blue-400 shadow-2xs cursor-pointer whitespace-nowrap"
              title="Abrir personalização de aparência, temas e leitura"
            >
              <Palette size={13} className="text-amber-500" />
              <span>Aparência &amp; Temas</span>
            </button>
          </div>
        </div>

        {/* Frase Principal da Wiki (Lema Oficial) */}
        <div className="py-2.5 px-4 rounded-lg bg-blue-50/80 dark:bg-slate-900/90 border border-blue-200/80 dark:border-slate-800 text-center shadow-2xs space-y-1">
          <p className="font-serif italic text-xs sm:text-sm font-bold text-blue-950 dark:text-blue-200">
            «Όχι, ο Χρόνος δεν είναι ο άρχοντας της γνώσης!»
          </p>
          <p className="text-[10px] sm:text-[11px] text-slate-600 dark:text-slate-400 font-sans">
            <strong className="text-blue-700 dark:text-blue-400">Frase Principal da Wiki</strong> •
            &ldquo;Não, o Tempo não é o senhor do conhecimento!&rdquo;
          </p>
          <p className="text-[11px] sm:text-xs font-medium text-slate-700 dark:text-slate-300 font-sans pt-0.5">
            Este Wiki-site é um projeto do ecossitema WazzimaGiygg,{' '}
            <a
              href={formatExternalUrl('https://wazzimagiygg.com/')}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 dark:text-blue-400 hover:underline font-semibold"
            >
              wazzimagiygg.com
            </a>
            . Don&apos;t play fool, Chronus!
          </p>
        </div>

        {/* Google Reader Revenue Manager Donation CTA Banner */}
        <div className="pt-1">
          <GoogleReaderRevenueDonation
            variant="banner"
            title="Apoie o Conhecimento Livre (Google Reader Revenue Manager)"
            description="Mantenha a biblioteca científica no ar, rápida e sem anúncios. Clique para abrir o botão de doação oficial do Google."
          />
        </div>

        {/* Bottom Legal & MediaWiki-Style Badges Row */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800/80 flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="space-y-1 text-center md:text-left text-[10px] text-slate-500 dark:text-slate-400 font-mono">
            <p>
              O texto está disponível sob a licença{' '}
              <a
                href={formatExternalUrl('https://creativecommons.org/licenses/by-sa/4.0/')}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 dark:text-blue-400 hover:underline font-semibold"
              >
                Creative Commons Atribuição-CompartilhaIgual 4.0 Internacional (CC BY-SA 4.0)
              </a>{' '}
              e{' '}
              <a
                href={formatExternalUrl('https://www.gnu.org/licenses/gpl-3.0.html')}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 dark:text-blue-400 hover:underline font-semibold"
              >
                GNU GPL v3.0
              </a>
              .
            </p>
            <p className="text-slate-500 dark:text-slate-500">
              WikiWorldWeb Enciclopédia Aberta © 2026 • WazzimaGiygg Acadêmico (Versão{' '}
              <strong className="text-slate-600 dark:text-slate-300">WAD.08</strong>). Infraestrutura e
              Banco de Dados alimentados por{' '}
              <a
                href={formatExternalUrl('https://firebase.google.com/products/firestore')}
                target="_blank"
                rel="noopener noreferrer"
                className="text-amber-600 dark:text-amber-400 hover:underline font-semibold"
              >
                Google Firebase (Cloud Firestore DB)
              </a>{' '}
              • Domínio via{' '}
              <a
                href={formatExternalUrl('https://www.godaddy.com')}
                target="_blank"
                rel="noopener noreferrer"
                className="text-emerald-600 dark:text-emerald-400 hover:underline font-semibold"
              >
                GoDaddy
              </a>
              {isSupportTicketsEnabled() && (
                <>
                  {' '}
                  • Central de Suporte &amp; Tickets:{' '}
                  <a
                    href={formatExternalUrl(getSupportTicketsUrl())}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
                  >
                    {getSupportTicketsUrl().replace(/^https?:\/\//, '').replace(/\/$/, '')}
                  </a>
                </>
              )}{' '}
              • Em conformidade com a <strong>LGPD (Lei nº 13.709/2018)</strong> e o{' '}
              <strong>Marco Civil (Lei nº 12.965/2014)</strong>. DPO:
              pedrohenriquecardonaperes@gmail.com
            </p>
          </div>

          <FooterBadges onNavigate={onNavigate} />
        </div>
      </div>
    </footer>
  );
}
