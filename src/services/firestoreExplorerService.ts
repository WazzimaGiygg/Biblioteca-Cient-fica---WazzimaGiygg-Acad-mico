import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import { db, OperationType, buildFirestoreError } from '../firebase/config';
import {
  EXTENSION_REGISTRY,
  type AdminSystemSettings,
  type CustomEditableApp,
  type ExtensionCategory,
  type ExtensionId,
  type ExtensionLoadDiagnostic,
} from '../types/extensions';
import { safeToDate } from '../utils/formatters';

export type ExplorerItemKind = 'folder' | 'text-file' | 'editable-app';

export type ExplorerFileClassification =
  | 'Pasta'
  | 'Arquivo de Texto'
  | 'Arquivo de Aplicação Editável';

export interface CollectionFolderMeta {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  isVirtualSystem?: boolean;
  itemCount?: number | null;
}

export interface EditableAppPayload {
  id: string;
  name: string;
  description: string;
  version: string;
  category: ExtensionCategory;
  required: boolean;
  enabled: boolean;
  isCustom: boolean;
  repoMode?: string;
  statusText?: string;
  configJson: Record<string, unknown>;
}

export interface ExplorerEntry {
  id: string;
  /** Display filename in the OS browser (e.g. "sistema", "extensoes", "uid.json", "ext_theme_switcher.app") */
  name: string;
  /** Raw Firestore document ID, collection ID, or extension ID */
  rawId: string;
  kind: ExplorerItemKind;
  /** Explicit OS classification: "Pasta", "Arquivo de Texto", or "Arquivo de Aplicação Editável" */
  typeLabel: ExplorerFileClassification;
  /** Explicit MIME classification */
  mimeType: 'inode/directory' | 'text/plain';
  /** Full OS-like path (e.g. "/sistema/extensoes/extensoes/ext_theme_switcher.app") */
  path: string;
  /** Path segments */
  segments: string[];
  sizeBytes: number;
  modifiedAt: Date | null;
  previewSummary: string;
  textContent?: string;
  rawData?: Record<string, unknown>;
  isSystemProtected?: boolean;
  isVirtualSystem?: boolean;
  editableApp?: EditableAppPayload;
}

export interface DirectoryListingResult {
  path: string;
  segments: string[];
  folders: ExplorerEntry[];
  files: ExplorerEntry[];
  totalCount: number;
  isVirtualSystemArea: boolean;
}

export interface SystemDirectoryContext {
  settings: AdminSystemSettings;
  diagnostics: ExtensionLoadDiagnostic[];
}

const CUSTOM_ROOT_COLLECTIONS_KEY = 'wazzimagiygg_firestore_custom_collections_v1';
const CUSTOM_SUBCOLLECTIONS_KEY = 'wazzimagiygg_firestore_custom_subcollections_v1';

export const SYSTEM_ROOT_COLLECTIONS: CollectionFolderMeta[] = [
  {
    id: 'sistema',
    name: 'sistema',
    description: 'Pasta principal do sistema (contém a pasta de extensões e configurações).',
    isSystem: true,
    isVirtualSystem: true,
  },
  {
    id: 'articlesdoc',
    name: 'articlesdoc',
    description: 'Acervo de artigos científicos, metadados e configuração global WAD.08.',
    isSystem: true,
  },
  {
    id: 'users',
    name: 'users',
    description: 'Perfis de usuários, privilégios administrativos, banimentos e consentimentos LGPD.',
    isSystem: true,
  },
  {
    id: 'notifications',
    name: 'notifications',
    description: 'Notificações e alertas persistidos por usuário autenticado.',
    isSystem: true,
  },
  {
    id: 'test',
    name: 'test',
    description: 'Coleção de diagnóstico e verificação de conectividade com o Firestore.',
    isSystem: true,
  },
];

export const USER_MANAGEMENT_APP_ID = 'gestao_usuarios';

export function isVirtualSystemPath(segments: string[]): boolean {
  return segments.length > 0 && segments[0].toLowerCase() === 'sistema';
}

/**
 * Classifies any folder, extension app, or JSON/text file according to OS rules:
 * - Collections / system directories -> "Pasta"
 * - Extensions (.app / .app.json) -> "Arquivo de Aplicação Editável"
 * - JSON / TXT files -> "Arquivo de Texto"
 */
export function classifyAsOsType(
  kindOrFilename: 'folder' | 'collection' | 'editable-app' | 'extension' | string,
): {
  kind: ExplorerItemKind;
  typeLabel: ExplorerFileClassification;
  mimeType: 'inode/directory' | 'text/plain';
} {
  const normalized = kindOrFilename.trim().toLowerCase();
  if (normalized === 'folder' || normalized === 'collection') {
    return {
      kind: 'folder',
      typeLabel: 'Pasta',
      mimeType: 'inode/directory',
    };
  }
  if (
    normalized === 'editable-app' ||
    normalized === 'extension' ||
    normalized.endsWith('.app') ||
    normalized.endsWith('.app.json')
  ) {
    return {
      kind: 'editable-app',
      typeLabel: 'Arquivo de Aplicação Editável',
      mimeType: 'text/plain',
    };
  }
  return {
    kind: 'text-file',
    typeLabel: 'Arquivo de Texto',
    mimeType: 'text/plain',
  };
}

export function stripJsonOrTxtExtension(filename: string): string {
  return filename.trim().replace(/\.(app\.json|app|json|txt)$/i, '');
}

export function ensureJsonTextFilename(docId: string): string {
  const clean = docId.trim();
  return clean.toLowerCase().endsWith('.json') ? clean : `${clean}.json`;
}

export function ensureEditableAppFilename(extId: string): string {
  const clean = extId.trim();
  return clean.toLowerCase().endsWith('.app') ? clean : `${clean}.app`;
}

export function validateFirestoreDocId(rawId: string): string | null {
  const trimmed = rawId.trim();
  if (!trimmed) return 'Informe um nome/ID válido para o arquivo.';
  if (trimmed.includes('/')) return 'O nome do arquivo não pode conter barras (/).';
  if (trimmed === '.' || trimmed === '..') return 'Nome reservado inválido.';
  if (/^__.*__$/.test(trimmed)) {
    return 'IDs iniciados e terminados com "__" são reservados pelo Firestore.';
  }
  return null;
}

export function validateCollectionFolderName(rawName: string): string | null {
  const trimmed = rawName.trim();
  if (!trimmed) return 'Informe o nome da pasta (coleção).';
  if (trimmed.includes('/')) return 'Use um único nome de pasta sem barras (/).';
  if (/^__.*__$/.test(trimmed)) {
    return 'Nomes iniciados e terminados com "__" são reservados pelo Firestore.';
  }
  return null;
}

export function getCustomRootCollections(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_ROOT_COLLECTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
      .map((x) => x.trim());
  } catch {
    return [];
  }
}

export function registerCustomRootCollection(folderName: string): string[] {
  const clean = folderName.trim();
  if (!clean) return getCustomRootCollections();
  const isSystem = SYSTEM_ROOT_COLLECTIONS.some((c) => c.id.toLowerCase() === clean.toLowerCase());
  if (isSystem) return getCustomRootCollections();
  const current = getCustomRootCollections();
  if (!current.includes(clean)) {
    const next = [...current, clean];
    try {
      localStorage.setItem(CUSTOM_ROOT_COLLECTIONS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
    return next;
  }
  return current;
}

export function removeCustomRootCollection(folderName: string): string[] {
  const next = getCustomRootCollections().filter((name) => name !== folderName);
  try {
    localStorage.setItem(CUSTOM_ROOT_COLLECTIONS_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function getRegisteredSubcollections(docPathKey: string): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_SUBCOLLECTIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const list = parsed?.[docPathKey];
    if (!Array.isArray(list)) return [];
    return list.filter((x): x is string => typeof x === 'string' && x.trim().length > 0);
  } catch {
    return [];
  }
}

export function registerSubcollection(docPathKey: string, subName: string): string[] {
  const cleanSub = subName.trim();
  if (!cleanSub) return getRegisteredSubcollections(docPathKey);
  try {
    const raw = localStorage.getItem(CUSTOM_SUBCOLLECTIONS_KEY);
    const map: Record<string, string[]> = raw ? (JSON.parse(raw) as Record<string, string[]>) : {};
    const existing = Array.isArray(map[docPathKey]) ? map[docPathKey] : [];
    if (!existing.includes(cleanSub)) {
      map[docPathKey] = [...existing, cleanSub];
      localStorage.setItem(CUSTOM_SUBCOLLECTIONS_KEY, JSON.stringify(map));
    }
    return map[docPathKey];
  } catch {
    return [];
  }
}

export function serializeFirestoreValue(value: unknown, depth = 0): unknown {
  if (depth > 16) return '[Max Depth]';
  if (value === null || value === undefined) return value ?? null;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return String(value);
    }
  }
  if (
    typeof value === 'object' &&
    'seconds' in value &&
    'nanoseconds' in value &&
    typeof (value as { seconds: unknown }).seconds === 'number'
  ) {
    const d = safeToDate(value);
    return d ? d.toISOString() : value;
  }
  if (
    typeof value === 'object' &&
    'latitude' in value &&
    'longitude' in value &&
    typeof (value as { latitude: unknown }).latitude === 'number' &&
    typeof (value as { longitude: unknown }).longitude === 'number'
  ) {
    const gp = value as { latitude: number; longitude: number };
    return { latitude: gp.latitude, longitude: gp.longitude };
  }
  if (
    typeof value === 'object' &&
    'path' in value &&
    'firestore' in value &&
    typeof (value as { path: unknown }).path === 'string'
  ) {
    return (value as { path: string }).path;
  }
  if (Array.isArray(value)) {
    return value.map((item) => serializeFirestoreValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (typeof v !== 'function' && v !== undefined) {
        out[k] = serializeFirestoreValue(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function serializeDocDataAsJsonText(data: DocumentData): string {
  const plain = serializeFirestoreValue(data);
  return JSON.stringify(plain, null, 2);
}

export function getUtf8ByteSize(text: string): number {
  return new Blob([text]).size;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function buildDocPreviewSummary(collectionName: string, id: string, data: Record<string, unknown>): string {
  if (collectionName === 'articlesdoc') {
    if (id === 'wad08-system-config') {
      return 'Configuração Global do Portal (WAD.08 · Arquivo Texto JSON)';
    }
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    const status = typeof data.status === 'string' ? data.status : '';
    const author = Array.isArray(data.authors) && data.authors[0] ? String(data.authors[0]) : '';
    return [title || 'Sem título', author, status].filter(Boolean).join(' · ');
  }
  if (collectionName === 'users') {
    const email = typeof data.email === 'string' ? data.email : '';
    const displayName = typeof data.displayName === 'string' ? data.displayName : '';
    const flags = [data.isAdmin === true ? 'Admin' : null, data.isBanned === true ? 'Banido' : null]
      .filter(Boolean)
      .join(', ');
    return [displayName || email || id, email && displayName ? email : '', flags]
      .filter(Boolean)
      .join(' · ');
  }
  if (collectionName === 'notifications') {
    const titulo = typeof data.titulo === 'string' ? data.titulo : '';
    const msg = typeof data.mensagem === 'string' ? data.mensagem : '';
    return [titulo, msg].filter(Boolean).join(' — ') || 'Notificação';
  }
  const keys = Object.keys(data).slice(0, 4);
  return keys.length > 0 ? `Campos: ${keys.join(', ')}` : 'Documento vazio ({})';
}

function buildBuiltInExtensionEntries(systemCtx: SystemDirectoryContext): ExplorerEntry[] {
  const { settings, diagnostics } = systemCtx;
  const classifiedApp = classifyAsOsType('editable-app');
  const modifiedAt = safeToDate(settings.updatedAt) || new Date();

  const builtInEntries: ExplorerEntry[] = EXTENSION_REGISTRY.map((ext) => {
    const override = settings.extensionOverrides?.[ext.id];
    const diag = diagnostics.find((d) => d.id === ext.id);
    const enabled = ext.required ? true : settings.extensionStates[ext.id] !== false;
    const resolvedName = override?.name || ext.name;
    const resolvedDescription = override?.description || ext.description;
    const resolvedVersion = override?.version || ext.version;

    const appConfigJson: Record<string, unknown> = {
      id: ext.id,
      name: resolvedName,
      description: resolvedDescription,
      version: resolvedVersion,
      category: ext.category,
      required: ext.required,
      enabled,
      ...(ext.repoMode ? { repoMode: ext.repoMode } : {}),
      ...(ext.id === 'ext_link_guard'
        ? { externalRedirectPrefix: settings.externalRedirectPrefix }
        : {}),
      ...(ext.id === 'ext_theme_switcher' ? { defaultTheme: settings.defaultTheme } : {}),
      ...(ext.id === 'ext_realtime_unified'
        ? {
            realtimeStreamingUnified: settings.realtimeStreamingUnified,
            unifiedMaxPerRepo: settings.unifiedMaxPerRepo,
          }
        : {}),
      ...(ext.id === 'ext_duplicate_bots'
        ? { autoRunDuplicateBotsOnLoad: settings.autoRunDuplicateBotsOnLoad }
        : {}),
      ...(override?.customConfig ? { customConfig: override.customConfig } : {}),
    };

    const textContent = JSON.stringify(appConfigJson, null, 2);
    const fileName = ensureEditableAppFilename(ext.id);

    return {
      id: `app:${ext.id}`,
      name: fileName,
      rawId: ext.id,
      kind: classifiedApp.kind,
      typeLabel: classifiedApp.typeLabel,
      mimeType: classifiedApp.mimeType,
      path: `/sistema/extensoes/extensoes/${fileName}`,
      segments: ['sistema', 'extensoes', 'extensoes', fileName],
      sizeBytes: getUtf8ByteSize(textContent),
      modifiedAt,
      previewSummary: `${resolvedName} · v${resolvedVersion} · ${enabled ? 'Ativa' : 'Inativa'}${
        ext.required ? ' (Obrigatória)' : ''
      }`,
      textContent,
      rawData: appConfigJson,
      isSystemProtected: ext.required,
      isVirtualSystem: true,
      editableApp: {
        id: ext.id,
        name: resolvedName,
        description: resolvedDescription,
        version: resolvedVersion,
        category: ext.category,
        required: ext.required,
        enabled,
        isCustom: false,
        repoMode: ext.repoMode,
        statusText: diag?.statusText || (enabled ? `Ativa (${resolvedVersion})` : 'Inativa'),
        configJson: override?.customConfig || {},
      },
    };
  });

  const customApps: CustomEditableApp[] = settings.customExtensionApps || [];
  const customEntries: ExplorerEntry[] = customApps.map((app) => {
    const appManifest: Record<string, unknown> = {
      id: app.id,
      name: app.name,
      description: app.description,
      version: app.version,
      category: app.category,
      required: false,
      enabled: app.enabled,
      isCustom: true,
      customConfig: app.configJson || {},
    };
    const textContent = JSON.stringify(appManifest, null, 2);
    const fileName = ensureEditableAppFilename(app.id);
    return {
      id: `app:custom:${app.id}`,
      name: fileName,
      rawId: app.id,
      kind: classifiedApp.kind,
      typeLabel: classifiedApp.typeLabel,
      mimeType: classifiedApp.mimeType,
      path: `/sistema/extensoes/extensoes/${fileName}`,
      segments: ['sistema', 'extensoes', 'extensoes', fileName],
      sizeBytes: getUtf8ByteSize(textContent),
      modifiedAt: safeToDate(app.updatedAt) || modifiedAt,
      previewSummary: `${app.name} · v${app.version} · ${app.enabled ? 'Ativa' : 'Inativa'} (Personalizada)`,
      textContent,
      rawData: appManifest,
      isSystemProtected: false,
      isVirtualSystem: true,
      editableApp: {
        id: app.id,
        name: app.name,
        description: app.description,
        version: app.version,
        category: app.category,
        required: false,
        enabled: app.enabled,
        isCustom: true,
        statusText: app.enabled ? `Ativa (${app.version})` : 'Desativada',
        configJson: app.configJson || {},
      },
    };
  });

  return [...builtInEntries, ...customEntries];
}

export function buildUserManagementAppEntry(systemCtx: SystemDirectoryContext): ExplorerEntry {
  const { settings } = systemCtx;
  const appClass = classifyAsOsType('editable-app');
  const updatedDate = safeToDate(settings.updatedAt) || new Date();
  const override = settings.userManagementApp || {};
  const resolvedName = override.name || 'Gestão de Usuários';
  const resolvedDescription =
    override.description ||
    'Aplicação editável de administração de usuários (/users): papéis, banimentos, notificações e limites de consulta.';
  const resolvedVersion = override.version || '1.0.0';
  const requireBanReason = override.requireBanReason === true;
  const allowNewUserRecords = override.allowNewUserRecords !== false;
  const maxUsersPerQuery =
    typeof override.maxUsersPerQuery === 'number' ? override.maxUsersPerQuery : 500;
  const fileName = ensureEditableAppFilename(USER_MANAGEMENT_APP_ID);

  const manifest: Record<string, unknown> = {
    id: USER_MANAGEMENT_APP_ID,
    name: resolvedName,
    description: resolvedDescription,
    version: resolvedVersion,
    category: 'security',
    required: true,
    enabled: true,
    collection: 'users',
    requireBanReason,
    allowNewUserRecords,
    maxUsersPerQuery,
    customConfig: override.customConfig || {},
  };

  const textContent = JSON.stringify(manifest, null, 2);

  return {
    id: `app:system:${USER_MANAGEMENT_APP_ID}`,
    name: fileName,
    rawId: USER_MANAGEMENT_APP_ID,
    kind: appClass.kind,
    typeLabel: appClass.typeLabel,
    mimeType: appClass.mimeType,
    path: `/sistema/${fileName}`,
    segments: ['sistema', fileName],
    sizeBytes: getUtf8ByteSize(textContent),
    modifiedAt: updatedDate,
    previewSummary: `${resolvedName} · v${resolvedVersion} · Ativa (Coleção /users)`,
    textContent,
    rawData: manifest,
    isSystemProtected: true,
    isVirtualSystem: true,
    editableApp: {
      id: USER_MANAGEMENT_APP_ID,
      name: resolvedName,
      description: resolvedDescription,
      version: resolvedVersion,
      category: 'security',
      required: true,
      enabled: true,
      isCustom: false,
      statusText: `Ativa (${resolvedVersion})`,
      configJson: override.customConfig || {},
    },
  };
}

function listVirtualSystemDirectory(
  segments: string[],
  systemCtx: SystemDirectoryContext,
): DirectoryListingResult {
  const folderClass = classifyAsOsType('folder');
  const textClass = classifyAsOsType('.json');
  const totalExtensions =
    EXTENSION_REGISTRY.length + (systemCtx.settings.customExtensionApps?.length || 0);
  const updatedDate = safeToDate(systemCtx.settings.updatedAt) || new Date();

  // /sistema
  if (segments.length === 1) {
    const folders: ExplorerEntry[] = [
      {
        id: 'folder:sistema/extensoes',
        name: 'extensoes',
        rawId: 'extensoes',
        kind: folderClass.kind,
        typeLabel: folderClass.typeLabel,
        mimeType: folderClass.mimeType,
        path: '/sistema/extensoes',
        segments: ['sistema', 'extensoes'],
        sizeBytes: 1,
        modifiedAt: updatedDate,
        previewSummary: 'Pasta de extensões (contém a pasta das extensões editáveis)',
        isSystemProtected: true,
        isVirtualSystem: true,
      },
    ];

    const userManagementAppEntry = buildUserManagementAppEntry(systemCtx);
    const configText = JSON.stringify(systemCtx.settings, null, 2);
    const files: ExplorerEntry[] = [
      userManagementAppEntry,
      {
        id: 'virtual:sistema/config-sistema.json',
        name: 'config-sistema.json',
        rawId: 'config-sistema',
        kind: textClass.kind,
        typeLabel: textClass.typeLabel,
        mimeType: textClass.mimeType,
        path: '/sistema/config-sistema.json',
        segments: ['sistema', 'config-sistema.json'],
        sizeBytes: getUtf8ByteSize(configText),
        modifiedAt: updatedDate,
        previewSummary: 'Configurações globais WAD.08 (Arquivo Texto JSON sincronizado)',
        textContent: configText,
        rawData: systemCtx.settings as unknown as Record<string, unknown>,
        isSystemProtected: true,
        isVirtualSystem: true,
      },
    ];

    return {
      path: '/sistema',
      segments: ['sistema'],
      folders,
      files,
      totalCount: folders.length + files.length,
      isVirtualSystemArea: true,
    };
  }

  // /sistema/extensoes -> contains inner folder "extensoes" ("pasta das extensões dentro da pasta de extensões")
  if (segments.length === 2 && segments[1].toLowerCase() === 'extensoes') {
    const folders: ExplorerEntry[] = [
      {
        id: 'folder:sistema/extensoes/extensoes',
        name: 'extensoes',
        rawId: 'extensoes',
        kind: folderClass.kind,
        typeLabel: folderClass.typeLabel,
        mimeType: folderClass.mimeType,
        path: '/sistema/extensoes/extensoes',
        segments: ['sistema', 'extensoes', 'extensoes'],
        sizeBytes: totalExtensions,
        modifiedAt: updatedDate,
        previewSummary: `Pasta das extensões (${totalExtensions} arquivos de aplicações editáveis)`,
        isSystemProtected: true,
        isVirtualSystem: true,
      },
    ];

    return {
      path: '/sistema/extensoes',
      segments: ['sistema', 'extensoes'],
      folders,
      files: [],
      totalCount: folders.length,
      isVirtualSystemArea: true,
    };
  }

  // /sistema/extensoes/extensoes -> contains all extensions as Editable App Files
  if (
    segments.length >= 3 &&
    segments[1].toLowerCase() === 'extensoes' &&
    segments[2].toLowerCase() === 'extensoes'
  ) {
    const files = buildBuiltInExtensionEntries(systemCtx);
    return {
      path: '/sistema/extensoes/extensoes',
      segments: ['sistema', 'extensoes', 'extensoes'],
      folders: [],
      files,
      totalCount: files.length,
      isVirtualSystemArea: true,
    };
  }

  return {
    path: `/${segments.join('/')}`,
    segments,
    folders: [],
    files: [],
    totalCount: 0,
    isVirtualSystemArea: true,
  };
}

export async function listAllRootFolders(
  withCounts = true,
  systemCtx?: SystemDirectoryContext,
): Promise<ExplorerEntry[]> {
  const custom = getCustomRootCollections();
  const seen = new Set<string>();
  const allMeta: CollectionFolderMeta[] = [];

  for (const sys of SYSTEM_ROOT_COLLECTIONS) {
    seen.add(sys.id);
    allMeta.push(sys);
  }
  for (const name of custom) {
    if (!seen.has(name)) {
      seen.add(name);
      allMeta.push({
        id: name,
        name,
        description: 'Pasta personalizada (coleção Firestore)',
        isSystem: false,
      });
    }
  }

  const counts = new Map<string, number>();
  counts.set('sistema', 3); // 'extensoes' folder + 'gestao_usuarios.app' + 'config-sistema.json'

  if (withCounts) {
    await Promise.all(
      allMeta
        .filter((m) => !m.isVirtualSystem)
        .map(async (colMeta) => {
          try {
            const snap = await getCountFromServer(collection(db, colMeta.id));
            counts.set(colMeta.id, snap.data().count);
          } catch {
            // Non-fatal if rules restrict count or collection is empty
          }
        }),
    );
  }

  const extCount =
    EXTENSION_REGISTRY.length + (systemCtx?.settings.customExtensionApps?.length || 0);

  return allMeta.map((colMeta) => {
    const count = counts.get(colMeta.id);
    const classified = classifyAsOsType('folder');
    return {
      id: `folder:${colMeta.id}`,
      name: colMeta.name,
      rawId: colMeta.id,
      kind: classified.kind,
      typeLabel: classified.typeLabel,
      mimeType: classified.mimeType,
      path: `/${colMeta.id}`,
      segments: [colMeta.id],
      sizeBytes: typeof count === 'number' ? count : 0,
      modifiedAt:
        colMeta.id === 'sistema' && systemCtx?.settings.updatedAt
          ? safeToDate(systemCtx.settings.updatedAt)
          : null,
      previewSummary:
        colMeta.id === 'sistema'
          ? `Pasta principal · gestao_usuarios.app + extensoes/extensoes (${extCount} apps)`
          : typeof count === 'number'
            ? `${colMeta.description} (${count} arquivo(s) texto)`
            : colMeta.description,
      isSystemProtected: colMeta.isSystem,
      isVirtualSystem: colMeta.isVirtualSystem,
    };
  });
}

function getCollectionRefFromSegments(segments: string[]) {
  if (segments.length === 1) {
    return collection(db, segments[0]);
  }
  const [first, ...rest] = segments;
  return collection(db, first, ...rest);
}

function getDocRefFromSegments(collectionSegments: string[], docId: string) {
  const [first, ...rest] = [...collectionSegments, docId];
  return doc(db, first, ...rest);
}

export async function listExplorerDirectory(
  segments: string[],
  maxDocs = 300,
  systemCtx?: SystemDirectoryContext,
): Promise<DirectoryListingResult> {
  if (segments.length === 0) {
    const folders = await listAllRootFolders(true, systemCtx);
    return {
      path: '/',
      segments: [],
      folders,
      files: [],
      totalCount: folders.length,
      isVirtualSystemArea: false,
    };
  }

  if (isVirtualSystemPath(segments) && systemCtx) {
    return listVirtualSystemDirectory(segments, systemCtx);
  }

  if (segments.length === 1) {
    registerCustomRootCollection(segments[0]);
  }

  const colPath = segments.join('/');
  try {
    const colRef = getCollectionRefFromSegments(segments);
    const q = query(colRef, limit(maxDocs));
    const snapshot = await getDocs(q);
    const collectionName = segments[segments.length - 1];
    const classifiedFile = classifyAsOsType('.json');
    const classifiedFolder = classifyAsOsType('folder');

    const files: ExplorerEntry[] = [];
    const subFolderEntries: ExplorerEntry[] = [];
    const seenSubPaths = new Set<string>();

    for (const d of snapshot.docs) {
      const rawData = d.data() as Record<string, unknown>;
      const textContent = serializeDocDataAsJsonText(rawData);
      const sizeBytes = getUtf8ByteSize(textContent);
      const modifiedAt =
        safeToDate(rawData.lastModified) ||
        safeToDate(rawData.updatedAt) ||
        safeToDate(rawData.timestamp) ||
        safeToDate(rawData.createdAt);

      const isProtected =
        (collectionName === 'articlesdoc' && d.id === 'wad08-system-config') ||
        collectionName === 'test';

      files.push({
        id: `doc:${colPath}/${d.id}`,
        name: ensureJsonTextFilename(d.id),
        rawId: d.id,
        kind: classifiedFile.kind,
        typeLabel: classifiedFile.typeLabel,
        mimeType: classifiedFile.mimeType,
        path: `/${colPath}/${ensureJsonTextFilename(d.id)}`,
        segments: [...segments, d.id],
        sizeBytes,
        modifiedAt,
        previewSummary: buildDocPreviewSummary(collectionName, d.id, rawData),
        textContent,
        rawData,
        isSystemProtected: isProtected,
      });

      const docPathKey = `${colPath}/${d.id}`;
      const subNames = getRegisteredSubcollections(docPathKey);
      for (const subName of subNames) {
        const subFullPath = `/${docPathKey}/${subName}`;
        if (!seenSubPaths.has(subFullPath)) {
          seenSubPaths.add(subFullPath);
          subFolderEntries.push({
            id: `folder:${subFullPath}`,
            name: `${d.id}/${subName}`,
            rawId: subName,
            kind: classifiedFolder.kind,
            typeLabel: classifiedFolder.typeLabel,
            mimeType: classifiedFolder.mimeType,
            path: subFullPath,
            segments: [...segments, d.id, subName],
            sizeBytes: 0,
            modifiedAt: null,
            previewSummary: `Subcoleção em ${docPathKey}`,
          });
        }
      }
    }

    files.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));
    subFolderEntries.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));

    return {
      path: `/${colPath}`,
      segments,
      folders: subFolderEntries,
      files,
      totalCount: subFolderEntries.length + files.length,
      isVirtualSystemArea: false,
    };
  } catch (error) {
    throw buildFirestoreError(error, OperationType.LIST, colPath);
  }
}

export function parseJsonTextContent(rawText: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(rawText);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('O conteúdo JSON do arquivo texto deve ser um objeto { ... }.');
  }
  return parsed as Record<string, unknown>;
}

export async function saveTextFileToFirestore(
  collectionSegments: string[],
  docId: string,
  rawText: string,
  touchLastModified = true,
): Promise<ExplorerEntry> {
  const idError = validateFirestoreDocId(docId);
  if (idError) throw new Error(idError);

  const payload = parseJsonTextContent(rawText);
  const nextPayload: Record<string, unknown> = { ...payload };
  if (touchLastModified) {
    nextPayload.lastModified = serverTimestamp();
  }

  const ref = getDocRefFromSegments(collectionSegments, docId);
  const pathStr = [...collectionSegments, docId].join('/');
  try {
    await setDoc(ref, nextPayload);
    const updatedSnap = await getDoc(ref);
    const finalData = (updatedSnap.data() || payload) as Record<string, unknown>;
    const textContent = serializeDocDataAsJsonText(finalData);
    const collectionName = collectionSegments[collectionSegments.length - 1];
    const classified = classifyAsOsType('.json');
    return {
      id: `doc:${pathStr}`,
      name: ensureJsonTextFilename(docId),
      rawId: docId,
      kind: classified.kind,
      typeLabel: classified.typeLabel,
      mimeType: classified.mimeType,
      path: `/${collectionSegments.join('/')}/${ensureJsonTextFilename(docId)}`,
      segments: [...collectionSegments, docId],
      sizeBytes: getUtf8ByteSize(textContent),
      modifiedAt:
        safeToDate(finalData.lastModified) ||
        safeToDate(finalData.updatedAt) ||
        new Date(),
      previewSummary: buildDocPreviewSummary(collectionName, docId, finalData),
      textContent,
      rawData: finalData,
      isSystemProtected:
        (collectionName === 'articlesdoc' && docId === 'wad08-system-config') ||
        collectionName === 'test',
    };
  } catch (error) {
    throw buildFirestoreError(error, OperationType.WRITE, pathStr);
  }
}

export async function createTextFileInFirestore(
  collectionSegments: string[],
  filenameOrId: string,
  rawText: string,
): Promise<ExplorerEntry> {
  const cleanId = stripJsonOrTxtExtension(filenameOrId);
  const payload = parseJsonTextContent(rawText);

  if (cleanId) {
    const idError = validateFirestoreDocId(cleanId);
    if (idError) throw new Error(idError);
    const ref = getDocRefFromSegments(collectionSegments, cleanId);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      throw new Error(`Já existe um arquivo texto "${ensureJsonTextFilename(cleanId)}" nesta pasta.`);
    }
    return saveTextFileToFirestore(collectionSegments, cleanId, rawText, true);
  }

  const colRef = getCollectionRefFromSegments(collectionSegments);
  const colPath = collectionSegments.join('/');
  try {
    const added = await addDoc(colRef, {
      ...payload,
      createdAt: payload.createdAt ?? new Date().toISOString(),
      lastModified: serverTimestamp(),
    });
    return saveTextFileToFirestore(collectionSegments, added.id, rawText, true);
  } catch (error) {
    throw buildFirestoreError(error, OperationType.CREATE, colPath);
  }
}

export async function renameTextFileInFirestore(
  collectionSegments: string[],
  oldDocId: string,
  newFilenameOrId: string,
  currentRawText: string,
): Promise<ExplorerEntry> {
  const newDocId = stripJsonOrTxtExtension(newFilenameOrId);
  const idError = validateFirestoreDocId(newDocId);
  if (idError) throw new Error(idError);
  if (newDocId === oldDocId) {
    return saveTextFileToFirestore(collectionSegments, oldDocId, currentRawText, true);
  }

  const targetRef = getDocRefFromSegments(collectionSegments, newDocId);
  const existing = await getDoc(targetRef);
  if (existing.exists()) {
    throw new Error(`Já existe um arquivo "${ensureJsonTextFilename(newDocId)}" nesta pasta.`);
  }

  const created = await saveTextFileToFirestore(collectionSegments, newDocId, currentRawText, true);
  try {
    await deleteDoc(getDocRefFromSegments(collectionSegments, oldDocId));
  } catch (error) {
    throw buildFirestoreError(error, OperationType.DELETE, [...collectionSegments, oldDocId].join('/'));
  }
  return created;
}

export async function deleteTextFilesFromFirestore(
  collectionSegments: string[],
  docIds: string[],
): Promise<number> {
  if (docIds.length === 0) return 0;
  const colPath = collectionSegments.join('/');
  try {
    let deleted = 0;
    for (let i = 0; i < docIds.length; i += 400) {
      const chunk = docIds.slice(i, i + 400);
      const batch = writeBatch(db);
      for (const docId of chunk) {
        batch.delete(getDocRefFromSegments(collectionSegments, docId));
      }
      await batch.commit();
      deleted += chunk.length;
    }
    return deleted;
  } catch (error) {
    throw buildFirestoreError(error, OperationType.DELETE, colPath);
  }
}

export function downloadEntryAsTextFile(
  filename: string,
  content: string,
  format: 'txt' | 'json' | 'app' = 'txt',
): void {
  const baseName = stripJsonOrTxtExtension(filename);
  const targetName =
    format === 'txt'
      ? `${baseName}.txt`
      : format === 'app'
        ? `${baseName}.app.txt`
        : `${baseName}.json`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = targetName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function parseExplorerAddressInput(rawAddress: string): string[] {
  const cleaned = rawAddress
    .trim()
    .replace(/^firebase:\/\/?/i, '')
    .replace(/^sistema:\/\/?/i, 'sistema/')
    .replace(/^\/+|\/+$/g, '');
  if (!cleaned) return [];
  return cleaned
    .split('/')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isBuiltInExtensionId(id: string): id is ExtensionId {
  return EXTENSION_REGISTRY.some((ext) => ext.id === id);
}
