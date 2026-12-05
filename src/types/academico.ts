export type Locale = 'pt-BR' | 'en-US' | 'es-ES';

export type ArticleType =
  | 'cientifico'
  | 'revisao'
  | 'monografia'
  | 'dissertacao'
  | 'tese'
  | 'noticia'
  | 'tutorial'
  | 'editorial'
  | 'opiniao'
  | 'entrevista';

export type ArticleLanguage = 'pt-BR' | 'en-US' | 'es-ES';

export type ArticleStatus = 'published' | 'draft';

export type SortOrder = 'recent' | 'oldest' | 'title' | 'views';

export type AppRoute =
  | { page: 'home' }
  | { page: 'articles' }
  | { page: 'view-article'; uid: string }
  | { page: 'add-article'; id?: string }
  | { page: 'privacy' };

export interface Article {
  id: string;
  uid: string;
  userId?: string;
  userEmail?: string;
  title: string;
  description: string;
  content: string;
  formattedContent?: string;
  originalUrl?: string;
  authors: string[];
  students: string[];
  type: ArticleType | string;
  language: ArticleLanguage | string;
  status: ArticleStatus | string;
  views: number;
  shares: number;
  citation: string;
  createdAt: Date | null;
  lastModified: Date | null;
  timestamp?: Date | null;
  sources: string[];
  keywords?: string[];
}

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  isAdmin: boolean;
  isBanned: boolean;
  banReason?: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  titulo: string;
  mensagem: string;
  lida: boolean;
  timestamp: Date | null;
}

export interface CookieConsent {
  essential: boolean;
  analytics: boolean;
  advertising: boolean;
  timestamp?: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error' | 'warning';
}
