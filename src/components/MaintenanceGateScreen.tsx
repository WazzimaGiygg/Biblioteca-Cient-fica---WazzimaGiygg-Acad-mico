import { useState } from 'react';
import { Wrench, ShieldAlert, LogOut, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { APP_UPDATE_CYCLE } from '../types/extensions';

export function MaintenanceGateScreen() {
  const { user, authReady, isAdmin, loginGoogle, logout } = useAuth();
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const isGoogleProvider = Boolean(
    user?.providerData?.some((provider) => provider.providerId === 'google.com'),
  );
  const isGoogleAdmin = Boolean(user && isAdmin && isGoogleProvider);

  const handleGoogleAdminLogin = async () => {
    setErrorMessage('');
    setLoadingGoogle(true);
    try {
      await loginGoogle();
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir o login Google de Administrador.',
      );
    } finally {
      setLoadingGoogle(false);
    }
  };

  if (!authReady) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-100 px-4">
        <div className="max-w-md w-full bg-slate-900 rounded-2xl border border-amber-500/30 shadow-2xl p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center mx-auto mb-4">
            <Wrench className="w-6 h-6 animate-pulse" />
          </div>
          <h1 className="text-lg font-bold text-white mb-1">
            Verificando Modo Manutenção
          </h1>
          <p className="text-xs text-slate-400 mb-5">
            Validando credenciais de acesso administrativo...
          </p>
          <div className="w-8 h-8 border-4 border-slate-700 border-t-amber-500 rounded-full animate-spin mx-auto" />
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-amber-950/60 text-slate-100 px-4 py-10">
      <div className="max-w-lg w-full bg-slate-900/95 rounded-2xl border-2 border-amber-500/50 shadow-2xl overflow-hidden">
        {/* Top Accent Header */}
        <div className="px-6 py-5 bg-amber-500/10 border-b border-amber-500/30 flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-400 flex items-center justify-center shrink-0">
            <Wrench className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <span className="inline-block text-[11px] font-mono font-bold uppercase tracking-wider text-amber-400">
              cientifico.wazzimagiygg.com · {APP_UPDATE_CYCLE}
            </span>
            <h1 className="text-xl font-bold text-white mt-0.5">
              Site em Manutenção Programada
            </h1>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-slate-300 leading-relaxed">
            O portal <strong className="text-white">WazzimaGiygg Acadêmico</strong> está
            temporariamente em modo de manutenção para ajustes técnicos e atualização de acervo. O
            acesso público será normalizado assim que os trabalhos forem concluídos.
          </p>

          {/* Status warning if a non-admin or non-Google user is currently signed in */}
          {user && !isGoogleAdmin && (
            <div className="p-3.5 rounded-xl bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-rose-100">
                  Acesso não liberado para a sessão atual
                </p>
                {isAdmin && !isGoogleProvider ? (
                  <p>
                    Você entrou com e-mail/senha ({user.email || user.uid}), mas o modo manutenção
                    exige autenticação do Administrador diretamente pelo <strong>Login Google</strong>.
                  </p>
                ) : (
                  <p>
                    A conta conectada ({user.email || user.uid}) não possui autorização de
                    Administrador para acessar o portal durante a manutenção.
                  </p>
                )}
              </div>
            </div>
          )}

          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
              {errorMessage}
            </div>
          )}

          {/* Google Admin Bypass Box */}
          <div className="p-4 rounded-xl bg-slate-800/70 border border-slate-700 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
              <Lock className="w-3.5 h-3.5" />
              <span>Acesso do Administrador (Login Google)</span>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Caso seja o administrador do portal, autentique-se abaixo com a conta Google
              autorizada para liberar o acesso e gerenciar ou desativar o modo manutenção.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={loadingGoogle}
                onClick={() => void handleGoogleAdminLogin()}
                className="flex-1 min-w-[220px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-sm font-bold shadow-sm disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>
                  {loadingGoogle ? 'Autenticando com Google...' : 'Entrar com Google (Administrador)'}
                </span>
              </button>

              {user && (
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-600 text-slate-200 hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sair</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
