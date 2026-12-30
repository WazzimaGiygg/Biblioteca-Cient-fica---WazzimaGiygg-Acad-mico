export type DictionaryLanguage = 'pt' | 'en' | 'es' | 'fr' | 'de' | 'it';

export type DictionarySearchMode =
  | 'definition'
  | 'synonyms'
  | 'antonyms'
  | 'rhymes'
  | 'sounds_like'
  | 'spelled_like'
  | 'related'
  | 'near'
  | 'academic';

export type DictionarySourceId =
  | 'dicionario_aberto'
  | 'free_dictionary'
  | 'datamuse'
  | 'mesh_glossary';

export type DictionaryPosFilter =
  | 'all'
  | 'noun'
  | 'verb'
  | 'adjective'
  | 'adverb'
  | 'other';

export interface DictionaryDefinitionItem {
  text: string;
  example?: string;
  synonyms?: string[];
  antonyms?: string[];
}

export interface DictionaryMeaningGroup {
  partOfSpeech: string;
  definitions: DictionaryDefinitionItem[];
  synonyms?: string[];
  antonyms?: string[];
}

export interface DictionaryEntry {
  id: string;
  word: string;
  language: DictionaryLanguage;
  sourceId: DictionarySourceId;
  sourceName: string;
  phonetic?: string;
  audioUrl?: string;
  etymology?: string;
  meanings: DictionaryMeaningGroup[];
  relatedWords?: string[];
  sourceUrl?: string;
}

export interface DictionaryLexicalMatch {
  word: string;
  score?: number;
  numSyllables?: number;
  partOfSpeech?: string[];
  definitions?: string[];
  sourceId: DictionarySourceId;
  sourceName: string;
}

export interface DictionaryAcademicTerm {
  id: string;
  label: string;
  sourceId: 'mesh_glossary';
  sourceName: string;
  resourceUrl: string;
  summary: string;
}

export interface DictionarySearchRequest {
  query: string;
  lang: DictionaryLanguage;
  mode: DictionarySearchMode;
  sources?: DictionarySourceId[];
  posFilter?: DictionaryPosFilter;
  startsWith?: string;
  endsWith?: string;
  maxSyllables?: number;
  limit?: number;
}

export interface DictionarySearchResponse {
  query: string;
  lang: DictionaryLanguage;
  mode: DictionarySearchMode;
  entries: DictionaryEntry[];
  lexicalMatches: DictionaryLexicalMatch[];
  academicTerms: DictionaryAcademicTerm[];
  sourcesQueried: DictionarySourceId[];
  warnings: string[];
  tookMs: number;
}

export const DICTIONARY_LANGUAGE_LABELS: Record<DictionaryLanguage, string> = {
  pt: 'Português',
  en: 'English',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  it: 'Italiano',
};

export const DICTIONARY_MODE_LABELS: Record<DictionarySearchMode, string> = {
  definition: 'Definições',
  synonyms: 'Sinônimos',
  antonyms: 'Antônimos',
  rhymes: 'Rimas',
  sounds_like: 'Som parecido',
  spelled_like: 'Padrão / Curinga',
  related: 'Relacionados',
  near: 'Próximas (PT)',
  academic: 'Glossário Médico',
};

export const DICTIONARY_SOURCE_LABELS: Record<DictionarySourceId, string> = {
  dicionario_aberto: 'Dicionário Aberto (PT)',
  free_dictionary: 'Free Dictionary API',
  datamuse: 'Datamuse Lexical (EN/ES)',
  mesh_glossary: 'MeSH / NLM (Saúde)',
};

export const DICTIONARY_POS_LABELS: Record<DictionaryPosFilter, string> = {
  all: 'Todas as classes',
  noun: 'Substantivo',
  verb: 'Verbo',
  adjective: 'Adjetivo',
  adverb: 'Advérbio',
  other: 'Outras classes',
};
