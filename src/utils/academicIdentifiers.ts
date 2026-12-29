import type { DataSourceMode } from '../types/academico';

export type AcademicIdentifierKind = 'isbn' | 'issn' | 'doi' | 'cid';

export interface IdentifierPreset {
  kind: AcademicIdentifierKind;
  shortLabel: string;
  prefix: string;
  example: string;
  hint: string;
  recommendedSources: { mode: DataSourceMode; label: string }[];
}

export interface DetectedAcademicIdentifier {
  kind: AcademicIdentifierKind;
  label: string;
  prefix: string;
  /** Cleaned identifier ready to send to search repositories (e.g. 9788545702870, 0028-0836, 10.1186/..., E11.9) */
  queryValue: string;
  /** Standardized display form with prefix (e.g. ISBN: 9788545702870) */
  formattedInput: string;
  /** True when ISBN/ISSN checksum digits verify cleanly (always true for DOI/CID format matches) */
  checksumValid: boolean;
  /** True if the user input already matches the standardized prefix format */
  isStandardized: boolean;
  recommendedSources: { mode: DataSourceMode; label: string }[];
}

export const IDENTIFIER_PRESETS: IdentifierPreset[] = [
  {
    kind: 'isbn',
    shortLabel: 'ISBN',
    prefix: 'ISBN: ',
    example: '978-85-457-0287-0',
    hint: 'Livros (10 ou 13 dígitos, com ou sem hífens)',
    recommendedSources: [
      { mode: 'brasilapi_isbn', label: 'BrasilAPI / CBL' },
      { mode: 'openlibrary_isbn', label: 'Open Library' },
      { mode: 'crossref_isbn', label: 'Crossref' },
      { mode: 'hathitrust_isbn', label: 'HathiTrust' },
      { mode: 'loc_books_isbn', label: 'Library of Congress' },
    ],
  },
  {
    kind: 'issn',
    shortLabel: 'ISSN',
    prefix: 'ISSN: ',
    example: '0028-0836',
    hint: 'Periódicos e revistas (8 dígitos, com ou sem hífen)',
    recommendedSources: [
      { mode: 'crossref_issn', label: 'Crossref Journals' },
      { mode: 'doaj_issn', label: 'DOAJ' },
      { mode: 'nlm_catalog_issn', label: 'NLM Catalog' },
      { mode: 'europepmc_issn', label: 'Europe PMC' },
      { mode: 'hathitrust_issn', label: 'HathiTrust' },
    ],
  },
  {
    kind: 'doi',
    shortLabel: 'DOI',
    prefix: 'DOI: ',
    example: '10.1186/1756-8722-6-59',
    hint: 'Artigos e citações (código 10.xxxx/... ou link doi.org)',
    recommendedSources: [
      { mode: 'opencitations_index', label: 'OpenCitations Citações' },
      { mode: 'opencitations_refs', label: 'OpenCitations Referências' },
      { mode: 'opencitations_meta', label: 'OpenCitations Meta' },
      { mode: 'crossref', label: 'Crossref DOI' },
      { mode: 'global', label: 'OpenAlex' },
    ],
  },
  {
    kind: 'cid',
    shortLabel: 'CID',
    prefix: 'CID: ',
    example: 'E11.9',
    hint: 'Doenças e diagnósticos CID-10 / CID-11 (ex.: A90, E11.9, 1A00)',
    recommendedSources: [
      { mode: 'medlineplus_cid10', label: 'MedlinePlus (CID-10)' },
      { mode: 'medlineplus_cid10_es', label: 'MedlinePlus ES' },
      { mode: 'mydisease_info', label: 'MyDisease.info' },
      { mode: 'orphadata_cid', label: 'Orphadata' },
    ],
  },
];

const PRESET_MAP: Record<AcademicIdentifierKind, IdentifierPreset> = IDENTIFIER_PRESETS.reduce(
  (acc, item) => {
    acc[item.kind] = item;
    return acc;
  },
  {} as Record<AcademicIdentifierKind, IdentifierPreset>,
);

const PREFIX_STRIP_RE = /^\s*(?:isbn(?:-?1[03])?|issn|doi|cid(?:-?1[01])?|icd(?:-?1[01](?:-cm)?)?)[:\s-]*/i;

export function isValidIsbn10Checksum(isbn10: string): boolean {
  if (!/^[0-9]{9}[0-9X]$/.test(isbn10)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const ch = isbn10[i];
    const val = ch === 'X' ? 10 : Number(ch);
    sum += val * (10 - i);
  }
  return sum % 11 === 0;
}

export function isValidIsbn13Checksum(isbn13: string): boolean {
  if (!/^(978|979)[0-9]{10}$/.test(isbn13)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(isbn13[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return check === Number(isbn13[12]);
}

export function isValidIssnChecksum(issnDigits: string): boolean {
  const digits = issnDigits.replace(/-/g, '').toUpperCase();
  if (!/^[0-9]{7}[0-9X]$/.test(digits)) return false;
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    sum += Number(digits[i]) * (8 - i);
  }
  const rem = sum % 11;
  const check = rem === 0 ? '0' : rem === 1 ? 'X' : String(11 - rem);
  return check === digits[7];
}

export function getActivePrefixPreset(rawInput: string): IdentifierPreset | null {
  const raw = rawInput.trimStart();
  if (/^isbn(?:-?1[03])?[:\s]/i.test(raw)) return PRESET_MAP.isbn;
  if (/^issn[:\s]/i.test(raw)) return PRESET_MAP.issn;
  if (/^doi[:\s]/i.test(raw)) return PRESET_MAP.doi;
  if (/^(?:cid|icd)(?:-?1[01](?:-cm)?)?[:\s]/i.test(raw)) return PRESET_MAP.cid;
  return null;
}

/**
 * Replaces any existing identifier prefix in the search box with the chosen standard prefix,
 * keeping any value the user already typed.
 */
export function applyIdentifierPrefix(rawInput: string, kind: AcademicIdentifierKind): string {
  const preset = PRESET_MAP[kind];
  const remainder = rawInput.replace(PREFIX_STRIP_RE, '').trim();
  return remainder ? `${preset.prefix}${remainder}` : preset.prefix;
}

/**
 * Detects and normalizes ISBN-10, ISBN-13, ISSN, DOI (including doi.org URLs),
 * and CID-10 / CID-11 codes from raw user input.
 */
export function detectAcademicIdentifier(rawInput: string): DetectedAcademicIdentifier | null {
  const raw = rawInput.trim();
  if (!raw || raw.length < 3) return null;

  // 1. DOI (raw 10.xxxx/..., DOI: ..., or https://doi.org/...)
  const doiPrefix = /^(?:doi[:\s]+|https?:\/\/(?:dx\.)?doi\.org\/)/i.test(raw);
  const doiMatch = raw.match(/(?:https?:\/\/(?:dx\.)?doi\.org\/|doi[:\s]+)?(10\.\d{4,9}\/[-._;()/:A-Z0-9]+)/i);
  if (doiMatch) {
    const cleanDoi = doiMatch[1].replace(/[.,;)\]]+$/, '');
    const formattedInput = `DOI: ${cleanDoi}`;
    if (doiPrefix || raw === doiMatch[0] || raw.replace(/\s+/g, '') === cleanDoi) {
      return {
        kind: 'doi',
        label: 'DOI',
        prefix: 'DOI: ',
        queryValue: cleanDoi,
        formattedInput,
        checksumValid: true,
        isStandardized: raw === formattedInput,
        recommendedSources: PRESET_MAP.doi.recommendedSources,
      };
    }
  }

  // 2. Explicit or implicit ISBN-10 / ISBN-13
  const hasIsbnPrefix = /^isbn(?:-?1[03])?[:\s-]*/i.test(raw);
  const strippedIsbn = raw.replace(/^isbn(?:-?1[03])?[:\s-]*/i, '').replace(/[\s.-]/g, '').toUpperCase();
  if (/^(978|979)[0-9]{10}$/.test(strippedIsbn)) {
    const formattedInput = `ISBN: ${strippedIsbn}`;
    return {
      kind: 'isbn',
      label: 'ISBN-13',
      prefix: 'ISBN: ',
      queryValue: strippedIsbn,
      formattedInput,
      checksumValid: isValidIsbn13Checksum(strippedIsbn),
      isStandardized: raw === formattedInput,
      recommendedSources: PRESET_MAP.isbn.recommendedSources,
    };
  }
  if (/^[0-9]{9}[0-9X]$/.test(strippedIsbn) && (hasIsbnPrefix || isValidIsbn10Checksum(strippedIsbn))) {
    const formattedInput = `ISBN: ${strippedIsbn}`;
    return {
      kind: 'isbn',
      label: 'ISBN-10',
      prefix: 'ISBN: ',
      queryValue: strippedIsbn,
      formattedInput,
      checksumValid: isValidIsbn10Checksum(strippedIsbn),
      isStandardized: raw === formattedInput,
      recommendedSources: PRESET_MAP.isbn.recommendedSources,
    };
  }

  // 3. Explicit or implicit ISSN (XXXX-XXXX or XXXXXXXX)
  const hasIssnPrefix = /^issn[:\s-]*/i.test(raw);
  const strippedIssn = raw.replace(/^issn[:\s-]*/i, '').replace(/[\s.-]/g, '').toUpperCase();
  const hasIssnHyphen = /^\d{4}-\d{3}[\dX]$/i.test(raw.replace(/^issn[:\s-]*/i, '').trim());
  if (/^[0-9]{7}[0-9X]$/.test(strippedIssn) && (hasIssnPrefix || hasIssnHyphen || isValidIssnChecksum(strippedIssn))) {
    const normIssn = `${strippedIssn.slice(0, 4)}-${strippedIssn.slice(4)}`;
    const formattedInput = `ISSN: ${normIssn}`;
    return {
      kind: 'issn',
      label: 'ISSN',
      prefix: 'ISSN: ',
      queryValue: normIssn,
      formattedInput,
      checksumValid: isValidIssnChecksum(strippedIssn),
      isStandardized: raw === formattedInput,
      recommendedSources: PRESET_MAP.issn.recommendedSources,
    };
  }

  // 4. CID-10 / CID-11 (explicit prefix or exact standalone code)
  const cidPrefixMatch = raw.match(/^(?:cid|icd)(?:-?(10|11)(?:-cm)?)?[:\s]+(.+)$/i);
  const cidBody = cidPrefixMatch ? cidPrefixMatch[2].trim() : raw;
  const explicitVersion = cidPrefixMatch?.[1] || '';

  // CID-10: A00 .. Z99 optionally .0 .. .9999 (excluding U? No, U07.1 is COVID-19!)
  if (/^[A-Z][0-9]{2}(?:\.[0-9A-Z]{1,4})?$/i.test(cidBody)) {
    const normCid = cidBody.toUpperCase();
    const formattedInput = `CID: ${normCid}`;
    return {
      kind: 'cid',
      label: explicitVersion === '11' ? 'CID-11' : 'CID-10',
      prefix: 'CID: ',
      queryValue: normCid,
      formattedInput,
      checksumValid: true,
      isStandardized: raw === formattedInput,
      recommendedSources: PRESET_MAP.cid.recommendedSources,
    };
  }

  // CID-11: e.g. 1A00, 5A11, BA00.0, MG26, CA40.0
  if (/^[0-9A-Z][A-Z][0-9][0-9A-Z](?:\.[0-9A-Z]{1,4})?$/i.test(cidBody) && /\d/.test(cidBody) && (Boolean(cidPrefixMatch) || /^[0-9][A-Z][0-9][0-9A-Z]/i.test(cidBody))) {
    const normCid = cidBody.toUpperCase();
    const formattedInput = `CID: ${normCid}`;
    return {
      kind: 'cid',
      label: 'CID-11',
      prefix: 'CID: ',
      queryValue: normCid,
      formattedInput,
      checksumValid: true,
      isStandardized: raw === formattedInput,
      recommendedSources: PRESET_MAP.cid.recommendedSources,
    };
  }

  return null;
}

/**
 * Normalizes a raw search box query before dispatching it to repositories.
 * Only strips explicit standardized prefixes (ISBN:, ISSN:, DOI:, CID:, doi.org URL)
 * so plain natural-language queries remain completely untouched.
 */
export function normalizeSearchQueryForRepos(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  const hasExplicitStandard =
    /^(?:isbn(?:-?1[03])?|issn|doi|cid(?:-?1[01])?|icd(?:-?1[01](?:-cm)?)?)[:\s]+/i.test(trimmed) ||
    /^https?:\/\/(?:dx\.)?doi\.org\//i.test(trimmed);
  if (!hasExplicitStandard) return trimmed;
  const detected = detectAcademicIdentifier(trimmed);
  if (detected) return detected.queryValue;
  return trimmed.replace(PREFIX_STRIP_RE, '').trim();
}
