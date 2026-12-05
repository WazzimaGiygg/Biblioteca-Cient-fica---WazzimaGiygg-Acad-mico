import { X, Sun, Moon, BookOpen, Palette } from 'lucide-react';

export type AppearanceTheme = 'light' | 'dark' | 'sepia';

interface AppearanceModalProps {
  open: boolean;
  theme: AppearanceTheme;
  onSelectTheme: (theme: AppearanceTheme) => void;
  onClose: () => void;
}

export function AppearanceModal({
  open,
  theme,
  onSelectTheme,
  onClose,
}: AppearanceModalProps) {
  if (!open) return null;

  const options: {
    id: AppearanceTheme;
    label: string;
    desc: string;
    icon: typeof Sun;
    previewClass: string;
  }[] = [
    {
      id: 'light',
      label: 'Modo Claro (Padrão)',
      desc: 'Fundo claro de alto contraste para leitura científica diurna.',
      icon: Sun,
      previewClass: 'bg-[#f8f9fa] border-slate-300 text-slate-900',
    },
    {
      id: 'dark',
      label: 'Modo Escuro',
      desc: 'Superfícies escuras suaves para leitura confortável à noite.',
      icon: Moon,
      previewClass: 'bg-slate-900 border-slate-700 text-slate-100',
    },
    {
      id: 'sepia',
      label: 'Modo Sépia Editorial',
      desc: 'Tom de papel clássico para leitura prolongada de artigos.',
      icon: BookOpen,
      previewClass: 'bg-[#f4ecd8] border-[#d6c7a9] text-[#3b2f20]',
    },
  ];

  return (
    <div
      className="fixed inset-0 z-[105] bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="appearance-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3
            id="appearance-modal-title"
            className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2"
          >
            <Palette className="w-5 h-5" />
            <span>Aparência &amp; Temas</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-3">
          {options.map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onSelectTheme(opt.id)}
                className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-start gap-3.5 cursor-pointer ${
                  active
                    ? 'border-[#1a5f7a] dark:border-[#61a5c2] ring-2 ring-[#1a5f7a]/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${opt.previewClass}`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {opt.label}
                    </span>
                    {active && (
                      <span className="text-[11px] font-bold text-[#1a5f7a] dark:text-[#61a5c2]">
                        Ativo
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{opt.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
