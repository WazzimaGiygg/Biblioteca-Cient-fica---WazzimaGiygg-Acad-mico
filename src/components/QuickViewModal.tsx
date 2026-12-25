import { useEffect, useState } from 'react';
import { X, ExternalLink, FileText, Quote, BookMarked, List, ShieldAlert } from 'lucide-react';
import type { Article } from '../types/academico';
import type { UntrustedArticleRecord } from '../types/extensions';
import { useI18n } from '../i18n/I18nContext';
import { formatDate, getLanguageLabel, getTypeLabel, sanitizeHtml } from '../utils/formatters';
import { formatExternalUrl } from '../utils/linkUtils';
import { fetchReferencesByDoi, type ScholarReferenceItem } from '../services/multiRepoService';
import { UntrustedWarningBanner } from './UntrustedArticleModal';

interface QuickViewModalProps {
  article: Article | null;
  untrustedRecord?: UntrustedArticleRecord | null;
  isAdmin?: boolean;
  onManageUntrusted?: (article: Article) => void;
  onClose: () => void;
  onReadFull: (article: Article) => void;
  onCite?: (article: Article) => void;
}

export function QuickViewModal({
  article,
  untrustedRecord = null,
  isAdmin = false,
  onManageUntrusted,
  onClose,
  onReadFull,
  onCite,
}: QuickViewModalProps) {
  const { locale, t } = useI18n();
  const [references, setReferences] = useState<ScholarReferenceItem[]>([]);
  const [loadingRefs, setLoadingRefs] = useState(false);
  const [showRefs, setShowRefs] = useState(false);

  useEffect(() => {
    setReferences([]);
    setShowRefs(false);
    setLoadingRefs(false);
  }, [article?.id]);

  if (!article) return null;

  const safeContent = sanitizeHtml(article.content || article.formattedContent || '');

  const handleLoadReferences = async () => {
    if (showRefs) {
      setShowRefs(false);
      return;
    }
    setShowRefs(true);
    if (!article.doi || references.length > 0) return;

    setLoadingRefs(true);
    try {
      const refs = await fetchReferencesByDoi(article.doi);
      setReferences(refs);
    } finally {
      setLoadingRefs(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="quickview-modal-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl max-w-3xl w-full max-h-[92vh] sm:max-h-[88vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-700">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
          <div className="min-w-0 pr-3">
            {article.sourceRepo && (
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#1a5f7a] dark:text-[#61a5c2] mb-0.5">
                {article.sourceRepo}
              </div>
            )}
            <h3 id="quickview-modal-title" className="text-base sm:text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2] break-words">
              {article.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-white transition-colors cursor-pointer shrink-0"
            aria-label={t.actions.close}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4">
          {untrustedRecord && (
            <UntrustedWarningBanner
              record={untrustedRecord}
              isAdmin={isAdmin}
              onManage={onManageUntrusted ? () => onManageUntrusted(article) : undefined}
            />
          )}

          <div className="text-sm text-emerald-800 dark:text-emerald-400 font-medium break-words">
            <span className="font-bold text-slate-700 dark:text-slate-300">{t.articles.authors}:</span>{' '}
            {article.authors.length > 0 ? article.authors.join('; ') : t.articles.unknownAuthor}
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              <strong className="text-slate-700 dark:text-slate-300">{t.reader.type}:</strong>{' '}
              {getTypeLabel(article.type, locale)}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-700 dark:text-slate-300">{t.reader.language}:</strong>{' '}
              {getLanguageLabel(article.language)}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="text-slate-700 dark:text-slate-300">{t.reader.publishedAt}:</strong>{' '}
              {formatDate(article.lastModified, locale)}
            </span>
            {article.journal && (
              <>
                <span aria-hidden="true">·</span>
                <span>{article.journal}</span>
              </>
            )}
            {article.doi && (
              <>
                <span aria-hidden="true">·</span>
                <a
                  href={formatExternalUrl(`https://doi.org/${article.doi}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[#1a5f7a] dark:text-[#61a5c2] hover:underline"
                >
                  DOI: {article.doi}
                </a>
              </>
            )}
            {article.license && (
              <>
                <span aria-hidden="true">·</span>
                <span>Licença: {article.license}</span>
              </>
            )}
            {typeof article.citedByCount === 'number' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[#1a5f7a] dark:text-[#61a5c2]">
                  Citado por {article.citedByCount.toLocaleString(locale)}
                </span>
              </>
            )}
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-4">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-1.5">
              {t.articles.abstract}
            </h4>
            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {article.description || 'Sem resumo disponível.'}
            </p>
          </div>

          {!article.isExternal && (
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                {t.articles.content}
              </h4>
              <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl max-h-72 overflow-y-auto">
                {safeContent ? (
                  <div
                    className="article-prose text-sm"
                    dangerouslySetInnerHTML={{ __html: safeContent }}
                  />
                ) : (
                  <p className="text-sm italic text-slate-500 dark:text-slate-400">
                    Conteúdo não disponível para visualização rápida.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Crossref Bibliography References Inspector */}
          {article.doi && (
            <div>
              <button
                type="button"
                onClick={() => void handleLoadReferences()}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
              >
                <List className="w-4 h-4" />
                <span>
                  {showRefs
                    ? 'Ocultar referências citadas via Crossref'
                    : 'Explorar referências citadas nesta obra (Crossref)'}
                </span>
              </button>

              {showRefs && (
                <div className="mt-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 max-h-56 overflow-y-auto">
                  {loadingRefs ? (
                    <p className="text-xs text-slate-500">Consultando referências no registro Crossref...</p>
                  ) : references.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Lista aberta de referências não disponibilizada pelo editor para este DOI.
                    </p>
                  ) : (
                    <ol className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      {references.map((ref, idx) => (
                        <li key={`${ref.doi || ref.title}-${idx}`}>
                          <span>{ref.title}</span>
                          {ref.author ? ` — ${ref.author}` : ''}
                          {ref.year ? ` (${ref.year})` : ''}
                          {ref.doi && (
                            <a
                              href={formatExternalUrl(`https://doi.org/${ref.doi}`)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="ml-1.5 font-mono text-[#1a5f7a] dark:text-[#61a5c2] hover:underline"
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
            </div>
          )}

          {article.keywords && article.keywords.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <strong className="text-slate-700 dark:text-slate-300">{t.reader.keywords}:</strong>
              {article.keywords.map((kw, i) => (
                <span key={kw}>
                  {kw}
                  {i < (article.keywords?.length || 0) - 1 ? ' ·' : ''}
                </span>
              ))}
            </div>
          )}

          <div className="pt-2 flex flex-wrap justify-end gap-2">
            {isAdmin && onManageUntrusted && (
              <button
                type="button"
                onClick={() => onManageUntrusted(article)}
                className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-sm font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors cursor-pointer mr-auto"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>
                  {untrustedRecord ? 'Gerenciar sinalização' : 'Sinalizar não confiável'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {t.actions.close}
            </button>

            {onCite && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCite(article);
                }}
                className="inline-flex items-center gap-1.5 px-4 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Quote className="w-4 h-4" />
                <span>{t.actions.cite}</span>
              </button>
            )}

            {article.oaPdfUrl && (
              <a
                href={formatExternalUrl(article.oaPdfUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 min-h-[42px] rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors"
              >
                <FileText className="w-4 h-4" />
                <span>Abrir PDF Aberto</span>
              </a>
            )}

            {article.isExternal && article.originalUrl ? (
              <a
                href={formatExternalUrl(article.originalUrl)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold transition-colors"
              >
                <BookMarked className="w-4 h-4" />
                <span>Acessar na Fonte</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onReadFull(article);
                }}
                className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                <ExternalLink className="w-4 h-4" />
                <span>{t.actions.readMore}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
