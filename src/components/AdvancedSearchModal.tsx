import { useState } from 'react';
import { X, Search, SlidersHorizontal } from 'lucide-react';
import { buildQueryFromAdvanced } from '../utils/scholarQuery';
import type { SearchField } from '../types/academico';

interface AdvancedSearchModalProps {
  open: boolean;
  initialYearStart: string;
  initialYearEnd: string;
  onClose: () => void;
  onApply: (payload: {
    query: string;
    scope: SearchField;
    exactAuthor?: boolean;
    yearStart: string;
    yearEnd: string;
  }) => void;
}

export function AdvancedSearchModal({
  open,
  initialYearStart,
  initialYearEnd,
  onClose,
  onApply,
}: AdvancedSearchModalProps) {
  const [allWords, setAllWords] = useState('');
  const [exactPhrase, setExactPhrase] = useState('');
  const [anyWords, setAnyWords] = useState('');
  const [withoutWords, setWithoutWords] = useState('');
  const [occurrence, setOccurrence] = useState<'anywhere' | 'title'>('anywhere');
  const [author, setAuthor] = useState('');
  const [exactAuthor, setExactAuthor] = useState(false);
  const [publication, setPublication] = useState('');
  const [yearStart, setYearStart] = useState(initialYearStart);
  const [yearEnd, setYearEnd] = useState(initialYearEnd);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const { queryString, searchField, exactAuthor: resolvedExactAuthor } = buildQueryFromAdvanced({
      allWords,
      exactPhrase,
      anyWords,
      withoutWords,
      occurrence,
      author,
      exactAuthor,
      publication,
    });
    onApply({
      query: queryString,
      scope: searchField,
      exactAuthor: resolvedExactAuthor,
      yearStart,
      yearEnd,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[105] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="advanced-search-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl max-w-2xl w-full max-h-[92vh] sm:max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-700">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
          <h3
            id="advanced-search-title"
            className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2"
          >
            <SlidersHorizontal className="w-4 h-4 shrink-0" />
            <span>Pesquisa Avançada Acadêmica</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Localize documentos científicos combinando operadores booleanos (como no Google Acadêmico:
            aspas para frase exata, <code className="font-mono">OR</code>,{' '}
            <code className="font-mono">-termo</code>, <code className="font-mono">author:</code>,{' '}
            <code className="font-mono">source:</code>).
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-2 sm:items-center">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Com todas as palavras
            </label>
            <input
              type="text"
              value={allWords}
              onChange={(e) => setAllWords(e.target.value)}
              placeholder="ex: inteligência artificial diagnóstico"
              className="px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-2 sm:items-center">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Com a frase exata
            </label>
            <input
              type="text"
              value={exactPhrase}
              onChange={(e) => setExactPhrase(e.target.value)}
              placeholder="ex: revisão sistemática"
              className="px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-2 sm:items-center">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Com pelo menos uma palavra
            </label>
            <input
              type="text"
              value={anyWords}
              onChange={(e) => setAnyWords(e.target.value)}
              placeholder="ex: vacina imunização anticorpos"
              className="px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-2 sm:items-center">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Sem as palavras
            </label>
            <input
              type="text"
              value={withoutWords}
              onChange={(e) => setWithoutWords(e.target.value)}
              placeholder="ex: editorial resumo"
              className="px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-2 sm:items-center">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Onde minhas palavras ocorrem
            </label>
            <div className="flex flex-wrap gap-4 text-xs text-slate-700 dark:text-slate-300">
              <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                <input
                  type="radio"
                  name="occurrence"
                  checked={occurrence === 'anywhere'}
                  onChange={() => setOccurrence('anywhere')}
                  className="accent-[#1a5f7a]"
                />
                <span>Em qualquer parte do artigo</span>
              </label>
              <label className="inline-flex items-center gap-2 min-h-[36px] cursor-pointer">
                <input
                  type="radio"
                  name="occurrence"
                  checked={occurrence === 'title'}
                  onChange={() => setOccurrence('title')}
                  className="accent-[#1a5f7a]"
                />
                <span>Apenas no título do artigo</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-2 sm:items-start">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 sm:pt-3">
              Artigos escritos por
            </label>
            <div className="space-y-1.5">
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder='ex: "Silva" ou Paulo Freire'
                className="w-full px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
              />
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={exactAuthor}
                  onChange={(e) => setExactAuthor(e.target.checked)}
                  className="accent-[#1a5f7a] w-4 h-4 rounded"
                />
                <span>Nome exato do autor (ignora nomes parciais ou compostos adicionais)</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-2 sm:items-center">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Publicado em (periódico / fonte)
            </label>
            <input
              type="text"
              value={publication}
              onChange={(e) => setPublication(e.target.value)}
              placeholder="ex: SciELO, Nature, Lancet"
              className="px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-2 sm:items-center">
            <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Datados entre
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={yearStart}
                onChange={(e) => setYearStart(e.target.value)}
                placeholder="ex: 2018"
                min={1800}
                max={2035}
                className="w-28 px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm tabular-nums"
              />
              <span className="text-xs text-slate-400">—</span>
              <input
                type="number"
                value={yearEnd}
                onChange={(e) => setYearEnd(e.target.value)}
                placeholder="ex: 2026"
                min={1800}
                max={2035}
                className="w-28 px-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>Pesquisar</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
