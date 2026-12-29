import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  MessageSquareHeart,
  Send,
  Star,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { submitSatisfactionSurvey } from '../services/satisfactionSurveyService';
import type { FoundResultsOption, SearchSpeedOption } from '../types/satisfaction';

const RATING_LABELS: Record<number, string> = {
  1: 'Muito insatisfeito',
  2: 'Insatisfeito',
  3: 'Regular',
  4: 'Satisfeito',
  5: 'Muito satisfeito',
};

const DISMISS_SESSION_KEY = 'academico_satisfaction_dismissed_v1';

interface SearchSatisfactionSurveyProps {
  /** Termo da pesquisa concluída */
  searchQuery: string;
  /** Identificador da fonte utilizada na pesquisa */
  searchSource: string;
  /** Quantidade de resultados exibidos */
  resultsCount: number;
  /** True apenas quando a busca terminou de carregar */
  searchCompleted: boolean;
}

export function SearchSatisfactionSurvey({
  searchQuery,
  searchSource,
  resultsCount,
  searchCompleted,
}: SearchSatisfactionSurveyProps) {
  const { user } = useAuth();
  const cleanQuery = searchQuery.trim();
  const surveyKey = `${searchSource}::${cleanQuery.toLowerCase()}`;

  const [visible, setVisible] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [dismissedForSession, setDismissedForSession] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(DISMISS_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [answeredKeys, setAnsweredKeys] = useState<Set<string>>(() => new Set());
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  // Form fields
  const [rating, setRating] = useState<number>(0);
  const [hoveredRating, setHoveredRating] = useState<number>(0);
  const [foundResults, setFoundResults] = useState<FoundResultsOption | ''>('');
  const [speedRating, setSpeedRating] = useState<SearchSpeedOption | ''>('');
  const [comment, setComment] = useState('');
  const [identify, setIdentify] = useState(false);
  const [respondentName, setRespondentName] = useState('');
  const [respondentEmail, setRespondentEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Show gently ~1.2s after a search completes
  useEffect(() => {
    if (!cleanQuery || !searchCompleted) {
      setVisible(false);
      return;
    }
    if (answeredKeys.has(surveyKey)) {
      setVisible(false);
      return;
    }
    setSubmittedSuccess(false);
    setSubmitError(null);
    const timer = window.setTimeout(() => {
      setVisible(true);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [cleanQuery, searchCompleted, surveyKey, answeredKeys]);

  // Pre-fill identification fields when user opts in
  useEffect(() => {
    if (!identify) return;
    if (user) {
      if (!respondentName && user.displayName) setRespondentName(user.displayName);
      if (!respondentEmail && user.email) setRespondentEmail(user.email);
    }
  }, [identify, user, respondentName, respondentEmail]);

  const handleDismiss = () => {
    setVisible(false);
    setExpanded(false);
    setDismissedForSession(true);
    try {
      sessionStorage.setItem(DISMISS_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  const handleResetAndOpen = () => {
    setDismissedForSession(false);
    setVisible(true);
    setExpanded(true);
    setSubmittedSuccess(false);
    setSubmitError(null);
    setRating(0);
    setHoveredRating(0);
    setFoundResults('');
    setSpeedRating('');
    setComment('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5) {
      setSubmitError('Selecione uma nota de 1 a 5 estrelas para enviar sua avaliação.');
      return;
    }
    setSubmitting(true);
    setSubmitError(null);

    const res = await submitSatisfactionSurvey({
      rating: rating as 1 | 2 | 3 | 4 | 5,
      foundResults: foundResults || undefined,
      speedRating: speedRating || undefined,
      comment,
      searchQuery: cleanQuery,
      searchSource,
      resultsCount,
      identify,
      respondentName: identify ? respondentName.trim() : undefined,
      respondentEmail: identify ? respondentEmail.trim() : undefined,
    });

    setSubmitting(false);
    if (!res.ok) {
      setSubmitError(res.error || 'Erro ao enviar sua avaliação.');
      return;
    }

    setSubmittedSuccess(true);
    setAnsweredKeys((prev) => {
      const next = new Set(prev);
      next.add(surveyKey);
      return next;
    });
    setRating(0);
    setFoundResults('');
    setSpeedRating('');
    setComment('');
    window.setTimeout(() => {
      setExpanded(false);
      setVisible(false);
      setSubmittedSuccess(false);
    }, 3200);
  };

  if (!cleanQuery || !searchCompleted) return null;

  // Compact voluntary trigger when dismissed or already answered
  if ((dismissedForSession && !expanded) || (answeredKeys.has(surveyKey) && !submittedSuccess)) {
    return (
      <div className="my-2.5 flex justify-end">
        <button
          type="button"
          onClick={handleResetAndOpen}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:border-[#1a5f7a] hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] transition-colors cursor-pointer"
        >
          <MessageSquareHeart className="w-3.5 h-3.5" />
          <span>{answeredKeys.has(surveyKey) ? 'Enviar outra avaliação' : 'Avaliar esta busca'}</span>
        </button>
      </div>
    );
  }

  if (!visible && !submittedSuccess) return null;

  const activeStar = hoveredRating || rating;

  return (
    <section
      aria-label="Pesquisa de satisfação opcional"
      className="my-3 rounded-2xl border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-xs overflow-hidden transition-colors"
    >
      {submittedSuccess ? (
        <div className="px-4 py-3.5 flex items-center justify-between gap-3 bg-emerald-50/80 dark:bg-emerald-950/30">
          <div className="flex items-center gap-2.5 text-sm text-emerald-900 dark:text-emerald-200">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              <strong>Obrigado pelo seu feedback!</strong> Sua avaliação foi registrada com segurança para a moderação e burocratas.
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSubmittedSuccess(false);
              setVisible(false);
              setExpanded(false);
            }}
            aria-label="Fechar agradecimento"
            className="p-1.5 rounded-lg text-emerald-800/70 dark:text-emerald-300/70 hover:bg-emerald-100 dark:hover:bg-emerald-900/40 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <>
          {/* Header / Invitation bar */}
          <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 bg-slate-50/90 dark:bg-slate-800/50">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#1a5f7a]/10 dark:bg-[#61a5c2]/15 flex items-center justify-center shrink-0">
                <MessageSquareHeart className="w-4 h-4 text-[#1a5f7a] dark:text-[#61a5c2]" />
              </div>
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                  Como foi sua experiência nesta pesquisa?
                  <span className="ml-1.5 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                    (Opcional · identificação opcional)
                  </span>
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                  <Lock className="w-3 h-3 shrink-0" />
                  <span>Visível apenas para a moderação e burocratas.</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {/* Quick 1-5 star preview right on the invitation bar */}
              {!expanded && (
                <div className="hidden sm:flex items-center gap-0.5 mr-1" role="group" aria-label="Avaliação rápida">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setHoveredRating(star)}
                      onMouseLeave={() => setHoveredRating(0)}
                      onClick={() => {
                        setRating(star);
                        setExpanded(true);
                      }}
                      aria-label={`Nota ${star} de 5: ${RATING_LABELS[star]}`}
                      className="p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700/70 cursor-pointer transition-transform hover:scale-110"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          activeStar >= star
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-300 dark:text-slate-600'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => setExpanded((prev) => !prev)}
                className="inline-flex items-center gap-1 px-3 min-h-[34px] rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                <span>{expanded ? 'Recolher' : 'Responder'}</span>
                {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dispensar pesquisa de satisfação"
                title="Agora não"
                className="p-1.5 min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Expandable Optional Form */}
          {expanded && (
            <form onSubmit={(e) => void handleSubmit(e)} className="px-4 py-4 space-y-4 border-t border-slate-200 dark:border-slate-800">
              {/* Rating Stars */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-2">
                  Nota geral da experiência <span className="text-red-500">*</span>
                </label>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1" role="radiogroup" aria-label="Nota geral de 1 a 5 estrelas">
                    {[1, 2, 3, 4, 5].map((star) => {
                      const filled = activeStar >= star;
                      return (
                        <button
                          key={star}
                          type="button"
                          role="radio"
                          aria-checked={rating === star}
                          aria-label={`${star} estrela${star > 1 ? 's' : ''} — ${RATING_LABELS[star]}`}
                          onMouseEnter={() => setHoveredRating(star)}
                          onMouseLeave={() => setHoveredRating(0)}
                          onClick={() => {
                            setRating(star);
                            setSubmitError(null);
                          }}
                          className="p-1.5 rounded-lg border border-transparent hover:border-amber-200 dark:hover:border-amber-800/60 hover:bg-amber-50/70 dark:hover:bg-amber-950/30 cursor-pointer transition-all"
                        >
                          <Star
                            className={`w-6 h-6 transition-colors ${
                              filled
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-slate-300 dark:text-slate-600'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                  {activeStar > 0 && (
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {activeStar}/5 — {RATING_LABELS[activeStar]}
                    </span>
                  )}
                </div>
              </div>

              {/* Optional quick questions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Você encontrou o que procurava? <span className="font-normal text-slate-400">(opcional)</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { value: 'yes', label: 'Sim' },
                        { value: 'partial', label: 'Parcialmente' },
                        { value: 'no', label: 'Não' },
                      ] as const
                    ).map((opt) => {
                      const active = foundResults === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setFoundResults(active ? '' : opt.value)}
                          className={`px-3 min-h-[34px] rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-[#1a5f7a] bg-[#1a5f7a] text-white'
                              : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1.5">
                    Velocidade da busca <span className="font-normal text-slate-400">(opcional)</span>
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { value: 'fast', label: 'Rápida' },
                        { value: 'normal', label: 'Normal' },
                        { value: 'slow', label: 'Lenta' },
                      ] as const
                    ).map((opt) => {
                      const active = speedRating === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSpeedRating(active ? '' : opt.value)}
                          className={`px-3 min-h-[34px] rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-[#1a5f7a] bg-[#1a5f7a] text-white'
                              : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Optional comment */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="satisfaction-comment"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-200"
                  >
                    Comentário ou sugestão <span className="font-normal text-slate-400">(opcional)</span>
                  </label>
                  <span className="text-[11px] text-slate-400 tabular-nums">{comment.length}/800</span>
                </div>
                <textarea
                  id="satisfaction-comment"
                  rows={2}
                  maxLength={800}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Conte o que funcionou bem ou o que podemos melhorar na busca..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1a5f7a] resize-y"
                />
              </div>

              {/* Optional identification toggle */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={identify}
                    onChange={(e) => setIdentify(e.target.checked)}
                    className="mt-0.5 w-4 h-4 accent-[#1a5f7a] rounded cursor-pointer"
                  />
                  <span className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                    <strong className="inline-flex items-center gap-1">
                      {identify ? (
                        <UserCheck className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                      ) : (
                        <UserX className="w-3.5 h-3.5 text-slate-500" />
                      )}
                      Quero me identificar (opcional)
                    </strong>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {identify
                        ? 'Seu nome e/ou e-mail informados abaixo ficarão visíveis apenas para a moderação e burocratas.'
                        : 'Desmarcado por padrão: sua resposta será gravada de forma totalmente anônima (sem nome, e-mail ou conta).'}
                    </span>
                  </span>
                </label>

                {identify && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <input
                      type="text"
                      maxLength={100}
                      value={respondentName}
                      onChange={(e) => setRespondentName(e.target.value)}
                      placeholder="Seu nome (opcional)"
                      className="px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
                    />
                    <input
                      type="email"
                      maxLength={120}
                      value={respondentEmail}
                      onChange={(e) => setRespondentEmail(e.target.value)}
                      placeholder="Seu e-mail para retorno (opcional)"
                      className="px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
                    />
                  </div>
                )}
              </div>

              {submitError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-400" role="alert">
                  {submitError}
                </p>
              )}

              {/* Context + actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-full sm:max-w-[60%]">
                  Contexto da busca: <span className="font-mono text-slate-700 dark:text-slate-300">&ldquo;{cleanQuery.slice(0, 60)}&rdquo;</span> · Fonte: <span className="font-mono">{searchSource}</span> · {resultsCount} resultado(s)
                </p>
                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={handleDismiss}
                    className="px-3.5 min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    Agora não
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{submitting ? 'Enviando...' : 'Enviar avaliação'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}
        </>
      )}
    </section>
  );
}
