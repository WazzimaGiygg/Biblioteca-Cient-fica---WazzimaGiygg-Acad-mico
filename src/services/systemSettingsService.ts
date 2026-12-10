import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db } from '../firebase/config';
import {
  APP_UPDATE_CYCLE,
  EXTENSION_REGISTRY,
  createDefaultAdminSettings,
  createDefaultExtensionStates,
  type AdminSystemSettings,
  type ExtensionId,
} from '../types/extensions';
import { isValidAppearanceTheme } from '../types/theme';
import { normalizeRedirectPrefix } from '../utils/linkUtils';
import { SYSTEM_CONFIG_ARTICLE_DOC_ID } from './academicoService';

const SETTINGS_STORAGE_KEY = 'wazzimagiygg_wad08_settings_v1';
const SETTINGS_COLLECTION = 'articlesdoc';
const SETTINGS_DOC_ID = SYSTEM_CONFIG_ARTICLE_DOC_ID;

let backendApiDisabled = false;

function shouldUseBackendSettingsApi(): boolean {
  if (backendApiDisabled || typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host === 'localhost' || host === '127.0.0.1' || host.endsWith('.run.app');
}

export function sanitizeSettings(
  raw: Partial<AdminSystemSettings> | null | undefined,
): AdminSystemSettings {
  const defaults = createDefaultAdminSettings();
  if (!raw || typeof raw !== 'object') return defaults;

  const defaultStates = createDefaultExtensionStates();
  const mergedStates = { ...defaultStates };

  if (raw.extensionStates && typeof raw.extensionStates === 'object') {
    for (const def of EXTENSION_REGISTRY) {
      const val = raw.extensionStates[def.id];
      if (typeof val === 'boolean') {
        mergedStates[def.id] = def.required ? true : val;
      }
    }
  }

  return {
    version: APP_UPDATE_CYCLE,
    strictBootGate:
      typeof raw.strictBootGate === 'boolean' ? raw.strictBootGate : defaults.strictBootGate,
    simulateBootFailure:
      typeof raw.simulateBootFailure === 'boolean' ? raw.simulateBootFailure : false,
    realtimeStreamingUnified:
      typeof raw.realtimeStreamingUnified === 'boolean'
        ? raw.realtimeStreamingUnified
        : defaults.realtimeStreamingUnified,
    realtimeFirestoreSync:
      typeof raw.realtimeFirestoreSync === 'boolean'
        ? raw.realtimeFirestoreSync
        : defaults.realtimeFirestoreSync,
    autoRunDuplicateBotsOnLoad:
      typeof raw.autoRunDuplicateBotsOnLoad === 'boolean'
        ? raw.autoRunDuplicateBotsOnLoad
        : defaults.autoRunDuplicateBotsOnLoad,
    autoOpenAccessOnlyDefault:
      typeof raw.autoOpenAccessOnlyDefault === 'boolean'
        ? raw.autoOpenAccessOnlyDefault
        : defaults.autoOpenAccessOnlyDefault,
    defaultDataSource: raw.defaultDataSource || defaults.defaultDataSource,
    defaultTheme: isValidAppearanceTheme(raw.defaultTheme)
      ? raw.defaultTheme
      : defaults.defaultTheme,
    unifiedMaxPerRepo:
      typeof raw.unifiedMaxPerRepo === 'number' &&
      raw.unifiedMaxPerRepo >= 2 &&
      raw.unifiedMaxPerRepo <= 12
        ? raw.unifiedMaxPerRepo
        : defaults.unifiedMaxPerRepo,
    externalRedirectPrefix:
      normalizeRedirectPrefix(raw.externalRedirectPrefix) || defaults.externalRedirectPrefix,
    extensionStates: mergedStates,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : defaults.updatedAt,
    updatedByEmail: typeof raw.updatedByEmail === 'string' ? raw.updatedByEmail : undefined,
  };
}

function parseSettingsFromDocData(data: Record<string, unknown> | undefined): AdminSystemSettings | null {
  if (!data) return null;
  if (typeof data.formattedContent === 'string' && data.formattedContent.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(data.formattedContent) as Partial<AdminSystemSettings>;
      return sanitizeSettings(parsed);
    } catch {
      // Fall back to citation hint if JSON fails
    }
  }
  if (typeof data.citation === 'string' && isValidAppearanceTheme(data.citation)) {
    return sanitizeSettings({ defaultTheme: data.citation });
  }
  return null;
}

export function inspectLocalSettingsIntegrity(): {
  settings: AdminSystemSettings;
  integrityError: string | null;
} {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { settings: createDefaultAdminSettings(), integrityError: null };
    }
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        settings: createDefaultAdminSettings(),
        integrityError: 'Manifesto local de extensões corrompido (estrutura inválida).',
      };
    }
    const obj = parsed as Partial<AdminSystemSettings>;
    if (
      obj.extensionStates !== undefined &&
      (typeof obj.extensionStates !== 'object' ||
        obj.extensionStates === null ||
        Array.isArray(obj.extensionStates))
    ) {
      return {
        settings: createDefaultAdminSettings(),
        integrityError: 'Mapa local de extensões ausente ou malformado.',
      };
    }
    return { settings: sanitizeSettings(obj), integrityError: null };
  } catch {
    return {
      settings: createDefaultAdminSettings(),
      integrityError: 'Erro ao ler o manifesto local das extensões (JSON inválido).',
    };
  }
}

export function readLocalSettings(): AdminSystemSettings {
  return inspectLocalSettingsIntegrity().settings;
}

export function writeLocalSettings(settings: AdminSystemSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

function getTimeMs(iso: string | undefined): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export async function loadSettingsFromSystem(): Promise<{
  settings: AdminSystemSettings;
  syncedWithCloud: boolean;
  integrityError: string | null;
}> {
  const localInspection = inspectLocalSettingsIntegrity();
  const useBackend = shouldUseBackendSettingsApi();

  const [firestoreResult, serverResult] = await Promise.allSettled([
    getDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID)),
    useBackend
      ? fetch('/api/system/settings', { cache: 'no-store' }).then(async (r) => {
          if (r.status === 404) {
            backendApiDisabled = true;
            return null;
          }
          if (!r.ok) return null;
          const body = (await r.json()) as { settings?: Partial<AdminSystemSettings> | null };
          return body.settings || null;
        })
      : Promise.resolve(null),
  ]);

  const candidates: AdminSystemSettings[] = [];
  let synced = false;

  if (firestoreResult.status === 'fulfilled' && firestoreResult.value.exists()) {
    const parsed = parseSettingsFromDocData(
      firestoreResult.value.data() as Record<string, unknown>,
    );
    if (parsed) {
      candidates.push(parsed);
      synced = true;
    }
  }

  if (serverResult.status === 'fulfilled' && serverResult.value) {
    candidates.push(sanitizeSettings(serverResult.value));
    synced = true;
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => getTimeMs(b.updatedAt) - getTimeMs(a.updatedAt));
    const latestRemote = candidates[0];
    writeLocalSettings(latestRemote);
    return { settings: latestRemote, syncedWithCloud: synced, integrityError: null };
  }

  return {
    settings: localInspection.settings,
    syncedWithCloud: false,
    integrityError: localInspection.integrityError,
  };
}

export async function saveSettingsToSystem(
  next: AdminSystemSettings,
): Promise<{ syncedWithCloud: boolean }> {
  const sanitized = sanitizeSettings({
    ...next,
    version: APP_UPDATE_CYCLE,
    updatedAt: new Date().toISOString(),
  });
  writeLocalSettings(sanitized);

  const currentUser = auth.currentUser;
  let token = '';
  const useBackend = shouldUseBackendSettingsApi();
  if (useBackend && currentUser) {
    try {
      token = await currentUser.getIdToken();
    } catch {
      token = '';
    }
  }

  const firestorePayload: Record<string, unknown> = {
    uid: SETTINGS_DOC_ID,
    userId: currentUser?.uid || '',
    userEmail: currentUser?.email || sanitized.updatedByEmail || '',
    title: 'WazzimaGiygg WAD.08 System Settings',
    description: 'Configuração global do portal (tema padrão, extensões e buscadores).',
    formattedContent: JSON.stringify(sanitized),
    originalUrl: '',
    sources: [],
    language: 'pt-BR',
    articleType: 'system_config',
    citation: sanitized.defaultTheme,
    authors: ['WazzimaGiygg Admin'],
    students: [],
    status: 'published',
    lastModified: serverTimestamp(),
    timestamp: serverTimestamp(),
    createdAt: sanitized.updatedAt,
    views: 0,
    shares: 0,
  };

  const [firestoreRes, serverRes] = await Promise.allSettled([
    currentUser
      ? setDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID), firestorePayload, { merge: true })
      : Promise.reject(new Error('Usuário não autenticado no Firebase.')),
    useBackend && token
      ? fetch('/api/system/settings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(sanitized),
        }).then((r) => {
          if (r.status === 404) {
            backendApiDisabled = true;
          }
          return r.ok;
        })
      : Promise.resolve(false),
  ]);

  if (firestoreRes.status === 'rejected') {
    console.warn('Firestore global settings save failed:', firestoreRes.reason);
  }

  const firestoreOk = firestoreRes.status === 'fulfilled';
  const serverOk = serverRes.status === 'fulfilled' && serverRes.value === true;

  return { syncedWithCloud: firestoreOk || serverOk };
}

export function subscribeRemoteSystemSettings(
  onUpdate: (settings: AdminSystemSettings) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID),
    (snap) => {
      if (snap.exists()) {
        const parsed = parseSettingsFromDocData(snap.data() as Record<string, unknown>);
        if (parsed) {
          writeLocalSettings(parsed);
          onUpdate(parsed);
        }
      }
    },
    () => {
      // Ignore transient listener errors
    },
  );
}

export function getEnabledRepositoryModes(
  extensionStates: Record<ExtensionId, boolean>,
): Array<
  | 'scholar'
  | 'scielo'
  | 'global'
  | 'epmc'
  | 'doaj'
  | 'crossref'
  | 'arxiv'
  | 'zenodo'
  | 'plos'
  | 'hal'
> {
  const modes: Array<
    | 'scholar'
    | 'scielo'
    | 'global'
    | 'epmc'
    | 'doaj'
    | 'crossref'
    | 'arxiv'
    | 'zenodo'
    | 'plos'
    | 'hal'
  > = [];

  for (const def of EXTENSION_REGISTRY) {
    if (def.category === 'search-engine' && def.repoMode && extensionStates[def.id] !== false) {
      modes.push(def.repoMode as (typeof modes)[number]);
    }
  }
  return modes;
}
