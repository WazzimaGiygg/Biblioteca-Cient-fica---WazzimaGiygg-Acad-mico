import { describe, expect, it } from 'vitest';
import { isWikimediaHostname, isWikimediaUrl } from '../src/utils/contentProtection';
import { formatExternalUrl, normalizeRedirectPrefix } from '../src/utils/linkUtils';

describe('linkUtils and Wikimedia restrictions', () => {
  it('rejects unsafe URI schemes in redirect prefixes and external URLs', () => {
    expect(normalizeRedirectPrefix('javascript:alert(1)')).toBeNull();
    expect(normalizeRedirectPrefix('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(normalizeRedirectPrefix('https://user:pass@example.com/')).toBeNull();
    expect(formatExternalUrl('javascript:alert(1)')).toBe('#');
    expect(formatExternalUrl('vbscript:msgbox(1)')).toBe('#');
  });

  it('accepts valid http/https redirect prefixes', () => {
    expect(normalizeRedirectPrefix('https://wazzimagiygg.com/rv/?uid=')).toBe(
      'https://wazzimagiygg.com/rv/?uid=',
    );
  });

  it('blocks Wikimedia Foundation domains while allowing wikizero.wazzimagiygg.com', () => {
    expect(isWikimediaHostname('pt.wikipedia.org')).toBe(true);
    expect(isWikimediaHostname('commons.wikimedia.org')).toBe(true);
    expect(isWikimediaHostname('www.wikidata.org')).toBe(true);
    expect(isWikimediaUrl('https://en.wiktionary.org/wiki/science')).toBe(true);

    expect(isWikimediaHostname('wikizero.wazzimagiygg.com')).toBe(false);
    expect(isWikimediaUrl('https://wikizero.wazzimagiygg.com/artigo')).toBe(false);
  });
});
