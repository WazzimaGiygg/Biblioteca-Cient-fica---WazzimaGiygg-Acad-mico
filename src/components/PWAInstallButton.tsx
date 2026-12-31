import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Download,
  Smartphone,
  Monitor,
  X,
  Share,
  MoreVertical,
  PlusSquare,
  CheckCircle2,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'footer' | 'banner';
  compact?: boolean;
}

export function PWAInstallButton({
  variant = 'header',
  compact = false,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);
  const [tab, setTab] = useState<'mobile' | 'desktop'>('mobile');

  useEffect(() => {
    if (guideOpen) {
      setTab(isIOS || isAndroid ? 'mobile' : 'desktop');
    }
  }, [guideOpen, isIOS, isAndroid]);

  useEffect(() => {
    if (!guideOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [guideOpen]);

  // Hide install button when already running as an installed app
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setGuideOpen(true);
  };

  const renderTrigger = () => {
    if (variant === 'header') {
      return (
        <button
          id="btn-pwa-install-header"
          type="button"
          onClick={() => void handleClick()}
          title="Instalar aplicativo no smartphone ou computador"
          aria-label="Instalar aplicativo"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 min-h-[38px] rounded-full bg-[#61a5c2]/20 hover:bg-[#61a5c2]/35 border border-[#61a5c2]/50 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#8ecae6] shrink-0" aria-hidden="true" />
          <span className={compact ? 'hidden' : 'hidden lg:inline'}>Instalar App</span>
        </button>
      );
    }

    if (variant === 'banner') {
      return (
        <div className="bg-gradient-to-r from-[#1a1a2e] to-[#16213e] text-white rounded-xl p-4 border border-[#61a5c2]/40 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <img
              src="/pwa-192x192.png"
              alt="Ícone WazzimaGiygg Acadêmico"
              className="w-11 h-11 rounded-xl shrink-0 border border-white/15"
            />
            <div className="min-w-0">
              <div className="text-sm font-bold leading-tight">
                Aplicativo para Smartphone e Computador
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
                Instale o WazzimaGiygg Acadêmico no Android, iPhone, Windows, macOS ou Linux para abrir direto da tela inicial e consultar recursos em cache mesmo offline.
              </p>
            </div>
          </div>
          <button
            id="btn-pwa-install-banner"
            type="button"
            onClick={() => void handleClick()}
            className="inline-flex items-center justify-center gap-2 px-4 min-h-[40px] rounded-lg bg-[#61a5c2] hover:bg-[#4c90ad] text-[#0b1320] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isInstallable ? 'Instalar agora' : 'Como instalar'}</span>
          </button>
        </div>
      );
    }

    return (
      <button
        id="btn-pwa-install-footer"
        type="button"
        onClick={() => void handleClick()}
        title="Instalar o aplicativo WazzimaGiygg Acadêmico no smartphone ou computador"
        className="px-3 min-h-[38px] rounded-lg text-xs font-semibold flex items-center gap-1.5 transition bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white border border-[#1a5f7a] shadow-2xs cursor-pointer whitespace-nowrap"
      >
        <Download size={13} aria-hidden="true" />
        <span>Instalar aplicativo</span>
      </button>
    );
  };

  return (
    <>
      {renderTrigger()}

      {guideOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="pwa-install-modal-title"
            onClick={() => setGuideOpen(false)}
          >
            <div
              className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden text-slate-900 dark:text-slate-100"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-gradient-to-r from-[#1a1a2e] to-[#16213e] text-white px-5 py-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src="/pwa-192x192.png"
                    alt="WazzimaGiygg Acadêmico"
                    className="w-10 h-10 rounded-xl border border-white/20 shrink-0"
                  />
                  <div className="min-w-0">
                    <h2 id="pwa-install-modal-title" className="text-base font-bold leading-tight truncate">
                      Instalar WazzimaGiygg Acadêmico
                    </h2>
                    <p className="text-xs text-slate-300 mt-0.5">
                      App gratuito para smartphone e computador
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  aria-label="Fechar janela de instalação"
                  className="p-1.5 rounded-lg hover:bg-white/15 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setTab('mobile')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      tab === 'mobile'
                        ? 'bg-white dark:bg-slate-900 text-[#1a5f7a] dark:text-[#61a5c2] shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Smartphone className="w-4 h-4" aria-hidden="true" />
                    <span>Smartphone</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('desktop')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      tab === 'desktop'
                        ? 'bg-white dark:bg-slate-900 text-[#1a5f7a] dark:text-[#61a5c2] shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Monitor className="w-4 h-4" aria-hidden="true" />
                    <span>Computador</span>
                  </button>
                </div>

                {tab === 'mobile' ? (
                  <div className="space-y-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <span>Android (Chrome / Edge / Samsung Internet)</span>
                      </div>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>
                          Toque no menu{' '}
                          <MoreVertical className="w-3.5 h-3.5 inline -mt-0.5 text-slate-500" aria-hidden="true" />{' '}
                          no canto superior do navegador.
                        </li>
                        <li>
                          Selecione <strong>Instalar aplicativo</strong> ou{' '}
                          <strong>Adicionar à tela inicial</strong>.
                        </li>
                        <li>Confirme em <strong>Instalar</strong> para criar o ícone do app.</li>
                      </ol>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="font-bold text-slate-900 dark:text-white">
                        iPhone e iPad (Safari)
                      </div>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>
                          Abra o portal no <strong>Safari</strong> e toque em{' '}
                          <strong>Compartilhar</strong>{' '}
                          <Share className="w-3.5 h-3.5 inline -mt-0.5 text-slate-500" aria-hidden="true" />.
                        </li>
                        <li>
                          Role para baixo e toque em <strong>Adicionar à Tela de Início</strong>{' '}
                          <PlusSquare className="w-3.5 h-3.5 inline -mt-0.5 text-slate-500" aria-hidden="true" />.
                        </li>
                        <li>Toque em <strong>Adicionar</strong> no canto superior direito.</li>
                      </ol>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="font-bold text-slate-900 dark:text-white">
                        Windows, Linux e ChromeOS (Chrome / Edge / Brave)
                      </div>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>
                          Clique no ícone de <strong>Instalar</strong>{' '}
                          <Download className="w-3.5 h-3.5 inline -mt-0.5 text-slate-500" aria-hidden="true" />{' '}
                          na extremidade direita da barra de endereços.
                        </li>
                        <li>
                          Ou abra o menu{' '}
                          <MoreVertical className="w-3.5 h-3.5 inline -mt-0.5 text-slate-500" aria-hidden="true" />{' '}
                          → <strong>Salvar e compartilhar</strong> / <strong>Aplicativos</strong> →{' '}
                          <strong>Instalar WazzimaGiygg Acadêmico</strong>.
                        </li>
                        <li>O aplicativo abrirá em janela própria e aparecerá no menu Iniciar ou Dock.</li>
                      </ol>
                    </div>

                    <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
                      <div className="font-bold text-slate-900 dark:text-white">
                        macOS (Safari / Chrome / Edge)
                      </div>
                      <ol className="list-decimal list-inside space-y-1">
                        <li>
                          No <strong>Safari</strong>: clique em <strong>Arquivo</strong> →{' '}
                          <strong>Adicionar ao Dock…</strong>
                        </li>
                        <li>
                          No <strong>Chrome ou Edge</strong>: clique no ícone{' '}
                          <Download className="w-3.5 h-3.5 inline -mt-0.5 text-slate-500" aria-hidden="true" />{' '}
                          na barra de endereços e confirme em <strong>Instalar</strong>.
                        </li>
                      </ol>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    Janela própria, atalhos rápidos e cache offline
                  </span>
                  <button
                    type="button"
                    onClick={() => setGuideOpen(false)}
                    className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold hover:opacity-90 transition cursor-pointer"
                  >
                    Entendi
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
