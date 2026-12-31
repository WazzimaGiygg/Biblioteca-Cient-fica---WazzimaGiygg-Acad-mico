import { describe, expect, it } from 'vitest';
import { matchesAuthorName, normalizeAuthorName } from '../src/utils/scholarQuery';

describe('scholarQuery author matching', () => {
  it('normalizes author names removing accents and collapsing spaces by default', () => {
    expect(normalizeAuthorName('  José   Álvaro  da Silva. ')).toBe('jose alvaro da silva');
  });

  it('keeps diacritics and case when requested', () => {
    expect(
      normalizeAuthorName('José Álvaro', { keepDiacritics: true, caseSensitive: true }),
    ).toBe('José Álvaro');
  });

  it('matches exact author names including reversed surname-first notation', () => {
    const authors = ['FERREIRA, Antonio Edio', 'COSTA, Ana'];
    expect(
      matchesAuthorName(authors, 'Antonio Edio Ferreira', { exact: true, acceptReversed: true }),
    ).toBe(true);
    expect(
      matchesAuthorName(authors, 'FERREIRA, Antonio Edio', { exact: true, acceptReversed: true }),
    ).toBe(true);
  });

  it('rejects partial matches when exact mode is enabled', () => {
    const authors = ['FERREIRA, Antonio Edio'];
    expect(matchesAuthorName(authors, 'Ferreira', { exact: true, acceptReversed: true })).toBe(
      false,
    );
    expect(matchesAuthorName(authors, 'Antonio', { exact: true, acceptReversed: true })).toBe(false);
  });
});
