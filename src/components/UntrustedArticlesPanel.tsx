import { useMemo, useState } from 'react';
import {
  ShieldAlert,
  Plus,
  Trash2,
  Edit3,
  Search,
  ExternalLink,
  CheckCircle2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useExtensions } from '../context/ExtensionContext';
import type { UntrustedArticleRecord } from '../types/extensions';
import {
  UNTRUSTED_PRESET_REASONS,
  buildUntrustedRecordId,
  sanitizeUntrustedArticles,
} from '../utils/untrustedArticles';
import { formatExternalUrl } from '../utils/linkUtils';
import { UntrustedArticleModal } from './UntrustedArticleModal';
import { useToast } from './ToastContainer';

export function UntrustedArticlesPanel() {
  const { user, isAdmin, isBureaucrat } = useAuth();
  const canView = isAdmin || isBureaucrat;
  const { untrustedArticles, upsertUntrustedArticle, removeUntrustedArticle } = useExtensions();
  const { showToast } = useToast();

  const [filterText, setFilterText] = useState('');
  const [showManualForm, setShowManualForm] = useState(false);
  const [editingRecord, setEditingRecord] = useState<UntrustedArticleRecord | null>(null);
  const [savingManual, setSavingManual] = useState(false);

  // Manual entry form fields
  const [title, setTitle] = useState('');
  const [doi, setDoi] = useState('');
  const [originalUrl, setOriginalUrl] = useState('');
  const [sourceRepo, setSourceRepo] = useState('');
  const [authorsText, setAuthorsText] = useState('');
  const [year, setYear] = useState('');
  const [reason, setReason] = useState('');

  const filtered = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return untrustedArticles;
    return untrustedArticles.filter((rec) => {
      const hay = [
        rec.title,
        rec.reason,
        rec.doi || '',
        rec.sourceRepo || '',
        rec.originalUrl || '',
        (rec.authors || []).join(' '),
        rec.flaggedByEmail || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [filterText, untrustedArticles]);

  if (!canView) return null;

  const resetManualForm = () => {
    setTitle('');
    setDoi('');
    setOriginalUrl('');
    setSourceRepo('');
    setAuthorsText('');
    setYear('');
    setReason('');
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      showToast('Informe o título do artigo para sinalizá-lo.', 'warning');
      return;
    }

    const authors = authorsText
      .split(/[;,]/)
      .map((a) => a.trim())
      .filter(Boolean)
      .slice(0, 10);

    const candidate: UntrustedArticleRecord = {
      id: buildUntrustedRecordId({
        doi: doi.trim() || undefined,
        originalUrl: originalUrl.trim() || undefined,
        title: cleanTitle,
      }),
      title: cleanTitle,
      reason: reason.trim() || 'Marcado como não confiável pela administração.',
      sourceRepo: sourceRepo.trim() || undefined,
      doi: doi.trim() || undefined,
      originalUrl: originalUrl.trim() || undefined,
      authors: authors.length > 0 ? authors : undefined,
      year: /^\d{4}$/.test(year.trim()) ? year.trim() : undefined,
      flaggedAt: new Date().toISOString(),
      flaggedByEmail: user?.email || undefined,
    };

    const [sanitized] = sanitizeUntrustedArticles([candidate]);
    if (!sanitized) {
      showToast('Verifique os dados informados (URL deve começar com http:// ou https://).', 'error');
      return;
    }

    setSavingManual(true);
    try {
      const { syncedWithCloud } = await upsertUntrustedArticle(sanitized, user?.email);
      showToast(
        syncedWithCloud
          ? 'Artigo adicionado à lista de não confiáveis e sincronizado!'
          : 'Artigo adicionado localmente (cache local ativo).',
        'warning',
      );
      resetManualForm();
      setShowManualForm(false);
    } finally {
      setSavingManual(false);
    }
  };

  const handleRemove = async (record: UntrustedArticleRecord) => {
    const { syncedWithCloud } = await removeUntrustedArticle(record.id, user?.email);
    showToast(
      syncedWithCloud
        ? `Sinalização removida de "${record.title}".`
        : 'Sinalização removida localmente.',
      'success',
    );
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
              <span>Artigos Sinalizados como Não Confiáveis</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-2xl">
              Resultados e artigos marcados exibem um alerta visível para todos os leitores nas
              buscas, na visualização rápida e na página de leitura, mas <strong>continuam
              aparecendo normalmente nos resultados de pesquisa</strong>.{' '}
              {isAdmin && 'Você também pode sinalizar resultados diretamente na busca ao lado de “Importar para o BD”.'}
            </p>
          </div>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowManualForm((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {showManualForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>{showManualForm ? 'Fechar formulário' : 'Sinalizar manualmente'}</span>
            </button>
          )}
        </div>

        {/* Manual Form */}
        {isAdmin && showManualForm && (
          <form
            onSubmit={(e) => void handleAddManual(e)}
            className="mt-4 p-4 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-900/60 space-y-3"
          >
            <h3 className="text-xs font-bold uppercase tracking-wider text-rose-800 dark:text-rose-300">
              Adicionar artigo manualmente à lista de não confiáveis
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Título do artigo *
                </label>
                <input
                  type="text"
                  required
                  maxLength={300}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ex.: Título exato do resultado ou artigo"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  DOI (opcional, recomendado)
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={doi}
                  onChange={(e) => setDoi(e.target.value)}
                  placeholder="10.xxxx/xxxxx"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  URL original (opcional)
                </label>
                <input
                  type="url"
                  maxLength={500}
                  value={originalUrl}
                  onChange={(e) => setOriginalUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Fonte / Repositório (opcional)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={sourceRepo}
                  onChange={(e) => setSourceRepo(e.target.value)}
                  placeholder="Ex.: OpenAlex, SciELO, Crossref"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-500"
                />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Autores (separados por vírgula)
                  </label>
                  <input
                    type="text"
                    value={authorsText}
                    onChange={(e) => setAuthorsText(e.target.value)}
                    placeholder="Silva, J.; Costa, M."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Ano
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={year}
                    onChange={(e) => setYear(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="2024"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-500"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Motivo da sinalização
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Explique o motivo pelo qual este artigo deve exibir alerta de baixa confiabilidade..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-rose-500"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {UNTRUSTED_PRESET_REASONS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setReason(preset)}
                      className="text-[11px] px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-rose-400 hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  resetManualForm();
                  setShowManualForm(false);
                }}
                className="px-4 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingManual}
                className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{savingManual ? 'Salvando...' : 'Adicionar à lista'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Filter Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filtrar por título, DOI, fonte ou motivo..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#1a5f7a]"
            />
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {filtered.length} de {untrustedArticles.length} registro(s)
          </span>
        </div>

        {/* List */}
        {filtered.length === 0 ? (
          <div className="py-12 text-center">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-75" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
              {untrustedArticles.length === 0
                ? 'Nenhum artigo sinalizado como não confiável ainda.'
                : 'Nenhum registro corresponde ao filtro atual.'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Use o botão &ldquo;Sinalizar manualmente&rdquo; acima ou sinalize diretamente um resultado na busca.
            </p>
          </div>
        ) : (
          <div className="mt-4 divide-y divide-slate-200 dark:divide-slate-800">
            {filtered.map((rec) => {
              const dateLabel = Number.isFinite(Date.parse(rec.flaggedAt))
                ? new Date(rec.flaggedAt).toLocaleString('pt-BR', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })
                : rec.flaggedAt;

              return (
                <div key={rec.id} className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-bold text-rose-700 dark:text-rose-400">Não confiável</span>
                      {rec.sourceRepo && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{rec.sourceRepo}</span>
                        </>
                      )}
                      {rec.year && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{rec.year}</span>
                        </>
                      )}
                      {rec.doi && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono break-all">DOI: {rec.doi}</span>
                        </>
                      )}
                    </div>

                    <p className="text-sm font-bold text-slate-900 dark:text-white break-words">
                      {rec.title}
                    </p>

                    {rec.authors && rec.authors.length > 0 && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {rec.authors.join('; ')}
                      </p>
                    )}

                    <p className="text-xs text-rose-800 dark:text-rose-300 bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 rounded-lg px-2.5 py-1.5 inline-block max-w-full break-words">
                      <strong>Motivo:</strong> {rec.reason}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
                      <span>Sinalizado em {dateLabel}</span>
                      {rec.flaggedByEmail && <span>por {rec.flaggedByEmail}</span>}
                      {rec.originalUrl && (
                        <a
                          href={formatExternalUrl(rec.originalUrl)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#1a5f7a] dark:text-[#61a5c2] hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Abrir fonte</span>
                        </a>
                      )}
                    </div>
                  </div>

                  {isAdmin && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingRecord(rec)}
                        className="inline-flex items-center gap-1 px-3 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editar motivo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemove(rec)}
                        className="inline-flex items-center gap-1 px-3 min-h-[34px] rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-semibold text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remover</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <UntrustedArticleModal
        open={Boolean(editingRecord)}
        article={null}
        existingRecord={editingRecord}
        adminEmail={user?.email}
        onClose={() => setEditingRecord(null)}
        onSave={async (record) => {
          const { syncedWithCloud } = await upsertUntrustedArticle(record, user?.email);
          showToast(
            syncedWithCloud
              ? 'Motivo atualizado e sincronizado!'
              : 'Motivo atualizado localmente.',
            'info',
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
    </div>
  );
}
