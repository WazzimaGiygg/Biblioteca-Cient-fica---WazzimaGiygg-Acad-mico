import type {
  DictionaryAcademicTerm,
  DictionaryEntry,
  DictionaryLexicalMatch,
  DictionarySearchRequest,
  DictionarySearchResponse,
  DictionarySourceId,
} from '../types/dictionary';
import { isWikimediaUrl } from '../utils/contentProtection';
import { apiUrl, fetchWithTimeout, hasBackendProxy, isMissingBackendResponse } from './backendAvailability';

const HISTORY_STORAGE_KEY = 'wazzima_dictionary_history_v1';
const MAX_HISTORY = 14;

export interface DictionaryHistoryItem {
  query: string;
  lang: DictionarySearchRequest['lang'];
  mode: DictionarySearchRequest['mode'];
  timestamp: string;
}

export function loadDictionaryHistory(): DictionaryHistoryItem[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is DictionaryHistoryItem =>
          Boolean(item) &&
          typeof (item as DictionaryHistoryItem).query === 'string' &&
          typeof (item as DictionaryHistoryItem).lang === 'string' &&
          typeof (item as DictionaryHistoryItem).mode === 'string',
      )
      .slice(0, MAX_HISTORY);
  } catch {
    return [];
  }
}

export function saveDictionaryHistoryItem(item: Omit<DictionaryHistoryItem, 'timestamp'>): DictionaryHistoryItem[] {
  const cleanQuery = item.query.trim().slice(0, 80);
  if (!cleanQuery) return loadDictionaryHistory();
  const prev = loadDictionaryHistory();
  const next: DictionaryHistoryItem[] = [
    { ...item, query: cleanQuery, timestamp: new Date().toISOString() },
    ...prev.filter(
      (p) =>
        !(
          p.query.toLowerCase() === cleanQuery.toLowerCase() &&
          p.lang === item.lang &&
          p.mode === item.mode
        ),
    ),
  ].slice(0, MAX_HISTORY);
  try {
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function clearDictionaryHistory(): void {
  try {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isSafeAudioUrl(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return false;
    if (isWikimediaUrl(u.toString())) return false;
    return true;
  } catch {
    return false;
  }
}

function isSafeExternalLink(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    if (isWikimediaUrl(u.toString())) return false;
    return true;
  } catch {
    return false;
  }
}

async function runStaticDictionaryFallback(
  req: DictionarySearchRequest,
): Promise<DictionarySearchResponse> {
  const started = Date.now();
  const cleanQuery = req.query.trim().slice(0, 80);
  const selected = new Set<DictionarySourceId>(
    req.sources && req.sources.length > 0
      ? req.sources
      : ['dicionario_aberto', 'free_dictionary', 'datamuse', 'mesh_glossary'],
  );

  const entries: DictionaryEntry[] = [];
  const lexicalMatches: DictionaryLexicalMatch[] = [];
  const academicTerms: DictionaryAcademicTerm[] = [];
  const sourcesQueried: DictionarySourceId[] = [];
  const warnings: string[] = [];

  const tasks: Promise<void>[] = [];

  if (selected.has('free_dictionary') && req.lang === 'en' && req.mode === 'definition') {
    sourcesQueried.push('free_dictionary');
    tasks.push(
      (async () => {
        try {
          const resp = await fetchWithTimeout(
            `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanQuery)}`,
            {},
            8000,
          );
          if (!resp.ok) return;
          const data = (await resp.json()) as Array<{
            word?: string;
            phonetic?: string;
            phonetics?: Array<{ text?: string; audio?: string }>;
            meanings?: Array<{
              partOfSpeech?: string;
              definitions?: Array<{
                definition?: string;
                example?: string;
                synonyms?: string[];
                antonyms?: string[];
              }>;
              synonyms?: string[];
              antonyms?: string[];
            }>;
          }>;
          for (const [idx, item] of (data || []).slice(0, 3).entries()) {
            const audio = item.phonetics?.find((p) => isSafeAudioUrl(p.audio))?.audio;
            entries.push({
              id: `fd-${cleanQuery}-${idx}`,
              word: String(item.word || cleanQuery),
              language: 'en',
              sourceId: 'free_dictionary',
              sourceName: 'Free Dictionary API',
              phonetic: item.phonetic || item.phonetics?.find((p) => p.text)?.text,
              audioUrl: audio && isSafeAudioUrl(audio) ? audio : undefined,
              meanings: (item.meanings || []).map((m) => ({
                partOfSpeech: String(m.partOfSpeech || ''),
                definitions: (m.definitions || []).slice(0, 8).map((d) => ({
                  text: String(d.definition || ''),
                  example: d.example ? String(d.example) : undefined,
                  synonyms: Array.isArray(d.synonyms) ? d.synonyms.slice(0, 8) : undefined,
                  antonyms: Array.isArray(d.antonyms) ? d.antonyms.slice(0, 8) : undefined,
                })),
                synonyms: Array.isArray(m.synonyms) ? m.synonyms.slice(0, 12) : undefined,
                antonyms: Array.isArray(m.antonyms) ? m.antonyms.slice(0, 12) : undefined,
              })),
            });
          }
        } catch {
          warnings.push('Free Dictionary API indisponível no momento.');
        }
      })(),
    );
  }

  if (selected.has('datamuse') && (req.lang === 'en' || req.lang === 'es')) {
    sourcesQueried.push('datamuse');
    tasks.push(
      (async () => {
        try {
          const url = new URL('https://api.datamuse.com/words');
          if (req.lang === 'es') url.searchParams.set('v', 'es');
          const param =
            req.mode === 'synonyms'
              ? 'rel_syn'
              : req.mode === 'antonyms'
                ? 'rel_ant'
                : req.mode === 'rhymes'
                  ? 'rel_rhy'
                  : req.mode === 'sounds_like'
                    ? 'sl'
                    : req.mode === 'spelled_like'
                      ? 'sp'
                      : 'ml';
          url.searchParams.set(param, cleanQuery);
          url.searchParams.set('md', 'dps');
          url.searchParams.set('max', String(Math.min(50, Math.max(5, req.limit || 24))));
          const resp = await fetchWithTimeout(url.toString(), {}, 8000);
          if (!resp.ok) return;
          const rows = (await resp.json()) as Array<{
            word?: string;
            score?: number;
            numSyllables?: number;
            tags?: string[];
            defs?: string[];
          }>;
          for (const row of rows || []) {
            if (!row.word) continue;
            lexicalMatches.push({
              word: row.word,
              score: row.score,
              numSyllables: row.numSyllables,
              partOfSpeech: Array.isArray(row.tags)
                ? row.tags.filter((t) => ['n', 'v', 'adj', 'adv', 'u'].includes(t))
                : undefined,
              definitions: Array.isArray(row.defs)
                ? row.defs.slice(0, 3).map((d) => String(d).replace(/^[a-z]+\t/i, ''))
                : undefined,
              sourceId: 'datamuse',
              sourceName: 'Datamuse Lexical',
            });
          }
        } catch {
          warnings.push('Datamuse Lexical indisponível no momento.');
        }
      })(),
    );
  }

  if (selected.has('mesh_glossary')) {
    sourcesQueried.push('mesh_glossary');
    tasks.push(
      (async () => {
        try {
          const resp = await fetchWithTimeout(
            `https://id.nlm.nih.gov/mesh/lookup/descriptor?label=${encodeURIComponent(cleanQuery)}&limit=10`,
            {},
            8000,
          );
          if (!resp.ok) return;
          const rows = (await resp.json()) as Array<{ resource?: string; label?: string }>;
          for (const row of rows || []) {
            if (!row.label || !isSafeExternalLink(row.resource)) continue;
            academicTerms.push({
              id: String(row.resource),
              label: String(row.label),
              sourceId: 'mesh_glossary',
              sourceName: 'MeSH / NLM',
              resourceUrl: String(row.resource),
              summary: 'Descritor controlado de terminologia biomédica e saúde (National Library of Medicine).',
            });
          }
        } catch {
          warnings.push('Glossário MeSH/NLM indisponível no momento.');
        }
      })(),
    );
  }

  await Promise.all(tasks);

  return {
    query: cleanQuery,
    lang: req.lang,
    mode: req.mode,
    entries,
    lexicalMatches,
    academicTerms,
    sourcesQueried,
    warnings,
    tookMs: Date.now() - started,
  };
}

export async function searchDictionaries(
  request: DictionarySearchRequest,
): Promise<DictionarySearchResponse> {
  const cleanQuery = request.query.trim();
  if (!cleanQuery) {
    throw new Error('Digite uma palavra, termo ou padrão para pesquisar nos dicionários.');
  }

  if (await hasBackendProxy()) {
    const resp = await fetchWithTimeout(
      apiUrl('/api/dictionary/search'),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      },
      18_000,
    );
    if (!isMissingBackendResponse(resp)) {
      const data = (await resp.json().catch(() => null)) as
        | (DictionarySearchResponse & { error?: string })
        | null;
      if (!resp.ok || !data) {
        throw new Error(data?.error || `Erro ao consultar dicionários (HTTP ${resp.status}).`);
      }
      return data;
    }
  }

  return runStaticDictionaryFallback(request);
}
