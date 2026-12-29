import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  increment,
  serverTimestamp,
  writeBatch,
  deleteDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import {
  db,
  auth,
  ADMIN_UIDS,
  OperationType,
  buildFirestoreError,
} from '../firebase/config';
import type { Article, CookieConsent, NotificationItem } from '../types/academico';
import { safeToDate } from '../utils/formatters';
import { getImportedScholarArticles } from '../utils/scholarStorage';
import {
  buildDuplicateIndex,
  findDuplicateArticle,
  normalizeScholarDoi,
  registerArticleInIndex,
  type DuplicateIndex,
  type DuplicateMatchResult,
  type DuplicateReason,
} from '../utils/duplicateChecker';

export const SYSTEM_CONFIG_ARTICLE_DOC_ID = 'wad08-system-config';

export function isInternalSystemDoc(id: string, data?: Record<string, unknown>): boolean {
  if (id === SYSTEM_CONFIG_ARTICLE_DOC_ID) return true;
  if (!data) return false;
  return data.articleType === 'system_config' || data.uid === SYSTEM_CONFIG_ARTICLE_DOC_ID;
}

function mapDocToArticle(id: string, data: Record<string, unknown>): Article {
  return {
    id,
    uid: (typeof data.uid === 'string' && data.uid) || id,
    userId: typeof data.userId === 'string' ? data.userId : undefined,
    userEmail: typeof data.userEmail === 'string' ? data.userEmail : undefined,
    title: (typeof data.title === 'string' && data.title) || 'Sem título',
    description: typeof data.description === 'string' ? data.description : '',
    content: typeof data.formattedContent === 'string' ? data.formattedContent : '',
    formattedContent: typeof data.formattedContent === 'string' ? data.formattedContent : '',
    originalUrl: typeof data.originalUrl === 'string' ? data.originalUrl : '',
    authors: Array.isArray(data.authors) ? data.authors.map(String) : [],
    students: Array.isArray(data.students) ? data.students.map(String) : [],
    type: (typeof data.articleType === 'string' && data.articleType) || 'cientifico',
    language: (typeof data.language === 'string' && data.language) || 'pt-BR',
    status: (typeof data.status === 'string' && data.status) || 'published',
    views: typeof data.views === 'number' ? data.views : 0,
    shares: typeof data.shares === 'number' ? data.shares : 0,
    citation: typeof data.citation === 'string' ? data.citation : '',
    createdAt: safeToDate(data.createdAt ?? data.timestamp),
    lastModified: safeToDate(data.lastModified ?? data.timestamp),
    timestamp: safeToDate(data.timestamp),
    sources: Array.isArray(data.sources) ? data.sources.map(String) : [],
    keywords: Array.isArray(data.keywords) ? data.keywords.map(String) : undefined,
    doi: typeof data.doi === 'string' && data.doi ? data.doi : undefined,
    journal: typeof data.journal === 'string' && data.journal ? data.journal : undefined,
    volume: typeof data.volume === 'string' && data.volume ? data.volume : undefined,
    issue: typeof data.issue === 'string' && data.issue ? data.issue : undefined,
    pages: typeof data.pages === 'string' && data.pages ? data.pages : undefined,
    citedByCount: typeof data.citedByCount === 'number' ? data.citedByCount : undefined,
    openAlexId: typeof data.openAlexId === 'string' && data.openAlexId ? data.openAlexId : undefined,
    oaPdfUrl: typeof data.oaPdfUrl === 'string' && data.oaPdfUrl ? data.oaPdfUrl : undefined,
    sourceRepo: typeof data.sourceRepo === 'string' && data.sourceRepo ? data.sourceRepo : undefined,
    license: typeof data.license === 'string' && data.license ? data.license : undefined,
    referencedWorksCount:
      typeof data.referencedWorksCount === 'number' ? data.referencedWorksCount : undefined,
    relatedOpenAlexIds: Array.isArray(data.relatedOpenAlexIds)
      ? data.relatedOpenAlexIds.map(String)
      : undefined,
  };
}

export async function fetchUserAccessFlags(
  user: User,
): Promise<{
  isAdmin: boolean;
  isModerator: boolean;
  isBureaucrat: boolean;
  isBanned: boolean;
  banReason?: string;
}> {
  const isRoot = ADMIN_UIDS.includes(user.uid);
  let isAdmin = isRoot;
  let isModerator = false;
  let isBureaucrat = isRoot;
  let isBanned = false;
  let banReason: string | undefined;

  try {
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    if (userDoc.exists()) {
      const data = userDoc.data();
      const roleStr = typeof data.role === 'string' ? data.role.trim().toLowerCase() : '';
      if (data.isAdmin === true || roleStr === 'admin') isAdmin = true;
      if (
        data.isModerator === true ||
        roleStr === 'moderator' ||
        roleStr === 'moderador'
      ) {
        isModerator = true;
      }
      if (
        data.isBureaucrat === true ||
        roleStr === 'bureaucrat' ||
        roleStr === 'burocrata'
      ) {
        isBureaucrat = true;
      }
      if (data.isBanned === true || data.isBan === true) isBanned = true;
      if (typeof data.banReason === 'string' && data.banReason) {
        banReason = data.banReason;
      }
    }
  } catch (error) {
    console.warn('Could not read user flags from Firestore:', buildFirestoreError(error, OperationType.GET, `users/${user.uid}`).message);
  }

  return { isAdmin, isModerator, isBureaucrat, isBanned, banReason };
}

export async function signInWithGoogle(cookieConsent: CookieConsent | null): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  const user = result.user;

  const flags = await fetchUserAccessFlags(user);
  if (!flags.isBanned) {
    try {
      await setDoc(
        doc(db, 'users', user.uid),
        {
          email: user.email,
          displayName: user.displayName || (user.email ? user.email.split('@')[0] : 'Usuário'),
          photoURL: user.photoURL || null,
          createdAt: serverTimestamp(),
          isAdmin: flags.isAdmin,
          isBanned: false,
          cookiePreferences: cookieConsent,
        },
        { merge: true },
      );
    } catch (error) {
      console.warn('Unable to sync user profile:', buildFirestoreError(error, OperationType.WRITE, `users/${user.uid}`).message);
    }
  }

  return user;
}

export async function signInWithEmail(email: string, password: string): Promise<User> {
  const result = await signInWithEmailAndPassword(auth, email, password);
  return result.user;
}

export async function registerWithEmail(
  email: string,
  password: string,
  cookieConsent: CookieConsent | null,
): Promise<User> {
  const result = await createUserWithEmailAndPassword(auth, email, password);
  const user = result.user;

  try {
    await setDoc(doc(db, 'users', user.uid), {
      email: user.email,
      displayName: user.email ? user.email.split('@')[0] : 'Usuário',
      createdAt: serverTimestamp(),
      isAdmin: false,
      isBanned: false,
      cookiePreferences: cookieConsent,
    });
  } catch (error) {
    console.warn('Unable to create user profile doc:', buildFirestoreError(error, OperationType.WRITE, `users/${user.uid}`).message);
  }

  return user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function fetchAllArticles(): Promise<Article[]> {
  try {
    const q = query(collection(db, 'articlesdoc'), orderBy('lastModified', 'desc'));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .filter((d) => !isInternalSystemDoc(d.id, d.data() as Record<string, unknown>))
      .map((d) => mapDocToArticle(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    throw buildFirestoreError(error, OperationType.LIST, 'articlesdoc');
  }
}

export function subscribeArticlesRealtime(
  onUpdate: (items: Article[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'articlesdoc'), orderBy('lastModified', 'desc'), limit(250));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .filter((d) => !isInternalSystemDoc(d.id, d.data() as Record<string, unknown>))
        .map((d) => mapDocToArticle(d.id, d.data() as Record<string, unknown>));
      onUpdate(items);
    },
    (error) => {
      const wrapped = buildFirestoreError(error, OperationType.LIST, 'articlesdoc');
      console.warn('Realtime articles listener error:', wrapped.message);
      onError?.(wrapped);
    },
  );
}

export async function deleteArticleDoc(articleId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'articlesdoc', articleId));
  } catch (error) {
    throw buildFirestoreError(error, OperationType.DELETE, `articlesdoc/${articleId}`);
  }
}

export async function archiveArticleAsDraft(articleId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'articlesdoc', articleId), {
      status: 'draft',
      lastModified: serverTimestamp(),
    });
  } catch (error) {
    throw buildFirestoreError(error, OperationType.UPDATE, `articlesdoc/${articleId}`);
  }
}

export async function fetchArticleByUidOrId(uidOrId: string): Promise<Article | null> {
  if (!uidOrId || uidOrId === SYSTEM_CONFIG_ARTICLE_DOC_ID) return null;
  try {
    const q = query(collection(db, 'articlesdoc'), where('uid', '==', uidOrId), limit(1));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      const first = snapshot.docs[0];
      const data = first.data() as Record<string, unknown>;
      if (isInternalSystemDoc(first.id, data)) return null;
      return mapDocToArticle(first.id, data);
    }

    const byId = await getDoc(doc(db, 'articlesdoc', uidOrId));
    if (byId.exists()) {
      const data = byId.data() as Record<string, unknown>;
      if (isInternalSystemDoc(byId.id, data)) return null;
      return mapDocToArticle(byId.id, data);
    }

    const localImported = getImportedScholarArticles().find(
      (a) => a.uid === uidOrId || a.id === uidOrId,
    );
    if (localImported) {
      return localImported;
    }

    return null;
  } catch (error) {
    const localImported = getImportedScholarArticles().find(
      (a) => a.uid === uidOrId || a.id === uidOrId,
    );
    if (localImported) {
      return localImported;
    }
    throw buildFirestoreError(error, OperationType.GET, `articlesdoc/${uidOrId}`);
  }
}

export async function fetchArticleByDocId(articleId: string): Promise<Article | null> {
  if (!articleId || articleId === SYSTEM_CONFIG_ARTICLE_DOC_ID) return null;
  try {
    const snap = await getDoc(doc(db, 'articlesdoc', articleId));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    if (isInternalSystemDoc(snap.id, data)) return null;
    return mapDocToArticle(snap.id, data);
  } catch (error) {
    throw buildFirestoreError(error, OperationType.GET, `articlesdoc/${articleId}`);
  }
}

export async function incrementArticleViews(articleId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'articlesdoc', articleId), {
      views: increment(1),
    });
  } catch (error) {
    console.warn('Could not increment article views:', error);
  }
}

export interface SaveArticleInput {
  articleId?: string | null;
  uid: string;
  userId: string;
  userEmail: string | null;
  title: string;
  description: string;
  formattedContent: string;
  originalUrl: string;
  sources: string[];
  language: string;
  articleType: string;
  citation: string;
  authors: string[];
  students: string[];
  status: string;
  keywords?: string[];
  doi?: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  citedByCount?: number;
  openAlexId?: string;
  oaPdfUrl?: string;
  sourceRepo?: string;
  license?: string;
  referencedWorksCount?: number;
  relatedOpenAlexIds?: string[];
  publishedAt?: Date | null;
}

export async function saveArticleDoc(input: SaveArticleInput): Promise<string> {
  const basePayload: Record<string, unknown> = {
    userId: input.userId,
    userEmail: input.userEmail || '',
    title: input.title,
    description: input.description,
    formattedContent: input.formattedContent,
    originalUrl: input.originalUrl,
    sources: input.sources,
    language: input.language,
    articleType: input.articleType,
    citation: input.citation,
    authors: input.authors,
    students: input.students,
    status: input.status,
    uid: input.uid,
    lastModified: input.publishedAt ? input.publishedAt : serverTimestamp(),
  };

  if (input.keywords && input.keywords.length > 0) basePayload.keywords = input.keywords;
  if (input.doi) basePayload.doi = input.doi;
  if (input.journal) basePayload.journal = input.journal;
  if (input.volume) basePayload.volume = input.volume;
  if (input.issue) basePayload.issue = input.issue;
  if (input.pages) basePayload.pages = input.pages;
  if (typeof input.citedByCount === 'number') basePayload.citedByCount = input.citedByCount;
  if (input.openAlexId) basePayload.openAlexId = input.openAlexId;
  if (input.oaPdfUrl) basePayload.oaPdfUrl = input.oaPdfUrl;
  if (input.sourceRepo) basePayload.sourceRepo = input.sourceRepo;
  if (input.license) basePayload.license = input.license;
  if (typeof input.referencedWorksCount === 'number') {
    basePayload.referencedWorksCount = input.referencedWorksCount;
  }
  if (input.relatedOpenAlexIds && input.relatedOpenAlexIds.length > 0) {
    basePayload.relatedOpenAlexIds = input.relatedOpenAlexIds;
  }

  if (input.articleId) {
    const targetPath = `articlesdoc/${input.articleId}`;
    try {
      await updateDoc(doc(db, 'articlesdoc', input.articleId), basePayload);
      return input.articleId;
    } catch (error) {
      throw buildFirestoreError(error, OperationType.UPDATE, targetPath);
    }
  } else {
    try {
      const docRef = await addDoc(collection(db, 'articlesdoc'), {
        ...basePayload,
        timestamp: serverTimestamp(),
        createdAt: (input.publishedAt || new Date()).toISOString(),
        views: 0,
        shares: 0,
      });
      return docRef.id;
    } catch (error) {
      throw buildFirestoreError(error, OperationType.CREATE, 'articlesdoc');
    }
  }
}

export async function fetchFirestoreDuplicateIndex(): Promise<DuplicateIndex> {
  const items = await fetchAllArticles();
  return buildDuplicateIndex(items);
}

export async function findExistingDuplicateInFirestore(
  candidate: Pick<Article, 'title' | 'doi' | 'openAlexId' | 'pmid' | 'originalUrl' | 'uid'>,
  preloadedIndex?: DuplicateIndex,
): Promise<DuplicateMatchResult> {
  const index = preloadedIndex ?? (await fetchFirestoreDuplicateIndex());
  return findDuplicateArticle(candidate, index);
}

export interface ScholarFirestoreImportResult {
  id: string;
  skippedDuplicate: boolean;
  reason?: DuplicateReason;
}

export async function importScholarArticleToFirestore(
  article: Article,
  user: { uid: string; email: string | null },
  uid: string,
  preloadedIndex?: DuplicateIndex,
): Promise<ScholarFirestoreImportResult> {
  const index = preloadedIndex ?? (await fetchFirestoreDuplicateIndex());
  const duplicateCheck = findDuplicateArticle({ ...article, uid }, index);
  if (duplicateCheck.isDuplicate) {
    return {
      id: duplicateCheck.matchedArticle?.id || '',
      skippedDuplicate: true,
      reason: duplicateCheck.reason,
    };
  }

  const cleanDoi = normalizeScholarDoi(article.doi) || undefined;
  const pubDate = article.lastModified || article.createdAt || new Date();
  const formattedBody =
    article.formattedContent && article.formattedContent.trim().length > 0
      ? article.formattedContent
      : [
          article.description ? `<p>${article.description}</p>` : '',
          article.journal || cleanDoi
            ? `<h2>Metadados Bibliográficos</h2><ul>${
                article.journal ? `<li><strong>Periódico / Fonte:</strong> ${article.journal}</li>` : ''
              }${cleanDoi ? `<li><strong>DOI:</strong> ${cleanDoi}</li>` : ''}${
                article.volume ? `<li><strong>Volume / Fascículo:</strong> v. ${article.volume}${article.issue ? `(${article.issue})` : ''}</li>` : ''
              }${article.pages ? `<li><strong>Páginas:</strong> ${article.pages}</li>` : ''}${
                typeof article.citedByCount === 'number'
                  ? `<li><strong>Citações indexadas:</strong> ${article.citedByCount}</li>`
                  : ''
              }</ul>`
            : '',
          article.oaPdfUrl || article.originalUrl
            ? `<p><a href="${article.oaPdfUrl || article.originalUrl}" target="_blank" rel="noopener noreferrer">Acessar texto completo na fonte original</a></p>`
            : '',
        ]
          .filter(Boolean)
          .join('');

  const savedId = await saveArticleDoc({
    uid,
    userId: user.uid,
    userEmail: user.email,
    title: article.title,
    description: article.description.slice(0, 1200),
    formattedContent: formattedBody || '<p>Documento indexado no acervo científico.</p>',
    originalUrl: article.oaPdfUrl || article.originalUrl || '',
    sources: article.sources || [],
    language: article.language || 'pt-BR',
    articleType: article.type || 'cientifico',
    citation: article.citation || '',
    authors: article.authors,
    students: article.students || [],
    status: 'published',
    keywords: article.keywords,
    doi: cleanDoi,
    journal: article.journal,
    volume: article.volume,
    issue: article.issue,
    pages: article.pages,
    citedByCount: article.citedByCount,
    openAlexId: article.openAlexId,
    oaPdfUrl: article.oaPdfUrl,
    sourceRepo: article.sourceRepo || 'Google Acadêmico',
    license: article.license,
    referencedWorksCount: article.referencedWorksCount,
    relatedOpenAlexIds: article.relatedOpenAlexIds,
    publishedAt: pubDate,
  });

  registerArticleInIndex(index, {
    ...article,
    id: savedId,
    uid,
    doi: cleanDoi,
  });

  return {
    id: savedId,
    skippedDuplicate: false,
  };
}

export function subscribeUserNotifications(
  userId: string,
  onUpdate: (items: NotificationItem[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'notifications'),
    where('userId', '==', userId),
    orderBy('timestamp', 'desc'),
    limit(50),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: NotificationItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: typeof data.userId === 'string' ? data.userId : userId,
          titulo: typeof data.titulo === 'string' ? data.titulo : 'Notificação',
          mensagem: typeof data.mensagem === 'string' ? data.mensagem : '',
          lida: data.lida === true,
          timestamp: safeToDate(data.timestamp) || new Date(),
        };
      });
      onUpdate(items);
    },
    (error) => {
      const wrapped = buildFirestoreError(error, OperationType.LIST, 'notifications');
      console.warn('Notification listener error:', wrapped.message);
      onError?.(wrapped);
    },
  );
}

export async function markNotificationAsRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { lida: true });
  } catch (error) {
    throw buildFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

export async function markAllNotificationsAsRead(notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const id of notificationIds) {
      batch.update(doc(db, 'notifications', id), { lida: true });
    }
    await batch.commit();
  } catch (error) {
    throw buildFirestoreError(error, OperationType.WRITE, 'notifications');
  }
}
