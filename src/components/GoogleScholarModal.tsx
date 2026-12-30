import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Database,
  FileUp,
  Globe,
  GraduationCap,
  Link2,
  Search,
  Sparkles,
  X,
  Bug,
} from 'lucide-react';
import { dispatchOpenErrorReport } from '../context/ErrorReportContext';
import { useAuth } from '../context/AuthContext';
import {
  fetchFirestoreDuplicateIndex,
  importScholarArticleToFirestore,
} from '../services/academicoService';
import {
  classifyScholarInput,
  detectGoogleScholarInput,
  enrichDetectedArticle,
  type DetectedInputKind,
} from '../services/googleScholarImportService';
import type { Article } from '../types/academico';
import {
  buildDuplicateIndex,
  findDuplicateArticle,
  type DuplicateMatchResult,
} from '../utils/duplicateChecker';
import { generateUID, getSafeYear } from '../utils/formatters';
import { formatExternalUrl } from '../utils/linkUtils';
import { upsertImportedScholarArticlesWithReport } from '../utils/scholarStorage';
import { useToast } from './ToastContainer';

interface GoogleScholarModalProps {
  open: boolean;
  initialInput?: string;
  existingArticles: Article[];
  onImportedLocal: (updated: Article[]) => void;
  onImportedFirestore: () => Promise<void> | void;
  onClose: () => void;
}

const KIND_LABELS: Record<DetectedInputKind, string> = {
  'scholar-url': 'Link do Google Acadêmico',
  'article-url': 'URL científica (Metadados citation_*)',
  bibtex: 'BibTeX (Exportação Google Acadêmico)',
  ris: 'RIS / RefMan / EndNote',
  csv: 'CSV do Google Acadêmico',
  doi: 'Identificador DOI',
  arxiv: 'Pre-print arXiv',
  'citation-text': 'Citação / Título acadêmico',
};

export function GoogleScholarModal({
  open,
  initialInput = '',
  existingArticles,
  onImportedLocal,
  onImportedFirestore,
  onClose,
}: GoogleScholarModalProps) {
  const { user, isAdmin } = useAuth();
  const { showToast } = useToast();

  const [rawInput, setRawInput] = useState(initialInput);
  const [detecting, setDetecting] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [importing, setImporting] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [detectedItems, setDetectedItems] = useState<Article[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);

  const existingIndex = useMemo(
    () => buildDuplicateIndex(existingArticles),
    [existingArticles],
  );

  const checkDuplicate = (art: Article): DuplicateMatchResult =>
    findDuplicateArticle(art, existingIndex);

  const isAlreadyOnSite = (art: Article) => checkDuplicate(art).isDuplicate;

  const detectedKind = useMemo(() => classifyScholarInput(rawInput), [rawInput]);

  const runDetection = async (inputText: string) => {
    const clean = inputText.trim();
    if (!clean) return;
    setDetecting(true);
    setErrorMsg(null);
    setSummary(null);
    try {
      const result = await detectGoogleScholarInput(clean);
      setDetectedItems(result.items);
      const duplicateCount = result.items.filter((it) => isAlreadyOnSite(it)).length;
      const newCount = result.items.length - duplicateCount;
      setSummary(
        duplicateCount > 0
          ? `${result.summary} · ${duplicateCount} duplicata(s) já existente(s) marcada(s) e bloqueada(s) (${newCount} inédito(s)).`
          : result.summary,
      );
      const selectable = result.items
        .filter((it) => !isAlreadyOnSite(it))
        .map((it) => it.id);
      setSelectedIds(new Set(selectable));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao detectar artigos do Google Acadêmico.');
      setDetectedItems([]);
      setSelectedIds(new Set());
    } finally {
      setDetecting(false);
    }
  };

  useEffect(() => {
    if (open && initialInput.trim()) {
      setRawInput(initialInput);
      void runDetection(initialInput);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialInput]);

  if (!open) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setRawInput(content);
      await runDetection(content);
    } catch {
      setErrorMsg('Não foi possível ler o arquivo selecionado.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleEnrichSelected = async () => {
    const targets = detectedItems.filter((it) => selectedIds.has(it.id));
    if (targets.length === 0) return;
    setEnriching(true);
    try {
      const updatedMap = new Map<string, Article>();
      for (const art of targets.slice(0, 15)) {
        const enriched = await enrichDetectedArticle(art);
        updatedMap.set(art.id, enriched);
      }
      setDetectedItems((prev) => prev.map((it) => updatedMap.get(it.id) || it));
      showToast('Metadados enriquecidos via Crossref e OpenAlex.', 'success');
    } finally {
      setEnriching(false);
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

  const handleDisplayOnSite = () => {
    const targets = detectedItems.filter((it) => selectedIds.has(it.id));
    if (targets.length === 0) {
      showToast('Nenhum artigo inédito selecionado.', 'warning');
      return;
    }
    const report = upsertImportedScholarArticlesWithReport(targets, existingArticles);
    onImportedLocal(report.articles);

    if (report.addedCount === 0 && report.skippedDuplicates > 0) {
      showToast(
        `${report.skippedDuplicates} duplicata(s) ignorada(s) (artigos já presentes no site).`,
        'info',
      );
      return;
    }

    showToast(
      report.skippedDuplicates > 0
        ? `${report.addedCount} artigo(s) exibido(s) no site (${report.skippedDuplicates} duplicata(s) ignorada(s)).`
        : `${report.addedCount} artigo(s) do Google Acadêmico importado(s) e exibido(s) no site!`,
      'success',
    );
    onClose();
  };

  const handlePublishToFirestore = async () => {
    if (!user || !isAdmin) return;
    const targets = detectedItems.filter((it) => selectedIds.has(it.id) && !isAlreadyOnSite(it));
    if (targets.length === 0) {
      showToast('Nenhum artigo inédito selecionado para gravar no Firestore.', 'warning');
      return;
    }
    setImporting(true);
    setErrorMsg(null);
    let count = 0;
    let skippedDupCount = 0;
    try {
      const liveIndex = await fetchFirestoreDuplicateIndex();
      for (const item of targets) {
        const uid = generateUID(item.title);
        const res = await importScholarArticleToFirestore(
          item,
          { uid: user.uid, email: user.email },
          uid,
          liveIndex,
        );
        if (res.skippedDuplicate) skippedDupCount += 1;
        else count += 1;
      }
      if (count > 0) {
        showToast(
          skippedDupCount > 0
            ? `${count} artigo(s) publicado(s) no Firestore (${skippedDupCount} duplicata(s) ignorada(s)).`
            : `${count} artigo(s) publicado(s) no banco Firestore do site!`,
          'success',
        );
        await onImportedFirestore();
        onClose();
      } else {
        showToast(
          `${skippedDupCount} duplicata(s) detectada(s) no Firestore e ignorada(s).`,
          'info',
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao gravar artigos no Firestore.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[108] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget && !importing) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="gs-detector-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-white dark:bg-slate-900 shrink-0">
          <div className="min-w-0 pr-2">
            <h3
              id="gs-detector-title"
              className="text-base sm:text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2"
            >
              <GraduationCap className="w-5 h-5 shrink-0" />
              <span>Detectar e Importar Artigos do Google Acadêmico</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2 sm:line-clamp-none">
              Cole um link do Google Acadêmico, URL científica (metadados citation_*), BibTeX, RIS/EndNote, CSV, DOI ou referência para detectar e exibir no site.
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
          {/* Smart Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runDetection(rawInput);
            }}
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Entrada inteligente · Formato reconhecido:{' '}
                <span className="text-[#1a5f7a] dark:text-[#61a5c2]">
                  {KIND_LABELS[detectedKind]}
                </span>
              </span>
              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".bib,.ris,.enw,.csv,.txt"
                  onChange={(e) => void handleFileUpload(e)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" />
                  <span>Enviar arquivo (.bib, .ris, .csv)</span>
                </button>
              </div>
            </div>

            <textarea
              rows={4}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder={
                'Exemplos aceitos:\n' +
                '• https://scholar.google.com/scholar?q=aprendizagem+significativa\n' +
                '• https://scholar.google.com/citations?user=XXXXXXXX\n' +
                '• @article{silva2024, title={...}, author={Silva, J.}, journal={...}, year={2024}}\n' +
                '• 10.1590/S0102-311X2012000400001  ou  título / citação copiada do Google Acadêmico'
              }
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm text-slate-900 dark:text-white font-mono focus:outline-none focus:border-[#1a5f7a]"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Links e perfis Scholar</span>
                </span>
                <span aria-hidden="true">·</span>
                <span>BibTeX / RIS / CSV</span>
                <span aria-hidden="true">·</span>
                <span>Enriquecimento Crossref & OpenAlex</span>
              </div>

              <button
                type="submit"
                disabled={detecting || !rawInput.trim()}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 min-h-[42px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
              >
                <Search className="w-3.5 h-3.5" />
                <span>{detecting ? 'Detectando...' : 'Detectar Artigos'}</span>
              </button>
            </div>
          </form>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 flex-1">{errorMsg}</span>
              <button
                type="button"
                onClick={() =>
                  dispatchOpenErrorReport({
                    category: 'import',
                    errorContext: 'Importador Google Acadêmico',
                    errorMessage: errorMsg,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold shrink-0 cursor-pointer transition-colors"
              >
                <Bug className="w-3.5 h-3.5" />
                <span>Reportar este erro</span>
              </button>
            </div>
          )}

          {summary && (
            <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-xs text-slate-700 dark:text-slate-200 flex flex-wrap items-center justify-between gap-2">
              <span>{summary}</span>
              {detectedItems.length > 0 && (
                <button
                  type="button"
                  disabled={enriching}
                  onClick={() => void handleEnrichSelected()}
                  className="inline-flex items-center gap-1 font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{enriching ? 'Enriquecendo...' : 'Enriquecer DOI/Resumo/PDF'}</span>
                </button>
              )}
            </div>
          )}

          {/* Detected Results Selection List */}
          {detectedItems.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
                <span className="font-semibold tabular-nums">
                  {selectedIds.size} de {detectedItems.filter((it) => !isAlreadyOnSite(it)).length} inédito(s) selecionado(s)
                </span>
                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedIds(
                        new Set(detectedItems.filter((it) => !isAlreadyOnSite(it)).map((it) => it.id)),
                      )
                    }
                    className="font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
                  >
                    Selecionar inéditos
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds(new Set())}
                    className="text-slate-500 hover:underline cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl max-h-72 overflow-y-auto">
                {detectedItems.map((item) => {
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
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap gap-x-2">
                          <span>{item.sourceRepo || 'Google Acadêmico'}</span>
                          <span>·</span>
                          <span>{item.authors.slice(0, 3).join(', ') || 'Autor não informado'}</span>
                          <span>·</span>
                          <span>{item.journal || 'Periódico científico'}</span>
                          <span>·</span>
                          <span className="tabular-nums">{getSafeYear(item.lastModified)}</span>
                          {item.doi && (
                            <>
                              <span>·</span>
                              <span className="font-mono">DOI: {item.doi}</span>
                            </>
                          )}
                          {item.originalUrl && (
                            <>
                              <span>·</span>
                              <a
                                href={formatExternalUrl(item.originalUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(ev) => ev.stopPropagation()}
                                className="text-[#1a5f7a] dark:text-[#61a5c2] hover:underline"
                              >
                                Fonte
                              </a>
                            </>
                          )}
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
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0">
          <span className="text-xs text-slate-500 dark:text-slate-400 hidden sm:inline">
            Artigos importados aparecem imediatamente na vitrine e no leitor do site.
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
              disabled={importing || selectedIds.size === 0}
              onClick={handleDisplayOnSite}
              className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Exibir no Site ({selectedIds.size})</span>
            </button>

            {isAdmin && (
              <button
                type="button"
                disabled={importing || selectedIds.size === 0}
                onClick={() => void handlePublishToFirestore()}
                className="inline-flex items-center gap-1.5 px-4 sm:px-5 min-h-[40px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Database className="w-3.5 h-3.5" />
                <span>
                  {importing
                    ? 'Publicando...'
                    : `Gravar no Firestore (${selectedIds.size})`}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
