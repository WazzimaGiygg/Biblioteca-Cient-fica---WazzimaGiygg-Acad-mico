import { useEffect, useState } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { fetchArticleByUidOrId, incrementArticleViews } from '../services/academicoService';
import type { AppRoute, Article } from '../types/academico';
import {
  buildCitations,
  downloadCitationFile,
  extractArticleKeywords,
  formatDate,
  getLanguageLabel,
  getTypeLabel,
  sanitizeHtml,
  type ArticleCitations,
} from '../utils/formatters';
import { useToast } from './ToastContainer';
import { CitationModal } from './CitationModal';

interface ArticleReaderPageProps {
  uid: string;
  onNavigate: (route: AppRoute) => void;
}

export function ArticleReaderPage({ uid, onNavigate }: ArticleReaderPageProps) {
  const { isAdmin } = useAuth();
  const { locale, t } = useI18n();
  const { showToast } = useToast();

  const [article, setArticle] = useState<Article | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [citationFormat, setCitationFormat] = useState<keyof ArticleCitations>('abnt');
  const [citationModalOpen, setCitationModalOpen] = useState(false);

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
          setErrorMsg(t.reader.notFoundDesc);
        } else {
          setArticle({ ...loaded, views: (loaded.views || 0) + 1 });
          document.title = `${loaded.title} - Biblioteca Científica WZZM`;
          void incrementArticleViews(loaded.id);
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
          <button
            type="button"
            onClick={() => onNavigate({ page: 'home' })}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.actions.backToLibrary}</span>
          </button>
        </div>
      </main>
    );
  }

  const citations = buildCitations(article, window.location.origin);
  const keywords =
    article.keywords && article.keywords.length > 0
      ? article.keywords
      : extractArticleKeywords(`${article.title} ${article.description}`);
  const safeContent = sanitizeHtml(article.formattedContent || article.content || '');

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-8 py-8">
      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 no-print">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'home' })}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.actions.backToLibrary}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <button
              type="button"
              onClick={() => onNavigate({ page: 'add-article', id: article.id })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60 text-sm font-medium transition-colors cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
              <span>{t.actions.edit}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setCitationModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors cursor-pointer"
          >
            <Quote className="w-4 h-4" />
            <span>{t.actions.cite}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            <span>{t.actions.share}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-medium transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t.actions.print}</span>
          </button>
        </div>
      </div>

      {/* Article Document Card */}
      <article className="bg-white dark:bg-slate-900 rounded-2xl shadow-sm border border-slate-200 dark:border-slate-800 overflow-hidden">
        {/* Header */}
        <div className="p-6 sm:p-10 border-b border-slate-200 dark:border-slate-800">
          <div className="text-xs font-bold uppercase tracking-widest text-[#1a5f7a] dark:text-[#61a5c2] mb-3">
            {getTypeLabel(article.type, locale)}
            {article.status === 'draft' && ` · ${t.status.draft}`}
          </div>

          <h1 className="text-2xl sm:text-4xl font-bold text-slate-900 dark:text-white leading-tight mb-5 text-balance">
            {article.title}
          </h1>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-6">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Calendar className="w-4 h-4" />
              {formatDate(article.lastModified || article.timestamp, locale)}
            </span>
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <Eye className="w-4 h-4" />
              {(article.views || 0).toLocaleString(locale)} {t.articles.views}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Globe className="w-4 h-4" />
              {getLanguageLabel(article.language)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Tag className="w-4 h-4" />
              {getTypeLabel(article.type, locale)}
            </span>
          </div>

          {article.authors.length > 0 && (
            <div className="text-sm mb-2">
              <span className="font-bold text-slate-700 dark:text-slate-300">{t.articles.authors}: </span>
              <span className="text-emerald-800 dark:text-emerald-400 font-medium">{article.authors.join('; ')}</span>
            </div>
          )}

          {article.students.length > 0 && (
            <div className="text-sm mb-4">
              <span className="font-bold text-slate-700 dark:text-slate-300">{t.articles.students}: </span>
              <span className="text-emerald-800 dark:text-emerald-400 font-medium">{article.students.join('; ')}</span>
            </div>
          )}

          {article.description && (
            <div className="mt-6 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-5">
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
        <div className="p-6 sm:p-10">
          <div className="max-w-3xl mx-auto article-prose text-base">
            {safeContent ? (
              <div dangerouslySetInnerHTML={{ __html: safeContent }} />
            ) : (
              <p className="italic text-slate-500 dark:text-slate-400">Conteúdo não disponível.</p>
            )}
          </div>
        </div>

        {/* Metadata Sidebar Cards */}
        <div className="p-6 sm:p-10 bg-slate-50 dark:bg-slate-950/60 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Citation Box */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
                <Quote className="w-4 h-4" />
                <span>{t.modals.citation.title}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCitationModalOpen(true)}
                className="text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer no-print"
              >
                {t.modals.citation.allFormats}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 mb-3 no-print">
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
                  { key: 'ris', label: 'RIS' },
                ] as { key: keyof ArticleCitations; label: string }[]
              ).map((fmt) => (
                <button
                  key={fmt.key}
                  type="button"
                  onClick={() => setCitationFormat(fmt.key)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                    citationFormat === fmt.key
                      ? 'bg-[#1a5f7a] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 font-mono text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap leading-relaxed mb-3 max-h-48 overflow-y-auto">
              {citations[citationFormat]}
            </div>

            <div className="flex flex-wrap items-center gap-2 no-print">
              <button
                type="button"
                onClick={() => void handleCopyCitation(citations[citationFormat])}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold transition-colors cursor-pointer"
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.bib</span>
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>.ris</span>
              </button>
            </div>
          </div>

          {/* Document Info */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
            <h3 className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-3">
              <Info className="w-4 h-4" />
              <span>{t.reader.docInfo}</span>
            </h3>
            <dl className="space-y-2 text-sm">
              <div className="flex flex-wrap justify-between gap-2 py-1 border-b border-slate-100 dark:border-slate-800">
                <dt className="font-semibold text-slate-600 dark:text-slate-400">{t.reader.doiUid}</dt>
                <dd className="font-mono text-xs text-slate-800 dark:text-slate-200">{article.uid || article.id}</dd>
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
              {article.originalUrl && (
                <div className="flex flex-wrap justify-between gap-2 py-1">
                  <dt className="font-semibold text-slate-600 dark:text-slate-400">{t.reader.originalUrl}</dt>
                  <dd>
                    <a
                      href={article.originalUrl}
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

          {/* Keywords */}
          {keywords.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-3">
                <Tag className="w-4 h-4" />
                <span>{t.reader.keywords}</span>
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {keywords.join(' · ')}
              </p>
            </div>
          )}

          {/* Sources */}
          {article.sources.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
              <h3 className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-3">
                <BookOpen className="w-4 h-4" />
                <span>{t.reader.sources}</span>
              </h3>
              <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700 dark:text-slate-300">
                {article.sources.map((src, idx) => (
                  <li key={`${src}-${idx}`}>{src}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </article>

      <CitationModal
        article={citationModalOpen ? article : null}
        onClose={() => setCitationModalOpen(false)}
      />
    </main>
  );
}
