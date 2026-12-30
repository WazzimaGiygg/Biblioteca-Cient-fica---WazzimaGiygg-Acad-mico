import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookA,
  Bug,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Filter,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { AppRoute } from '../types/academico';
import {
  DICTIONARY_LANGUAGE_LABELS,
  DICTIONARY_MODE_LABELS,
  DICTIONARY_POS_LABELS,
  DICTIONARY_SOURCE_LABELS,
  type DictionaryLanguage,
  type DictionaryPosFilter,
  type DictionarySearchMode,
  type DictionarySearchResponse,
  type DictionarySourceId,
} from '../types/dictionary';
import {
  clearDictionaryHistory,
  isSafeAudioUrl,
  loadDictionaryHistory,
  saveDictionaryHistoryItem,
  searchDictionaries,
  type DictionaryHistoryItem,
} from '../services/dictionaryService';
import { dispatchOpenErrorReport } from '../context/ErrorReportContext';
import { formatExternalUrl } from '../utils/linkUtils';
import { useToast } from './ToastContainer';

interface DictionarySearchPageProps {
  initialWord?: string;
  onNavigate: (route: AppRoute) => void;
}

const ALL_SOURCES: DictionarySourceId[] = [
  'dicionario_aberto',
  'free_dictionary',
  'datamuse',
  'mesh_glossary',
];

const QUICK_EXAMPLES: Record<DictionaryLanguage, string[]> = {
  pt: ['epistemologia', 'ciência', 'algoritmo', 'metodologia', 'paradigma', 'hipótese'],
  en: ['entropy', 'epistemology', 'algorithm', 'homeostasis', 'hypothesis', 'bio*'],
  es: ['ciencia', 'conocimiento', 'método', 'hipótesis', 'memoria', 'naturaleza'],
  fr: ['science', 'méthode', 'savoir', 'hypothèse', 'analyse', 'système'],
  de: ['Wissenschaft', 'Erkenntnis', 'Methode', 'Theorie', 'Analyse', 'Forschung'],
  it: ['scienza', 'metodo', 'conoscenza', 'ipotesi', 'analisi', 'sistema'],
};

const POS_CODE_LABEL: Record<string, string> = {
  n: 'substantivo',
  v: 'verbo',
  adj: 'adjetivo',
  adv: 'advérbio',
  u: 'invariável',
};

export function DictionarySearchPage({ initialWord = '', onNavigate }: DictionarySearchPageProps) {
  const { showToast } = useToast();
  const [query, setQuery] = useState(initialWord);
  const [lang, setLang] = useState<DictionaryLanguage>('pt');
  const [mode, setMode] = useState<DictionarySearchMode>('definition');
  const [showFilters, setShowFilters] = useState(false);
  const [selectedSources, setSelectedSources] = useState<DictionarySourceId[]>(ALL_SOURCES);
  const [posFilter, setPosFilter] = useState<DictionaryPosFilter>('all');
  const [startsWith, setStartsWith] = useState('');
  const [endsWith, setEndsWith] = useState('');
  const [maxSyllables, setMaxSyllables] = useState('');
  const [limit, setLimit] = useState(24);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<DictionarySearchResponse | null>(null);
  const [history, setHistory] = useState<DictionaryHistoryItem[]>(loadDictionaryHistory);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const executeSearch = useCallback(
    async (override?: {
      q?: string;
      nextLang?: DictionaryLanguage;
      nextMode?: DictionarySearchMode;
    }) => {
      const targetQuery = (override?.q ?? query).trim();
      const targetLang = override?.nextLang ?? lang;
      const targetMode = override?.nextMode ?? mode;

      if (!targetQuery) {
        setErrorMsg('Digite uma palavra, termo ou padrão para pesquisar nos dicionários.');
        return;
      }

      if (override?.q !== undefined) setQuery(targetQuery);
      if (override?.nextLang !== undefined) setLang(targetLang);
      if (override?.nextMode !== undefined) setMode(targetMode);

      setLoading(true);
      setErrorMsg(null);
      try {
        const parsedMaxSyl = Number(maxSyllables);
        const res = await searchDictionaries({
          query: targetQuery,
          lang: targetLang,
          mode: targetMode,
          sources: selectedSources.length > 0 ? selectedSources : ALL_SOURCES,
          posFilter,
          startsWith: startsWith.trim() || undefined,
          endsWith: endsWith.trim() || undefined,
          maxSyllables:
            Number.isInteger(parsedMaxSyl) && parsedMaxSyl >= 1 && parsedMaxSyl <= 20
              ? parsedMaxSyl
              : undefined,
          limit,
        });
        setResult(res);
        setHistory(
          saveDictionaryHistoryItem({
            query: targetQuery,
            lang: targetLang,
            mode: targetMode,
          }),
        );
      } catch (err) {
        setResult(null);
        setErrorMsg(
          err instanceof Error ? err.message : 'Erro ao consultar os dicionários selecionados.',
        );
      } finally {
        setLoading(false);
      }
    },
    [query, lang, mode, selectedSources, posFilter, startsWith, endsWith, maxSyllables, limit],
  );

  useEffect(() => {
    if (initialWord.trim()) {
      void executeSearch({ q: initialWord.trim() });
    }
    // Run only when initialWord changes from navigation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialWord]);

  const toggleSource = (id: DictionarySourceId) => {
    setSelectedSources((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id],
    );
  };

  const handlePlayAudio = (url: string) => {
    if (!isSafeAudioUrl(url)) return;
    try {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      const audio = new Audio(url);
      audioRef.current = audio;
      void audio.play().catch(() => {
        showToast('Não foi possível reproduzir o áudio de pronúncia.', 'warning');
      });
    } catch {
      showToast('Não foi possível reproduzir o áudio de pronúncia.', 'warning');
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast('Verbete copiado para a área de transferência.', 'success');
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
    } catch {
      showToast('Não foi possível copiar o verbete.', 'error');
    }
  };

  const handleClearFilters = () => {
    setSelectedSources(ALL_SOURCES);
    setPosFilter('all');
    setStartsWith('');
    setEndsWith('');
    setMaxSyllables('');
    setLimit(24);
  };

  const activeFiltersCount =
    (selectedSources.length < ALL_SOURCES.length ? 1 : 0) +
    (posFilter !== 'all' ? 1 : 0) +
    (startsWith.trim() ? 1 : 0) +
    (endsWith.trim() ? 1 : 0) +
    (maxSyllables.trim() ? 1 : 0);

  const totalResults =
    (result?.entries.length || 0) +
    (result?.lexicalMatches.length || 0) +
    (result?.academicTerms.length || 0);

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header & Back */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'home' })}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar à Biblioteca Científica</span>
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5 tracking-tight">
            <BookA className="w-7 h-7 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
            <span>Pesquisa Avançada em Dicionários</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Consulte definições, etimologia, sinônimos, antônimos, rimas, fonética, padrões com curingas e terminologia científica — em múltiplas bases lexicais independentes (sem fontes da Wikimedia Foundation).
          </p>
        </div>
      </div>

      {/* Main Search Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm p-4 sm:p-6 space-y-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void executeSearch();
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                mode === 'spelled_like'
                  ? 'Ex: bio*, *logia, c?ência...'
                  : lang === 'pt'
                    ? 'Ex: epistemologia, algoritmo, ciência...'
                    : 'Ex: entropy, homeostasis, methodology...'
              }
              aria-label="Termo de busca nos dicionários"
              className="w-full pl-10 pr-9 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Limpar busca"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as DictionaryLanguage)}
            aria-label="Idioma do dicionário"
            className="min-h-[46px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-[#1a5f7a] cursor-pointer"
          >
            {(Object.keys(DICTIONARY_LANGUAGE_LABELS) as DictionaryLanguage[]).map((code) => (
              <option key={code} value={code}>
                {DICTIONARY_LANGUAGE_LABELS[code]}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex items-center justify-center gap-1.5 min-h-[46px] px-4 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
              showFilters || activeFiltersCount > 0
                ? 'border-[#1a5f7a] bg-sky-50 dark:bg-sky-950/40 text-[#1a5f7a] dark:text-[#61a5c2]'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Filter className="w-4 h-4" />
            <span>Filtros{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}</span>
          </button>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Search className="w-4 h-4" />
            <span>{loading ? 'Buscando...' : 'Pesquisar'}</span>
          </button>
        </form>

        {/* Search Mode Tabs */}
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
          {(Object.keys(DICTIONARY_MODE_LABELS) as DictionarySearchMode[]).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => {
                setMode(m);
                if (query.trim()) {
                  void executeSearch({ nextMode: m });
                }
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                mode === m
                  ? 'bg-[#1a5f7a] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {DICTIONARY_MODE_LABELS[m]}
            </button>
          ))}
        </div>

        {/* Collapsible Advanced Filters */}
        {showFilters && (
          <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Opções Avançadas de Consulta Lexical
              </span>
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
              >
                Restaurar padrões
              </button>
            </div>

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Fontes de dicionário ativas
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {ALL_SOURCES.map((src) => {
                  const checked = selectedSources.includes(src);
                  return (
                    <label
                      key={src}
                      className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#1a5f7a] bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                          : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSource(src)}
                        className="accent-[#1a5f7a]"
                      />
                      <span>{DICTIONARY_SOURCE_LABELS[src]}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Classe gramatical
                </label>
                <select
                  value={posFilter}
                  onChange={(e) => setPosFilter(e.target.value as DictionaryPosFilter)}
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100"
                >
                  {(Object.keys(DICTIONARY_POS_LABELS) as DictionaryPosFilter[]).map((pos) => (
                    <option key={pos} value={pos}>
                      {DICTIONARY_POS_LABELS[pos]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Começa com (prefixo)
                </label>
                <input
                  type="text"
                  value={startsWith}
                  onChange={(e) => setStartsWith(e.target.value)}
                  placeholder="ex: bio"
                  maxLength={24}
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Termina com (sufixo)
                </label>
                <input
                  type="text"
                  value={endsWith}
                  onChange={(e) => setEndsWith(e.target.value)}
                  placeholder="ex: logia"
                  maxLength={24}
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Máx. de sílabas
                </label>
                <input
                  type="number"
                  min={1}
                  max={20}
                  value={maxSyllables}
                  onChange={(e) => setMaxSyllables(e.target.value)}
                  placeholder="ex: 4"
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white tabular-nums"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Limite de resultados
                </label>
                <select
                  value={limit}
                  onChange={(e) => setLimit(Number(e.target.value))}
                  className="w-full min-h-[38px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 tabular-nums"
                >
                  <option value={12}>12 resultados</option>
                  <option value={24}>24 resultados</option>
                  <option value={36}>36 resultados</option>
                  <option value={50}>50 resultados</option>
                </select>
              </div>
            </div>

            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Dica de curingas no modo <strong>Padrão / Curinga</strong>: use <code className="font-mono">*</code> para qualquer sequência de letras (ex: <code className="font-mono">neuro*</code>) e <code className="font-mono">?</code> para exatamente uma letra (ex: <code className="font-mono">m?todo</code>).
            </p>
          </div>
        )}

        {/* Quick Examples */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-medium">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Sugestões:</span>
          </span>
          {(QUICK_EXAMPLES[lang] || QUICK_EXAMPLES.pt).map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => void executeSearch({ q: sample })}
              className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-[#1a5f7a] hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] transition-colors cursor-pointer"
            >
              {sample}
            </button>
          ))}
        </div>
      </section>

      {/* Error State */}
      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-sm text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-3">
          <span className="min-w-0 flex-1">{errorMsg}</span>
          <button
            type="button"
            onClick={() =>
              dispatchOpenErrorReport({
                category: 'search',
                errorContext: 'Pesquisa avançada em dicionários',
                errorMessage: errorMsg,
                searchQuery: query,
                searchSource: `dictionary:${lang}:${mode}`,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold shrink-0 cursor-pointer"
          >
            <Bug className="w-3.5 h-3.5" />
            <span>Reportar erro</span>
          </button>
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
          <div className="w-10 h-10 rounded-full border-4 border-slate-200 dark:border-slate-700 border-t-[#1a5f7a] animate-spin mx-auto mb-3" />
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Consultando bases lexicais e glossários científicos...
          </p>
        </div>
      )}

      {/* Results */}
      {!loading && result && (
        <div className="space-y-5">
          {/* Summary Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
            <span>
              <strong>{totalResults}</strong> resultado(s) para{' '}
              <strong className="text-slate-900 dark:text-white">“{result.query}”</strong> ·{' '}
              {DICTIONARY_LANGUAGE_LABELS[result.lang]} · {DICTIONARY_MODE_LABELS[result.mode]} ·{' '}
              <span className="tabular-nums">{result.tookMs} ms</span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'articles', initialQuery: result.query })}
              className="inline-flex items-center gap-1.5 font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Buscar artigos científicos com “{result.query}”</span>
            </button>
          </div>

          {result.warnings.length > 0 && (
            <div className="px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 space-y-0.5">
              {result.warnings.map((w, idx) => (
                <p key={idx}>{w}</p>
              ))}
            </div>
          )}

          {totalResults === 0 && (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-2">
              <p className="text-base font-bold text-slate-800 dark:text-white">
                Nenhum verbete encontrado para “{result.query}”
              </p>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Verifique a acentuação, alterne o modo (ex: “Próximas (PT)” ou “Padrão / Curinga”) ou experimente outro idioma.
              </p>
            </div>
          )}

          {/* Full Dictionary Entries */}
          {result.entries.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Verbetes & Definições ({result.entries.length})
              </h2>
              {result.entries.map((entry) => {
                const plainSummary = entry.meanings
                  .map(
                    (m) =>
                      `${m.partOfSpeech ? `[${m.partOfSpeech}] ` : ''}${m.definitions
                        .map((d, i) => `${i + 1}. ${d.text}`)
                        .join(' ')}`,
                  )
                  .join('\n');
                const copyPayload = `${entry.word}${entry.phonetic ? ` (${entry.phonetic})` : ''}\n${plainSummary}\nFonte: ${entry.sourceName}`;

                return (
                  <article
                    key={entry.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="text-2xl font-serif font-bold text-slate-900 dark:text-white">
                            {entry.word}
                          </h3>
                          {entry.phonetic && (
                            <span className="text-sm font-mono text-slate-500 dark:text-slate-400">
                              {entry.phonetic}
                            </span>
                          )}
                          {entry.audioUrl && isSafeAudioUrl(entry.audioUrl) && (
                            <button
                              type="button"
                              onClick={() => handlePlayAudio(entry.audioUrl!)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:bg-sky-50 dark:hover:bg-sky-950/40 cursor-pointer"
                              aria-label={`Ouvir pronúncia de ${entry.word}`}
                            >
                              <Volume2 className="w-3.5 h-3.5" />
                              <span>Ouvir</span>
                            </button>
                          )}
                        </div>
                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {entry.sourceName}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleCopyText(entry.id, copyPayload)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          {copiedId === entry.id ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Copiado</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copiar</span>
                            </>
                          )}
                        </button>
                        {entry.sourceUrl && (
                          <a
                            href={formatExternalUrl(entry.sourceUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Fonte</span>
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4">
                      {entry.meanings.map((meaning, mIdx) => (
                        <div key={mIdx} className="space-y-2">
                          {meaning.partOfSpeech && (
                            <span className="inline-block text-xs font-bold uppercase tracking-wider text-[#1a5f7a] dark:text-[#61a5c2]">
                              {meaning.partOfSpeech}
                            </span>
                          )}
                          <ol className="list-decimal list-inside space-y-2 text-sm text-slate-800 dark:text-slate-200">
                            {meaning.definitions.map((def, dIdx) => (
                              <li key={dIdx} className="leading-relaxed">
                                <span>{def.text}</span>
                                {def.example && (
                                  <p className="mt-1 ml-5 pl-3 border-l-2 border-slate-200 dark:border-slate-700 text-xs italic text-slate-600 dark:text-slate-400">
                                    “{def.example}”
                                  </p>
                                )}
                              </li>
                            ))}
                          </ol>
                          {meaning.synonyms && meaning.synonyms.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                Sinônimos:
                              </span>
                              {meaning.synonyms.slice(0, 10).map((syn) => (
                                <button
                                  key={syn}
                                  type="button"
                                  onClick={() => void executeSearch({ q: syn, nextMode: 'definition' })}
                                  className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs hover:underline cursor-pointer"
                                >
                                  {syn}
                                </button>
                              ))}
                            </div>
                          )}
                          {meaning.antonyms && meaning.antonyms.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                              <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                Antônimos:
                              </span>
                              {meaning.antonyms.slice(0, 10).map((ant) => (
                                <button
                                  key={ant}
                                  type="button"
                                  onClick={() => void executeSearch({ q: ant, nextMode: 'definition' })}
                                  className="px-2 py-0.5 rounded-md bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-300 text-xs hover:underline cursor-pointer"
                                >
                                  {ant}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {entry.etymology && (
                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                        <strong className="text-slate-700 dark:text-slate-200">Etimologia:</strong>{' '}
                        {entry.etymology}
                      </div>
                    )}

                    {entry.relatedWords && entry.relatedWords.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          Palavras próximas:
                        </span>
                        {entry.relatedWords.slice(0, 12).map((rw) => (
                          <button
                            key={rw}
                            type="button"
                            onClick={() => void executeSearch({ q: rw })}
                            className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 hover:border-[#1a5f7a] cursor-pointer"
                          >
                            {rw}
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}

          {/* Lexical Matches (Datamuse / Dicionário Aberto Near/Prefix) */}
          {result.lexicalMatches.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Relações Lexicais & Sugestões ({result.lexicalMatches.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {result.lexicalMatches.map((match, idx) => (
                  <div
                    key={`${match.sourceId}-${match.word}-${idx}`}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2 flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void executeSearch({ q: match.word, nextMode: 'definition' })}
                          className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline text-left cursor-pointer"
                        >
                          {match.word}
                        </button>
                        {typeof match.numSyllables === 'number' && match.numSyllables > 0 && (
                          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                            {match.numSyllables} síl.
                          </span>
                        )}
                      </div>
                      {match.partOfSpeech && match.partOfSpeech.length > 0 && (
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {match.partOfSpeech.map((p) => POS_CODE_LABEL[p] || p).join(' · ')}
                        </p>
                      )}
                      {match.definitions && match.definitions.length > 0 && (
                        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed line-clamp-3">
                          {match.definitions[0]}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-400">
                      <span>{match.sourceName}</span>
                      <button
                        type="button"
                        onClick={() => onNavigate({ page: 'articles', initialQuery: match.word })}
                        className="font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
                      >
                        Artigos →
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Academic Medical Glossary (MeSH / NLM) */}
          {result.academicTerms.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Terminologia Científica Controlada — MeSH / NLM ({result.academicTerms.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {result.academicTerms.map((term) => (
                  <div
                    key={term.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        {term.label}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                        {term.summary}
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigate({ page: 'articles', initialQuery: term.label })}
                        className="text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
                      >
                        Pesquisar artigos sobre este descritor
                      </button>
                    </div>
                    <a
                      href={formatExternalUrl(term.resourceUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>MeSH</span>
                    </a>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Recent Searches */}
      {history.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Consultas recentes</span>
            </h2>
            <button
              type="button"
              onClick={() => {
                clearDictionaryHistory();
                setHistory([]);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Limpar</span>
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {history.map((item, idx) => (
              <button
                key={`${item.query}-${item.lang}-${item.mode}-${idx}`}
                type="button"
                onClick={() =>
                  void executeSearch({
                    q: item.query,
                    nextLang: item.lang,
                    nextMode: item.mode,
                  })
                }
                className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs text-slate-700 dark:text-slate-300 hover:bg-sky-50 dark:hover:bg-sky-950/40 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] transition-colors cursor-pointer"
              >
                {item.query}{' '}
                <span className="text-slate-400 uppercase text-[10px]">
                  {item.lang} · {DICTIONARY_MODE_LABELS[item.mode]}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
