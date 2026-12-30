import React from 'react';
import { AlertTriangle, Bug, RefreshCw } from 'lucide-react';
import { dispatchOpenErrorReport } from '../context/ErrorReportContext';

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = {
    hasError: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado de renderização.',
    };
  }

  componentDidCatch(error: Error) {
    // Keep error details available solely for optional user reporting
    if (error?.message && !this.state.errorMessage) {
      this.setState({ errorMessage: error.message });
    }
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleReport = () => {
    dispatchOpenErrorReport({
      category: 'crash',
      errorContext: 'Falha inesperada na interface',
      errorMessage: this.state.errorMessage,
      pageUrl: window.location.href,
    });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="min-h-screen bg-[#f8f9fa] dark:bg-[#0b0f17] text-slate-900 dark:text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center shadow-lg space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h1 className="text-xl font-bold">Ocorreu um erro inesperado</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Algo impediu o carregamento desta tela. Você pode recarregar a página ou reportar este erro diretamente aos administradores e burocratas.
          </p>
          {this.state.errorMessage && (
            <p className="text-xs font-mono bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-3 py-2 rounded-xl break-words">
              {this.state.errorMessage}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={this.handleReport}
              className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
            >
              <Bug className="w-4 h-4" />
              <span>Reportar erro aos admins e burocratas</span>
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recarregar página</span>
            </button>
          </div>
        </div>
      </main>
    );
  }
}
