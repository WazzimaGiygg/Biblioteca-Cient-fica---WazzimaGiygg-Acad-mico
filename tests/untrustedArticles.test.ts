import { describe, expect, it } from 'vitest';
import {
  MAX_UNTRUSTED_ARTICLES,
  buildUntrustedIndex,
  findUntrustedArticle,
  sanitizeUntrustedArticles,
  untrustedRecordToPublicArticle,
} from '../src/utils/untrustedArticles';

describe('untrustedArticles', () => {
  it('supports up to 2000 flagged article records without silent truncation at 500', () => {
    expect(MAX_UNTRUSTED_ARTICLES).toBe(2000);
  });

  it('sanitizes unsafe URLs and deduplicates records by id', () => {
    const cleaned = sanitizeUntrustedArticles([
      {
        id: 'doi:10.1234/abc',
        title: 'Estudo Teste',
        reason: 'Metadados inconsistentes',
        doi: 'https://doi.org/10.1234/ABC',
        originalUrl: 'javascript:alert(1)',
        flaggedAt: '2026-12-01T10:00:00.000Z',
        flaggedByEmail: 'admin@example.com',
      },
      {
        id: 'doi:10.1234/abc',
        title: 'Duplicado',
        reason: 'Outro motivo',
        flaggedAt: '2026-12-01T11:00:00.000Z',
      },
    ]);

    expect(cleaned).toHaveLength(1);
    expect(cleaned[0].originalUrl).toBeUndefined();
    expect(cleaned[0].doi).toBe('10.1234/abc');
  });

  it('indexes and finds flagged articles by DOI, URL, or normalized title', () => {
    const [rec] = sanitizeUntrustedArticles([
      {
        title: 'Análise Experimental de Materiais',
        reason: 'Artigo retratado',
        doi: '10.9999/test-doi',
        originalUrl: 'https://example.org/artigo-1',
        flaggedAt: '2026-12-01T10:00:00.000Z',
      },
    ]);
    const index = buildUntrustedIndex([rec]);

    expect(findUntrustedArticle({ id: 'a1', title: 'Outro', doi: '10.9999/TEST-DOI' }, index)).toEqual(rec);
    expect(
      findUntrustedArticle({ id: 'a2', title: 'analise experimental de materiais' }, index),
    ).toEqual(rec);
    expect(findUntrustedArticle({ id: 'a3', title: 'Sem relação' }, index)).toBeNull();
  });

  it('never leaks flaggedByEmail when converting to a public search Article', () => {
    const [rec] = sanitizeUntrustedArticles([
      {
        title: 'Artigo Público Reportado',
        reason: 'Fonte sob revisão editorial',
        sourceRepo: 'OpenAlex',
        originalUrl: 'https://example.org/paper',
        authors: ['SILVA, Maria'],
        year: '2025',
        flaggedAt: '2026-12-01T10:00:00.000Z',
        flaggedByEmail: 'privado@wazzimagiygg.com',
      },
    ]);

    const pub = untrustedRecordToPublicArticle(rec);
    expect(pub.title).toBe('Artigo Público Reportado');
    expect(pub.description).toBe('Fonte sob revisão editorial');
    expect(pub.isExternal).toBe(true);
    expect(pub.originalUrl).toBe('https://example.org/paper');
    expect(pub.userEmail).toBeUndefined();
    expect(JSON.stringify(pub)).not.toContain('privado@wazzimagiygg.com');
  });
});
