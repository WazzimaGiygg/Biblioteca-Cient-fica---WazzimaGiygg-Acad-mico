export type ErrorReportCategory =
  | 'search'
  | 'reader'
  | 'editor'
  | 'import'
  | 'interface'
  | 'crash'
  | 'other';

export type ErrorReportStatus = 'open' | 'investigating' | 'resolved' | 'dismissed';

export interface UserErrorReportEntry {
  id: string;
  timestamp: string;
  category: ErrorReportCategory;
  status: ErrorReportStatus;
  description: string;
  errorMessage?: string;
  errorContext?: string;
  pageUrl?: string;
  searchQuery?: string;
  searchSource?: string;
  identified: boolean;
  reporterName?: string;
  reporterEmail?: string;
  reporterUid?: string;
  resolutionNote?: string;
  resolvedBy?: string;
  resolvedAt?: string;
  storageSource?: 'server' | 'firestore';
}

export interface UserErrorReportSubmitInput {
  category: ErrorReportCategory;
  description: string;
  errorMessage?: string;
  errorContext?: string;
  pageUrl?: string;
  searchQuery?: string;
  searchSource?: string;
  identify: boolean;
  reporterName?: string;
  reporterEmail?: string;
}

export interface ErrorReportPrefill {
  category?: ErrorReportCategory;
  description?: string;
  errorMessage?: string;
  errorContext?: string;
  pageUrl?: string;
  searchQuery?: string;
  searchSource?: string;
}

export interface UserErrorReportSummary {
  total: number;
  openCount: number;
  investigatingCount: number;
  resolvedCount: number;
  dismissedCount: number;
  last24hCount: number;
  byCategory: Record<ErrorReportCategory, number>;
}

export interface UserErrorReportFilters {
  status?: '' | ErrorReportStatus;
  category?: '' | ErrorReportCategory;
  q?: string;
  limit?: number;
}

export interface UserErrorReportsResponse {
  reports: UserErrorReportEntry[];
  totalCount: number;
  totalStored: number;
  summary: UserErrorReportSummary;
  storageSource: 'server' | 'firestore' | 'merged';
  permissionNotice?: string;
}

export const ERROR_REPORT_CATEGORY_LABELS: Record<ErrorReportCategory, string> = {
  search: 'Busca e Repositórios',
  reader: 'Leitor de Artigos',
  editor: 'Editor e Publicação',
  import: 'Importação e Citações',
  interface: 'Interface / Visual',
  crash: 'Erro Inesperado',
  other: 'Outro Problema',
};

export const ERROR_REPORT_STATUS_LABELS: Record<ErrorReportStatus, string> = {
  open: 'Aberto',
  investigating: 'Em análise',
  resolved: 'Resolvido',
  dismissed: 'Descartado',
};
