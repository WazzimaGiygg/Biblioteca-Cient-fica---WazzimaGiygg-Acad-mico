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

export const WIKIMEDIA_DOMAIN_PATTERNS = [
  'wikimediafoundation.org',
  'wikipedia.org',
  'wikimedia.org',
  'wikidata.org',
  'wikisource.org',
  'wiktionary.org',
  'wikiquote.org',
  'wikiversity.org',
  'wikibooks.org',
  'wikinews.org',
  'wikivoyage.org',
  'wikispecies.org',
  'wikifunctions.org',
  'mediawiki.org',
  'wmflabs.org',
  'wmcloud.org',
  'toolforge.org',
  'toolserver.org',
  'w.wiki',
  'wikiwand.com',
  'kiwix.org',
  'wikipediazero.org',
] as const;

const WIKIMEDIA_REGIONAL_HOST_REGEX =
  /^(?:[^.]+\.)*(?:wikimedia|wikipedia|wiktionary|wikiquote|wikibooks|wikisource|wikinews|wikiversity|wikivoyage|wikidata|wikispecies|wikifunctions|mediawiki)\.(?:org|com|net|foundation|info|[a-z]{2}|(?:org|co|com|net)\.[a-z]{2})$/i;

export const WIKIMEDIA_AGENT_REGEX =
  /wikimedia|wikipedia|wikidata|wiktionary|wikiquote|wikibooks|wikisource|wikinews|wikiversity|wikivoyage|wikispecies|wikifunctions|pywikibot|mediawiki|citoid|restbase|parsoid|wikibot|internetarchivebot|wmflabs|wmcloud|toolforge|toolserver|wikiwand|kiwix/i;

export const WIKIMEDIA_RESTRICTED_HREF = '#wikimedia-restrito';
export const WIKIMEDIA_RESTRICTED_MESSAGE =
  'Acesso restrito: sites relacionados à Wikimedia Foundation não são permitidos neste portal.';

export function isWikimediaHostname(hostname: string | null | undefined): boolean {
  if (!hostname || typeof hostname !== 'string') return false;
  const host = hostname.trim().toLowerCase().replace(/\.+$/, '');
  if (!host) return false;
  if (
    WIKIMEDIA_DOMAIN_PATTERNS.some(
      (domain) => host === domain || host.endsWith(`.${domain}`),
    )
  ) {
    return true;
  }
  return WIKIMEDIA_REGIONAL_HOST_REGEX.test(host);
}

export function isWikimediaUrl(rawUrl: string | null | undefined): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(trimmed)
      ? trimmed
      : /^(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(?:\/.*)?$/i.test(trimmed)
        ? `https://${trimmed}`
        : '';
    if (!withScheme) return false;
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (isWikimediaHostname(parsed.hostname)) return true;
    // Also detect open-redirect query targets pointing at Wikimedia domains
    for (const key of ['url', 'u', 'redirect', 'target', 'dest', 'next', 'uid']) {
      const nested = parsed.searchParams.get(key);
      if (nested && nested !== trimmed && /^https?:\/\//i.test(nested)) {
        try {
          if (isWikimediaHostname(new URL(nested).hostname)) return true;
        } catch {
          // ignore invalid nested query value
        }
      }
    }
    return false;
  } catch {
    return false;
  }
}

export function isWikimediaRestrictionActive(): boolean {
  return runtimeProtection.wikimediaAntiCopyEnabled;
}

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
  const host = window.location.hostname.toLowerCase();
  if (isWikimediaHostname(host)) return true;
  const ref = (document.referrer || '').trim();
  if (ref && isWikimediaUrl(ref)) return true;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return WIKIMEDIA_AGENT_REGEX.test(ua);
}

export function isTextCopyBlockedOnProtectedProse(selectedText: string): boolean {
  if (!runtimeProtection.wikimediaAntiCopyEnabled) return false;
  const trimmed = selectedText.trim();
  // Allow short title/term lookups, block substantive prose copying (> 36 chars)
  return trimmed.length > 36;
}
