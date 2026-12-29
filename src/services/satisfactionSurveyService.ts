import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import type {
  FoundResultsOption,
  SatisfactionSurveyEntry,
  SatisfactionSurveyFilters,
  SatisfactionSurveySubmitInput,
  SatisfactionSurveySummary,
  SatisfactionSurveysResponse,
  SearchSpeedOption,
} from '../types/satisfaction';
import { safeToDate } from '../utils/formatters';
import { apiUrl, hasBackendProxy, isMissingBackendResponse } from './backendAvailability';

const FIRESTORE_COLLECTION = 'satisfaction_surveys';

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeEmail(value: unknown): string {
  const email = sanitizeText(value, 120);
  if (!email) return '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

function normalizeFoundOption(value: unknown): FoundResultsOption | undefined {
  if (value === 'yes' || value === 'partial' || value === 'no') return value;
  return undefined;
}

function normalizeSpeedOption(value: unknown): SearchSpeedOption | undefined {
  if (value === 'fast' || value === 'normal' || value === 'slow') return value;
  return undefined;
}

function normalizeRating(value: unknown): 1 | 2 | 3 | 4 | 5 {
  const num = Math.round(Number(value));
  if (num <= 1) return 1;
  if (num === 2) return 2;
  if (num === 3) return 3;
  if (num === 4) return 4;
  return 5;
}

export function computeSatisfactionSummary(
  entries: SatisfactionSurveyEntry[],
): SatisfactionSurveySummary {
  const ratingDistribution: Record<'1' | '2' | '3' | '4' | '5', number> = {
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5': 0,
  };
  let ratingSum = 0;
  let satisfiedCount = 0;
  let identifiedCount = 0;
  let anonymousCount = 0;
  let last24hCount = 0;
  let foundYesCount = 0;
  let foundPartialCount = 0;
  let foundNoCount = 0;
  const sourceStats = new Map<string, { count: number; sum: number }>();
  const dayAgoMs = Date.now() - 86_400_000;

  for (const entry of entries) {
    const r = normalizeRating(entry.rating);
    ratingDistribution[String(r) as '1' | '2' | '3' | '4' | '5'] += 1;
    ratingSum += r;
    if (r >= 4) satisfiedCount += 1;

    if (entry.identified) identifiedCount += 1;
    else anonymousCount += 1;

    const ts = Date.parse(entry.timestamp);
    if (Number.isFinite(ts) && ts >= dayAgoMs) last24hCount += 1;

    if (entry.foundResults === 'yes') foundYesCount += 1;
    else if (entry.foundResults === 'partial') foundPartialCount += 1;
    else if (entry.foundResults === 'no') foundNoCount += 1;

    const src = (entry.searchSource || 'geral').trim() || 'geral';
    const prev = sourceStats.get(src);
    if (prev) {
      prev.count += 1;
      prev.sum += r;
    } else {
      sourceStats.set(src, { count: 1, sum: r });
    }
  }

  const total = entries.length;
  const averageRating = total > 0 ? Math.round((ratingSum / total) * 100) / 100 : 0;
  const satisfactionRate = total > 0 ? Math.round((satisfiedCount / total) * 100) : 0;
  const topSources = [...sourceStats.entries()]
    .map(([source, stat]) => ({
      source,
      count: stat.count,
      avgRating: Math.round((stat.sum / stat.count) * 100) / 100,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    total,
    averageRating,
    satisfactionRate,
    identifiedCount,
    anonymousCount,
    last24hCount,
    foundYesCount,
    foundPartialCount,
    foundNoCount,
    ratingDistribution,
    topSources,
  };
}

function buildSanitizedPayload(input: SatisfactionSurveySubmitInput) {
  const rating = normalizeRating(input.rating);
  const foundResults = normalizeFoundOption(input.foundResults);
  const speedRating = normalizeSpeedOption(input.speedRating);
  const comment = sanitizeText(input.comment, 800);
  const searchQuery = sanitizeText(input.searchQuery, 200);
  const searchSource = sanitizeText(input.searchSource, 64) || 'unified';
  const resultsCount =
    typeof input.resultsCount === 'number' && Number.isFinite(input.resultsCount)
      ? Math.max(0, Math.round(input.resultsCount))
      : undefined;

  const identify = input.identify === true;
  const respondentName = identify ? sanitizeText(input.respondentName, 100) : '';
  const respondentEmail = identify ? sanitizeEmail(input.respondentEmail) : '';

  return {
    rating,
    ...(foundResults ? { foundResults } : {}),
    ...(speedRating ? { speedRating } : {}),
    comment,
    searchQuery,
    searchSource,
    ...(resultsCount !== undefined ? { resultsCount } : {}),
    identify,
    ...(identify && respondentName ? { respondentName } : {}),
    ...(identify && respondentEmail ? { respondentEmail } : {}),
  };
}

async function getBearerHeaders(includeContentType = false): Promise<Record<string, string>> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Faça login com uma conta de moderação ou burocrata para acessar as pesquisas.');
  }
  const token = await currentUser.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
    ...(includeContentType ? { 'Content-Type': 'application/json' } : {}),
  };
}

async function submitViaFirestore(
  payload: ReturnType<typeof buildSanitizedPayload>,
): Promise<boolean> {
  try {
    const docData: Record<string, unknown> = {
      rating: payload.rating,
      comment: payload.comment,
      searchQuery: payload.searchQuery,
      searchSource: payload.searchSource,
      identified: payload.identify,
      createdAt: serverTimestamp(),
      timestamp: new Date().toISOString(),
    };
    if (payload.foundResults) docData.foundResults = payload.foundResults;
    if (payload.speedRating) docData.speedRating = payload.speedRating;
    if (payload.resultsCount !== undefined) docData.resultsCount = payload.resultsCount;

    if (payload.identify) {
      if (payload.respondentName) docData.respondentName = payload.respondentName;
      if (payload.respondentEmail) docData.respondentEmail = payload.respondentEmail;
      if (auth.currentUser?.uid) docData.respondentUid = auth.currentUser.uid;
    }

    await addDoc(collection(db, FIRESTORE_COLLECTION), docData);
    return true;
  } catch {
    return false;
  }
}

export async function submitSatisfactionSurvey(
  input: SatisfactionSurveySubmitInput,
): Promise<{ ok: boolean; storageSource: 'server' | 'firestore'; error?: string }> {
  const payload = buildSanitizedPayload(input);
  const backendAvailable = await hasBackendProxy();

  if (backendAvailable) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      // Only attach auth token if the user explicitly chose to identify themselves
      if (payload.identify && auth.currentUser) {
        try {
          headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
        } catch {
          // Proceed without token if token fetch fails
        }
      }
      const res = await fetch(apiUrl('/api/satisfaction-survey'), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (!isMissingBackendResponse(res)) {
        const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!res.ok) {
          return {
            ok: false,
            storageSource: 'server',
            error: body.error || `Não foi possível enviar sua avaliação (HTTP ${res.status}).`,
          };
        }
        // Best-effort mirror to Firestore when available so cloud moderation also sees it
        void submitViaFirestore(payload);
        return { ok: true, storageSource: 'server' };
      }
    } catch {
      // Fall through to Firestore
    }
  }

  const savedInFirestore = await submitViaFirestore(payload);
  if (savedInFirestore) {
    return { ok: true, storageSource: 'firestore' };
  }

  return {
    ok: false,
    storageSource: backendAvailable ? 'server' : 'firestore',
    error: 'Não foi possível registrar sua resposta neste momento. Tente novamente em instantes.',
  };
}

function mapFirestoreDoc(id: string, data: Record<string, unknown>): SatisfactionSurveyEntry {
  const dt = safeToDate(data.createdAt ?? data.timestamp);
  const identified = data.identified === true;
  return {
    id,
    timestamp: dt ? dt.toISOString() : typeof data.timestamp === 'string' ? data.timestamp : new Date().toISOString(),
    rating: normalizeRating(data.rating),
    foundResults: normalizeFoundOption(data.foundResults),
    speedRating: normalizeSpeedOption(data.speedRating),
    comment: sanitizeText(data.comment, 800),
    searchQuery: sanitizeText(data.searchQuery, 200),
    searchSource: sanitizeText(data.searchSource, 64) || 'unified',
    resultsCount:
      typeof data.resultsCount === 'number' && Number.isFinite(data.resultsCount)
        ? Math.max(0, Math.round(data.resultsCount))
        : undefined,
    identified,
    ...(identified && typeof data.respondentName === 'string' && data.respondentName.trim()
      ? { respondentName: sanitizeText(data.respondentName, 100) }
      : {}),
    ...(identified && typeof data.respondentEmail === 'string' && data.respondentEmail.trim()
      ? { respondentEmail: sanitizeEmail(data.respondentEmail) }
      : {}),
    ...(identified && typeof data.respondentUid === 'string' && data.respondentUid.trim()
      ? { respondentUid: sanitizeText(data.respondentUid, 128) }
      : {}),
    storageSource: 'firestore',
  };
}

function applyLocalFilters(
  list: SatisfactionSurveyEntry[],
  filters: SatisfactionSurveyFilters,
): SatisfactionSurveyEntry[] {
  const qLower = (filters.q || '').trim().toLowerCase();
  const srcLower = (filters.source || '').trim().toLowerCase();
  const ratingNum = filters.rating ? Number(filters.rating) : NaN;

  return list.filter((entry) => {
    if (!Number.isNaN(ratingNum) && entry.rating !== ratingNum) return false;
    if (filters.foundResults && entry.foundResults !== filters.foundResults) return false;
    if (filters.identification === 'identified' && !entry.identified) return false;
    if (filters.identification === 'anonymous' && entry.identified) return false;
    if (srcLower && entry.searchSource.toLowerCase() !== srcLower) return false;
    if (qLower) {
      const hay = [
        entry.comment,
        entry.searchQuery,
        entry.searchSource,
        entry.identified ? entry.respondentName || '' : '',
        entry.identified ? entry.respondentEmail || '' : '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });
}

export async function fetchModerationSatisfactionSurveys(
  filters: SatisfactionSurveyFilters = {},
): Promise<SatisfactionSurveysResponse> {
  const maxLimit = Math.max(1, Math.min(1000, filters.limit || 250));
  const backendAvailable = await hasBackendProxy();

  if (backendAvailable) {
    try {
      const headers = await getBearerHeaders();
      const url = new URL(apiUrl('/api/admin/satisfaction-surveys'), window.location.origin);
      if (filters.rating) url.searchParams.set('rating', filters.rating);
      if (filters.foundResults) url.searchParams.set('foundResults', filters.foundResults);
      if (filters.identification) url.searchParams.set('identification', filters.identification);
      if (filters.source?.trim()) url.searchParams.set('source', filters.source.trim());
      if (filters.q?.trim()) url.searchParams.set('q', filters.q.trim());
      url.searchParams.set('limit', String(maxLimit));

      const res = await fetch(url.toString(), {
        method: 'GET',
        headers,
        cache: 'no-store',
      });
      if (!isMissingBackendResponse(res)) {
        const body = (await res.json().catch(() => ({}))) as Partial<SatisfactionSurveysResponse> & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(body.error || `Falha ao carregar pesquisas de satisfação (HTTP ${res.status}).`);
        }
        const surveys = Array.isArray(body.surveys) ? body.surveys : [];
        return {
          surveys,
          totalCount: typeof body.totalCount === 'number' ? body.totalCount : surveys.length,
          totalStored: typeof body.totalStored === 'number' ? body.totalStored : surveys.length,
          summary: body.summary || computeSatisfactionSummary(surveys),
          storageSource: 'server',
        };
      }
    } catch (err) {
      // Only fall back to Firestore if backend proxy is unreachable/missing; rethrow auth errors
      const msg = err instanceof Error ? err.message : '';
      if (/401|403|restrito|autorizad|login/i.test(msg)) {
        throw err;
      }
    }
  }

  // Static host / Firestore fallback
  if (!auth.currentUser) {
    throw new Error('Faça login com uma conta de moderação ou burocrata para acessar as pesquisas.');
  }
  try {
    const q = query(
      collection(db, FIRESTORE_COLLECTION),
      orderBy('createdAt', 'desc'),
      limit(Math.min(500, maxLimit)),
    );
    const snap = await getDocs(q);
    const all = snap.docs.map((d) =>
      mapFirestoreDoc(d.id, d.data() as Record<string, unknown>),
    );
    const filtered = applyLocalFilters(all, filters);
    return {
      surveys: filtered.slice(0, maxLimit),
      totalCount: filtered.length,
      totalStored: all.length,
      summary: computeSatisfactionSummary(all),
      storageSource: 'firestore',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const isPerm = /permission|insufficient/i.test(msg);
    if (isPerm) {
      return {
        surveys: [],
        totalCount: 0,
        totalStored: 0,
        summary: computeSatisfactionSummary([]),
        storageSource: 'firestore',
        permissionNotice:
          'Permissão do Firestore pendente para a coleção "satisfaction_surveys". Configure as regras de segurança no Firebase Console para permitir criação pública e leitura/exclusão apenas por moderadores, burocratas e administradores.',
      };
    }
    throw new Error('Erro ao carregar pesquisas de satisfação no Firestore.');
  }
}

export async function deleteSatisfactionSurvey(
  id: string,
  storageSource: 'server' | 'firestore' = 'server',
): Promise<void> {
  if (!id.trim()) return;
  if (storageSource === 'server' && (await hasBackendProxy())) {
    const headers = await getBearerHeaders();
    const res = await fetch(apiUrl(`/api/admin/satisfaction-surveys/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || `Falha ao excluir avaliação (HTTP ${res.status}).`);
    }
    return;
  }

  await deleteDoc(doc(db, FIRESTORE_COLLECTION, id));
}

export async function clearAllSatisfactionSurveys(): Promise<number> {
  if (await hasBackendProxy()) {
    const headers = await getBearerHeaders();
    const res = await fetch(apiUrl('/api/admin/satisfaction-surveys'), {
      method: 'DELETE',
      headers,
    });
    const body = (await res.json().catch(() => ({}))) as { removedCount?: number; error?: string };
    if (!res.ok) {
      throw new Error(body.error || `Falha ao limpar pesquisas (HTTP ${res.status}).`);
    }
    return typeof body.removedCount === 'number' ? body.removedCount : 0;
  }

  const snap = await getDocs(query(collection(db, FIRESTORE_COLLECTION), limit(500)));
  let removed = 0;
  for (const d of snap.docs) {
    await deleteDoc(d.ref);
    removed += 1;
  }
  return removed;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildSatisfactionCsv(entries: SatisfactionSurveyEntry[]): string {
  const headers = [
    'ID',
    'Data/Hora',
    'Nota (1-5)',
    'Encontrou Resultados',
    'Velocidade',
    'Identificado',
    'Nome',
    'E-mail',
    'Termo Buscado',
    'Fonte',
    'Qtd Resultados',
    'Comentário',
  ];
  const foundMap: Record<FoundResultsOption, string> = {
    yes: 'Sim',
    partial: 'Parcialmente',
    no: 'Não',
  };
  const speedMap: Record<SearchSpeedOption, string> = {
    fast: 'Rápida',
    normal: 'Normal',
    slow: 'Lenta',
  };
  const rows = entries.map((e) => [
    e.id,
    e.timestamp,
    e.rating,
    e.foundResults ? foundMap[e.foundResults] : '',
    e.speedRating ? speedMap[e.speedRating] : '',
    e.identified ? 'Sim' : 'Não',
    e.identified ? e.respondentName || '' : 'Anônimo',
    e.identified ? e.respondentEmail || '' : '',
    e.searchQuery,
    e.searchSource,
    e.resultsCount ?? '',
    e.comment,
  ]);
  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
}
