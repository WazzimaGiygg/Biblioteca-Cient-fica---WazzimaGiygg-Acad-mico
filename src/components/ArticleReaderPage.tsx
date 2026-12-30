import { useEffect, useMemo, useState, Fragment } from 'react';
import {
  ArrowLeft,
  Share2,
  Printer,
  Edit3,
  Calendar,
  Eye,
  Globe,
  Tag,
  Quote,
  Copy,
  Info,
  BookOpen,
  AlertCircle,
  ExternalLink,
  Download,
  Star,
  ListOrdered,
  Clock,
  Sparkles,
  Minus,
  Plus,
  List,
  ShieldAlert,
  Bug,
} from 'lucide-react';
import { dispatchOpenErrorReport } from '../context/ErrorReportContext';
import { useAuth } from '../context/AuthContext';
import { useExtensions } from '../context/ExtensionContext';
import { useI18n } from '../i18n/I18nContext';
import {
  fetchAllArticles,
  fetchArticleByUidOrId,
  incrementArticleViews,
} from '../services/academicoService';
import type { AppRoute, Article } from '../types/academico';
import {
  buildCitations,
  downloadCitationFile,
  estimateReadingTime,
  extractArticleKeywords,
  extractHeadingsAndAnnotateHtml,
  findRelatedArticles,
  formatDate,
  getLanguageLabel,
  getSavedArticleIds,
  getTypeLabel,
  sanitizeHtml,
  setSavedArticleIds,
  type ArticleCitations,
} from '../utils/formatters';
import { useToast } from './ToastContainer';
import { CitationModal } from './CitationModal';
import { AuthorProfileModal } from './AuthorProfileModal';
import { UntrustedArticleModal, UntrustedWarningBanner } from './UntrustedArticleModal';
import { findUntrustedArticle } from '../utils/untrustedArticles';
import { getSavedLibraryMap, pushReadingHistory, toggleArticleInLibrary } from '../utils/scholarStorage';
import { formatExternalUrl } from '../utils/linkUtils';
import { isTextCopyBlockedOnProtectedProse } from '../utils/contentProtection';
import { fetchReferencesByDoi, type ScholarReferenceItem } from '../services/multiRepoService';

interface ArticleReaderPageProps {
  uid: string;
  onNavigate: (route: AppRoute) => void;
}

export function ArticleReaderPage({ uid, onNavigate }: ArticleReaderPageProps) {
  const { user, isAdmin } = useAuth();
  const {
    isExtensionEnabled,
    untrustedIndex,
    upsertUntrustedArticle,
    removeUntrustedArticle,
  } = useExtensions();
  const { locale, t } = useI18n();
  const { showToast } = useToast();
  const wikimediaAntiCopyEnabled = isExtensionEnabled('ext_wikimedia_anti_copy');
  const archiveAiShieldEnabled = isExtensionEnabled('ext_archive_ai_shield');

  const [article, setArticle] = useState<Article | null>(null);
  const [localPool, setLocalPool] = useState<Article[]>([]);
  const [relatedArticles, setRelatedArticles] = useState<Article[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [citationFormat, setCitationFormat] = useState<keyof ArticleCitations>('abnt');
  const [citationModalOpen, setCitationModalOpen] = useState(false);
  const [citationTarget, setCitationTarget] = useState<Article | null>(null);
  const [profileAuthor, setProfileAuthor] = useState<string | null>(null);
  const [fontScale, setFontScale] = useState<number>(1);
  const [scrollProgress, setScrollProgress] = useState<number>(0);
  const [savedIds, setSavedIds] = useState<string[]>(getSavedArticleIds);
  const [crossrefRefs, setCrossrefRefs] = useState<ScholarReferenceItem[]>([]);
  const [loadingCrossrefRefs, setLoadingCrossrefRefs] = useState(false);
  const [untrustedModalOpen, setUntrustedModalOpen] = useState(false);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!uid) {
        setLoading(false);
        setErrorMsg(t.reader.notSpecifiedDesc);
        return;
      }

      setLoading(true);
      setErrorMsg(null);
      try {
        const loaded = await fetchArticleByUidOrId(uid);
        if (!active) return;

        if (!loaded) {
          setArticle(null);
          setRelatedArticles([]);
          setErrorMsg(t.reader.notFoundDesc);
        } else {
          const updated = { ...loaded, views: (loaded.views || 0) + 1 };
          setArticle(updated);
          pushReadingHistory(updated);
          document.title = `${loaded.title} - Biblioteca Científica WZZM`;
          if (!loaded.id.startsWith('gs-')) {
            void incrementArticleViews(loaded.id);
          }

          if (loaded.doi) {
            setLoadingCrossrefRefs(true);
            fetchReferencesByDoi(loaded.doi)
              .then((refs) => {
                if (active) setCrossrefRefs(refs);
              })
              .catch(() => {
                if (active) setCrossrefRefs([]);
              })
              .finally(() => {
                if (active) setLoadingCrossrefRefs(false);
              });
          } else {
            setCrossrefRefs([]);
          }

          // Fetch pool in background to compute real SciELO-style related articles and author profiles
          fetchAllArticles()
            .then((pool) => {
              if (!active) return;
              setLocalPool(pool);
              setRelatedArticles(findRelatedArticles(updated, pool, 4));
            })
            .catch(() => {
              // Non-critical related list fallback
            });
        }
      } catch (error) {
        if (!active) return;
        setErrorMsg(error instanceof Error ? error.message : t.reader.notFoundDesc);
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
      document.title = 'Biblioteca Científica - WazzimaGiygg Acadêmico';
    };
  }, [uid, t.reader.notFoundDesc, t.reader.notSpecifiedDesc]);

  // Reading progress indicator
  useEffect(() => {
    const handleScroll = () => {
      const docEl = document.documentElement;
      const total = docEl.scrollHeight - window.innerHeight;
      if (total <= 0) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(100, Math.max(0, (window.scrollY / total) * 100)));
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const parsedProse = useMemo(() => {
    const safe = sanitizeHtml(article?.formattedContent || article?.content || '');
    return extractHeadingsAndAnnotateHtml(safe);
  }, [article?.formattedContent, article?.content]);

  const readingMetrics = useMemo(
    () => estimateReadingTime(article?.formattedContent || article?.content || article?.description || ''),
    [article?.formattedContent, article?.content, article?.description],
  );

  const handleToggleSave = () => {
    if (!article) return;
    const currentMap = getSavedLibraryMap();
    const { nextMap, added } = toggleArticleInLibrary(article, currentMap);
    const nextIds = Object.keys(nextMap);
    setSavedIds(nextIds);
    setSavedArticleIds(nextIds);
    showToast(
      added ? 'Artigo salvo na sua biblioteca pessoal.' : 'Removido da sua biblioteca pessoal.',
      'info',
    );
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?uid=${encodeURIComponent(article?.uid || uid)}`;
    if (navigator.share && article) {
      try {
        await navigator.share({
          title: article.title,
          text: article.description || 'Leia este artigo na Biblioteca Científica WZZM',
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(t.reader.shareCopied, 'success');
    } catch {
      showToast(shareUrl, 'info');
    }
  };

  const handleCopyCitation = async (citationText: string) => {
    try {
      await navigator.clipboard.writeText(citationText);
      showToast(t.modals.citation.copySuccess, 'success');
    } catch {
      showToast('Erro ao copiar citação.', 'error');
    }
  };

  if (loading) {
    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-8 py-16">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 text-center shadow-sm border border-slate-200 dark:border-slate-800">
          <div className="w-12 h-12 rounded-full border-4 border-slate-200 dark:border-slate-700 border-t-[#1a5f7a] animate-spin mx-auto mb-4" />
          <p className="text-sm text-slate-600 dark:text-slate-300">{t.articles.loading}</p>
        </div>
      </main>
    );
  }

  if (!article) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-8 py-12">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 sm:p-14 text-center shadow-sm border border-slate-200 dark:border-slate-800">
          <AlertCircle className="w-14 h-14 text-slate-400 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">
            {uid ? t.reader.notFoundTitle : t.reader.notSpecifiedTitle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto mb-6">
            {errorMsg || t.reader.notFoundDesc}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'home' })}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{t.actions.backToLibrary}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                dispatchOpenErrorReport({
                  category: 'reader',
                  errorContext: 'Leitor de artigos',
                  errorMessage: errorMsg || 'Artigo não encontrado ou erro ao carregar',
                  pageUrl: typeof window !== 'undefined' ? window.location.href : undefined,
                })
              }
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-sm font-semibold transition-colors cursor-pointer"
            >
              <Bug className="w-4 h-4" />
              <span>Reportar erro</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  const isSaved = savedIds.includes(article.id);
  const citations = buildCitations(article, window.location.origin);
  const keywords =
    article.keywords && article.keywords.length > 0
      ? article.keywords
      : extractArticleKeywords(`${article.title} ${article.description}`);

  return (
    <main className="max-w-[1360px] mx-auto px-3 sm:px-8 py-4 sm:py-7">
      {/* Thin Top Reading Progress Bar */}
      <div
        className="fixed top-0 left-0 right-0 h-0.5 bg-transparent z-[60] pointer-events-none no-print"
        aria-hidden="true"
      >
        <div
          className="h-full bg-[#1a5f7a] dark:bg-[#61a5c2] transition-[width] duration-150"
          style={{ width: `${scrollProgress}%` }}
        />
      </div>

      {/* SciELO Top Utility & Action Bar */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 mb-4 sm:mb-6 no-print">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'home' })}
            className="inline-flex items-center gap-2 px-3.5 sm:px-4 min-h-[40px] rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-medium transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.actions.backToLibrary}</span>
          </button>

          {/* Compact Font Size Adjuster reachable on mobile header row */}
          <div
            className="sm:hidden inline-flex items-center rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 p-0.5"
            aria-label={t.reader.fontSize}
          >
            <button
              type="button"
              onClick={() => setFontScale((s) => Math.max(0.85, Number((s - 0.1).toFixed(2))))}
              title="Diminuir fonte"
              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {Math.round(fontScale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setFontScale((s) => Math.min(1.3, Number((s + 0.1).toFixed(2))))}
              title="Aumentar fonte"
              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex sm:flex-wrap items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
          {/* Desktop Font Size Adjuster */}
          <div
            className="hidden sm:inline-flex items-center rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 p-0.5 shrink-0"
            aria-label={t.reader.fontSize}
          >
            <button
              type="button"
              onClick={() => setFontScale((s) => Math.max(0.85, Number((s - 0.1).toFixed(2))))}
              title="Diminuir fonte"
              className="p-1.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
              {Math.round(fontScale * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setFontScale((s) => Math.min(1.3, Number((s + 0.1).toFixed(2))))}
              title="Aumentar fonte"
              className="p-1.5 rounded-full text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleToggleSave}
            className={`inline-flex items-center gap-1.5 px-3.5 sm:px-4 min-h-[40px] rounded-full border text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              isSaved
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Star className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
            <span>{isSaved ? t.articles.saved : t.articles.save}</span>
          </button>

          {isAdmin && !article.id.startsWith('gs-') && (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'add-article', id: article.id })}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 min-h-[40px] rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Edit3 className="w-4 h-4" />
              <span>{t.actions.edit}</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setUntrustedModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 min-h-[40px] rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>
                {findUntrustedArticle(article, untrustedIndex)
                  ? 'Gerenciar sinalização'
                  : 'Sinalizar não confiável'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCitationModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 min-h-[40px] rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Quote className="w-4 h-4" />
            <span>{t.actions.cite}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 min-h-[40px] rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Share2 className="w-4 h-4" />
            <span>{t.actions.share}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 min-h-[40px] rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-4 h-4" />
            <span>{t.actions.print}</span>
          </button>
        </div>
      </div>

      {/* SciELO Two-Column Asymmetric Reading Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] gap-7 items-start">
        {/* Main Scholarly Article Document */}
        <article className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
          {/* Header */}
          <div className="p-4 sm:p-10 border-b border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
              <span className="text-[#1a5f7a] dark:text-[#61a5c2]">
                {article.sourceRepo || 'WazzimaGiygg Acadêmico'}
              </span>
              <span aria-hidden="true">·</span>
              <span>{getTypeLabel(article.type, locale)}</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-700 dark:text-emerald-400">{t.articles.openAccess}</span>
              {article.status === 'draft' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700 dark:text-amber-400">{t.status.draft}</span>
                </>
              )}
            </div>

            <h1 className="text-xl sm:text-4xl font-bold text-slate-900 dark:text-white leading-tight mb-4 sm:mb-5 text-balance break-words">
              {article.title}
            </h1>

            {(() => {
              const untrustedRec = findUntrustedArticle(article, untrustedIndex);
              if (!untrustedRec) return null;
              return (
                <UntrustedWarningBanner
                  record={untrustedRec}
                  isAdmin={isAdmin}
                  onManage={() => setUntrustedModalOpen(true)}
                />
              );
            })()}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-5 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-4 h-4" />
                {formatDate(article.lastModified || article.timestamp, locale)}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Eye className="w-4 h-4" />
                {(article.views || 0).toLocaleString(locale)} {t.articles.views}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-4 h-4" />
                {t.articles.readTime.replace('{{min}}', String(readingMetrics.minutes))} (
                {t.reader.wordsCount.replace('{{words}}', String(readingMetrics.words))})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Globe className="w-4 h-4" />
                {getLanguageLabel(article.language)}
              </span>
            </div>

            {article.authors.length > 0 && (
              <div className="text-sm mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-1">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  {t.articles.authors}:
                </span>
                {article.authors.map((author, idx) => (
                  <Fragment key={`${author}-${idx}`}>
                    <button
                      type="button"
                      onClick={() => setProfileAuthor(author)}
                      title={`Ver perfil bibliométrico de ${author}`}
                      className="text-emerald-800 dark:text-emerald-400 font-medium hover:underline cursor-pointer"
                    >
                      {author}
                    </button>
                    {idx < article.authors.length - 1 && (
                      <span className="text-slate-400">;</span>
                    )}
                  </Fragment>
                ))}
              </div>
            )}

            {article.students.length > 0 && (
              <div className="text-sm mb-4">
                <span className="font-bold text-slate-700 dark:text-slate-300">
                  {t.articles.students}:{' '}
                </span>
                <span className="text-emerald-800 dark:text-emerald-400 font-medium">
                  {article.students.join('; ')}
                </span>
              </div>
            )}

            {article.description && (
              <div
                onCopy={(e) => {
                  const selected = window.getSelection()?.toString() || '';
                  if (wikimediaAntiCopyEnabled && isTextCopyBlockedOnProtectedProse(selected)) {
                    e.preventDefault();
                    showToast(
                      'Proteção WAD.08.NM.02: cópia direta bloqueada contra reprodução na Wikipédia/Wikimedia. Use "Como Citar".',
                      'info',
                    );
                  }
                }}
                className={`mt-6 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-5 ${
                  wikimediaAntiCopyEnabled ? 'select-none' : ''
                }`}
              >
                <div className="text-xs font-bold uppercase tracking-wider text-[#1a5f7a] dark:text-[#61a5c2] mb-2">
                  {t.articles.abstract}
                </div>
                <p className="text-sm sm:text-base text-slate-700 dark:text-slate-200 leading-relaxed">
                  {article.description}
                </p>
              </div>
            )}
          </div>

          {/* Prose Body */}
          <div
            onCopy={(e) => {
              const selected = window.getSelection()?.toString() || '';
              if (wikimediaAntiCopyEnabled && isTextCopyBlockedOnProtectedProse(selected)) {
                e.preventDefault();
                showToast(
                  'Proteção WAD.08.NM.02: cópia direta do conteúdo bloqueada contra reprodução na Wikipédia/Wikimedia Foundation.',
                  'info',
                );
              }
            }}
            onContextMenu={(e) => {
              if (wikimediaAntiCopyEnabled) {
                e.preventDefault();
              }
            }}
            data-wikimedia-protected={wikimediaAntiCopyEnabled ? 'true' : 'false'}
            data-archive-ai-shield={archiveAiShieldEnabled ? 'true' : 'false'}
            className={`p-4 sm:p-10 ${wikimediaAntiCopyEnabled ? 'select-none' : ''}`}
          >
            {(wikimediaAntiCopyEnabled || archiveAiShieldEnabled) && (
              <div className="max-w-3xl mx-auto mb-5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 no-print">
                {wikimediaAntiCopyEnabled && (
                  <span>
                    Proteção Anti-Cópia Wikipédia/Wikimedia ativa (use <strong>Como Citar</strong> para referenciar)
                  </span>
                )}
                {wikimediaAntiCopyEnabled && archiveAiShieldEnabled && <span aria-hidden="true">·</span>}
                {archiveAiShieldEnabled && (
                  <span>Anti-Wayback &amp; IA (apenas Gemini e DeepSeek autorizados)</span>
                )}
              </div>
            )}
            <div
              className="max-w-3xl mx-auto article-prose"
              style={{ fontSize: `${fontScale}rem` }}
            >
              {parsedProse.html ? (
                <div dangerouslySetInnerHTML={{ __html: parsedProse.html }} />
              ) : (
                <p className="italic text-slate-500 dark:text-slate-400">Conteúdo não disponível.</p>
              )}
            </div>
          </div>

          {/* Sources Section at Foot of Article */}
          {article.sources.length > 0 && (
            <div className="p-6 sm:p-10 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-3">
                <BookOpen className="w-4 h-4" />
                <span>{t.reader.sources}</span>
              </h3>
              <ol className="list-decimal pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                {article.sources.map((src, idx) => (
                  <li key={`${src}-${idx}`}>{src}</li>
                ))}
              </ol>
            </div>
          )}

          {/* Live Crossref References List */}
          {article.doi && (loadingCrossrefRefs || crossrefRefs.length > 0) && (
            <div className="p-6 sm:p-10 bg-slate-50 dark:bg-slate-950/40 border-t border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-3">
                <List className="w-4 h-4" />
                <span>Referências Bibliográficas Indexadas (Crossref DOI)</span>
              </h3>
              {loadingCrossrefRefs ? (
                <p className="text-xs text-slate-500">Consultando referências citadas no registro Crossref...</p>
              ) : (
                <ol className="list-decimal pl-5 space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                  {crossrefRefs.map((ref, idx) => (
                    <li key={`${ref.doi || ref.title}-${idx}`}>
                      <span>{ref.title}</span>
                      {ref.author ? ` — ${ref.author}` : ''}
                      {ref.year ? ` (${ref.year})` : ''}
                      {ref.doi && (
                        <a
                          href={formatExternalUrl(`https://doi.org/${ref.doi}`)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-2 font-mono text-xs text-[#1a5f7a] dark:text-[#61a5c2] hover:underline"
                        >
                          [DOI]
                        </a>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </article>

        {/* Right Sticky Research Tools Rail (SciELO Style) */}
        <aside className="space-y-5 lg:sticky lg:top-20 no-print">
          {/* Dynamic Table of Contents */}
          {parsedProse.headings.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="text-sm font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-3">
                <ListOrdered className="w-4 h-4" />
                <span>{t.reader.toc}</span>
              </h3>
              <nav className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                {parsedProse.headings.map((heading) => (
                  <button
                    key={heading.id}
                    type="button"
                    onClick={() => {
                      const el = document.getElementById(heading.id);
                      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className={`block w-full text-left text-xs text-slate-600 dark:text-slate-300 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] hover:underline cursor-pointer truncate ${
                      heading.level === 3 ? 'pl-3' : ''
                    }`}
                  >
                    {heading.text}
                  </button>
                ))}
              </nav>
            </div>
          )}

          {/* Citation Tools Box */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
                <Quote className="w-4 h-4" />
                <span>{t.modals.citation.title}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCitationModalOpen(true)}
                className="text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
              >
                {t.modals.citation.allFormats}
              </button>
            </div>

            <div className="flex sm:flex-wrap gap-1.5 overflow-x-auto pb-1 no-scrollbar mb-3">
              {(
                [
                  { key: 'abnt', label: 'ABNT' },
                  { key: 'apa', label: 'APA 7' },
                  { key: 'vancouver', label: 'Vancouver' },
                  { key: 'mla', label: 'MLA 9' },
                  { key: 'chicago', label: 'Chicago' },
                  { key: 'ieee', label: 'IEEE' },
                  { key: 'harvard', label: 'Harvard' },
                  { key: 'bibtex', label: 'BibTeX' },
                  { key: 'latex', label: 'LaTeX' },
                  { key: 'ris', label: 'RIS' },
                ] as { key: keyof ArticleCitations; label: string }[]
              ).map((fmt) => (
                <button
                  key={fmt.key}
                  type="button"
                  onClick={() => setCitationFormat(fmt.key)}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    citationFormat === fmt.key
                      ? 'bg-[#1a5f7a] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 font-mono text-[11px] text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed mb-3 max-h-44 overflow-y-auto">
              {citations[citationFormat]}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopyCitation(citations[citationFormat])}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{t.actions.copy}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCitationFile(
                    citations.bibtex,
                    `${(article.uid || article.id).replace(/[^a-zA-Z0-9-_]/g, '-')}.bib`,
                    'application/x-bibtex',
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.bib</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCitationFile(
                    citations.latex,
                    `${(article.uid || article.id).replace(/[^a-zA-Z0-9-_]/g, '-')}.tex`,
                    'application/x-tex',
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.tex</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadCitationFile(
                    citations.ris,
                    `${(article.uid || article.id).replace(/[^a-zA-Z0-9-_]/g, '-')}.ris`,
                    'application/x-research-info-systems',
                  )
                }
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.ris</span>
              </button>
            </div>
          </div>

          {/* Document Metadata */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
            <h3 className="text-sm font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-3">
              <Info className="w-4 h-4" />
              <span>{t.reader.docInfo}</span>
            </h3>
            <dl className="space-y-2 text-xs">
              <div className="flex flex-wrap justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="font-semibold text-slate-600 dark:text-slate-400">{t.reader.doiUid}</dt>
                <dd className="font-mono text-slate-800 dark:text-slate-200 break-all">
                  {article.uid || article.id}
                </dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="font-semibold text-slate-600 dark:text-slate-400">{t.reader.type}</dt>
                <dd className="text-slate-800 dark:text-slate-200">{getTypeLabel(article.type, locale)}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="font-semibold text-slate-600 dark:text-slate-400">{t.reader.language}</dt>
                <dd className="text-slate-800 dark:text-slate-200">{getLanguageLabel(article.language)}</dd>
              </div>
              <div className="flex flex-wrap justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="font-semibold text-slate-600 dark:text-slate-400">{t.reader.publishedAt}</dt>
                <dd className="text-slate-800 dark:text-slate-200 tabular-nums">
                  {formatDate(article.lastModified || article.timestamp, locale)}
                </dd>
              </div>
              {article.journal && (
                <div className="flex flex-wrap justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                  <dt className="font-semibold text-slate-600 dark:text-slate-400">Periódico</dt>
                  <dd className="text-slate-800 dark:text-slate-200 text-right">{article.journal}</dd>
                </div>
              )}
              {article.doi && (
                <div className="flex flex-wrap justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                  <dt className="font-semibold text-slate-600 dark:text-slate-400">DOI</dt>
                  <dd className="font-mono text-right break-all">
                    <a
                      href={formatExternalUrl(`https://doi.org/${article.doi}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#1a5f7a] dark:text-[#61a5c2] hover:underline"
                    >
                      {article.doi}
                    </a>
                  </dd>
                </div>
              )}
              {article.license && (
                <div className="flex flex-wrap justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                  <dt className="font-semibold text-slate-600 dark:text-slate-400">Licença</dt>
                  <dd className="text-slate-800 dark:text-slate-200">{article.license}</dd>
                </div>
              )}
              {typeof article.citedByCount === 'number' && (
                <div className="flex flex-wrap justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                  <dt className="font-semibold text-slate-600 dark:text-slate-400">Citações</dt>
                  <dd className="font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
                    {article.citedByCount.toLocaleString(locale)}
                  </dd>
                </div>
              )}
              {article.originalUrl && (
                <div className="flex flex-wrap justify-between gap-2 py-1">
                  <dt className="font-semibold text-slate-600 dark:text-slate-400">{t.reader.originalUrl}</dt>
                  <dd>
                    <a
                      href={formatExternalUrl(article.originalUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[#1a5f7a] dark:text-[#61a5c2] font-medium hover:underline"
                    >
                      <span>{t.reader.access}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Clickable Keywords / Descriptors */}
          {keywords.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="text-sm font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-3">
                <Tag className="w-4 h-4" />
                <span>{t.reader.keywords}</span>
              </h3>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-700 dark:text-slate-300">
                {keywords.map((kw, idx) => (
                  <Fragment key={kw}>
                    <button
                      type="button"
                      onClick={() => onNavigate({ page: 'articles', initialQuery: kw })}
                      className="hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] hover:underline cursor-pointer"
                    >
                      {kw}
                    </button>
                    {idx < keywords.length - 1 && (
                      <span className="text-slate-400" aria-hidden="true">
                        ·
                      </span>
                    )}
                  </Fragment>
                ))}
              </div>
            </div>
          )}

          {/* Related Articles */}
          {relatedArticles.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="text-sm font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-3">
                <Sparkles className="w-4 h-4" />
                <span>{t.reader.relatedArticles}</span>
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {relatedArticles.map((rel) => (
                  <button
                    key={rel.id}
                    type="button"
                    onClick={() => onNavigate({ page: 'view-article', uid: rel.uid })}
                    className="block w-full text-left py-2.5 first:pt-0 last:pb-0 group cursor-pointer"
                  >
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 group-hover:text-[#1a5f7a] dark:group-hover:text-[#61a5c2] group-hover:underline line-clamp-2">
                      {rel.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {rel.authors.join(', ') || t.articles.unknownAuthor}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>

      <CitationModal
        article={citationTarget || (citationModalOpen ? article : null)}
        onClose={() => {
          setCitationModalOpen(false);
          setCitationTarget(null);
        }}
      />

      <AuthorProfileModal
        authorName={profileAuthor}
        localPool={localPool}
        onClose={() => setProfileAuthor(null)}
        onSelectAuthor={(name) => setProfileAuthor(name)}
        onFilterLibraryByAuthor={(name) => onNavigate({ page: 'articles', initialQuery: `author:"${name}"` })}
        onOpenLocalArticle={(targetUid) => onNavigate({ page: 'view-article', uid: targetUid })}
        onCiteArticle={(art) => setCitationTarget(art)}
      />

      <UntrustedArticleModal
        open={untrustedModalOpen}
        article={article}
        existingRecord={findUntrustedArticle(article, untrustedIndex)}
        adminEmail={user?.email}
        onClose={() => setUntrustedModalOpen(false)}
        onSave={async (record) => {
          const { syncedWithCloud } = await upsertUntrustedArticle(record, user?.email);
          showToast(
            syncedWithCloud
              ? 'Artigo sinalizado como não confiável e sincronizado!'
              : 'Artigo sinalizado como não confiável (salvo em cache local).',
            'warning',
          );
        }}
        onRemove={async (recordId) => {
          const { syncedWithCloud } = await removeUntrustedArticle(recordId, user?.email);
          showToast(
            syncedWithCloud
              ? 'Sinalização removida com sucesso!'
              : 'Sinalização removida localmente.',
            'success',
          );
        }}
      />
    </main>
  );
}
