import { useState, useEffect, useCallback } from 'react';
import { apiUrl, hasBackendProxy, isMissingBackendResponse } from '../services/backendAvailability';
import {
  X,
  Bot,
  Search,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Copy,
  ExternalLink,
  Globe,
  FileCode2,
} from 'lucide-react';
import { formatExternalUrl } from '../utils/linkUtils';
import { useToast } from './ToastContainer';

interface RobotsGroup {
  userAgents: string[];
  allow: string[];
  disallow: string[];
  crawlDelay?: number;
}

interface RobotsSearchResult {
  targetRobotsUrl: string;
  finalUrl: string;
  status: number;
  found: boolean;
  rawText: string;
  groups: RobotsGroup[];
  sitemaps: string[];
  summary: {
    allowsGooglebot: boolean;
    allowsScholarBot: boolean;
    hasWildcardDisallowAll: boolean;
  };
  pathEvaluation: {
    allowed: boolean;
    matchedAgent: string | null;
    matchedRule: string | null;
  };
}

interface RobotsTxtModalProps {
  open: boolean;
  initialDomain?: string;
  onClose: () => void;
}

const PRESET_DOMAINS = [
  { label: 'cientifico.wazzimagiygg.com (Site)', value: 'self' },
  { label: 'wazzimagiygg.com', value: 'wazzimagiygg.com' },
  { label: 'wikizero.wazzimagiygg.com', value: 'wikizero.wazzimagiygg.com' },
  { label: 'arxiv.org', value: 'arxiv.org' },
  { label: 'scielo.org', value: 'scielo.org' },
  { label: 'zenodo.org', value: 'zenodo.org' },
  { label: 'plos.org', value: 'plos.org' },
];

export function RobotsTxtModal({ open, initialDomain = '', onClose }: RobotsTxtModalProps) {
  const { showToast } = useToast();
  const [domainInput, setDomainInput] = useState(initialDomain || 'self');
  const [testPath, setTestPath] = useState('/');
  const [testAgent, setTestAgent] = useState('Googlebot-Scholar');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RobotsSearchResult | null>(null);

  const runSearch = useCallback(
    async (target: string, pathArg: string, agentArg: string) => {
      const cleanTarget = target.trim();
      if (!cleanTarget) return;
      setLoading(true);
      setError(null);
      try {
        if (!(await hasBackendProxy())) {
          throw new Error('A consulta de robots.txt requer o servidor backend ativo.');
        }
        const res = await fetch(apiUrl('/api/robots/search'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            domainOrUrl: cleanTarget,
            testPath: pathArg || '/',
            testAgent: agentArg || 'Googlebot-Scholar',
          }),
        });
        if (isMissingBackendResponse(res)) {
          throw new Error('A consulta de robots.txt requer o servidor backend ativo.');
        }
        const data = (await res.json()) as RobotsSearchResult & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || 'Falha ao consultar robots.txt.');
        }
        setResult(data);
      } catch (err) {
        setResult(null);
        setError(err instanceof Error ? err.message : 'Erro ao buscar robots.txt.');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (open) {
      const startTarget = initialDomain.trim() || 'self';
      setDomainInput(startTarget);
      void runSearch(startTarget, testPath, testAgent);
    }
  }, [open, initialDomain, runSearch]); // intentionally runs on modal open / target change

  if (!open) return null;

  const handleCopyRaw = async () => {
    if (!result?.rawText) return;
    try {
      await navigator.clipboard.writeText(result.rawText);
      showToast('Conteúdo do robots.txt copiado!', 'success');
    } catch {
      showToast('Não foi possível copiar o texto.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-[105] bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-2xl sm:rounded-2xl max-w-4xl w-full max-h-[92vh] sm:max-h-[88vh] shadow-2xl overflow-hidden my-0 sm:my-8 flex flex-col">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-gradient-to-r from-[#0d3b4f] to-[#1a5f7a] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold leading-tight truncate">
                Buscador &amp; Inspetor de robots.txt
              </h2>
              <p className="text-xs text-sky-100 line-clamp-1 sm:line-clamp-none">
                Consulte diretivas de rastreamento, Sitemaps e permissões de indexação em tempo real
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar buscador robots.txt"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-white/15 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-5 flex-1 overflow-y-auto">
          {/* Presets */}
          <div className="space-y-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 block">
              Domínios Rápidos (Ecossistema &amp; Repositórios):
            </span>
            <div className="flex sm:flex-wrap gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
              {PRESET_DOMAINS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => {
                    setDomainInput(preset.value);
                    void runSearch(preset.value, testPath, testAgent);
                  }}
                  className={`px-3 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    domainInput === preset.value
                      ? 'bg-[#1a5f7a] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(domainInput, testPath, testAgent);
            }}
            className="grid grid-cols-1 md:grid-cols-12 gap-3"
          >
            <div className="md:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Domínio ou URL
              </label>
              <div className="relative">
                <Globe className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={domainInput}
                  onChange={(e) => setDomainInput(e.target.value)}
                  placeholder="ex: cientifico.wazzimagiygg.com ou scielo.org"
                  className="w-full pl-9 pr-3 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
                />
              </div>
            </div>

            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Testar Caminho
              </label>
              <input
                type="text"
                value={testPath}
                onChange={(e) => setTestPath(e.target.value)}
                placeholder="/ ou /api/"
                className="w-full px-3 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Robô / Bot
              </label>
              <select
                value={testAgent}
                onChange={(e) => setTestAgent(e.target.value)}
                className="w-full px-2.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
              >
                <option value="Googlebot-Scholar">Googlebot-Scholar</option>
                <option value="Googlebot">Googlebot</option>
                <option value="Google-Extended">Google Gemini (Google-Extended)</option>
                <option value="DeepSeekBot">DeepSeekBot</option>
                <option value="ia_archiver">Wayback Machine (ia_archiver)</option>
                <option value="GPTBot">ChatGPT (GPTBot)</option>
                <option value="ClaudeBot">Claude (ClaudeBot)</option>
                <option value="PerplexityBot">PerplexityBot</option>
                <option value="Wikimedia">Wikimedia / Wikipedia</option>
                <option value="Pywikibot">Pywikibot</option>
                <option value="*">Qualquer (*)</option>
                <option value="WazzimaGiyggAcademico">WazzimaGiyggBot</option>
              </select>
            </div>

            <div className="md:col-span-2 flex items-end">
              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{loading ? 'Buscando...' : 'Buscar'}</span>
              </button>
            </div>
          </form>

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="space-y-4">
              {/* Top Diagnostic Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400 block mb-1">Arquivo &amp; Status</span>
                  <div className="flex items-center gap-1.5 font-bold text-slate-900 dark:text-white">
                    {result.found ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                    )}
                    <span>
                      {result.found ? `robots.txt encontrado (HTTP ${result.status})` : `Ausente ou vazio (HTTP ${result.status})`}
                    </span>
                  </div>
                  <a
                    href={formatExternalUrl(result.finalUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-[#1a5f7a] dark:text-[#61a5c2] hover:underline mt-1 break-all"
                  >
                    <span>{result.finalUrl}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400 block mb-1">
                    Teste: {testAgent} em &ldquo;{testPath}&rdquo;
                  </span>
                  <div className="flex items-center gap-1.5 font-bold">
                    {result.pathEvaluation.allowed ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="text-emerald-700 dark:text-emerald-400">Rastreamento Permitido</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-rose-600 shrink-0" />
                        <span className="text-rose-700 dark:text-rose-400">Rastreamento Bloqueado</span>
                      </>
                    )}
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-1 font-mono">
                    {result.pathEvaluation.matchedRule || 'Sem regra restritiva (permitido por padrão)'}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-800">
                  <span className="text-slate-500 dark:text-slate-400 block mb-1">Motores Acadêmicos</span>
                  <div className="space-y-1 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span>Googlebot:</span>
                      <span
                        className={`font-bold ${
                          result.summary.allowsGooglebot
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {result.summary.allowsGooglebot ? 'Permitido' : 'Bloqueado'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Googlebot-Scholar:</span>
                      <span
                        className={`font-bold ${
                          result.summary.allowsScholarBot
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {result.summary.allowsScholarBot ? 'Permitido' : 'Bloqueado'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sitemaps */}
              {result.sitemaps.length > 0 && (
                <div className="p-3.5 rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-xs">
                  <span className="font-bold text-[#1a5f7a] dark:text-[#61a5c2] block mb-1.5">
                    Sitemaps Declarados ({result.sitemaps.length}):
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {result.sitemaps.map((sm) => (
                      <a
                        key={sm}
                        href={formatExternalUrl(sm)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-sky-200 dark:border-sky-800 text-[#1a5f7a] dark:text-[#61a5c2] hover:underline font-mono text-[11px]"
                      >
                        <span>{sm}</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              {/* Parsed User-Agent Groups */}
              {result.groups.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Regras por User-Agent ({result.groups.length})
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {result.groups.slice(0, 12).map((grp, idx) => (
                      <div
                        key={`${grp.userAgents.join('-')}-${idx}`}
                        className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-bold text-[#1a5f7a] dark:text-[#61a5c2]">
                            User-agent: {grp.userAgents.join(', ')}
                          </span>
                          {typeof grp.crawlDelay === 'number' && (
                            <span className="text-[10px] font-mono text-amber-600 dark:text-amber-400">
                              Crawl-delay: {grp.crawlDelay}s
                            </span>
                          )}
                        </div>
                        <div className="space-y-1 font-mono text-[11px] max-h-36 overflow-y-auto">
                          {grp.allow.map((a, i) => (
                            <div key={`a-${i}`} className="text-emerald-700 dark:text-emerald-400">
                              Allow: {a}
                            </div>
                          ))}
                          {grp.disallow.map((d, i) => (
                            <div key={`d-${i}`} className="text-rose-700 dark:text-rose-400">
                              Disallow: {d || '(vazio — permite tudo)'}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Raw Text */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-300">
                    <FileCode2 className="w-3.5 h-3.5" />
                    <span>Conteúdo Bruto de robots.txt</span>
                  </span>
                  {result.rawText && (
                    <button
                      type="button"
                      onClick={() => void handleCopyRaw()}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar</span>
                    </button>
                  )}
                </div>
                <pre className="p-3.5 rounded-xl bg-slate-950 text-slate-100 text-[11px] font-mono overflow-x-auto max-h-56 whitespace-pre-wrap break-words border border-slate-800">
                  {result.rawText || '# Nenhum conteúdo robots.txt retornado para este domínio.'}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
