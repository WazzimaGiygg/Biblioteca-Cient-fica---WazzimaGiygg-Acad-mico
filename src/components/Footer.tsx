import { Smartphone, Monitor, Tv, Palette, Globe, GraduationCap, BookOpen, LifeBuoy, FileWarning, HeartHandshake, Bug } from 'lucide-react';
import type { AppRoute } from '../types/academico';
import { FooterBadges } from './FooterBadges';
import { GoogleReaderRevenueDonation } from './GoogleReaderRevenueDonation';
import {
  formatExternalUrl,
  isSupportTicketsEnabled,
  getSupportTicketsUrl,
} from '../utils/linkUtils';
import { useExtensions } from '../context/ExtensionContext';
import { useErrorReport } from '../context/ErrorReportContext';
import { ALL_THEME_OPTIONS } from '../types/theme';
import { PWAInstallButton } from './PWAInstallButton';

export type DeviceMode = 'auto' | 'mobile' | 'desktop' | 'tv';

interface FooterProps {
  onNavigate: (route: AppRoute) => void;
  deviceMode: DeviceMode;
  onToggleDeviceMode: (mode: DeviceMode) => void;
  onOpenAppearance: () => void;
}

const WAZZIMA_ECOSYSTEM_ITEMS = [
  {
    name: 'WazzimaGiygg Acadêmico',
    domain: 'cientifico.wazzimagiygg.com',
    url: 'https://cientifico.wazzimagiygg.com/',
    description: 'Biblioteca Científica & Artigos',
    icon: GraduationCap,
    highlight: true,
  },
  {
    name: 'Portal WazzimaGiygg',
    domain: 'wazzimagiygg.com',
    url: 'https://wazzimagiygg.com/',
    description: 'Hub Central de Serviços',
    icon: Globe,
    highlight: false,
  },
  {
    name: 'WikiWorldWeb',
    domain: 'wikizero.wazzimagiygg.com',
    url: 'https://wikizero.wazzimagiygg.com/',
    description: 'Enciclopédia Aberta e Livre',
    icon: BookOpen,
    highlight: false,
  },
  {
    name: 'Suporte & Tickets 24h',
    domain: 'support.wazzimagiygg.com',
    url: 'https://support.wazzimagiygg.com/',
    description: 'Central de Atendimento',
    icon: LifeBuoy,
    highlight: false,
  },
  {
    name: 'Dossiê A Verdade',
    domain: 'wazzimagiygg.com/averdade',
    url: 'https://wazzimagiygg.com/averdade/',
    description: 'Transparência & Investigação',
    icon: FileWarning,
    highlight: false,
  },
  {
    name: 'Apoie & Doações',
    domain: 'wazzimagiygg.com/donate',
    url: 'https://wazzimagiygg.com/donate/',
    description: 'Conhecimento Livre',
    icon: HeartHandshake,
    highlight: false,
  },
];

export function Footer({
  onNavigate,
  deviceMode,
  onToggleDeviceMode,
  onOpenAppearance,
}: FooterProps) {
  const { isExtensionEnabled, effectiveTheme } = useExtensions();
  const { openErrorReport } = useErrorReport();
  const themeExtensionActive = isExtensionEnabled('ext_theme_switcher');
  const activeThemeLabel =
    ALL_THEME_OPTIONS.find((t) => t.id === effectiveTheme)?.label || 'Aparência & Temas';

  return (
    <footer
      className={`mt-10 sm:mt-12 bg-[#f8f9fa] dark:bg-[#0b0f17] border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400 py-6 ${
        deviceMode === 'mobile' ? 'pb-24' : 'pb-24 md:pb-6'
      } transition-colors select-none font-sans no-print w-full max-w-full overflow-x-clip`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-4 min-w-0">
        {/* Official Wikimedia-style Mobile / Desktop View Selector Bar */}
        <div className="bg-slate-200/70 dark:bg-slate-900 p-2.5 rounded-xl flex flex-wrap items-center justify-between gap-2 border border-slate-300/80 dark:border-slate-800">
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
              className={`px-3 min-h-[38px] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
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
              className={`px-3 min-h-[38px] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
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
              className={`px-3 min-h-[38px] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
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

            {themeExtensionActive && (
              <button
                id="btn-footer-appearance-page"
                type="button"
                onClick={onOpenAppearance}
                className="px-3 min-h-[38px] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 hover:text-blue-600 dark:hover:text-blue-400 shadow-2xs cursor-pointer whitespace-nowrap"
                title="Abrir personalização de aparência e temas do portal"
              >
                <Palette size={13} className="text-amber-500" />
                <span>Aparência: {activeThemeLabel}</span>
              </button>
            )}

            <PWAInstallButton variant="footer" />

            <button
              id="btn-footer-report-error"
              type="button"
              onClick={() =>
                openErrorReport({
                  category: 'other',
                  errorContext: 'Rodapé do portal',
                  pageUrl: window.location.href,
                })
              }
              className="px-3 min-h-[38px] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition bg-white dark:bg-slate-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-300/80 dark:border-rose-800/80 shadow-2xs cursor-pointer whitespace-nowrap"
              title="Reportar um erro aos administradores e burocratas"
            >
              <Bug size={13} />
              <span>Reportar erro</span>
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
            Este Wiki-site é um projeto do ecossistema WazzimaGiygg,{' '}
            <a
              href={formatExternalUrl('https://wazzimagiygg.com/')}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 dark:text-blue-400 hover:underline font-semibold"
            >
              wazzimagiygg.com
            </a>{' '}
            &amp;{' '}
            <a
              href={formatExternalUrl('https://cientifico.wazzimagiygg.com/')}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1a5f7a] dark:text-[#61a5c2] hover:underline font-semibold"
            >
              cientifico.wazzimagiygg.com
            </a>
            . Don&apos;t play fool, Chronus!
          </p>
        </div>

        {/* Ecossistema WazzimaGiygg de Produtos e Serviços */}
        <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              Ecossistema WazzimaGiygg — Produtos e Serviços
            </span>
            <span className="text-[10px] text-slate-400">
              Plataformas oficiais integradas
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {WAZZIMA_ECOSYSTEM_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <a
                  key={item.domain}
                  href={formatExternalUrl(item.url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`flex items-center gap-2.5 p-2 rounded-lg border transition-colors ${
                    item.highlight
                      ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-300 dark:border-sky-800 hover:border-[#1a5f7a]'
                      : 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 hover:border-slate-400 dark:hover:border-slate-600'
                  }`}
                >
                  <div
                    className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${
                      item.highlight
                        ? 'bg-[#1a5f7a] text-white'
                        : 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
                      {item.name}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      {item.domain} · {item.description}
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        </div>

        {/* Google Reader Revenue Manager Donation CTA Banner */}
        <div className="pt-1">
          <GoogleReaderRevenueDonation
            variant="banner"
            title="Apoie o Conhecimento Livre (Google Reader Revenue Manager)"
            description="Mantenha a biblioteca científica no ar, rápida e sem anúncios. Clique para abrir o botão de doação oficial do Google."
          />
        </div>

        {/* App Install Banner (Smartphone & Desktop) */}
        <div className="pt-1">
          <PWAInstallButton variant="banner" />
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
