import {
  WIKIMEDIA_RESTRICTED_HREF,
  isWikimediaRestrictionActive,
  isWikimediaUrl,
} from './contentProtection';

export const DEFAULT_EXTERNAL_REDIRECT_PREFIX = 'https://wazzimagiygg.com/rv/?uid=';
export const DEFAULT_SUPPORT_TICKETS_URL = 'https://support.wazzimagiygg.com/';
const SETTINGS_STORAGE_KEY = 'wazzimagiygg_wad08_settings_v1';

export function normalizeRedirectPrefix(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:')
  ) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (parsed.username || parsed.password) {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

function readInitialRuntimeLinkGuard(): { enabled: boolean; prefix: string } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { enabled: true, prefix: DEFAULT_EXTERNAL_REDIRECT_PREFIX };
    }
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { enabled: true, prefix: DEFAULT_EXTERNAL_REDIRECT_PREFIX };
    }
    const parsed = JSON.parse(raw) as {
      externalRedirectPrefix?: string;
      extensionStates?: { ext_link_guard?: boolean };
    };
    const enabled = parsed?.extensionStates?.ext_link_guard !== false;
    const prefix =
      normalizeRedirectPrefix(parsed?.externalRedirectPrefix) || DEFAULT_EXTERNAL_REDIRECT_PREFIX;
    return { enabled, prefix };
  } catch {
    return { enabled: true, prefix: DEFAULT_EXTERNAL_REDIRECT_PREFIX };
  }
}

const initialRuntime = readInitialRuntimeLinkGuard();
let runtimeLinkGuardEnabled = initialRuntime.enabled;
let runtimeRedirectPrefix = initialRuntime.prefix;

export function syncLinkGuardRuntime(enabled: boolean, redirectPrefix?: string | null): void {
  runtimeLinkGuardEnabled = enabled;
  runtimeRedirectPrefix =
    normalizeRedirectPrefix(redirectPrefix) || DEFAULT_EXTERNAL_REDIRECT_PREFIX;
}

export function getRuntimeLinkGuardConfig(): { enabled: boolean; prefix: string } {
  return {
    enabled: runtimeLinkGuardEnabled,
    prefix: runtimeRedirectPrefix,
  };
}

export function getSupportTicketsUrl(): string {
  return DEFAULT_SUPPORT_TICKETS_URL;
}

export function isSupportTicketsEnabled(): boolean {
  return true;
}

export function formatExternalUrl(url: string | null | undefined): string {
  if (!url) return '';
  const trimmed = url.trim();

  const lower = trimmed.toLowerCase();
  if (
    lower.startsWith('javascript:') ||
    lower.startsWith('data:') ||
    lower.startsWith('vbscript:')
  ) {
    return '#';
  }

  if (
    trimmed.startsWith('#') ||
    trimmed.startsWith('/') ||
    lower.startsWith('mailto:') ||
    lower.startsWith('tel:')
  ) {
    return trimmed;
  }

  const normalizedUrl = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/.*)?$/i.test(trimmed)
      ? `https://${trimmed}`
      : trimmed;

  if (isWikimediaRestrictionActive() && isWikimediaUrl(normalizedUrl)) {
    return WIKIMEDIA_RESTRICTED_HREF;
  }

  if (!runtimeLinkGuardEnabled || !runtimeRedirectPrefix) {
    return normalizedUrl;
  }

  if (trimmed.startsWith(runtimeRedirectPrefix)) {
    return trimmed;
  }

  if (/^https?:\/\//i.test(normalizedUrl)) {
    return `${runtimeRedirectPrefix}${normalizedUrl}`;
  }

  return trimmed;
}
