import { useMemo, useState } from 'react';
import {
  Database,
  DownloadCloud,
  Search,
  CheckCircle2,
  X,
  Layers,
  AlertTriangle,
  Bug,
} from 'lucide-react';
import { dispatchOpenErrorReport } from '../context/ErrorReportContext';
import { useAuth } from '../context/AuthContext';
import {
  fetchFirestoreDuplicateIndex,
  importScholarArticleToFirestore,
} from '../services/academicoService';
import {
  CORE_SCHOLAR_PACKS,
  fetchCorePackWorks,
  searchGlobalScholarWorks,
  type CoreScholarPack,
} from '../services/scholarApiService';
import { useExtensions } from '../context/ExtensionContext';
import {
  searchAllActiveReposStreaming,
  searchArxivPapers,
  searchCrossrefWorks,
  searchDoajArticles,
  searchEuropePmc,
  searchGoogleScholarIntegrated,
  searchHalArchives,
  searchPlosArticles,
  searchScieloArticles,
  searchZenodoRecords,
} from '../services/multiRepoService';
import type { Article } from '../types/academico';
import {
  buildDuplicateIndex,
  deduplicateArticleBatch,
  findDuplicateArticle,
  type DuplicateMatchResult,
} from '../utils/duplicateChecker';
import { generateUID, getSafeYear } from '../utils/formatters';
import { useToast } from './ToastContainer';

interface DatabaseImporterModalProps {
  open: boolean;
  existingArticles: Article[];
  onImported: () => Promise<void> | void;
  onClose: () => void;
}

export function DatabaseImporterModal({
  open,
  existingArticles,
  onImported,
  onClose,
}: DatabaseImporterModalProps) {
  const { user, isAdmin, openLoginModal } = useAuth();
  const { enabledRepoModes } = useExtensions();
  const { showToast } = useToast();

  const [selectedPackId, setSelectedPackId] = useState<string>(CORE_SCHOLAR_PACKS[0].id);
  const [customQuery, setCustomQuery] = useState('');
  const [searchRepo, setSearchRepo] = useState<
    | 'all_streaming'
    | 'openalex'
    | 'scholar'
    | 'scielo'
    | 'epmc'
    | 'doaj'
    | 'crossref'
    | 'arxiv'
    | 'zenodo'
    | 'plos'
    | 'hal'
  >('all_streaming');
  const [langFilter, setLangFilter] = useState('all');
  const [candidates, setCandidates] = useState<Article[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [loadingFetch, setLoadingFetch] = useState(false);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const existingIndex = useMemo(
    () => buildDuplicateIndex(existingArticles),
    [existingArticles],
  );

  const checkDuplicate = (art: Article): DuplicateMatchResult =>
    findDuplicateArticle(art, existingIndex);

  const isAlreadyInDb = (art: Article) => checkDuplicate(art).isDuplicate;

  if (!open) return null;

  const populateCandidates = (items: Article[]) => {
    const { uniqueItems } = deduplicateArticleBatch(items);
    setCandidates(uniqueItems);
    const selectable = uniqueItems.filter((it) => !isAlreadyInDb(it)).map((it) => it.id);
    setSelectedIds(new Set(selectable));
    setImportError(null);
  };

  const handleLoadPack = async (pack: CoreScholarPack) => {
    setSelectedPackId(pack.id);
    setLoadingFetch(true);
    setImportError(null);
    try {
      const items = await fetchCorePackWorks(pack, 20);
      populateCandidates(items);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Erro ao buscar pacote científico.');
    } finally {
      setLoadingFetch(false);
    }
  };

  const handleLoadAllCorePacks = async () => {
    setLoadingFetch(true);
    setImportError(null);
    try {
      const lists = await Promise.all(
        CORE_SCHOLAR_PACKS.map((p) => fetchCorePackWorks(p, 10).catch(() => [])),
      );
      const merged: Article[] = [];
      const seen = new Set<string>();
      for (const list of lists) {
        for (const item of list) {
          const key = item.title.trim().toLowerCase();
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(item);
          }
        }
      }
      populateCandidates(merged);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Erro ao carregar coleções principais.');
    } finally {
      setLoadingFetch(false);
    }
  };

  const handleCustomSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customQuery.trim()) return;
    setLoadingFetch(true);
    setImportError(null);
    try {
      const q = customQuery.trim();
      if (searchRepo === 'all_streaming') {
        const finalChunk = await searchAllActiveReposStreaming(
          {
            queryText: q,
            languageFilter: langFilter,
            page: 1,
            perPage: 4,
            sortBy: 'citations',
          },
          enabledRepoModes,
          (chunk) => {
            populateCandidates(chunk.items);
          },
        );
        populateCandidates(finalChunk.items);
      } else if (searchRepo === 'scholar') {
        const res = await searchGoogleScholarIntegrated({
          queryText: q,
          languageFilter: langFilter,
          page: 1,
          perPage: 20,
          sortBy: 'citations',
        });
        populateCandidates(res.items);
      } else if (searchRepo === 'scielo') {
        const res = await searchScieloArticles({
          queryText: q,
          languageFilter: langFilter,
          page: 1,
          perPage: 20,
          sortBy: 'citations',
        });
        populateCandidates(res.items);
      } else if (searchRepo === 'epmc') {
        const res = await searchEuropePmc({ queryText: q, page: 1, perPage: 20, sortBy: 'citations' });
        populateCandidates(res.items);
      } else if (searchRepo === 'doaj') {
        const res = await searchDoajArticles({ queryText: q, page: 1, perPage: 20 });
        populateCandidates(res.items);
      } else if (searchRepo === 'crossref') {
        const res = await searchCrossrefWorks({ queryText: q, page: 1, perPage: 20, sortBy: 'citations' });
        populateCandidates(res.items);
      } else if (searchRepo === 'arxiv') {
        const res = await searchArxivPapers({ queryText: q, page: 1, perPage: 20, sortBy: 'recent' });
        populateCandidates(res.items);
      } else if (searchRepo === 'zenodo') {
        const res = await searchZenodoRecords({ queryText: q, page: 1, perPage: 20 });
        populateCandidates(res.items);
      } else if (searchRepo === 'plos') {
        const res = await searchPlosArticles({ queryText: q, page: 1, perPage: 20 });
        populateCandidates(res.items);
      } else if (searchRepo === 'hal') {
        const res = await searchHalArchives({ queryText: q, page: 1, perPage: 20 });
        populateCandidates(res.items);
      } else {
        const res = await searchGlobalScholarWorks({
          queryText: q,
          scope: 'all',
          languageFilter: langFilter,
          sortBy: 'citations',
          page: 1,
          perPage: 20,
        });
        populateCandidates(res.items);
      }
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Erro na consulta.');
    } finally {
      setLoadingFetch(false);
    }
  };

  const handleToggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleRunImport = async () => {
    if (!user) {
      openLoginModal();
      return;
    }
    if (!isAdmin) {
      setImportError('Apenas contas de administrador autorizadas podem gravar no acervo Firestore.');
      return;
    }

    const targets = candidates.filter((c) => selectedIds.has(c.id) && !isAlreadyInDb(c));
    if (targets.length === 0) {
      showToast('Nenhum artigo novo selecionado para importar.', 'warning');
      return;
    }

    setImporting(true);
    setImportError(null);
    setProgress({ done: 0, total: targets.length });

    let successCount = 0;
    let skippedDuplicateCount = 0;
    let firstError: string | null = null;

    try {
      const liveIndex = await fetchFirestoreDuplicateIndex();
      for (let i = 0; i < targets.length; i += 1) {
        const item = targets[i];
        try {
          const uid = generateUID(item.title);
          const res = await importScholarArticleToFirestore(
            item,
            { uid: user.uid, email: user.email },
            uid,
            liveIndex,
          );
          if (res.skippedDuplicate) {
            skippedDuplicateCount += 1;
          } else {
            successCount += 1;
          }
        } catch (err) {
          if (!firstError) {
            firstError = err instanceof Error ? err.message : 'Erro ao gravar no Firestore.';
          }
        }
        setProgress({ done: i + 1, total: targets.length });
      }
    } catch (err) {
      firstError = err instanceof Error ? err.message : 'Erro ao verificar duplicatas no Firestore.';
    }

    setImporting(false);
    if (successCount > 0) {
      showToast(
        skippedDuplicateCount > 0
          ? `${successCount} artigo(s) importado(s) e ${skippedDuplicateCount} duplicata(s) ignorada(s).`
          : `${successCount} artigo(s) científico(s) importado(s) para o banco de dados!`,
        'success',
      );
      await onImported();
    } else if (skippedDuplicateCount > 0) {
      showToast(
        `${skippedDuplicateCount} duplicata(s) detectada(s) e ignorada(s) (já existem no banco).`,
        'info',
      );
    }
    if (firstError) {
      setImportError(firstError);
    }
  };

  const newCandidatesCount = candidates.filter((c) => !isAlreadyInDb(c)).length;

  return (
    <div
      className="fixed inset-0 z-[105] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget && !importing) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="db-importer-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 shrink-0">
          <div className="min-w-0 pr-2">
            <h3
              id="db-importer-title"
              className="text-base sm:text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2"
            >
              <Database className="w-5 h-5 shrink-0" />
              <span>Importar Conteúdo Principal para o Banco de Dados (Firestore)</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2 sm:line-clamp-none">
              Carregue coleções seminais e artigos indexados com DOI, resumo, citações e links de PDF diretamente no acervo deste site.
            </p>
          </div>
          <button
            type="button"
            disabled={importing}
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40 shrink-0"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          {!isAdmin && (
            <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-300">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  É necessário estar conectado com uma conta de administrador para gravar novos artigos no Firestore.
                </span>
              </div>
              {!user && (
                <button
                  type="button"
                  onClick={openLoginModal}
                  className="px-3 py-1.5 rounded-lg bg-[#1a5f7a] text-white font-semibold shrink-0 cursor-pointer"
                >
                  Entrar
                </button>
              )}
            </div>
          )}

          {/* Core Discipline Packs */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                1. Coleções Principais Curadas (Google Acadêmico / SciELO / OpenAlex)
              </span>
              <button
                type="button"
                disabled={loadingFetch || importing}
                onClick={() => void handleLoadAllCorePacks()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Carregar Pacote Completo (50 obras principais)</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {CORE_SCHOLAR_PACKS.map((pack) => {
                const active = selectedPackId === pack.id && candidates.length > 0;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    disabled={loadingFetch || importing}
                    onClick={() => void handleLoadPack(pack)}
                    className={`text-left p-3 rounded-xl border transition-all cursor-pointer disabled:opacity-50 ${
                      active
                        ? 'border-[#1a5f7a] bg-sky-50/70 dark:bg-sky-950/40'
                        : 'border-slate-200 dark:border-slate-700 hover:border-[#1a5f7a]/50'
                    }`}
                  >
                    <div className="text-xs font-bold text-[#1a5f7a] dark:text-[#61a5c2]">
                      {pack.label}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                      {pack.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Topic / Author / DOI Search */}
          <form onSubmit={(e) => void handleCustomSearch(e)} className="pt-2 border-t border-slate-100 dark:border-slate-800">
            <span className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
              2. Ou buscar obras específicas para importar ao banco de dados
            </span>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={searchRepo}
                onChange={(e) =>
                  setSearchRepo(
                    e.target.value as
                      | 'all_streaming'
                      | 'openalex'
                      | 'scholar'
                      | 'scielo'
                      | 'epmc'
                      | 'doaj'
                      | 'crossref'
                      | 'arxiv'
                      | 'zenodo'
                      | 'plos'
                      | 'hal',
                  )
                }
                aria-label="Repositório de origem"
                className="px-3 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                <option value="all_streaming">Todos os Buscadores (Tempo Real)</option>
                <option value="openalex">OpenAlex</option>
                <option value="scholar">Google Acadêmico</option>
                <option value="scielo">SciELO</option>
                <option value="epmc">Europe PMC / PubMed</option>
                <option value="doaj">DOAJ Open Access</option>
                <option value="crossref">Crossref DOI</option>
                <option value="arxiv">arXiv Pre-prints</option>
                <option value="zenodo">Zenodo / CERN</option>
                <option value="plos">PLOS Open Science</option>
                <option value="hal">HAL Science Ouverte</option>
              </select>
              <input
                type="text"
                value={customQuery}
                onChange={(e) => setCustomQuery(e.target.value)}
                placeholder="Ex: saúde pública, quantum computing, author:Paulo Freire..."
                className="flex-1 px-3.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
              />
              {(searchRepo === 'all_streaming' ||
                searchRepo === 'openalex' ||
                searchRepo === 'scholar' ||
                searchRepo === 'scielo') && (
                <select
                  value={langFilter}
                  onChange={(e) => setLangFilter(e.target.value)}
                  className="px-3 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-700 dark:text-slate-200"
                >
                  <option value="all">Todos idiomas</option>
                  <option value="pt-BR">Português</option>
                  <option value="en-US">English</option>
                  <option value="es-ES">Español</option>
                </select>
              )}
              <button
                type="submit"
                disabled={loadingFetch || importing}
                className="inline-flex items-center justify-center gap-1.5 px-5 min-h-[42px] rounded-xl bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Search className="w-3.5 h-3.5" />
                <span>Buscar obras</span>
              </button>
            </div>
          </form>

          {importError && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 flex-1">{importError}</span>
              <button
                type="button"
                onClick={() =>
                  dispatchOpenErrorReport({
                    category: 'import',
                    errorContext: 'Importador do acervo principal',
                    errorMessage: importError,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer transition-colors"
              >
                <Bug className="w-3.5 h-3.5" />
                <span>Reportar este erro</span>
              </button>
            </div>
          )}

          {/* Progress Bar */}
          {progress && (
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5">
              <div className="flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                <span>Gravando documentos no Firebase Firestore...</span>
                <span>
                  {progress.done} / {progress.total}
                </span>
              </div>
              <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#1a5f7a] transition-all duration-150"
                  style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* Candidate Results List */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                {loadingFetch
                  ? 'Consultando índice acadêmico global...'
                  : candidates.length > 0
                    ? `${candidates.length} obra(s) carregada(s) · ${newCandidatesCount} nova(s) · ${selectedIds.size} selecionada(s)`
                    : 'Selecione uma coleção acima ou pesquise um tema para visualizar os artigos antes de importar.'}
              </span>

              {candidates.length > 0 && newCandidatesCount > 0 && (
                <div className="flex gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        new Set(candidates.filter((c) => !isAlreadyInDb(c)).map((c) => c.id)),
                      )
                    }
                    className="text-[#1a5f7a] dark:text-[#61a5c2] font-semibold hover:underline cursor-pointer"
                  >
                    Selecionar novos
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="text-slate-500 hover:underline cursor-pointer"
                  >
                    Limpar seleção
                  </button>
                </div>
              )}
            </div>

            {candidates.length > 0 && (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl max-h-72 overflow-y-auto">
                {candidates.map((item) => {
                  const dupMatch = checkDuplicate(item);
                  const already = dupMatch.isDuplicate;
                  const checked = selectedIds.has(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-start gap-3 p-3 text-xs cursor-pointer ${
                        already
                          ? 'opacity-60 bg-slate-50 dark:bg-slate-800/40'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={already || importing}
                        checked={already ? false : checked}
                        onChange={() => handleToggleItem(item.id)}
                        className="accent-[#1a5f7a] mt-0.5 w-4 h-4 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-900 dark:text-slate-100 leading-snug">
                          {item.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {item.sourceRepo ? `${item.sourceRepo} · ` : ''}
                          {item.authors.slice(0, 3).join(', ') || 'Autor não informado'} ·{' '}
                          {item.journal || 'Periódico científico'} · {getSafeYear(item.lastModified)}
                          {typeof item.citedByCount === 'number'
                            ? ` · Citado por ${item.citedByCount.toLocaleString()}`
                            : ''}
                        </div>
                      </div>
                      {already && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Duplicado · {dupMatch.reason}</span>
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
            Os artigos importados ficam gravados permanentemente no acervo Firebase deste site.
          </span>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
            <button
              type="button"
              disabled={importing}
              onClick={onClose}
              className="px-4 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
            >
              Fechar
            </button>
            <button
              type="button"
              disabled={importing || selectedIds.size === 0 || !isAdmin}
              onClick={() => void handleRunImport()}
              className="inline-flex items-center gap-2 px-4 sm:px-5 min-h-[40px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <DownloadCloud className="w-4 h-4" />
              <span>
                {importing
                  ? 'Importando...'
                  : `Importar ${selectedIds.size} artigo(s) para o Banco`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
