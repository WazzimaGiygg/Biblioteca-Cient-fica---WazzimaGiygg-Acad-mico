import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  ExternalLink,
  Search,
  TrendingUp,
  Users,
  Award,
  ArrowLeft,
} from 'lucide-react';
import { fetchAllArticles } from '../services/academicoService';
import { fetchTopScholarVenues } from '../services/scholarApiService';
import type { AppRoute, Article, ScholarVenueMetric } from '../types/academico';
import { getLanguageLabel, getSafeYear, getTypeLabel } from '../utils/formatters';
import { formatExternalUrl } from '../utils/linkUtils';
import { useI18n } from '../i18n/I18nContext';

interface ScholarMetricsPageProps {
  onNavigate: (route: AppRoute) => void;
}

export function ScholarMetricsPage({ onNavigate }: ScholarMetricsPageProps) {
  const { locale } = useI18n();
  const [localArticles, setLocalArticles] = useState<Article[]>([]);
  const [loadingLocal, setLoadingLocal] = useState(true);

  const [venues, setVenues] = useState<ScholarVenueMetric[]>([]);
  const [loadingVenues, setLoadingVenues] = useState(true);
  const [venueQuery, setVenueQuery] = useState('');
  const [countryFilter, setCountryFilter] = useState<'all' | 'BR'>('BR');

  useEffect(() => {
    fetchAllArticles()
      .then((res) => setLocalArticles(res.filter((a) => a.status !== 'draft')))
      .catch(() => {})
      .finally(() => setLoadingLocal(false));
  }, []);

  useEffect(() => {
    let active = true;
    setLoadingVenues(true);
    fetchTopScholarVenues(venueQuery, countryFilter)
      .then((res) => {
        if (active) setVenues(res);
      })
      .catch(() => {
        if (active) setVenues([]);
      })
      .finally(() => {
        if (active) setLoadingVenues(false);
      });
    return () => {
      active = false;
    };
  }, [venueQuery, countryFilter]);

  const repoMetrics = useMemo(() => {
    const yearMap = new Map<number, number>();
    const authorStats = new Map<string, { articles: number; views: number }>();
    const typeCounts = new Map<string, number>();
    const langCounts = new Map<string, number>();
    let totalViews = 0;

    for (const art of localArticles) {
      totalViews += art.views || 0;
      const yr = getSafeYear(art.lastModified || art.createdAt);
      yearMap.set(yr, (yearMap.get(yr) || 0) + 1);
      typeCounts.set(art.type, (typeCounts.get(art.type) || 0) + 1);
      langCounts.set(art.language, (langCounts.get(art.language) || 0) + 1);

      for (const a of art.authors) {
        const clean = a.trim();
        if (!clean) continue;
        const cur = authorStats.get(clean) || { articles: 0, views: 0 };
        cur.articles += 1;
        cur.views += art.views || 0;
        authorStats.set(clean, cur);
      }
    }

    const sortedYears = Array.from(yearMap.entries()).sort((a, b) => a[0] - b[0]);
    const topAuthors = Array.from(authorStats.entries())
      .map(([name, val]) => ({ name, ...val }))
      .sort((a, b) => b.articles - a.articles || b.views - a.views)
      .slice(0, 10);
    const topArticles = [...localArticles]
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 8);

    // Local archive reading h-index
    const viewScores = localArticles.map((a) => a.views || 0).sort((a, b) => b - a);
    let archiveH = 0;
    for (let i = 0; i < viewScores.length; i += 1) {
      if (viewScores[i] >= i + 1) archiveH = i + 1;
    }

    return {
      totalArticles: localArticles.length,
      totalViews,
      totalAuthors: authorStats.size,
      archiveH,
      sortedYears,
      topAuthors,
      topArticles,
      typeCounts: Array.from(typeCounts.entries()).sort((a, b) => b[1] - a[1]),
      langCounts: Array.from(langCounts.entries()).sort((a, b) => b[1] - a[1]),
    };
  }, [localArticles]);

  const maxYearCount = Math.max(1, ...repoMetrics.sortedYears.map((y) => y[1]));

  return (
    <main className="max-w-[1400px] mx-auto px-3 sm:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'home' })}
            className="inline-flex items-center gap-1.5 min-h-[38px] text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline mb-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Voltar para a busca acadêmica</span>
          </button>
          <h1 className="text-xl sm:text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 sm:w-7 sm:h-7 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
            <span>Métricas e Bibliometria Acadêmica</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Indicadores de produção do acervo WazzimaGiygg e ranking global de periódicos científicos por índice h e citações.
          </p>
        </div>
      </div>

      {/* Institutional Metrics Summary */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
            Documentos Publicados
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
            {loadingLocal ? '...' : repoMetrics.totalArticles.toLocaleString(locale)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
            Pesquisadores Indexados
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
            {loadingLocal ? '...' : repoMetrics.totalAuthors.toLocaleString(locale)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
            Leituras Totais
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
            {loadingLocal ? '...' : repoMetrics.totalViews.toLocaleString(locale)}
          </div>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 sm:p-5 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
            Índice h de Leituras
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {loadingLocal ? '...' : repoMetrics.archiveH}
          </div>
        </div>
      </section>

      {/* Repository Charts & Rankings */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
          <h2 className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-4">
            <TrendingUp className="w-4 h-4" />
            <span>Produção do Acervo por Ano</span>
          </h2>
          {repoMetrics.sortedYears.length === 0 ? (
            <p className="text-sm text-slate-500">Sem dados anuais suficientes.</p>
          ) : (
            <div className="flex items-end gap-2 h-44 pt-4 overflow-x-auto no-scrollbar">
              {repoMetrics.sortedYears.map(([year, count]) => {
                const heightPct = Math.max(8, Math.round((count / maxYearCount) * 100));
                return (
                  <div key={year} className="flex-1 flex flex-col items-center gap-1 min-w-[28px]">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200 tabular-nums">
                      {count}
                    </span>
                    <div
                      className="w-full max-w-[40px] bg-[#1a5f7a] dark:bg-[#61a5c2] rounded-t-md"
                      style={{ height: `${heightPct}%` }}
                    />
                    <span className="text-[11px] text-slate-500 tabular-nums">{year}</span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="font-bold text-slate-600 dark:text-slate-300 mb-2">
                Distribuição por Tipo
              </div>
              <div className="space-y-1.5">
                {repoMetrics.typeCounts.slice(0, 5).map(([type, cnt]) => (
                  <div key={type} className="flex justify-between tabular-nums">
                    <span className="text-slate-600 dark:text-slate-400">
                      {getTypeLabel(type, locale)}
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{cnt}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <div className="font-bold text-slate-600 dark:text-slate-300 mb-2">
                Distribuição por Idioma
              </div>
              <div className="space-y-1.5">
                {repoMetrics.langCounts.map(([lang, cnt]) => (
                  <div key={lang} className="flex justify-between tabular-nums">
                    <span className="text-slate-600 dark:text-slate-400">
                      {getLanguageLabel(lang)}
                    </span>
                    <span className="font-bold text-slate-800 dark:text-slate-200">{cnt}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
          <h2 className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-4">
            <Users className="w-4 h-4" />
            <span>Pesquisadores com Maior Produção no Acervo</span>
          </h2>
          {repoMetrics.topAuthors.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum pesquisador catalogado.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {repoMetrics.topAuthors.map((author, idx) => (
                <div
                  key={author.name}
                  className="py-2 flex items-center justify-between gap-3 text-sm"
                >
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'articles', initialQuery: author.name })}
                    className="text-left font-medium text-[#1a5f7a] dark:text-[#61a5c2] hover:underline truncate cursor-pointer min-h-[36px] flex items-center"
                  >
                    <span className="text-slate-400 mr-2 tabular-nums">{idx + 1}.</span>
                    <span className="truncate">{author.name}</span>
                  </button>
                  <div className="text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {author.articles}
                    </span>{' '}
                    obra(s) · {author.views.toLocaleString()} leituras
                  </div>
                </div>
              ))}
            </div>
          )}

          {repoMetrics.topArticles.length > 0 && (
            <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-3 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Artigos mais consultados</span>
              </h3>
              <div className="space-y-1.5">
                {repoMetrics.topArticles.slice(0, 4).map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => onNavigate({ page: 'view-article', uid: art.uid })}
                    className="flex items-center justify-between gap-2 w-full min-h-[36px] text-left text-xs hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] cursor-pointer"
                  >
                    <span className="truncate font-medium">{art.title}</span>
                    <span className="shrink-0 text-slate-500 tabular-nums">
                      {(art.views || 0).toLocaleString()}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Live Global Journals / Venues Ranking (Google Scholar Metrics equivalent) */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4 pb-4 mb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
              <Award className="w-5 h-5 shrink-0" />
              <span>Principais Publicações Científicas (Ranking de Periódicos)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Classificação em tempo real via OpenAlex por citações acumuladas, índice h e fator de impacto (2 anos).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full lg:w-auto">
            <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-700 overflow-hidden text-xs font-semibold w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setCountryFilter('BR')}
                className={`flex-1 sm:flex-none px-3 min-h-[40px] cursor-pointer whitespace-nowrap ${
                  countryFilter === 'BR'
                    ? 'bg-[#1a5f7a] text-white'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                Brasil (SciELO/CAPES)
              </button>
              <button
                type="button"
                onClick={() => setCountryFilter('all')}
                className={`flex-1 sm:flex-none px-3 min-h-[40px] cursor-pointer whitespace-nowrap ${
                  countryFilter === 'all'
                    ? 'bg-[#1a5f7a] text-white'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                Mundial
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={venueQuery}
                onChange={(e) => setVenueQuery(e.target.value)}
                placeholder="Filtrar área ou periódico..."
                className="w-full pl-9 pr-3 min-h-[42px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs focus:outline-none focus:border-[#1a5f7a]"
              />
            </div>
          </div>
        </div>

        {loadingVenues ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Consultando métricas globais de periódicos...
          </div>
        ) : venues.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500">
            Nenhum periódico encontrado para os filtros selecionados.
          </div>
        ) : (
          <div className="-mx-4 sm:mx-0 px-4 sm:px-0 overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 pr-4">#</th>
                  <th className="py-2.5 pr-4">Periódico / Publicação</th>
                  <th className="py-2.5 pr-4 text-right">Índice h</th>
                  <th className="py-2.5 pr-4 text-right">Impacto 2 anos</th>
                  <th className="py-2.5 pr-4 text-right">Citações Totais</th>
                  <th className="py-2.5 text-right">Obras</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {venues.map((venue, idx) => (
                  <tr key={venue.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 pr-4 text-slate-400 tabular-nums">{idx + 1}</td>
                    <td className="py-3 pr-4">
                      <div className="font-semibold text-[#1a5f7a] dark:text-[#61a5c2]">
                        {venue.homepageUrl ? (
                          <a
                            href={formatExternalUrl(venue.homepageUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 hover:underline"
                          >
                            <span>{venue.displayName}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          </a>
                        ) : (
                          venue.displayName
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {venue.publisher}
                        {venue.issn ? ` · ISSN ${venue.issn}` : ''}
                        {venue.isOa ? ' · Acesso Aberto' : ''}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-right font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
                      {venue.hIndex}
                    </td>
                    <td className="py-3 pr-4 text-right font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                      {venue.impactFactor2yr.toFixed(2)}
                    </td>
                    <td className="py-3 pr-4 text-right text-slate-700 dark:text-slate-300 tabular-nums">
                      {venue.citedByCount.toLocaleString(locale)}
                    </td>
                    <td className="py-3 text-right text-slate-500 tabular-nums">
                      {venue.worksCount.toLocaleString(locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
