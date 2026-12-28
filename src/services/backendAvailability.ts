const configuredApiBase = (() => {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
      ? String(import.meta.env.VITE_API_BASE_URL)
      : '';
  return raw.trim().replace(/\/+$/, '');
})();

const forceEnableProxyProbe =
  typeof import.meta !== 'undefined' &&
  String(import.meta.env?.VITE_ENABLE_BACKEND_PROXY || '').toLowerCase() === 'true';

type BackendStatus = 'unknown' | 'available' | 'unavailable';

let backendStatus: BackendStatus = 'unknown';
let inflightProbe: Promise<boolean> | null = null;

/**
 * Resolves a backend API path, optionally prefixed by VITE_API_BASE_URL
 * when the SPA is hosted separately from the Express server.
 */
export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`;
  return configuredApiBase ? `${configuredApiBase}${normalized}` : normalized;
}

/**
 * True when running on a host expected to co-host server.ts (or explicitly configured).
 * Avoids firing doomed 404 requests on static-only custom domains.
 */
function shouldProbeBackend(): boolean {
  if (typeof window === 'undefined') return false;
  if (configuredApiBase || forceEnableProxyProbe) return true;
  const host = window.location.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app');
}

export function isBackendKnownUnavailable(): boolean {
  if (backendStatus === 'unavailable') return true;
  return !shouldProbeBackend();
}

export function markBackendUnavailable(): void {
  backendStatus = 'unavailable';
}

export function resetBackendAvailabilityForTests(): void {
  backendStatus = 'unknown';
  inflightProbe = null;
}

/**
 * Probes GET /api/health once and caches the result for the session.
 * Validates both HTTP 200 and JSON payload { ok: true } so SPA HTML fallbacks are rejected.
 */
export async function hasBackendProxy(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (backendStatus === 'available') return true;
  if (backendStatus === 'unavailable') return false;
  if (!shouldProbeBackend()) {
    backendStatus = 'unavailable';
    return false;
  }
  if (inflightProbe) return inflightProbe;

  inflightProbe = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(apiUrl('/api/health'), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: controller.signal,
      });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      if (!res.ok || !ct.includes('application/json')) {
        backendStatus = 'unavailable';
        return false;
      }
      const data = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      const ok = Boolean(data && data.ok === true);
      backendStatus = ok ? 'available' : 'unavailable';
      return ok;
    } catch {
      backendStatus = 'unavailable';
      return false;
    } finally {
      clearTimeout(timer);
      inflightProbe = null;
    }
  })();

  return inflightProbe;
}

/**
 * Checks whether a /api/* response indicates a missing backend (404 or SPA HTML fallback)
 * and flips the cached backend status if so.
 */
export function isMissingBackendResponse(res: Response): boolean {
  if (res.status === 404) {
    markBackendUnavailable();
    return true;
  }
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (res.ok && ct && !ct.includes('application/json')) {
    markBackendUnavailable();
    return true;
  }
  return false;
}

/**
 * Fetch wrapper with AbortController timeout so slow upstream APIs fail fast.
 */
export async function fetchWithTimeout(
  input: string | URL,
  init: RequestInit = {},
  timeoutMs = 10_000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const externalSignal = init.signal;
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', () => controller.abort(), { once: true });
    }
  }
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
