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
  type CustomEditableApp,
  type ExtensionAppOverride,
  type ExtensionCategory,
  type ExtensionId,
  type UserManagementAppOverride,
} from '../types/extensions';
import { isValidAppearanceTheme } from '../types/theme';
import { normalizeRedirectPrefix } from '../utils/linkUtils';
import { sanitizeUntrustedArticles } from '../utils/untrustedArticles';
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

  const validCategories = new Set<ExtensionCategory>([
    'search-engine',
    'importer',
    'security',
    'verification',
    'citation',
    'ui',
  ]);
  const extensionOverrides: Partial<Record<ExtensionId, ExtensionAppOverride>> = {};
  if (raw.extensionOverrides && typeof raw.extensionOverrides === 'object' && !Array.isArray(raw.extensionOverrides)) {
    for (const def of EXTENSION_REGISTRY) {
      const candidate = (raw.extensionOverrides as Record<string, unknown>)[def.id];
      if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
        const obj = candidate as Record<string, unknown>;
        const cleanOverride: ExtensionAppOverride = {};
        if (typeof obj.name === 'string' && obj.name.trim()) {
          cleanOverride.name = obj.name.trim().slice(0, 120);
        }
        if (typeof obj.description === 'string' && obj.description.trim()) {
          cleanOverride.description = obj.description.trim().slice(0, 500);
        }
        if (typeof obj.version === 'string' && obj.version.trim()) {
          cleanOverride.version = obj.version.trim().slice(0, 32);
        }
        if (obj.customConfig && typeof obj.customConfig === 'object' && !Array.isArray(obj.customConfig)) {
          cleanOverride.customConfig = obj.customConfig as Record<string, unknown>;
        }
        if (Object.keys(cleanOverride).length > 0) {
          extensionOverrides[def.id] = cleanOverride;
        }
      }
    }
  }

  const customExtensionApps: CustomEditableApp[] = [];
  if (Array.isArray(raw.customExtensionApps)) {
    for (const entry of raw.customExtensionApps.slice(0, 40)) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const item = entry as unknown as Record<string, unknown>;
      const id = typeof item.id === 'string' ? item.id.trim().slice(0, 64) : '';
      const name = typeof item.name === 'string' ? item.name.trim().slice(0, 120) : '';
      if (!id || !name) continue;
      customExtensionApps.push({
        id,
        name,
        description: typeof item.description === 'string' ? item.description.slice(0, 500) : '',
        version: typeof item.version === 'string' && item.version.trim() ? item.version.trim().slice(0, 32) : '1.0.0',
        category:
          typeof item.category === 'string' && validCategories.has(item.category as ExtensionCategory)
            ? (item.category as ExtensionCategory)
            : 'ui',
        enabled: typeof item.enabled === 'boolean' ? item.enabled : true,
        configJson:
          item.configJson && typeof item.configJson === 'object' && !Array.isArray(item.configJson)
            ? (item.configJson as Record<string, unknown>)
            : {},
        updatedAt: typeof item.updatedAt === 'string' ? item.updatedAt : new Date().toISOString(),
      });
    }
  }

  const userManagementApp: UserManagementAppOverride = {};
  if (raw.userManagementApp && typeof raw.userManagementApp === 'object' && !Array.isArray(raw.userManagementApp)) {
    const uObj = raw.userManagementApp as Record<string, unknown>;
    if (typeof uObj.name === 'string' && uObj.name.trim()) {
      userManagementApp.name = uObj.name.trim().slice(0, 120);
    }
    if (typeof uObj.description === 'string' && uObj.description.trim()) {
      userManagementApp.description = uObj.description.trim().slice(0, 500);
    }
    if (typeof uObj.version === 'string' && uObj.version.trim()) {
      userManagementApp.version = uObj.version.trim().slice(0, 32);
    }
    if (typeof uObj.requireBanReason === 'boolean') {
      userManagementApp.requireBanReason = uObj.requireBanReason;
    }
    if (typeof uObj.allowNewUserRecords === 'boolean') {
      userManagementApp.allowNewUserRecords = uObj.allowNewUserRecords;
    }
    if (
      typeof uObj.maxUsersPerQuery === 'number' &&
      Number.isFinite(uObj.maxUsersPerQuery)
    ) {
      userManagementApp.maxUsersPerQuery = Math.max(
        50,
        Math.min(1000, Math.round(uObj.maxUsersPerQuery)),
      );
    }
    if (uObj.customConfig && typeof uObj.customConfig === 'object' && !Array.isArray(uObj.customConfig)) {
      userManagementApp.customConfig = uObj.customConfig as Record<string, unknown>;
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
    extensionOverrides,
    customExtensionApps,
    userManagementApp,
    untrustedArticles: sanitizeUntrustedArticles(raw.untrustedArticles),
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
