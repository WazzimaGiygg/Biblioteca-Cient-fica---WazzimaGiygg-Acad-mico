import { useEffect, useState } from 'react';
import {
  X,
  UserCheck,
  Building2,
  ExternalLink,
  Users,
  Quote,
  BookOpen,
  Award,
} from 'lucide-react';
import type { Article, ScholarAuthorProfile } from '../types/academico';
import { fetchAuthorBibliometricProfile } from '../services/scholarApiService';
import { getSafeYear } from '../utils/formatters';
import { formatExternalUrl } from '../utils/linkUtils';

interface AuthorProfileModalProps {
  authorName: string | null;
  localPool: Article[];
  onClose: () => void;
  onSelectAuthor: (authorName: string) => void;
  onFilterLibraryByAuthor: (authorName: string) => void;
  onOpenLocalArticle: (uid: string) => void;
  onCiteArticle: (article: Article) => void;
}

export function AuthorProfileModal({
  authorName,
  localPool,
  onClose,
  onSelectAuthor,
  onFilterLibraryByAuthor,
  onOpenLocalArticle,
  onCiteArticle,
}: AuthorProfileModalProps) {
  const [profile, setProfile] = useState<ScholarAuthorProfile | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!authorName) {
      setProfile(null);
      return;
    }

    setLoading(true);
    fetchAuthorBibliometricProfile(authorName, localPool)
      .then((res) => {
        if (active) setProfile(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [authorName, localPool]);

  if (!authorName) return null;

  const combinedWorks = profile ? [...profile.localWorks, ...profile.globalWorks] : [];
  const maxBarCount = profile
    ? Math.max(
        1,
        ...profile.countsByYear.map((y) => y.citedByCount || y.worksCount || 0),
      )
    : 1;

  return (
    <div
      className="fixed inset-0 z-[105] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4 no-print"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="author-profile-title"
    >
      <div className="bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl max-w-4xl w-full max-h-[92vh] sm:max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-700">
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserCheck className="w-5 h-5 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
            <h3
              id="author-profile-title"
              className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate"
            >
              {profile?.name || authorName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6">
          {loading ? (
            <div className="py-14 flex flex-col items-center justify-center text-slate-500">
              <div className="w-10 h-10 rounded-full border-4 border-slate-200 border-t-[#1a5f7a] animate-spin mb-3" />
              <p className="text-sm">Consultando índices bibliométricos e obras...</p>
            </div>
          ) : profile ? (
            <div className="space-y-6">
              {/* Author Summary Header + Scholar Citation Table */}
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_290px] gap-6">
                <div>
                  {profile.affiliation && (
                    <p className="text-sm text-slate-700 dark:text-slate-300 flex items-center gap-2 mb-2">
                      <Building2 className="w-4 h-4 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
                      <span>
                        {profile.affiliation}
                        {profile.countryCode ? ` (${profile.countryCode})` : ''}
                      </span>
                    </p>
                  )}

                  {profile.orcid && (
                    <a
                      href={formatExternalUrl(profile.orcid)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline mb-3"
                    >
                      <span>ORCID Verified Profile</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}

                  {profile.topics.length > 0 && (
                    <div className="mt-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                        Áreas de Pesquisa
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#1a5f7a] dark:text-[#61a5c2]">
                        {profile.topics.map((topic, idx) => (
                          <span key={topic.name} className="inline-flex items-center gap-2">
                            <span>{topic.name}</span>
                            {idx < profile.topics.length - 1 && (
                              <span className="text-slate-400" aria-hidden="true">
                                ·
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onFilterLibraryByAuthor(authorName);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>Pesquisar todos os artigos na biblioteca</span>
                    </button>
                  </div>
                </div>

                {/* Google Scholar Metrics Table */}
                <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-1.5 mb-3">
                    <Award className="w-4 h-4" />
                    <span>Índices de Citações</span>
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                        <th className="text-left pb-1.5 font-medium">Indicador</th>
                        <th className="text-right pb-1.5 font-medium">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-700/70 tabular-nums">
                      <tr>
                        <td className="py-2 font-medium text-slate-700 dark:text-slate-300">
                          Citações recebidas
                        </td>
                        <td className="py-2 text-right font-bold text-slate-900 dark:text-white">
                          {profile.citedByCount.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 font-medium text-slate-700 dark:text-slate-300">
                          Índice h (h-index)
                        </td>
                        <td className="py-2 text-right font-bold text-[#1a5f7a] dark:text-[#61a5c2]">
                          {profile.hIndex}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 font-medium text-slate-700 dark:text-slate-300">
                          Índice i10
                        </td>
                        <td className="py-2 text-right font-bold text-slate-900 dark:text-white">
                          {profile.i10Index}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-2 font-medium text-slate-700 dark:text-slate-300">
                          Obras indexadas
                        </td>
                        <td className="py-2 text-right font-bold text-slate-900 dark:text-white">
                          {profile.worksCount.toLocaleString()}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Citations by Year Bar Chart */}
              {profile.countsByYear.length > 0 && (
                <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-4 border border-slate-200 dark:border-slate-700">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-3">
                    Impacto e Citações por Ano
                  </h4>
                  <div className="flex items-end gap-2 h-28 pt-3 overflow-x-auto no-scrollbar">
                    {profile.countsByYear.map((row) => {
                      const val = row.citedByCount || row.worksCount;
                      const heightPct = Math.max(8, Math.round((val / maxBarCount) * 100));
                      return (
                        <div
                          key={row.year}
                          className="flex-1 flex flex-col items-center gap-1 min-w-[26px]"
                        >
                          <span className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                            {val}
                          </span>
                          <div
                            className="w-full max-w-[36px] bg-[#1a5f7a] dark:bg-[#61a5c2] rounded-t-sm transition-all"
                            style={{ height: `${heightPct}%` }}
                          />
                          <span className="text-[10px] text-slate-500 tabular-nums">
                            {row.year}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Coauthors */}
              {profile.coauthors.length > 0 && (
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5 mb-2">
                    <Users className="w-4 h-4 text-[#1a5f7a] dark:text-[#61a5c2]" />
                    <span>Coautores frequentes</span>
                  </h4>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    {profile.coauthors.map((co) => (
                      <button
                        key={co}
                        type="button"
                        onClick={() => onSelectAuthor(co)}
                        className="text-[#1a5f7a] dark:text-[#61a5c2] hover:underline font-medium cursor-pointer"
                      >
                        {co}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Works Table */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-3">
                  Publicações ({combinedWorks.length})
                </h4>
                {combinedWorks.length === 0 ? (
                  <p className="text-sm text-slate-500 italic">
                    Nenhuma publicação adicional retornada para este perfil.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
                    {combinedWorks.map((work) => {
                      const year = getSafeYear(work.lastModified || work.createdAt);
                      return (
                        <div
                          key={work.id}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            {work.isExternal && work.originalUrl ? (
                              <a
                                href={formatExternalUrl(work.originalUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-sm font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline"
                              >
                                {work.title}
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenLocalArticle(work.uid);
                                }}
                                className="text-left text-sm font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
                              >
                                {work.title}
                              </button>
                            )}
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                              {work.journal || 'WazzimaGiygg Acadêmico'} · {year}
                            </p>
                          </div>

                          <div className="flex items-center gap-3 text-xs shrink-0 tabular-nums">
                            {typeof work.citedByCount === 'number' && (
                              <span className="font-semibold text-slate-700 dark:text-slate-300">
                                {work.citedByCount.toLocaleString()} citações
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => onCiteArticle(work)}
                              className="inline-flex items-center gap-1 text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer font-medium"
                            >
                              <Quote className="w-3.5 h-3.5" />
                              <span>Citar</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
