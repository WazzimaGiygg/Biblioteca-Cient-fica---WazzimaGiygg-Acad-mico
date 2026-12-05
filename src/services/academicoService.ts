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
  };
}

export async function fetchUserAccessFlags(
  user: User,
): Promise<{ isAdmin: boolean; isBanned: boolean; banReason?: string }> {
  let isAdmin = ADMIN_UIDS.includes(user.uid);
  let isBanned = false;
  let banReason: string | undefined;

  try {
    const userDoc = await getDoc(doc(db, 'users', user.uid));
    if (userDoc.exists()) {
      const data = userDoc.data();
      if (data.isAdmin === true) isAdmin = true;
      if (data.isBanned === true || data.isBan === true) isBanned = true;
      if (typeof data.banReason === 'string' && data.banReason) {
        banReason = data.banReason;
      }
    }
  } catch (error) {
    console.warn('Could not read user flags from Firestore:', buildFirestoreError(error, OperationType.GET, `users/${user.uid}`).message);
  }

  return { isAdmin, isBanned, banReason };
}

export async function signInWithGoogle(cookieConsent: CookieConsent | null): Promise<User> {
  const provider = new GoogleAuthProvider();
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
    return snapshot.docs.map((d) => mapDocToArticle(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    throw buildFirestoreError(error, OperationType.LIST, 'articlesdoc');
  }
}

export async function fetchArticleByUidOrId(uidOrId: string): Promise<Article | null> {
  try {
    const q = query(collection(db, 'articlesdoc'), where('uid', '==', uidOrId), limit(1));
    const snapshot = await getDocs(q);
    if (!snapshot.empty) {
      const first = snapshot.docs[0];
      return mapDocToArticle(first.id, first.data() as Record<string, unknown>);
    }

    const byId = await getDoc(doc(db, 'articlesdoc', uidOrId));
    if (byId.exists()) {
      return mapDocToArticle(byId.id, byId.data() as Record<string, unknown>);
    }
    return null;
  } catch (error) {
    throw buildFirestoreError(error, OperationType.GET, `articlesdoc/${uidOrId}`);
  }
}

export async function fetchArticleByDocId(articleId: string): Promise<Article | null> {
  try {
    const snap = await getDoc(doc(db, 'articlesdoc', articleId));
    if (!snap.exists()) return null;
    return mapDocToArticle(snap.id, snap.data() as Record<string, unknown>);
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
}

export async function saveArticleDoc(input: SaveArticleInput): Promise<string> {
  const basePayload = {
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
    lastModified: serverTimestamp(),
  };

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
        createdAt: new Date().toISOString(),
        views: 0,
        shares: 0,
      });
      return docRef.id;
    } catch (error) {
      throw buildFirestoreError(error, OperationType.CREATE, 'articlesdoc');
    }
  }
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
