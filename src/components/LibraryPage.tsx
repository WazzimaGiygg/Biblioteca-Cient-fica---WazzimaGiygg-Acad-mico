import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Search,
  Filter,
  Plus,
  Eye,
  Quote,
  Edit3,
  BookOpen,
  Users,
  Calendar,
  Tag,
  Globe,
  SearchX,
  AlertTriangle,
  RotateCcw,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { fetchAllArticles, incrementArticleViews } from '../services/academicoService';
import type { AppRoute, Article, SortOrder } from '../types/academico';
import {
  extractPopularKeywords,
  formatDate,
  getLanguageLabel,
  getSafeYear,
  getTypeLabel,
  stripHtml,
} from '../utils/formatters';
import { QuickViewModal } from './QuickViewModal';
import { CitationModal } from './CitationModal';

interface LibraryPageProps {
  mode: 'home' | 'articles';
  onNavigate: (route: AppRoute) => void;
}

const ITEMS_PER_PAGE = 10;

export function LibraryPage({ mode, onNavigate }: LibraryPageProps) {
  const { isAdmin } = useAuth();
  const { locale, t } = useI18n();

  const [allArticles, setAllArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filter states
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortOrder>('recent');
  const [yearStart, setYearStart] = useState('');
  const [yearEnd, setYearEnd] = useState('');
  const [showPublished, setShowPublished] = useState(true);
  const [showDraft, setShowDraft] = useState(false);
  const [selectedKeywords, setSelectedKeywords] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(1);

  // Modals
  const [quickViewArticle, setQuickViewArticle] = useState<Article | null>(null);
  const [citationArticle, setCitationArticle] = useState<Article | null>(null);

  const loadArticles = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const items = await fetchAllArticles();
      setAllArticles(items);
    } catch (error) {
      const msg = error instanceof Error ? error.message : t.articles.error;
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, [t.articles.error]);

  useEffect(() => {
    void loadArticles();
  }, [loadArticles]);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim().toLowerCase());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Stats
  const stats = useMemo(() => {
    const authorsSet = new Set<string>();
    let totalViews = 0;

    for (const art of allArticles) {
      for (const author of art.authors) {
        if (author.trim()) authorsSet.add(author.trim());
      }
      totalViews += art.views || 0;
    }

    const latestDate = allArticles[0]?.lastModified || null;

    return {
      totalArticles: allArticles.length,
      totalAuthors: authorsSet.size,
      totalViews,
      lastUpdate: latestDate ? formatDate(latestDate, locale) : '-',
    };
  }, [allArticles, locale]);

  const popularKeywords = useMemo(() => extractPopularKeywords(allArticles, 10), [allArticles]);

  const filteredArticles = useMemo(() => {
    const filtered = allArticles.filter((article) => {
      if (!showPublished && article.status === 'published') return false;
      if (!showDraft && article.status === 'draft') return false;
      if (typeFilter !== 'all' && article.type !== typeFilter) return false;
      if (languageFilter !== 'all' && article.language !== languageFilter) return false;

      if (yearStart) {
        const y = getSafeYear(article.createdAt || article.lastModified);
        if (y < parseInt(yearStart, 10)) return false;
      }
      if (yearEnd) {
        const y = getSafeYear(article.createdAt || article.lastModified);
        if (y > parseInt(yearEnd, 10)) return false;
      }

      if (debouncedSearch) {
        const inTitle = article.title.toLowerCase().includes(debouncedSearch);
        const inAuthors = article.authors.some((a) => a.toLowerCase().includes(debouncedSearch));
        const inDesc = article.description.toLowerCase().includes(debouncedSearch);
        const inContent = stripHtml(article.content).toLowerCase().includes(debouncedSearch);
        if (!inTitle && !inAuthors && !inDesc && !inContent) return false;
      }

      if (selectedKeywords.length > 0) {
        const text = `${article.title} ${article.description}`.toLowerCase();
        const matchesKeyword = selectedKeywords.some((kw) => text.includes(kw));
        if (!matchesKeyword) return false;
      }

      return true;
    });

    const sorted = [...filtered];
    if (sortBy === 'recent') {
      sorted.sort((a, b) => (b.lastModified?.getTime() || 0) - (a.lastModified?.getTime() || 0));
    } else if (sortBy === 'oldest') {
      sorted.sort((a, b) => (a.lastModified?.getTime() || 0) - (b.lastModified?.getTime() || 0));
    } else if (sortBy === 'title') {
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === 'views') {
      sorted.sort((a, b) => (b.views || 0) - (a.views || 0));
    }

    return sorted;
  }, [
    allArticles,
    showPublished,
    showDraft,
    typeFilter,
    languageFilter,
    yearStart,
    yearEnd,
    debouncedSearch,
    selectedKeywords,
    sortBy,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredArticles.length / ITEMS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedArticles = filteredArticles.slice(
    (safeCurrentPage - 1) * ITEMS_PER_PAGE,
    safeCurrentPage * ITEMS_PER_PAGE,
  );

  const handleToggleKeyword = (kw: string) => {
    setCurrentPage(1);
    setSelectedKeywords((prev) =>
      prev.includes(kw) ? prev.filter((item) => item !== kw) : [...prev, kw],
    );
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setTypeFilter('all');
    setLanguageFilter('all');
    setSortBy('recent');
    setYearStart('');
    setYearEnd('');
    setShowPublished(true);
    setShowDraft(false);
    setSelectedKeywords([]);
    setCurrentPage(1);
  };

  const handleOpenArticle = async (article: Article) => {
    setAllArticles((prev) =>
      prev.map((a) => (a.id === article.id ? { ...a, views: (a.views || 0) + 1 } : a)),
    );
    void incrementArticleViews(article.id);
    onNavigate({ page: 'view-article', uid: article.uid });
  };

  const handlePageChange = (page: number) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
    window.scrollTo({ top: 320, behavior: 'smooth' });
  };

  const pageNumbers = useMemo(() => {
    const startPage = Math.max(1, safeCurrentPage - 2);
    const endPage = Math.min(totalPages, safeCurrentPage + 2);
    const pages: number[] = [];
    for (let i = startPage; i <= endPage; i += 1) {
      pages.push(i);
    }
    return { startPage, endPage, pages };
  }, [safeCurrentPage, totalPages]);

  const countLabel = t.articles.count.replace('{{count}}', String(filteredArticles.length));

  return (
    <main>
      {/* Scientific Banner */}
      {mode === 'home' && (
        <section className="bg-gradient-to-br from-[#1a5f7a] to-[#2c7da0] text-white py-9 px-6 text-center">
          <div className="max-w-4xl mx-auto">
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight mb-2.5 text-balance">
              {t.banner.title}
            </h1>
            <p className="text-sm sm:text-base text-sky-100 max-w-2xl mx-auto">
              {t.banner.subtitle}
            </p>
          </div>
        </section>
      )}

      {/* Stats Bar */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-4 shadow-xs transition-colors">
        <div className="max-w-[1400px] mx-auto px-5 sm:px-8 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          <div className="flex items-center gap-3">
            <span className="text-2xl sm:text-3xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
              {stats.totalArticles.toLocaleString(locale)}
            </span>
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">{t.stats.articles}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-2xl sm:text-3xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
              {stats.totalAuthors.toLocaleString(locale)}
            </span>
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">{t.stats.authors}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-2xl sm:text-3xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
              {stats.totalViews.toLocaleString(locale)}
            </span>
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">{t.stats.views}</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-lg sm:text-2xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
              {stats.lastUpdate}
            </span>
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">{t.stats.lastUpdate}</span>
          </div>
        </div>
      </section>

      {/* Admin Toolbar */}
      {isAdmin && (
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5">
          <div className="max-w-[1400px] mx-auto px-5 sm:px-8 flex justify-end">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'add-article' })}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold transition-all shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.admin.newArticle}</span>
            </button>
          </div>
        </div>
      )}

      {/* Search Section */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-8 mt-7">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-7 shadow-sm border border-slate-200/80 dark:border-slate-800">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setDebouncedSearch(searchInput.trim().toLowerCase());
              setCurrentPage(1);
            }}
            className="flex flex-col sm:flex-row gap-3 mb-5"
          >
            <div className="flex-1 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t.search.placeholder}
                className="w-full pl-11 pr-4 py-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1a5f7a] focus:ring-2 focus:ring-[#1a5f7a]/15 transition-all"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4" />
              <span>{t.search.button}</span>
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label={t.reader.type}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#1a5f7a]"
            >
              {Object.entries(t.search.types).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={languageFilter}
              onChange={(e) => {
                setLanguageFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label={t.reader.language}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#1a5f7a]"
            >
              {Object.entries(t.search.languages).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOrder);
                setCurrentPage(1);
              }}
              aria-label="Ordenação"
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#1a5f7a]"
            >
              {Object.entries(t.search.sort).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Main Content Layout: Sidebar + Articles List */}
      <section className="max-w-[1400px] mx-auto px-4 sm:px-8 mt-7 grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-7 items-start">
        {/* Sidebar Filters */}
        <aside className="bg-white dark:bg-slate-900 rounded-2xl p-6 shadow-sm border border-slate-200/80 dark:border-slate-800 lg:sticky lg:top-20">
          <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 mb-5">
            <h2 className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
              <Filter className="w-4 h-4" />
              <span>{t.filters.title}</span>
            </h2>
            <button
              type="button"
              onClick={handleResetFilters}
              title={t.filters.clear}
              className="text-xs text-slate-500 dark:text-slate-400 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="space-y-6">
            {/* Year range */}
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                {t.filters.year}
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  value={yearStart}
                  onChange={(e) => {
                    setYearStart(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder={t.filters.yearFrom}
                  min={1900}
                  max={2035}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm tabular-nums focus:outline-none focus:border-[#1a5f7a]"
                />
                <input
                  type="number"
                  value={yearEnd}
                  onChange={(e) => {
                    setYearEnd(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder={t.filters.yearTo}
                  min={1900}
                  max={2035}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-sm tabular-nums focus:outline-none focus:border-[#1a5f7a]"
                />
              </div>
            </div>

            {/* Status */}
            <div>
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                {t.filters.status}
              </span>
              <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPublished}
                    onChange={(e) => {
                      setShowPublished(e.target.checked);
                      setCurrentPage(1);
                    }}
                    className="accent-[#1a5f7a] w-4 h-4 rounded"
                  />
                  <span>{t.filters.statusPublished}</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showDraft}
                    onChange={(e) => {
                      setShowDraft(e.target.checked);
                      setCurrentPage(1);
                    }}
                    className="accent-[#1a5f7a] w-4 h-4 rounded"
                  />
                  <span>{t.filters.statusDraft}</span>
                </label>
              </div>
            </div>

            {/* Popular Keywords */}
            {popularKeywords.length > 0 && (
              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                  {t.filters.keywords}
                </span>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {popularKeywords.map(([kw, count]) => (
                    <label
                      key={kw}
                      className="flex items-center justify-between gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer py-0.5 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2]"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <input
                          type="checkbox"
                          checked={selectedKeywords.includes(kw)}
                          onChange={() => handleToggleKeyword(kw)}
                          className="accent-[#1a5f7a] w-4 h-4 rounded shrink-0"
                        />
                        <span className="truncate">{kw}</span>
                      </span>
                      <span className="text-xs text-slate-400 tabular-nums shrink-0">({count})</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Articles List Container */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 sm:p-7 shadow-sm border border-slate-200/80 dark:border-slate-800 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-2 border-b border-slate-200 dark:border-slate-800">
            <p className="text-sm font-medium text-slate-600 dark:text-slate-300 tabular-nums">
              {loading ? t.articles.loading : countLabel}
            </p>
            {(debouncedSearch ||
              typeFilter !== 'all' ||
              languageFilter !== 'all' ||
              yearStart ||
              yearEnd ||
              selectedKeywords.length > 0 ||
              showDraft ||
              !showPublished) && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
              >
                {t.filters.clear}
              </button>
            )}
          </div>

          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400">
              <div className="w-11 h-11 rounded-full border-4 border-slate-200 dark:border-slate-700 border-t-[#1a5f7a] animate-spin mb-4" />
              <p className="text-sm">{t.articles.loading}</p>
            </div>
          ) : errorMsg ? (
            <div className="py-16 text-center text-slate-600 dark:text-slate-300">
              <AlertTriangle className="w-12 h-12 text-rose-500 mx-auto mb-3 opacity-80" />
              <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-1">{t.articles.error}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-4">{errorMsg}</p>
              <button
                type="button"
                onClick={() => void loadArticles()}
                className="px-5 py-2 rounded-xl bg-[#1a5f7a] text-white text-sm font-semibold hover:bg-[#0d3b4f] transition-colors cursor-pointer"
              >
                Tentar novamente
              </button>
            </div>
          ) : paginatedArticles.length === 0 ? (
            <div className="py-16 text-center text-slate-500 dark:text-slate-400">
              <SearchX className="w-12 h-12 mx-auto mb-3 opacity-40" />
              <h3 className="text-lg font-bold text-slate-700 dark:text-slate-200 mb-1">{t.articles.noResults}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">{t.articles.notFound}</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {paginatedArticles.map((article) => (
                <article
                  key={article.id}
                  className="py-6 first:pt-4 last:pb-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/50 -mx-3 px-3 rounded-xl transition-colors"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2">
                    <h3 className="text-lg sm:text-xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] leading-snug">
                      <button
                        type="button"
                        onClick={() => void handleOpenArticle(article)}
                        className="text-left hover:text-[#0d3b4f] dark:hover:text-sky-300 hover:underline underline-offset-2 cursor-pointer"
                      >
                        {article.title}
                      </button>
                    </h3>
                    {article.status === 'draft' && (
                      <span className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                        · {t.status.draft}
                      </span>
                    )}
                  </div>

                  {/* Authors & Students */}
                  <div className="flex items-center gap-1.5 text-sm font-medium text-emerald-800 dark:text-emerald-400 mb-2">
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {article.authors.length > 0
                        ? article.authors.join('; ')
                        : t.articles.unknownAuthor}
                      {article.students.length > 0 &&
                        ` (${t.articles.students}: ${article.students.join(', ')})`}
                    </span>
                  </div>

                  {/* Clean Metadata */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-3">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatDate(article.lastModified, locale)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5" />
                      {getTypeLabel(article.type, locale)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5" />
                      {getLanguageLabel(article.language)}
                    </span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Eye className="w-3.5 h-3.5" />
                      {(article.views || 0).toLocaleString(locale)} {t.articles.views}
                    </span>
                  </div>

                  {/* Abstract */}
                  {article.description && (
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed mb-4">
                      {article.description.length > 220
                        ? `${article.description.substring(0, 220)}...`
                        : article.description}
                    </p>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleOpenArticle(article)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#1a5f7a]/10 dark:bg-[#61a5c2]/15 hover:bg-[#1a5f7a]/15 dark:hover:bg-[#61a5c2]/25 text-[#1a5f7a] dark:text-[#61a5c2] text-xs font-semibold transition-colors cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>{t.actions.readMore}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setQuickViewArticle(article)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] text-xs font-medium transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>{t.actions.view}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCitationArticle(article)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] text-xs font-medium transition-colors cursor-pointer"
                    >
                      <Quote className="w-3.5 h-3.5" />
                      <span>{t.actions.cite}</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => onNavigate({ page: 'add-article', id: article.id })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-amber-100 dark:hover:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{t.actions.edit}</span>
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-2 mt-7 pt-5 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={safeCurrentPage === 1}
                onClick={() => handlePageChange(safeCurrentPage - 1)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-[#1a5f7a] hover:text-white hover:border-[#1a5f7a] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                «
              </button>

              {pageNumbers.startPage > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => handlePageChange(1)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-[#1a5f7a] hover:text-white transition-colors cursor-pointer tabular-nums"
                  >
                    1
                  </button>
                  {pageNumbers.startPage > 2 && <span className="px-2 text-slate-400">...</span>}
                </>
              )}

              {pageNumbers.pages.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handlePageChange(p)}
                  className={`px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors cursor-pointer tabular-nums ${
                    p === safeCurrentPage
                      ? 'bg-[#1a5f7a] text-white border-[#1a5f7a]'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-[#1a5f7a] hover:text-white hover:border-[#1a5f7a]'
                  }`}
                >
                  {p}
                </button>
              ))}

              {pageNumbers.endPage < totalPages && (
                <>
                  {pageNumbers.endPage < totalPages - 1 && (
                    <span className="px-2 text-slate-400">...</span>
                  )}
                  <button
                    type="button"
                    onClick={() => handlePageChange(totalPages)}
                    className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-[#1a5f7a] hover:text-white transition-colors cursor-pointer tabular-nums"
                  >
                    {totalPages}
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={safeCurrentPage === totalPages}
                onClick={() => handlePageChange(safeCurrentPage + 1)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-[#1a5f7a] hover:text-white hover:border-[#1a5f7a] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
              >
                »
              </button>
            </div>
          )}
        </div>
      </section>

      <QuickViewModal
        article={quickViewArticle}
        onClose={() => setQuickViewArticle(null)}
        onReadFull={(art) => void handleOpenArticle(art)}
      />

      <CitationModal article={citationArticle} onClose={() => setCitationArticle(null)} />
    </main>
  );
}
