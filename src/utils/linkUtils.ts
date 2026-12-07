export const DEFAULT_EXTERNAL_REDIRECT_PREFIX = 'https://wazzimagiygg.com/rv/?uid=';
export const DEFAULT_SUPPORT_TICKETS_URL = 'https://support.wazzimagiygg.com/';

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

  if (trimmed.startsWith(DEFAULT_EXTERNAL_REDIRECT_PREFIX)) {
    return trimmed;
  }

  if (/^https?:\/\//i.test(trimmed)) {
    return `${DEFAULT_EXTERNAL_REDIRECT_PREFIX}${trimmed}`;
  }

  if (/^(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/.*)?$/i.test(trimmed)) {
    return `${DEFAULT_EXTERNAL_REDIRECT_PREFIX}https://${trimmed}`;
  }

  return trimmed;
}
