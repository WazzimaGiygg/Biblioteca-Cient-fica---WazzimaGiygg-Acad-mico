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
  updateDoc,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import type {
  ErrorReportCategory,
  ErrorReportStatus,
  UserErrorReportEntry,
  UserErrorReportFilters,
  UserErrorReportSubmitInput,
  UserErrorReportSummary,
  UserErrorReportsResponse,
} from '../types/errorReport';
import {
  ERROR_REPORT_CATEGORY_LABELS,
  ERROR_REPORT_STATUS_LABELS,
} from '../types/errorReport';
import { safeToDate } from '../utils/formatters';
import { apiUrl, hasBackendProxy, isMissingBackendResponse } from './backendAvailability';

const FIRESTORE_COLLECTION = 'error_reports';

const VALID_CATEGORIES = new Set<ErrorReportCategory>([
  'search',
  'reader',
  'editor',
  'import',
  'interface',
  'crash',
  'other',
]);

const VALID_STATUSES = new Set<ErrorReportStatus>([
  'open',
  'investigating',
  'resolved',
  'dismissed',
]);

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeMultiline(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

function sanitizeEmail(value: unknown): string {
  const email = sanitizeText(value, 120);
  if (!email) return '';
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

function sanitizePageUrl(value: unknown): string {
  const raw = sanitizeText(value, 300);
  if (!raw) return '';
  if (raw.startsWith('/')) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return `${parsed.origin}${parsed.pathname}${parsed.search}`.slice(0, 300);
    }
  } catch {
    // Reject invalid URLs
  }
  return '';
}

function normalizeCategory(value: unknown): ErrorReportCategory {
  if (typeof value === 'string' && VALID_CATEGORIES.has(value as ErrorReportCategory)) {
    return value as ErrorReportCategory;
  }
  return 'other';
}

function normalizeStatus(value: unknown): ErrorReportStatus {
  if (typeof value === 'string' && VALID_STATUSES.has(value as ErrorReportStatus)) {
    return value as ErrorReportStatus;
  }
  return 'open';
}

export function computeErrorReportSummary(
  entries: UserErrorReportEntry[],
): UserErrorReportSummary {
  const byCategory: Record<ErrorReportCategory, number> = {
    search: 0,
    reader: 0,
    editor: 0,
    import: 0,
    interface: 0,
    crash: 0,
    other: 0,
  };
  let openCount = 0;
  let investigatingCount = 0;
  let resolvedCount = 0;
  let dismissedCount = 0;
  let last24hCount = 0;
  const dayAgoMs = Date.now() - 86_400_000;

  for (const entry of entries) {
    const cat = normalizeCategory(entry.category);
    byCategory[cat] += 1;

    const st = normalizeStatus(entry.status);
    if (st === 'open') openCount += 1;
    else if (st === 'investigating') investigatingCount += 1;
    else if (st === 'resolved') resolvedCount += 1;
    else dismissedCount += 1;

    const ts = Date.parse(entry.timestamp);
    if (Number.isFinite(ts) && ts >= dayAgoMs) last24hCount += 1;
  }

  return {
    total: entries.length,
    openCount,
    investigatingCount,
    resolvedCount,
    dismissedCount,
    last24hCount,
    byCategory,
  };
}

function buildSanitizedPayload(input: UserErrorReportSubmitInput) {
  const category = normalizeCategory(input.category);
  const description = sanitizeMultiline(input.description, 1500);
  const errorMessage = sanitizeMultiline(input.errorMessage, 600);
  const errorContext = sanitizeText(input.errorContext, 160);
  const pageUrl = sanitizePageUrl(
    input.pageUrl || (typeof window !== 'undefined' ? window.location.href : ''),
  );
  const searchQuery = sanitizeText(input.searchQuery, 200);
  const searchSource = sanitizeText(input.searchSource, 80);

  const identify = input.identify === true;
  const reporterName = identify ? sanitizeText(input.reporterName, 100) : '';
  const reporterEmail = identify ? sanitizeEmail(input.reporterEmail) : '';

  return {
    category,
    description,
    ...(errorMessage ? { errorMessage } : {}),
    ...(errorContext ? { errorContext } : {}),
    ...(pageUrl ? { pageUrl } : {}),
    ...(searchQuery ? { searchQuery } : {}),
    ...(searchSource ? { searchSource } : {}),
    identify,
    ...(identify && reporterName ? { reporterName } : {}),
    ...(identify && reporterEmail ? { reporterEmail } : {}),
  };
}

async function getBearerHeaders(includeContentType = false): Promise<Record<string, string>> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error(
      'Faça login com uma conta de administrador ou burocrata para gerenciar reportes de erro.',
    );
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
      category: payload.category,
      status: 'open',
      description: payload.description,
      identified: payload.identify,
      createdAt: serverTimestamp(),
      timestamp: new Date().toISOString(),
    };
    if (payload.errorMessage) docData.errorMessage = payload.errorMessage;
    if (payload.errorContext) docData.errorContext = payload.errorContext;
    if (payload.pageUrl) docData.pageUrl = payload.pageUrl;
    if (payload.searchQuery) docData.searchQuery = payload.searchQuery;
    if (payload.searchSource) docData.searchSource = payload.searchSource;

    if (payload.identify) {
      if (payload.reporterName) docData.reporterName = payload.reporterName;
      if (payload.reporterEmail) docData.reporterEmail = payload.reporterEmail;
      if (auth.currentUser?.uid) docData.reporterUid = auth.currentUser.uid;
    }

    await addDoc(collection(db, FIRESTORE_COLLECTION), docData);
    return true;
  } catch {
    return false;
  }
}

export async function submitUserErrorReport(
  input: UserErrorReportSubmitInput,
): Promise<{ ok: boolean; id?: string; storageSource: 'server' | 'firestore'; error?: string }> {
  const payload = buildSanitizedPayload(input);
  if (!payload.description && !payload.errorMessage) {
    return {
      ok: false,
      storageSource: 'server',
      error: 'Descreva brevemente o erro encontrado antes de enviar.',
    };
  }

  const backendAvailable = await hasBackendProxy();
  if (backendAvailable) {
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      };
      if (payload.identify && auth.currentUser) {
        try {
          headers.Authorization = `Bearer ${await auth.currentUser.getIdToken()}`;
        } catch {
          // Proceed without token if token fetch fails
        }
      }
      const res = await fetch(apiUrl('/api/error-reports'), {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });
      if (!isMissingBackendResponse(res)) {
        const body = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          id?: string;
          error?: string;
        };
        if (!res.ok) {
          return {
            ok: false,
            storageSource: 'server',
            error: body.error || `Não foi possível enviar o reporte (HTTP ${res.status}).`,
          };
        }
        // Best-effort mirror to Firestore so cloud admins/bureaucrats also receive it
        void submitViaFirestore(payload);
        return { ok: true, id: body.id, storageSource: 'server' };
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
    error: 'Não foi possível enviar seu reporte neste momento. Tente novamente em instantes.',
  };
}

function mapFirestoreDoc(id: string, data: Record<string, unknown>): UserErrorReportEntry {
  const dt = safeToDate(data.createdAt ?? data.timestamp);
  const identified = data.identified === true;
  return {
    id,
    timestamp: dt
      ? dt.toISOString()
      : typeof data.timestamp === 'string'
        ? data.timestamp
        : new Date().toISOString(),
    category: normalizeCategory(data.category),
    status: normalizeStatus(data.status),
    description: sanitizeMultiline(data.description, 1500),
    ...(typeof data.errorMessage === 'string' && data.errorMessage.trim()
      ? { errorMessage: sanitizeMultiline(data.errorMessage, 600) }
      : {}),
    ...(typeof data.errorContext === 'string' && data.errorContext.trim()
      ? { errorContext: sanitizeText(data.errorContext, 160) }
      : {}),
    ...(typeof data.pageUrl === 'string' && data.pageUrl.trim()
      ? { pageUrl: sanitizePageUrl(data.pageUrl) }
      : {}),
    ...(typeof data.searchQuery === 'string' && data.searchQuery.trim()
      ? { searchQuery: sanitizeText(data.searchQuery, 200) }
      : {}),
    ...(typeof data.searchSource === 'string' && data.searchSource.trim()
      ? { searchSource: sanitizeText(data.searchSource, 80) }
      : {}),
    identified,
    ...(identified && typeof data.reporterName === 'string' && data.reporterName.trim()
      ? { reporterName: sanitizeText(data.reporterName, 100) }
      : {}),
    ...(identified && typeof data.reporterEmail === 'string' && data.reporterEmail.trim()
      ? { reporterEmail: sanitizeEmail(data.reporterEmail) }
      : {}),
    ...(identified && typeof data.reporterUid === 'string' && data.reporterUid.trim()
      ? { reporterUid: sanitizeText(data.reporterUid, 128) }
      : {}),
    ...(typeof data.resolutionNote === 'string' && data.resolutionNote.trim()
      ? { resolutionNote: sanitizeMultiline(data.resolutionNote, 400) }
      : {}),
    ...(typeof data.resolvedBy === 'string' && data.resolvedBy.trim()
      ? { resolvedBy: sanitizeText(data.resolvedBy, 120) }
      : {}),
    ...(typeof data.resolvedAt === 'string' && data.resolvedAt.trim()
      ? { resolvedAt: sanitizeText(data.resolvedAt, 40) }
      : {}),
    storageSource: 'firestore',
  };
}

function applyLocalFilters(
  list: UserErrorReportEntry[],
  filters: UserErrorReportFilters,
): UserErrorReportEntry[] {
  const qLower = (filters.q || '').trim().toLowerCase();
  return list.filter((entry) => {
    if (filters.status && entry.status !== filters.status) return false;
    if (filters.category && entry.category !== filters.category) return false;
    if (qLower) {
      const hay = [
        entry.id,
        entry.description,
        entry.errorMessage || '',
        entry.errorContext || '',
        entry.searchQuery || '',
        entry.searchSource || '',
        entry.pageUrl || '',
        entry.identified ? entry.reporterName || '' : '',
        entry.identified ? entry.reporterEmail || '' : '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(qLower)) return false;
    }
    return true;
  });
}

function normalizeFingerprintPart(val?: string): string {
  return (val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function areMirrorDuplicates(a: UserErrorReportEntry, b: UserErrorReportEntry): boolean {
  if (a.id === b.id) return true;
  if (a.storageSource === b.storageSource) return false;
  const descA = normalizeFingerprintPart(a.description);
  const descB = normalizeFingerprintPart(b.description);
  if (!descA || descA !== descB) return false;
  if (normalizeFingerprintPart(a.errorMessage) !== normalizeFingerprintPart(b.errorMessage)) {
    return false;
  }
  if (normalizeFingerprintPart(a.searchQuery) !== normalizeFingerprintPart(b.searchQuery)) {
    return false;
  }
  if (normalizeFingerprintPart(a.searchSource) !== normalizeFingerprintPart(b.searchSource)) {
    return false;
  }
  if (normalizeFingerprintPart(a.pageUrl) !== normalizeFingerprintPart(b.pageUrl)) {
    return false;
  }
  const tsA = Date.parse(a.timestamp);
  const tsB = Date.parse(b.timestamp);
  if (Number.isFinite(tsA) && Number.isFinite(tsB)) {
    return Math.abs(tsA - tsB) <= 120_000;
  }
  return true;
}

function mergeErrorReportLists(
  serverReports: UserErrorReportEntry[],
  firestoreReports: UserErrorReportEntry[],
): UserErrorReportEntry[] {
  const merged: UserErrorReportEntry[] = [...serverReports];
  for (const fsEntry of firestoreReports) {
    const isDup = merged.some((existing) => areMirrorDuplicates(existing, fsEntry));
    if (!isDup) {
      merged.push(fsEntry);
    }
  }
  merged.sort((a, b) => {
    const ta = Date.parse(a.timestamp);
    const tb = Date.parse(b.timestamp);
    return (Number.isFinite(tb) ? tb : 0) - (Number.isFinite(ta) ? ta : 0);
  });
  return merged;
}

export async function fetchAdminErrorReports(
  filters: UserErrorReportFilters = {},
): Promise<UserErrorReportsResponse> {
  const maxLimit = Math.max(1, Math.min(5000, filters.limit || 2000));
  const backendAvailable = await hasBackendProxy();

  let serverReports: UserErrorReportEntry[] | null = null;
  let serverError: Error | null = null;

  if (backendAvailable) {
    try {
      const headers = await getBearerHeaders();
      const url = new URL(apiUrl('/api/admin/error-reports'), window.location.origin);
      // Fetch full set from server so merging + summary counts cover ALL stored reports
      url.searchParams.set('limit', '5000');

      const res = await fetch(url.toString(), {
        method: 'GET',
        headers,
        cache: 'no-store',
      });
      if (!isMissingBackendResponse(res)) {
        const body = (await res.json().catch(() => ({}))) as Partial<UserErrorReportsResponse> & {
          error?: string;
        };
        if (!res.ok) {
          throw new Error(body.error || `Falha ao carregar reportes de erro (HTTP ${res.status}).`);
        }
        serverReports = (Array.isArray(body.reports) ? body.reports : []).map((r) => ({
          ...r,
          storageSource: 'server' as const,
        }));
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (/401|403|restrito|autorizad|login/i.test(msg)) {
        throw err;
      }
      serverError = err instanceof Error ? err : new Error('Erro ao carregar reportes do servidor.');
    }
  }

  let firestoreReports: UserErrorReportEntry[] | null = null;
  let permissionNotice: string | undefined;

  if (auth.currentUser) {
    try {
      const q = query(
        collection(db, FIRESTORE_COLLECTION),
        orderBy('createdAt', 'desc'),
        limit(2000),
      );
      const snap = await getDocs(q);
      firestoreReports = snap.docs.map((d) =>
        mapFirestoreDoc(d.id, d.data() as Record<string, unknown>),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (/permission|insufficient/i.test(msg)) {
        permissionNotice =
          'Permissão do Firestore pendente para a coleção "error_reports". Configure as regras de segurança no Firebase Console para permitir criação pública e leitura/gestão apenas por administradores e burocratas.';
      }
    }
  } else if (serverReports === null) {
    throw new Error(
      'Faça login com uma conta de administrador ou burocrata para acessar os reportes de erro.',
    );
  }

  if (serverReports === null && firestoreReports === null) {
    if (permissionNotice) {
      return {
        reports: [],
        totalCount: 0,
        totalStored: 0,
        summary: computeErrorReportSummary([]),
        storageSource: 'firestore',
        permissionNotice,
      };
    }
    throw serverError || new Error('Erro ao carregar reportes de erro no Firestore.');
  }

  const all = mergeErrorReportLists(serverReports || [], firestoreReports || []);
  const filtered = applyLocalFilters(all, filters);
  const storageSource: 'server' | 'firestore' | 'merged' =
    serverReports && firestoreReports && firestoreReports.length > 0 && serverReports.length > 0
      ? 'merged'
      : serverReports !== null
        ? 'server'
        : 'firestore';

  return {
    reports: filtered.slice(0, maxLimit),
    totalCount: filtered.length,
    totalStored: all.length,
    summary: computeErrorReportSummary(all),
    storageSource,
    ...(permissionNotice && serverReports === null ? { permissionNotice } : {}),
  };
}

export async function updateErrorReportStatus(
  id: string,
  status: ErrorReportStatus,
  storageSource: 'server' | 'firestore' | 'merged' = 'server',
  resolutionNote?: string,
): Promise<void> {
  if (!id.trim()) return;
  const cleanNote = resolutionNote ? sanitizeMultiline(resolutionNote, 400) : undefined;

  if (storageSource === 'server' && (await hasBackendProxy())) {
    const headers = await getBearerHeaders(true);
    const res = await fetch(apiUrl(`/api/admin/error-reports/${encodeURIComponent(id)}`), {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ status, ...(cleanNote !== undefined ? { resolutionNote: cleanNote } : {}) }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || `Falha ao atualizar status do reporte (HTTP ${res.status}).`);
    }
    return;
  }

  const updateData: Record<string, unknown> = { status };
  if (cleanNote !== undefined) updateData.resolutionNote = cleanNote;
  if (status === 'resolved' || status === 'dismissed') {
    updateData.resolvedAt = new Date().toISOString();
    if (auth.currentUser?.email) updateData.resolvedBy = auth.currentUser.email;
  }
  await updateDoc(doc(db, FIRESTORE_COLLECTION, id), updateData);
}

export async function deleteUserErrorReport(
  id: string,
  storageSource: 'server' | 'firestore' | 'merged' = 'server',
): Promise<void> {
  if (!id.trim()) return;
  if (storageSource === 'server' && (await hasBackendProxy())) {
    const headers = await getBearerHeaders();
    const res = await fetch(apiUrl(`/api/admin/error-reports/${encodeURIComponent(id)}`), {
      method: 'DELETE',
      headers,
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(body.error || `Falha ao excluir reporte (HTTP ${res.status}).`);
    }
    return;
  }

  await deleteDoc(doc(db, FIRESTORE_COLLECTION, id));
}

export async function clearAllUserErrorReports(): Promise<number> {
  let removed = 0;
  let serverCleared = false;

  if (await hasBackendProxy()) {
    const headers = await getBearerHeaders();
    const res = await fetch(apiUrl('/api/admin/error-reports'), {
      method: 'DELETE',
      headers,
    });
    const body = (await res.json().catch(() => ({}))) as { removedCount?: number; error?: string };
    if (!res.ok) {
      throw new Error(body.error || `Falha ao limpar reportes (HTTP ${res.status}).`);
    }
    removed += typeof body.removedCount === 'number' ? body.removedCount : 0;
    serverCleared = true;
  }

  if (auth.currentUser) {
    try {
      const snap = await getDocs(query(collection(db, FIRESTORE_COLLECTION), limit(2000)));
      for (const d of snap.docs) {
        await deleteDoc(d.ref);
        removed += 1;
      }
    } catch (err) {
      if (!serverCleared) throw err;
    }
  }
  return removed;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildErrorReportsCsv(entries: UserErrorReportEntry[]): string {
  const headers = [
    'ID',
    'Data/Hora',
    'Status',
    'Categoria',
    'Descrição',
    'Mensagem de Erro',
    'Contexto',
    'Página',
    'Termo Buscado',
    'Fonte',
    'Identificado',
    'Nome',
    'E-mail',
    'Resolvido por',
    'Data Resolução',
  ];
  const rows = entries.map((e) => [
    e.id,
    e.timestamp,
    ERROR_REPORT_STATUS_LABELS[e.status] || e.status,
    ERROR_REPORT_CATEGORY_LABELS[e.category] || e.category,
    e.description,
    e.errorMessage || '',
    e.errorContext || '',
    e.pageUrl || '',
    e.searchQuery || '',
    e.searchSource || '',
    e.identified ? 'Sim' : 'Não',
    e.identified ? e.reporterName || '' : 'Anônimo',
    e.identified ? e.reporterEmail || '' : '',
    e.resolvedBy || '',
    e.resolvedAt || '',
  ]);
  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
}
