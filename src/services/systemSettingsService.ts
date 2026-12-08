import { doc, getDoc, onSnapshot, setDoc, type Unsubscribe } from 'firebase/firestore';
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

const SETTINGS_STORAGE_KEY = 'wazzimagiygg_wad08_settings_v1';
const SETTINGS_COLLECTION = 'system_settings';
const SETTINGS_DOC_ID = 'wad08_config';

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

export function readLocalSettings(): AdminSystemSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultAdminSettings();
    return sanitizeSettings(JSON.parse(raw) as Partial<AdminSystemSettings>);
  } catch {
    return createDefaultAdminSettings();
  }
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
}> {
  const local = readLocalSettings();

  const [firestoreResult, serverResult] = await Promise.allSettled([
    getDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID)),
    fetch('/api/system/settings', { cache: 'no-store' }).then(async (r) => {
      if (!r.ok) return null;
      const body = (await r.json()) as { settings?: Partial<AdminSystemSettings> | null };
      return body.settings || null;
    }),
  ]);

  const candidates: AdminSystemSettings[] = [];
  let synced = false;

  if (firestoreResult.status === 'fulfilled' && firestoreResult.value.exists()) {
    candidates.push(sanitizeSettings(firestoreResult.value.data() as Partial<AdminSystemSettings>));
    synced = true;
  }

  if (serverResult.status === 'fulfilled' && serverResult.value) {
    candidates.push(sanitizeSettings(serverResult.value));
    synced = true;
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => getTimeMs(b.updatedAt) - getTimeMs(a.updatedAt));
    const latestRemote = candidates[0];
    writeLocalSettings(latestRemote);
    return { settings: latestRemote, syncedWithCloud: synced };
  }

  return { settings: local, syncedWithCloud: false };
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

  let token = '';
  try {
    token = (await auth.currentUser?.getIdToken()) || '';
  } catch {
    token = '';
  }

  const [firestoreRes, serverRes] = await Promise.allSettled([
    setDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID), sanitized, { merge: true }),
    token
      ? fetch('/api/system/settings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(sanitized),
        }).then((r) => r.ok)
      : Promise.resolve(false),
  ]);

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
        const merged = sanitizeSettings(snap.data() as Partial<AdminSystemSettings>);
        writeLocalSettings(merged);
        onUpdate(merged);
      }
    },
    () => {
      // Ignore permission errors if Firestore collection isn't publicly readable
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
