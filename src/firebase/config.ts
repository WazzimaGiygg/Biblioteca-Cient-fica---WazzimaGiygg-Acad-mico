import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';

// Existing Firebase project configuration preserved from WazzimaGiygg/Academico
export const firebaseConfig = {
  apiKey: 'AIzaSyB9GkSqTIZ0kbVsba_WOdQeVAETrF9qna0',
  authDomain: 'wzzm-ce3fc.firebaseapp.com',
  projectId: 'wzzm-ce3fc',
  storageBucket: 'wzzm-ce3fc.appspot.com',
  messagingSenderId: '249427877153',
  appId: '1:249427877153:web:0e4297294794a5aadeb260',
};

export const ADMIN_UIDS: readonly string[] = [
  'sZxfMuOBPbXdR8nttVPXIN8QOOl1',
  '6aPqWVh8JVYL5NqEb78iDGPD7dH3',
];

const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const auth: Auth = getAuth(app);
export const db: Firestore = getFirestore(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function buildFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): Error {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  return new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore appears offline. Please check Firebase configuration.');
    }
  }
}
