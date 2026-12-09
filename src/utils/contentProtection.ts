export interface ContentProtectionState {
  archiveAiShieldEnabled: boolean;
  wikimediaAntiCopyEnabled: boolean;
}

let runtimeProtection: ContentProtectionState = {
  archiveAiShieldEnabled: true,
  wikimediaAntiCopyEnabled: true,
};

const ARCHIVE_PROXY_HOST_PATTERNS = [
  'web.archive.org',
  'archive.org',
  'archive.today',
  'archive.ph',
  'archive.is',
  'archive.li',
  'archive.md',
  'webcache.googleusercontent.com',
];

const WIKIMEDIA_DOMAIN_PATTERNS = [
  'wikipedia.org',
  'wikimedia.org',
  'wikidata.org',
  'wikisource.org',
  'wiktionary.org',
  'wikiversity.org',
  'wikibooks.org',
  'wikinews.org',
  'mediawiki.org',
  'wmflabs.org',
  'toolforge.org',
];

const WIKIMEDIA_AGENT_REGEX =
  /wikimedia|wikipedia|pywikibot|mediawiki|citoid|restbase|wikibot|internetarchivebot|wmflabs|toolforge/i;

function upsertMetaTag(name: string, content: string): void {
  if (typeof document === 'undefined') return;
  let meta = document.querySelector(`meta[name="${name}"]`) as HTMLMetaElement | null;
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute('name', name);
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', content);
}

export function syncContentProtectionRuntime(next: ContentProtectionState): void {
  runtimeProtection = { ...next };

  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.dataset.archiveAiShield = next.archiveAiShieldEnabled ? 'active' : 'off';
  root.dataset.wikimediaAntiCopy = next.wikimediaAntiCopyEnabled ? 'active' : 'off';

  if (next.archiveAiShieldEnabled) {
    upsertMetaTag('robots', 'noarchive');
    upsertMetaTag('googlebot', 'noarchive');
    upsertMetaTag('ia_archiver', 'noindex, nofollow, noarchive');
    upsertMetaTag('archive.org_bot', 'noindex, nofollow, noarchive');
    upsertMetaTag('ai-bots-policy', 'allow=Google-Extended,Gemini-Deep-Research,DeepSeekBot; disallow=all');
  } else {
    upsertMetaTag('robots', 'index, follow');
    upsertMetaTag('googlebot', 'index, follow');
    upsertMetaTag('ia_archiver', 'index, follow');
    upsertMetaTag('archive.org_bot', 'index, follow');
    upsertMetaTag('ai-bots-policy', 'open');
  }

  if (next.wikimediaAntiCopyEnabled) {
    upsertMetaTag('tdm-reservation', '1');
    upsertMetaTag('wikimedia-copy-protection', 'prohibited');
  } else {
    upsertMetaTag('tdm-reservation', '0');
    upsertMetaTag('wikimedia-copy-protection', 'disabled');
  }
}

export function getContentProtectionState(): ContentProtectionState {
  return runtimeProtection;
}

export function isArchiveProxyEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  const ref = (document.referrer || '').toLowerCase();
  return ARCHIVE_PROXY_HOST_PATTERNS.some(
    (pattern) => host === pattern || host.endsWith(`.${pattern}`) || ref.includes(pattern),
  );
}

export function isWikimediaEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  const ref = (document.referrer || '').toLowerCase();
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  if (WIKIMEDIA_AGENT_REGEX.test(ua)) return true;
  return WIKIMEDIA_DOMAIN_PATTERNS.some((domain) => ref.includes(domain));
}

export function isTextCopyBlockedOnProtectedProse(selectedText: string): boolean {
  if (!runtimeProtection.wikimediaAntiCopyEnabled) return false;
  const trimmed = selectedText.trim();
  // Allow short title/term lookups, block substantive prose copying (> 36 chars)
  return trimmed.length > 36;
}
