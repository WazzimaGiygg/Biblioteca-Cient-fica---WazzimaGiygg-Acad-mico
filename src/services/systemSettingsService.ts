import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import {
  APP_UPDATE_CYCLE,
  EXTENSION_REGISTRY,
  createDefaultAdminSettings,
  createDefaultExtensionStates,
  type AdminSystemSettings,
  type ExtensionId,
} from '../types/extensions';

const SETTINGS_STORAGE_KEY = 'wazzimagiygg_wad08_settings_v1';
const SETTINGS_COLLECTION = 'system_settings';
const SETTINGS_DOC_ID = 'wad08_config';

function sanitizeSettings(raw: Partial<AdminSystemSettings> | null | undefined): AdminSystemSettings {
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
    strictBootGate: typeof raw.strictBootGate === 'boolean' ? raw.strictBootGate : defaults.strictBootGate,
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
    unifiedMaxPerRepo:
      typeof raw.unifiedMaxPerRepo === 'number' &&
      raw.unifiedMaxPerRepo >= 2 &&
      raw.unifiedMaxPerRepo <= 12
        ? raw.unifiedMaxPerRepo
        : defaults.unifiedMaxPerRepo,
    externalRedirectPrefix:
      typeof raw.externalRedirectPrefix === 'string' && raw.externalRedirectPrefix.startsWith('https://')
        ? raw.externalRedirectPrefix
        : defaults.externalRedirectPrefix,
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

export async function loadSettingsFromSystem(): Promise<{
  settings: AdminSystemSettings;
  syncedWithCloud: boolean;
}> {
  const local = readLocalSettings();
  try {
    const snap = await getDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID));
    if (snap.exists()) {
      const merged = sanitizeSettings(snap.data() as Partial<AdminSystemSettings>);
      writeLocalSettings(merged);
      return { settings: merged, syncedWithCloud: true };
    }
    return { settings: local, syncedWithCloud: false };
  } catch {
    // Fallback cleanly to local cached admin settings if Firestore collection isn't readable publicly
    return { settings: local, syncedWithCloud: false };
  }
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

  try {
    await setDoc(doc(db, SETTINGS_COLLECTION, SETTINGS_DOC_ID), sanitized, { merge: true });
    return { syncedWithCloud: true };
  } catch {
    return { syncedWithCloud: false };
  }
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
