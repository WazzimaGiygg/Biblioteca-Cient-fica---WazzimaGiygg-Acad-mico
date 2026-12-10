import { ShieldAlert, RefreshCw, Puzzle, CheckCircle2, XCircle, Lock, LogIn } from 'lucide-react';
import { useExtensions } from '../context/ExtensionContext';
import { useAuth } from '../context/AuthContext';
import { APP_UPDATE_CYCLE, EXTENSION_REGISTRY } from '../types/extensions';

export function ExtensionGateScreen() {
  const {
    bootStatus,
    bootError,
    allExtensionsVerified,
    diagnostics,
    reloadExtensions,
    resetAllSettings,
  } = useExtensions();
  const { user, isAdmin, openLoginModal } = useAuth();

  if (bootStatus === 'loading') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f8f9fa] dark:bg-[#0b0f17] px-4">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg p-7 text-center">
          <div className="w-12 h-12 rounded-2xl bg-[#1a5f7a]/10 text-[#1a5f7a] dark:text-[#61a5c2] flex items-center justify-center mx-auto mb-4">
            <Puzzle className="w-6 h-6 animate-pulse" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white mb-1">
            Inicializando Extensões {APP_UPDATE_CYCLE}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
            Verificando módulos de busca acadêmica, integridade e proteção de links antes de liberar o acesso.
          </p>
          <div className="w-8 h-8 border-4 border-slate-200 dark:border-slate-700 border-t-[#1a5f7a] rounded-full animate-spin mx-auto" />
        </div>
      </div>
    );
  }

  if (bootStatus === 'blocked' || !allExtensionsVerified) {
    const loadedCount = diagnostics.filter((d) => d.loaded).length;
    const expectedCount = EXTENSION_REGISTRY.length;

    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 dark:bg-[#090d14] p-4">
        <div className="max-w-xl w-full bg-white dark:bg-slate-900 rounded-2xl border-2 border-rose-500/70 shadow-2xl p-6 sm:p-8">
          <div className="flex items-start gap-3 mb-4">
            <div className="w-11 h-11 rounded-xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-block text-[11px] font-mono font-bold uppercase tracking-wider text-rose-700 dark:text-rose-400">
                  Bloqueio de Segurança · Regra WAD.08.GJ.01
                </span>
                <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400">
                  Carregadas: {loadedCount} / {expectedCount}
                </span>
              </div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                O site não pode ser aberto sem as extensões carregadas corretamente
              </h1>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-xs text-rose-800 dark:text-rose-200 mb-5">
            {bootError ||
              `Verificação incompleta (${loadedCount}/${expectedCount} módulos carregados). O acesso ao portal foi bloqueado até que todas as extensões sejam inicializadas corretamente.`}
          </div>

          {diagnostics.length > 0 && (
            <div className="mb-5 max-h-56 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {diagnostics.map((item) => (
                <div key={item.id} className="px-3.5 py-2 flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                    {item.name}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 shrink-0 font-semibold ${
                      item.loaded
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {item.loaded ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5" />
                    )}
                    <span>{item.statusText}</span>
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void reloadExtensions(false)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                <span>Tentar Recarregar Extensões</span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => void resetAllSettings(user?.email)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>Restaurar Extensões (Admin)</span>
                </button>
              )}
            </div>

            {!user && (
              <button
                type="button"
                onClick={openLoginModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Recuperação Admin</span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return null;
}
