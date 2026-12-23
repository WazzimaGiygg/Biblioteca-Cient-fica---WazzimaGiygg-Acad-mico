import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { ADMIN_UIDS, db, OperationType, buildFirestoreError } from '../firebase/config';
import type { CookieConsent } from '../types/academico';
import { safeToDate } from '../utils/formatters';

export interface ManagedUserRecord {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string | null;
  isAdmin: boolean;
  isRootAdmin: boolean;
  isBanned: boolean;
  banReason: string;
  createdAt: Date | null;
  lastModified: Date | null;
  cookiePreferences: CookieConsent | null;
  lgpdRevokedAt: string | null;
  rawData: Record<string, unknown>;
}

export function isRootAdminUid(uid: string): boolean {
  return ADMIN_UIDS.includes(uid);
}

function mapDocToManagedUser(uid: string, data: Record<string, unknown>): ManagedUserRecord {
  const isRootAdmin = isRootAdminUid(uid);
  const email = typeof data.email === 'string' ? data.email : '';
  const displayName =
    typeof data.displayName === 'string' && data.displayName.trim()
      ? data.displayName.trim()
      : email
        ? email.split('@')[0]
        : uid;

  return {
    uid,
    email,
    displayName,
    photoURL: typeof data.photoURL === 'string' && data.photoURL ? data.photoURL : null,
    isAdmin: isRootAdmin || data.isAdmin === true,
    isRootAdmin,
    isBanned: data.isBanned === true || data.isBan === true,
    banReason: typeof data.banReason === 'string' ? data.banReason : '',
    createdAt: safeToDate(data.createdAt ?? data.timestamp),
    lastModified: safeToDate(data.lastModified ?? data.updatedAt),
    cookiePreferences:
      data.cookiePreferences && typeof data.cookiePreferences === 'object'
        ? (data.cookiePreferences as CookieConsent)
        : null,
    lgpdRevokedAt: typeof data.lgpdRevokedAt === 'string' ? data.lgpdRevokedAt : null,
    rawData: data,
  };
}

export async function fetchAllManagedUsers(maxUsers = 500): Promise<ManagedUserRecord[]> {
  try {
    const q = query(collection(db, 'users'), limit(maxUsers));
    const snapshot = await getDocs(q);
    const list = snapshot.docs.map((d) =>
      mapDocToManagedUser(d.id, d.data() as Record<string, unknown>),
    );
    list.sort((a, b) => {
      if (a.isRootAdmin !== b.isRootAdmin) return a.isRootAdmin ? -1 : 1;
      if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
      if (a.isBanned !== b.isBanned) return a.isBanned ? 1 : -1;
      return a.displayName.localeCompare(b.displayName, 'pt-BR', { sensitivity: 'base' });
    });
    return list;
  } catch (error) {
    throw buildFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function updateUserAdminRole(
  uid: string,
  nextIsAdmin: boolean,
  currentAdminUid?: string,
): Promise<void> {
  if (!uid.trim()) throw new Error('UID de usuário inválido.');
  if (isRootAdminUid(uid) && !nextIsAdmin) {
    throw new Error('Administradores raiz do sistema não podem ter privilégio removido.');
  }
  if (currentAdminUid && uid === currentAdminUid && !nextIsAdmin) {
    throw new Error('Você não pode remover seu próprio privilégio de administrador.');
  }

  try {
    await updateDoc(doc(db, 'users', uid), {
      isAdmin: nextIsAdmin,
      lastModified: serverTimestamp(),
    });
  } catch (error) {
    throw buildFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserBanStatus(
  uid: string,
  nextIsBanned: boolean,
  banReason?: string,
  currentAdminUid?: string,
): Promise<void> {
  if (!uid.trim()) throw new Error('UID de usuário inválido.');
  if (isRootAdminUid(uid) && nextIsBanned) {
    throw new Error('Administradores raiz do sistema não podem ser banidos.');
  }
  if (currentAdminUid && uid === currentAdminUid && nextIsBanned) {
    throw new Error('Você não pode banir sua própria conta.');
  }

  const cleanReason = (banReason || '').trim();
  try {
    await updateDoc(doc(db, 'users', uid), {
      isBanned: nextIsBanned,
      isBan: nextIsBanned,
      banReason: nextIsBanned ? cleanReason || 'Bloqueado pela administração.' : '',
      lastModified: serverTimestamp(),
    });
  } catch (error) {
    throw buildFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateUserDisplayName(uid: string, displayName: string): Promise<void> {
  const cleanName = displayName.trim();
  if (!uid.trim()) throw new Error('UID de usuário inválido.');
  if (!cleanName) throw new Error('Informe um nome de exibição válido.');
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: cleanName,
      lastModified: serverTimestamp(),
    });
  } catch (error) {
    throw buildFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function createManagedUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
}): Promise<void> {
  const cleanUid = params.uid.trim();
  const cleanEmail = params.email.trim();
  const cleanName = params.displayName.trim() || (cleanEmail ? cleanEmail.split('@')[0] : cleanUid);

  if (!cleanUid || cleanUid.includes('/')) {
    throw new Error('Informe um UID válido sem barras (/).');
  }
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Informe um endereço de e-mail válido.');
  }

  const ref = doc(db, 'users', cleanUid);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    throw new Error(`Já existe um registro de usuário com o UID "${cleanUid}".`);
  }

  try {
    await setDoc(ref, {
      email: cleanEmail,
      displayName: cleanName,
      photoURL: null,
      isAdmin: params.isAdmin,
      isBanned: false,
      isBan: false,
      banReason: '',
      createdAt: serverTimestamp(),
      lastModified: serverTimestamp(),
    });
  } catch (error) {
    throw buildFirestoreError(error, OperationType.CREATE, `users/${cleanUid}`);
  }
}

export async function deleteManagedUserProfile(
  uid: string,
  currentAdminUid?: string,
): Promise<void> {
  if (!uid.trim()) throw new Error('UID de usuário inválido.');
  if (isRootAdminUid(uid)) {
    throw new Error('Administradores raiz do sistema não podem ser excluídos.');
  }
  if (currentAdminUid && uid === currentAdminUid) {
    throw new Error('Você não pode excluir o registro da sua própria conta.');
  }

  try {
    await deleteDoc(doc(db, 'users', uid));
  } catch (error) {
    throw buildFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export async function sendNotificationToUser(
  userId: string,
  titulo: string,
  mensagem: string,
): Promise<void> {
  const cleanUid = userId.trim();
  const cleanTitle = titulo.trim();
  const cleanMsg = mensagem.trim();
  if (!cleanUid) throw new Error('UID de destinatário inválido.');
  if (!cleanTitle) throw new Error('Informe o título da notificação.');
  if (!cleanMsg) throw new Error('Informe a mensagem da notificação.');

  try {
    await addDoc(collection(db, 'notifications'), {
      userId: cleanUid,
      titulo: cleanTitle,
      mensagem: cleanMsg,
      lida: false,
      timestamp: serverTimestamp(),
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    throw buildFirestoreError(error, OperationType.CREATE, 'notifications');
  }
}
