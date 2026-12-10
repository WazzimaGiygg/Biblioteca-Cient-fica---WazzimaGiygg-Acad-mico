import { X, Palette, Check } from 'lucide-react';
import {
  ALL_THEME_OPTIONS,
  type AppearanceTheme,
  type ThemeOptionMeta,
} from '../types/theme';

export type { AppearanceTheme };

interface AppearanceModalProps {
  open: boolean;
  theme: AppearanceTheme;
  onSelectTheme: (theme: AppearanceTheme) => void;
  onClose: () => void;
  isAdminMode?: boolean;
}

const GROUPS: { id: ThemeOptionMeta['group']; title: string }[] = [
  { id: 'padrao', title: 'Modos Padrão de Leitura' },
  { id: 'retro', title: 'Sistemas Retrô' },
  { id: 'tematico', title: 'Portais, Sátira & Jogos' },
  { id: 'sistema', title: 'Operação & Manutenção (Admin)' },
];

export function AppearanceModal({
  open,
  theme,
  onSelectTheme,
  onClose,
  isAdminMode = false,
}: AppearanceModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[105] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4 no-print overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="appearance-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl max-w-3xl w-full max-h-[92vh] sm:max-h-[88vh] shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden my-0 sm:my-6 flex flex-col">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="min-w-0 pr-2">
            <h3
              id="appearance-modal-title"
              className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2"
            >
              <Palette className="w-5 h-5 shrink-0" />
              <span>Extensão de Aparência &amp; Temas</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {isAdminMode
                ? 'Modo Administrador: o tema selecionado aqui torna-se o padrão global ao entrar no site.'
                : 'Escolha o visual do portal científico nesta sessão de leitura'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 sm:space-y-6 flex-1 overflow-y-auto">
          {GROUPS.filter((grp) => grp.id !== 'sistema' || isAdminMode).map((grp) => {
            const items = ALL_THEME_OPTIONS.filter((opt) => opt.group === grp.id);
            return (
              <div key={grp.id} className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {grp.title}
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {items.map((opt) => {
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onSelectTheme(opt.id)}
                        className={`text-left p-3.5 rounded-xl border-2 transition-all flex flex-col gap-2.5 cursor-pointer ${
                          active
                            ? 'border-[#1a5f7a] dark:border-[#61a5c2] ring-2 ring-[#1a5f7a]/20 bg-sky-50/40 dark:bg-sky-950/20'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        {/* Mini Visual Preview Swatch */}
                        <div
                          className="w-full h-12 rounded-lg border border-black/15 overflow-hidden flex flex-col"
                          style={{ backgroundColor: opt.swatchBg }}
                        >
                          <div
                            className="h-4 px-2 flex items-center justify-between"
                            style={{ backgroundColor: opt.swatchHeader }}
                          >
                            <span className="w-8 h-1.5 rounded-xs bg-white/75" />
                            <span
                              className="w-2.5 h-2.5 rounded-xs"
                              style={{ backgroundColor: opt.swatchAccent }}
                            />
                          </div>
                          <div className="flex-1 p-1.5 flex items-center justify-between gap-2">
                            <span
                              className="h-1.5 w-16 rounded-xs opacity-75"
                              style={{ backgroundColor: opt.swatchText }}
                            />
                            <span
                              className="h-2.5 w-8 rounded-xs"
                              style={{ backgroundColor: opt.swatchAccent }}
                            />
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-snug">
                              {opt.label}
                            </span>
                            {active && (
                              <Check className="w-4 h-4 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
                            )}
                          </div>
                          <span className="text-[10px] font-semibold text-[#1a5f7a] dark:text-[#61a5c2] block mt-0.5">
                            {opt.subtitle}
                          </span>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                            {opt.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
