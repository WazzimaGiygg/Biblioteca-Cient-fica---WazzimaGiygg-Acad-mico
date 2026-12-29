export type FoundResultsOption = 'yes' | 'partial' | 'no';

export type SearchSpeedOption = 'fast' | 'normal' | 'slow';

export interface SatisfactionSurveyEntry {
  id: string;
  timestamp: string;
  /** Nota geral de 1 (muito insatisfeito) a 5 (muito satisfeito) */
  rating: 1 | 2 | 3 | 4 | 5;
  foundResults?: FoundResultsOption;
  speedRating?: SearchSpeedOption;
  comment: string;
  /** Contexto da pesquisa recém-realizada */
  searchQuery: string;
  searchSource: string;
  resultsCount?: number;
  /** Indica se o usuário optou por se identificar */
  identified: boolean;
  /** Preenchido apenas quando identified === true */
  respondentName?: string;
  respondentEmail?: string;
  respondentUid?: string;
  /** Origem técnica da gravação (apenas para exibição discreta no painel) */
  storageSource?: 'server' | 'firestore';
}

export interface SatisfactionSurveySubmitInput {
  rating: 1 | 2 | 3 | 4 | 5;
  foundResults?: FoundResultsOption;
  speedRating?: SearchSpeedOption;
  comment?: string;
  searchQuery?: string;
  searchSource?: string;
  resultsCount?: number;
  identify: boolean;
  respondentName?: string;
  respondentEmail?: string;
}

export interface SatisfactionSurveySummary {
  total: number;
  averageRating: number;
  satisfactionRate: number; // % de respostas 4 ou 5 estrelas
  identifiedCount: number;
  anonymousCount: number;
  last24hCount: number;
  foundYesCount: number;
  foundPartialCount: number;
  foundNoCount: number;
  ratingDistribution: Record<'1' | '2' | '3' | '4' | '5', number>;
  topSources: Array<{
    source: string;
    count: number;
    avgRating: number;
  }>;
}

export interface SatisfactionSurveyFilters {
  rating?: '' | '1' | '2' | '3' | '4' | '5';
  foundResults?: '' | FoundResultsOption;
  identification?: '' | 'identified' | 'anonymous';
  source?: string;
  q?: string;
  limit?: number;
}

export interface SatisfactionSurveysResponse {
  surveys: SatisfactionSurveyEntry[];
  totalCount: number;
  totalStored: number;
  summary: SatisfactionSurveySummary;
  storageSource: 'server' | 'firestore';
  permissionNotice?: string;
}
