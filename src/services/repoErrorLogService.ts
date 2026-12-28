import { auth } from '../firebase/config';
import { apiUrl, hasBackendProxy, isMissingBackendResponse, markBackendUnavailable } from './backendAvailability';

export interface RepoErrorLogEntry {
  id: string;
  timestamp: string;
  repoId: string;
  repoLabel?: string;
  source: 'server' | 'client';
  queryText: string;
  statusCode?: number;
  errorMessage: string;
  durationMs?: number;
  page?: number;
  scope?: string;
  method?: string;
}

export interface RepoErrorSummary {
  total: number;
  serverCount: number;
  clientCount: number;
  last24hCount: number;
  uniqueRepos: number;
  topRepos: Array<{
    repoId: string;
    repoLabel?: string;
    count: number;
    lastAt: string;
  }>;
}

export interface RepoErrorLogsResponse {
  logs: RepoErrorLogEntry[];
  totalCount: number;
  totalStored: number;
  summary: RepoErrorSummary;
}

export interface RepoErrorQueryFilters {
  repoId?: string;
  source?: '' | 'server' | 'client';
  statusCode?: string;
  q?: string;
  limit?: number;
}

// Track recent client reports to avoid duplicate spam within short bursts
const recentClientReports = new Map<string, number>();

function isStatusFromServerProxy(errorMessage: string): boolean {
  // Server proxy routes (/api/repos/*) already record HTTP >= 400 automatically.
  // We only forward client-side errors that were NOT already captured by /api/repos/*,
  // unless they look like a browser network/CORS/JSON failure.
  return /\(HTTP\s*(?:4\d\d|5\d\d)\)|\b(?:4\d\d|5\d\d)\b/.test(errorMessage) &&
    /\/api\/repos\//.test(errorMessage);
}

export async function reportClientRepoError(input: {
  repoId: string;
  repoLabel?: string;
  queryText?: string;
  error: unknown;
  statusCode?: number;
  durationMs?: number;
  page?: number;
  scope?: string;
  method?: string;
  skipIfServerLogged?: boolean;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!(await hasBackendProxy())) return;
  const repoId = (input.repoId || '').trim().replace(/[^a-zA-Z0-9_.-]/g, '').slice(0, 80);
  if (!repoId) return;

  const errorMessage = (
    input.error instanceof Error ? input.error.message : String(input.error || 'Erro desconhecido')
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 500);
  if (!errorMessage) return;

  if (input.skipIfServerLogged && isStatusFromServerProxy(errorMessage)) {
    return;
  }

  // Deduplicate identical repo+message reports within 5 seconds
  const dedupKey = `${repoId}|${errorMessage.slice(0, 120)}`;
  const now = Date.now();
  const prevAt = recentClientReports.get(dedupKey);
  if (prevAt && now - prevAt < 5000) return;
  recentClientReports.set(dedupKey, now);
  if (recentClientReports.size > 100) {
    for (const [k, ts] of recentClientReports.entries()) {
      if (now - ts > 15_000) recentClientReports.delete(k);
    }
  }

  let statusCode = input.statusCode;
  if (statusCode === undefined) {
    const match = /(?:HTTP\s*|error\s*\()(\d{3})\b/i.exec(errorMessage);
    if (match) {
      statusCode = Number(match[1]);
    }
  }

  if (statusCode === 404 && /proxy error|\/api\/repos\//i.test(errorMessage)) {
    markBackendUnavailable();
    return;
  }

  try {
    const res = await fetch(apiUrl('/api/repo-errors/report'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repoId,
        repoLabel: input.repoLabel,
        queryText: (input.queryText || '').slice(0, 240),
        statusCode,
        errorMessage,
        durationMs: input.durationMs,
        page: input.page,
        scope: input.scope,
        method: input.method || 'direct',
      }),
      keepalive: true,
    });
    isMissingBackendResponse(res);
  } catch {
    // Non-blocking error telemetry: never disrupt user search
  }
}

async function getAdminAuthHeaders(): Promise<Record<string, string>> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Faça login com uma conta administradora para acessar os logs de erro.');
  }
  const token = await currentUser.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/json',
  };
}

export async function fetchAdminRepoErrorLogs(
  filters: RepoErrorQueryFilters = {},
): Promise<RepoErrorLogsResponse> {
  if (!(await hasBackendProxy())) {
    throw new Error('Logs de erro do servidor indisponíveis neste ambiente estático.');
  }
  const headers = await getAdminAuthHeaders();
  const url = new URL(apiUrl('/api/admin/repo-errors'), window.location.origin);
  if (filters.repoId?.trim()) url.searchParams.set('repoId', filters.repoId.trim());
  if (filters.source) url.searchParams.set('source', filters.source);
  if (filters.statusCode?.trim()) url.searchParams.set('statusCode', filters.statusCode.trim());
  if (filters.q?.trim()) url.searchParams.set('q', filters.q.trim());
  if (filters.limit) url.searchParams.set('limit', String(filters.limit));

  const res = await fetch(url.toString(), {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  const body = (await res.json().catch(() => ({}))) as Partial<RepoErrorLogsResponse> & {
    error?: string;
  };
  if (!res.ok) {
    throw new Error(body.error || `Falha ao carregar logs de erro (HTTP ${res.status}).`);
  }

  return {
    logs: Array.isArray(body.logs) ? body.logs : [],
    totalCount: typeof body.totalCount === 'number' ? body.totalCount : 0,
    totalStored: typeof body.totalStored === 'number' ? body.totalStored : 0,
    summary: body.summary || {
      total: 0,
      serverCount: 0,
      clientCount: 0,
      last24hCount: 0,
      uniqueRepos: 0,
      topRepos: [],
    },
  };
}

export async function deleteAdminRepoErrorLog(id: string): Promise<void> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(apiUrl(`/api/admin/repo-errors/${encodeURIComponent(id)}`), {
    method: 'DELETE',
    headers,
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `Falha ao excluir registro (HTTP ${res.status}).`);
  }
}

export async function clearAllAdminRepoErrorLogs(): Promise<number> {
  const headers = await getAdminAuthHeaders();
  const res = await fetch(apiUrl('/api/admin/repo-errors'), {
    method: 'DELETE',
    headers,
  });
  const body = (await res.json().catch(() => ({}))) as { ok?: boolean; removedCount?: number; error?: string };
  if (!res.ok) {
    throw new Error(body.error || `Falha ao limpar logs de erro (HTTP ${res.status}).`);
  }
  return typeof body.removedCount === 'number' ? body.removedCount : 0;
}
