import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import type { ToastMessage } from '../types/academico';

interface ToastContextValue {
  showToast: (message: string, type?: ToastMessage['type']) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastMessage['type'] = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(
        () => {
          dismiss(id);
        },
        type === 'error' ? 7000 : 3600,
      );
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        className="fixed bottom-5 right-5 z-[110] flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0 no-print"
        aria-live="polite"
      >
        {toasts.map((toast) => {
          const palette =
            toast.type === 'success'
              ? 'bg-emerald-700 text-white border-emerald-600'
              : toast.type === 'error'
                ? 'bg-rose-700 text-white border-rose-600'
                : toast.type === 'warning'
                  ? 'bg-amber-600 text-white border-amber-500'
                  : 'bg-[#1a5f7a] text-white border-[#2c7da0]';

          const Icon =
            toast.type === 'success'
              ? CheckCircle2
              : toast.type === 'error'
                ? AlertCircle
                : toast.type === 'warning'
                  ? AlertTriangle
                  : Info;

          return (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium transition-all ${palette}`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="flex-1 text-xs sm:text-sm leading-snug">{toast.message}</span>
              {toast.type === 'error' && (
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(
                      new CustomEvent('wazzima:report-error', {
                        detail: {
                          category: 'other',
                          errorContext: 'Aviso de erro na interface',
                          errorMessage: toast.message,
                          pageUrl: window.location.href,
                        },
                      }),
                    );
                    dismiss(toast.id);
                  }}
                  className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Reportar
                </button>
              )}
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="p-0.5 rounded hover:bg-white/15 transition-colors cursor-pointer shrink-0"
                aria-label="Fechar aviso"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
