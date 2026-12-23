import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  AppWindow,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bot,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  Edit3,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  LayoutGrid,
  Link2,
  List as ListIcon,
  Lock,
  Maximize2,
  Minimize2,
  Palette,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useExtensions } from '../context/ExtensionContext';
import {
  EXTENSION_REGISTRY,
  type CustomEditableApp,
  type ExtensionCategory,
  type ExtensionId,
} from '../types/extensions';
import { ALL_THEME_OPTIONS } from '../types/theme';
import {
  DEFAULT_EXTERNAL_REDIRECT_PREFIX,
  formatExternalUrl,
  normalizeRedirectPrefix,
} from '../utils/linkUtils';
import { sanitizeSettings } from '../services/systemSettingsService';
import {
  classifyAsOsType,
  createTextFileInFirestore,
  deleteTextFilesFromFirestore,
  downloadEntryAsTextFile,
  formatFileSize,
  isBuiltInExtensionId,
  isVirtualSystemPath,
  listAllRootFolders,
  listExplorerDirectory,
  parseExplorerAddressInput,
  parseJsonTextContent,
  registerCustomRootCollection,
  registerSubcollection,
  removeCustomRootCollection,
  renameTextFileInFirestore,
  saveTextFileToFirestore,
  stripJsonOrTxtExtension,
  USER_MANAGEMENT_APP_ID,
  validateCollectionFolderName,
  type DirectoryListingResult,
  type ExplorerEntry,
  type SystemDirectoryContext,
} from '../services/firestoreExplorerService';
import { useToast } from './ToastContainer';

interface FirebaseFileExplorerProps {
  initialSegments?: string[];
  initialOpenDocId?: string;
  titleOverride?: string;
  onDatabaseMutated?: () => Promise<void> | void;
  onOpenRobotsModal?: () => void;
  onOpenUserManagement?: () => void;
}

type ViewMode = 'details' | 'grid';
type TypeFilter = 'all' | 'folder' | 'text-file' | 'editable-app';

const TEXT_FILE_TEMPLATES: Record<string, Record<string, unknown>> = {
  generic: {
    name: 'novo-registro',
    description: 'Arquivo de texto JSON no Firestore',
    active: true,
    createdAt: new Date().toISOString(),
  },
  article: {
    uid: 'novo-artigo-json',
    title: 'Título do Artigo Científico',
    description: 'Resumo acadêmico do documento.',
    formattedContent: '<p>Conteúdo científico do artigo.</p>',
    authors: ['Pesquisador Principal'],
    students: [],
    language: 'pt-BR',
    articleType: 'cientifico',
    status: 'published',
    sources: [],
    originalUrl: '',
    views: 0,
    shares: 0,
    createdAt: new Date().toISOString(),
  },
  notification: {
    userId: '',
    titulo: 'Aviso do Sistema',
    mensagem: 'Mensagem enviada pela administração.',
    lida: false,
    createdAt: new Date().toISOString(),
  },
};

export function FirebaseFileExplorer({
  initialSegments = [],
  initialOpenDocId,
  titleOverride,
  onDatabaseMutated,
  onOpenRobotsModal,
  onOpenUserManagement,
}: FirebaseFileExplorerProps) {
  const { user, isAdmin } = useAuth();
  const {
    settings,
    diagnostics,
    isExtensionEnabled,
    toggleExtension,
    updateSettings,
    effectiveTheme,
    setAdminDefaultTheme,
  } = useExtensions();
  const { showToast } = useToast();

  const systemCtx = useMemo<SystemDirectoryContext>(
    () => ({ settings, diagnostics }),
    [settings, diagnostics],
  );

  // OS Navigation History
  const [history, setHistory] = useState<string[][]>([initialSegments]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const currentSegments = history[historyIndex] || [];

  const inVirtualSystem = isVirtualSystemPath(currentSegments);
  const inExtensionsAppFolder =
    inVirtualSystem &&
    currentSegments.length >= 3 &&
    currentSegments[1].toLowerCase() === 'extensoes' &&
    currentSegments[2].toLowerCase() === 'extensoes';

  // Directory Listing & Root Tree
  const [rootFolders, setRootFolders] = useState<ExplorerEntry[]>([]);
  const [listing, setListing] = useState<DirectoryListingResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Explorer View & Filters
  const [viewMode, setViewMode] = useState<ViewMode>('details');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingAddress, setEditingAddress] = useState(false);
  const [addressInput, setAddressInput] = useState(
    initialSegments.length > 0 ? `/${initialSegments.join('/')}` : '/',
  );

  // Selection & Inspector
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeEntry, setActiveEntry] = useState<ExplorerEntry | null>(null);
  const [editorText, setEditorText] = useState('');
  const [editorDirty, setEditorDirty] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [touchLastModified, setTouchLastModified] = useState(true);
  const [editorExpanded, setEditorExpanded] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  // Editable App Form State
  const [appNameInput, setAppNameInput] = useState('');
  const [appVersionInput, setAppVersionInput] = useState('');
  const [appDescInput, setAppDescInput] = useState('');
  const [appCategoryInput, setAppCategoryInput] = useState<ExtensionCategory>('ui');
  const [userMgmtRequireBanReason, setUserMgmtRequireBanReason] = useState(false);
  const [userMgmtAllowNewRecords, setUserMgmtAllowNewRecords] = useState(true);
  const [userMgmtMaxUsers, setUserMgmtMaxUsers] = useState(500);
  const [redirectPrefixInput, setRedirectPrefixInput] = useState(
    settings.externalRedirectPrefix || DEFAULT_EXTERNAL_REDIRECT_PREFIX,
  );

  // Inline OS Dialogs
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderCreateSeed, setNewFolderCreateSeed] = useState(true);

  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [newFileTemplate, setNewFileTemplate] = useState<'generic' | 'article' | 'notification'>('generic');
  const [newFileBody, setNewFileBody] = useState(JSON.stringify(TEXT_FILE_TEMPLATES.generic, null, 2));

  const [newAppOpen, setNewAppOpen] = useState(false);
  const [newAppId, setNewAppId] = useState('');
  const [newAppName, setNewAppName] = useState('');
  const [newAppDesc, setNewAppDesc] = useState('');
  const [newAppVersion, setNewAppVersion] = useState('1.0.0');
  const [newAppCategory, setNewAppCategory] = useState<ExtensionCategory>('ui');
  const [newAppConfigText, setNewAppConfigText] = useState('{\n  "autoStart": true\n}');

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState('');

  const [subcollectionInput, setSubcollectionInput] = useState('');
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    mode: 'firestore-doc' | 'custom-app';
    docIds: string[];
    label: string;
    hasProtected: boolean;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setRedirectPrefixInput(settings.externalRedirectPrefix || DEFAULT_EXTERNAL_REDIRECT_PREFIX);
  }, [settings.externalRedirectPrefix]);

  const refreshRootTree = useCallback(async () => {
    try {
      const folders = await listAllRootFolders(true, systemCtx);
      setRootFolders(folders);
    } catch {
      // Non-fatal
    }
  }, [systemCtx]);

  const loadDirectory = useCallback(
    async (segments: string[]) => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await listExplorerDirectory(segments, 300, systemCtx);
        setListing(res);
        setAddressInput(res.path);
        setSelectedIds(new Set());
        if (segments.length === 0) {
          setRootFolders(res.folders);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao listar pasta do sistema.';
        setLoadError(msg);
      } finally {
        setLoading(false);
      }
    },
    [systemCtx],
  );

  useEffect(() => {
    if (!user || !isAdmin) return;
    void refreshRootTree();
  }, [user, isAdmin, refreshRootTree]);

  useEffect(() => {
    if (!user || !isAdmin) return;
    void loadDirectory(currentSegments);
  }, [user, isAdmin, currentSegments, loadDirectory]);

  const openedInitialDocRef = useRef<string | null>(null);
  const pendingOpenDocRef = useRef<string | null>(null);

  const hydrateEditableAppFields = useCallback((entry: ExplorerEntry) => {
    if (entry.kind !== 'editable-app' || !entry.editableApp) return;
    setAppNameInput(entry.editableApp.name);
    setAppVersionInput(entry.editableApp.version);
    setAppDescInput(entry.editableApp.description);
    setAppCategoryInput(entry.editableApp.category);
    if (entry.editableApp.id === USER_MANAGEMENT_APP_ID) {
      const raw = entry.rawData || {};
      setUserMgmtRequireBanReason(raw.requireBanReason === true);
      setUserMgmtAllowNewRecords(raw.allowNewUserRecords !== false);
      setUserMgmtMaxUsers(
        typeof raw.maxUsersPerQuery === 'number'
          ? Math.max(50, Math.min(1000, Math.round(raw.maxUsersPerQuery)))
          : 500,
      );
    }
  }, []);

  useEffect(() => {
    if (!listing) return;
    const pendingTarget = pendingOpenDocRef.current;
    if (pendingTarget) {
      const pendingMatch = listing.files.find(
        (f) =>
          f.rawId === pendingTarget ||
          f.name === pendingTarget ||
          f.rawId === stripJsonOrTxtExtension(pendingTarget),
      );
      if (pendingMatch) {
        pendingOpenDocRef.current = null;
        setActiveEntry(pendingMatch);
        setEditorText(pendingMatch.textContent || '{}');
        setEditorDirty(false);
        setRenameTarget(pendingMatch.name);
        hydrateEditableAppFields(pendingMatch);
        setMobileInspectorOpen(true);
        return;
      }
    }

    if (!initialOpenDocId || openedInitialDocRef.current === initialOpenDocId) return;
    const match = listing.files.find(
      (f) =>
        f.rawId === initialOpenDocId ||
        f.name === initialOpenDocId ||
        f.rawId === stripJsonOrTxtExtension(initialOpenDocId),
    );
    if (match) {
      openedInitialDocRef.current = initialOpenDocId;
      setActiveEntry(match);
      setEditorText(match.textContent || '{}');
      setEditorDirty(false);
      setRenameTarget(match.name);
      hydrateEditableAppFields(match);
      setMobileInspectorOpen(true);
    }
  }, [initialOpenDocId, listing, hydrateEditableAppFields]);

  const navigateTo = useCallback(
    (nextSegments: string[]) => {
      const clean = nextSegments.map((s) => s.trim()).filter(Boolean);
      const currentPath = currentSegments.join('/');
      const nextPath = clean.join('/');
      if (currentPath === nextPath) {
        void loadDirectory(clean);
        return;
      }
      const nextHistory = history.slice(0, historyIndex + 1);
      nextHistory.push(clean);
      setHistory(nextHistory);
      setHistoryIndex(nextHistory.length - 1);
      setActiveEntry(null);
      setEditorDirty(false);
      setRenameOpen(false);
      setNewFolderOpen(false);
      setNewFileOpen(false);
      setNewAppOpen(false);
      setConfirmDeleteTarget(null);
      setMobileInspectorOpen(false);
    },
    [currentSegments, history, historyIndex, loadDirectory],
  );

  const handleBack = () => {
    if (historyIndex > 0) {
      setHistoryIndex((i) => i - 1);
      setActiveEntry(null);
      setEditorDirty(false);
    }
  };

  const handleForward = () => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex((i) => i + 1);
      setActiveEntry(null);
      setEditorDirty(false);
    }
  };

  const handleUpFolder = () => {
    if (currentSegments.length === 0) return;
    if (isVirtualSystemPath(currentSegments)) {
      navigateTo(currentSegments.slice(0, -1));
      return;
    }
    if (currentSegments.length >= 3) {
      navigateTo(currentSegments.slice(0, currentSegments.length - 2));
    } else {
      navigateTo([]);
    }
  };

  const openEntry = useCallback(
    (entry: ExplorerEntry) => {
      if (entry.kind === 'folder') {
        navigateTo(entry.segments);
        return;
      }
      setActiveEntry(entry);
      setEditorText(entry.textContent || '{}');
      setEditorDirty(false);
      setRenameOpen(false);
      setRenameTarget(entry.name);
      setConfirmDeleteTarget(null);
      setTouchLastModified(currentSegments[currentSegments.length - 1] === 'articlesdoc');
      hydrateEditableAppFields(entry);
      setMobileInspectorOpen(true);
    },
    [navigateTo, currentSegments, hydrateEditableAppFields],
  );

  const openUserManagementApp = useCallback(() => {
    pendingOpenDocRef.current = USER_MANAGEMENT_APP_ID;
    const isAlreadyInSistema =
      currentSegments.length === 1 && currentSegments[0].toLowerCase() === 'sistema';
    if (isAlreadyInSistema && listing) {
      const match = listing.files.find((f) => f.rawId === USER_MANAGEMENT_APP_ID);
      if (match) {
        pendingOpenDocRef.current = null;
        openEntry(match);
        return;
      }
    }
    navigateTo(['sistema']);
  }, [currentSegments, listing, navigateTo, openEntry]);

  // Sync activeEntry if settings change in real time
  useEffect(() => {
    if (!activeEntry || !listing) return;
    const updated = [...listing.folders, ...listing.files].find((it) => it.id === activeEntry.id);
    if (updated && !editorDirty) {
      setActiveEntry(updated);
      if (updated.textContent) {
        setEditorText(updated.textContent);
      }
      hydrateEditableAppFields(updated);
    }
  }, [listing, activeEntry, editorDirty, hydrateEditableAppFields]);

  const handleAddressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const segments = parseExplorerAddressInput(addressInput);
    setEditingAddress(false);

    if (isVirtualSystemPath(segments)) {
      if (
        segments.length === 2 &&
        stripJsonOrTxtExtension(segments[1]).toLowerCase() === USER_MANAGEMENT_APP_ID
      ) {
        openUserManagementApp();
        return;
      }
      if (
        segments.length >= 4 &&
        segments[1].toLowerCase() === 'extensoes' &&
        segments[2].toLowerCase() === 'extensoes'
      ) {
        const targetSegs = segments.slice(0, 3);
        const appId = stripJsonOrTxtExtension(segments[3]);
        pendingOpenDocRef.current = appId;
        navigateTo(targetSegs);
        return;
      }
      navigateTo(segments.slice(0, 3));
      return;
    }

    if (segments.length > 0 && segments.length % 2 === 0) {
      const folderSegs = segments.slice(0, -1);
      const docId = stripJsonOrTxtExtension(segments[segments.length - 1]);
      navigateTo(folderSegs);
      try {
        const res = await listExplorerDirectory(folderSegs, 300, systemCtx);
        const match = res.files.find((f) => f.rawId === docId);
        if (match) {
          openEntry(match);
        }
      } catch {
        // Handled by folder load
      }
      return;
    }
    navigateTo(segments);
  };

  const visibleEntries = useMemo(() => {
    if (!listing) return [];
    const all = [...listing.folders, ...listing.files];
    const q = searchQuery.trim().toLowerCase();
    return all.filter((item) => {
      if (typeFilter !== 'all' && item.kind !== typeFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.rawId.toLowerCase().includes(q) ||
        item.typeLabel.toLowerCase().includes(q) ||
        item.previewSummary.toLowerCase().includes(q) ||
        (item.textContent && item.textContent.toLowerCase().includes(q))
      );
    });
  }, [listing, searchQuery, typeFilter]);

  const selectedDownloadableEntries = useMemo(() => {
    if (!listing) return [];
    return listing.files.filter((f) => selectedIds.has(f.id));
  }, [listing, selectedIds]);

  const jsonSyntaxStatus = useMemo(() => {
    if (!activeEntry || activeEntry.kind === 'folder') return null;
    try {
      parseJsonTextContent(editorText);
      return { valid: true as const, error: null };
    } catch (err) {
      return {
        valid: false as const,
        error: err instanceof Error ? err.message : 'Sintaxe JSON inválida.',
      };
    }
  }, [activeEntry, editorText]);

  const toggleSelectEntry = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleEditableAppState = async (entry: ExplorerEntry) => {
    if (!entry.editableApp) return;
    const app = entry.editableApp;
    if (app.required) return;

    if (!app.isCustom && isBuiltInExtensionId(app.id)) {
      const res = await toggleExtension(app.id, !app.enabled, user?.email);
      showToast(
        res.syncedWithCloud
          ? `Aplicação "${app.name}" ${!app.enabled ? 'ativada' : 'desativada'} e salva no Firebase.`
          : `Aplicação "${app.name}" atualizada localmente.`,
        'success',
      );
    } else {
      const existingCustom = settings.customExtensionApps || [];
      const nextCustom = existingCustom.map((c) =>
        c.id === app.id ? { ...c, enabled: !c.enabled, updatedAt: new Date().toISOString() } : c,
      );
      const res = await updateSettings({ customExtensionApps: nextCustom }, user?.email);
      showToast(
        res.syncedWithCloud
          ? `Aplicação "${app.name}" atualizada no Firebase.`
          : `Aplicação "${app.name}" atualizada localmente.`,
        'success',
      );
    }
  };

  const handleSaveEditableApp = async () => {
    if (!activeEntry || activeEntry.kind !== 'editable-app' || !activeEntry.editableApp) return;
    setSavingFile(true);
    try {
      const parsedManifest = parseJsonTextContent(editorText);
      const appMeta = activeEntry.editableApp;
      const finalName =
        (typeof parsedManifest.name === 'string' && parsedManifest.name.trim()) ||
        appNameInput.trim() ||
        appMeta.name;
      const finalVersion =
        (typeof parsedManifest.version === 'string' && parsedManifest.version.trim()) ||
        appVersionInput.trim() ||
        appMeta.version;
      const finalDescription =
        (typeof parsedManifest.description === 'string' && parsedManifest.description.trim()) ||
        appDescInput.trim() ||
        appMeta.description;
      const customConfig =
        parsedManifest.customConfig &&
        typeof parsedManifest.customConfig === 'object' &&
        !Array.isArray(parsedManifest.customConfig)
          ? (parsedManifest.customConfig as Record<string, unknown>)
          : {};

      if (appMeta.id === USER_MANAGEMENT_APP_ID) {
        const nextRequireBanReason =
          typeof parsedManifest.requireBanReason === 'boolean'
            ? parsedManifest.requireBanReason
            : userMgmtRequireBanReason;
        const nextAllowNewRecords =
          typeof parsedManifest.allowNewUserRecords === 'boolean'
            ? parsedManifest.allowNewUserRecords
            : userMgmtAllowNewRecords;
        const rawMax =
          typeof parsedManifest.maxUsersPerQuery === 'number'
            ? parsedManifest.maxUsersPerQuery
            : userMgmtMaxUsers;
        const nextMaxUsers = Math.max(50, Math.min(1000, Math.round(rawMax)));

        const res = await updateSettings(
          {
            userManagementApp: {
              name: finalName,
              version: finalVersion,
              description: finalDescription,
              requireBanReason: nextRequireBanReason,
              allowNewUserRecords: nextAllowNewRecords,
              maxUsersPerQuery: nextMaxUsers,
              customConfig,
            },
          },
          user?.email,
        );
        setUserMgmtRequireBanReason(nextRequireBanReason);
        setUserMgmtAllowNewRecords(nextAllowNewRecords);
        setUserMgmtMaxUsers(nextMaxUsers);
        setEditorDirty(false);
        showToast(
          res.syncedWithCloud
            ? `Aplicação "${finalName}" salva em /sistema e sincronizada no Firebase.`
            : `Aplicação "${finalName}" salva localmente.`,
          'success',
        );
      } else if (!appMeta.isCustom && isBuiltInExtensionId(appMeta.id)) {
        const extId = appMeta.id as ExtensionId;
        const nextOverrides = {
          ...(settings.extensionOverrides || {}),
          [extId]: {
            name: finalName,
            version: finalVersion,
            description: finalDescription,
            customConfig,
          },
        };
        const nextEnabled =
          appMeta.required
            ? true
            : typeof parsedManifest.enabled === 'boolean'
              ? parsedManifest.enabled
              : appMeta.enabled;

        const patch: Record<string, unknown> = {
          extensionOverrides: nextOverrides,
          extensionStates: {
            ...settings.extensionStates,
            [extId]: nextEnabled,
          },
        };

        if (
          extId === 'ext_link_guard' &&
          typeof parsedManifest.externalRedirectPrefix === 'string'
        ) {
          const norm = normalizeRedirectPrefix(parsedManifest.externalRedirectPrefix);
          if (norm) patch.externalRedirectPrefix = norm;
        }
        if (
          extId === 'ext_realtime_unified' &&
          typeof parsedManifest.unifiedMaxPerRepo === 'number'
        ) {
          patch.unifiedMaxPerRepo = Math.max(2, Math.min(12, Math.round(parsedManifest.unifiedMaxPerRepo)));
        }
        if (
          extId === 'ext_duplicate_bots' &&
          typeof parsedManifest.autoRunDuplicateBotsOnLoad === 'boolean'
        ) {
          patch.autoRunDuplicateBotsOnLoad = parsedManifest.autoRunDuplicateBotsOnLoad;
        }

        const res = await updateSettings(patch, user?.email);
        setEditorDirty(false);
        showToast(
          res.syncedWithCloud
            ? `Aplicação editável "${finalName}" salva e sincronizada no Firebase.`
            : `Aplicação "${finalName}" salva no manifesto local.`,
          'success',
        );
      } else {
        const existingCustom = settings.customExtensionApps || [];
        const nextCustom = existingCustom.map((c) =>
          c.id === appMeta.id
            ? {
                ...c,
                name: finalName,
                version: finalVersion,
                description: finalDescription,
                category: appCategoryInput,
                enabled:
                  typeof parsedManifest.enabled === 'boolean'
                    ? parsedManifest.enabled
                    : c.enabled,
                configJson: customConfig,
                updatedAt: new Date().toISOString(),
              }
            : c,
        );
        const res = await updateSettings({ customExtensionApps: nextCustom }, user?.email);
        setEditorDirty(false);
        showToast(
          res.syncedWithCloud
            ? `Aplicação personalizada "${finalName}" salva no Firebase.`
            : `Aplicação personalizada salva localmente.`,
          'success',
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar aplicação editável.', 'error');
    } finally {
      setSavingFile(false);
    }
  };

  const handleResetBuiltInAppDefaults = async () => {
    if (!activeEntry || !activeEntry.editableApp || activeEntry.editableApp.isCustom) return;
    if (activeEntry.editableApp.id === USER_MANAGEMENT_APP_ID) {
      await updateSettings({ userManagementApp: {} }, user?.email);
      setEditorDirty(false);
      showToast(`Configurações originais de "${activeEntry.name}" restauradas.`, 'info');
      return;
    }
    const extId = activeEntry.editableApp.id as ExtensionId;
    const nextOverrides = { ...(settings.extensionOverrides || {}) };
    delete nextOverrides[extId];
    await updateSettings({ extensionOverrides: nextOverrides }, user?.email);
    setEditorDirty(false);
    showToast(`Metadados originais de "${activeEntry.name}" restaurados.`, 'info');
  };

  const handleCreateCustomApp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanId = stripJsonOrTxtExtension(newAppId || newAppName)
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!cleanId) {
      showToast('Informe um identificador válido para a aplicação.', 'error');
      return;
    }
    const existingAll = [
      ...EXTENSION_REGISTRY.map((x) => x.id as string),
      ...(settings.customExtensionApps || []).map((x) => x.id),
    ];
    if (existingAll.includes(cleanId)) {
      showToast(`Já existe uma aplicação com o ID "${cleanId}".`, 'error');
      return;
    }

    let parsedCfg: Record<string, unknown> = {};
    try {
      parsedCfg = parseJsonTextContent(newAppConfigText);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'JSON de configuração inválido.', 'error');
      return;
    }

    const newApp: CustomEditableApp = {
      id: cleanId,
      name: newAppName.trim() || cleanId,
      description: newAppDesc.trim() || 'Aplicação editável personalizada do sistema.',
      version: newAppVersion.trim() || '1.0.0',
      category: newAppCategory,
      enabled: true,
      configJson: parsedCfg,
      updatedAt: new Date().toISOString(),
    };

    const nextCustom = [...(settings.customExtensionApps || []), newApp];
    const res = await updateSettings({ customExtensionApps: nextCustom }, user?.email);
    setNewAppOpen(false);
    setNewAppId('');
    setNewAppName('');
    setNewAppDesc('');
    showToast(
      res.syncedWithCloud
        ? `Aplicação editável "${newApp.name}" criada em /sistema/extensoes/extensoes.`
        : `Aplicação "${newApp.name}" criada localmente.`,
      'success',
    );
  };

  const handleSaveActiveFile = async () => {
    if (!activeEntry || activeEntry.kind === 'folder') return;
    if (activeEntry.kind === 'editable-app') {
      await handleSaveEditableApp();
      return;
    }

    // Virtual /sistema/config-sistema.json
    if (activeEntry.isVirtualSystem && activeEntry.id === 'virtual:sistema/config-sistema.json') {
      setSavingFile(true);
      try {
        const parsed = parseJsonTextContent(editorText);
        const sanitized = sanitizeSettings(parsed);
        const res = await updateSettings(sanitized, user?.email);
        setEditorDirty(false);
        showToast(
          res.syncedWithCloud
            ? 'Configuração global config-sistema.json salva no Firebase.'
            : 'Configuração global atualizada localmente.',
          'success',
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'JSON inválido.', 'error');
      } finally {
        setSavingFile(false);
      }
      return;
    }

    if (currentSegments.length === 0) return;
    setSavingFile(true);
    try {
      const updated = await saveTextFileToFirestore(
        currentSegments,
        activeEntry.rawId,
        editorText,
        touchLastModified,
      );
      setActiveEntry(updated);
      setEditorText(updated.textContent || editorText);
      setEditorDirty(false);
      await loadDirectory(currentSegments);
      await refreshRootTree();
      if (currentSegments[0] === 'articlesdoc') {
        await onDatabaseMutated?.();
      }
      showToast(`Arquivo texto "${updated.name}" salvo no Firebase.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao salvar arquivo texto.', 'error');
    } finally {
      setSavingFile(false);
    }
  };

  const handleFormatEditorText = () => {
    try {
      const parsed = parseJsonTextContent(editorText);
      const formatted = JSON.stringify(parsed, null, 2);
      setEditorText(formatted);
      setEditorDirty(true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Corrija o JSON antes de formatar.',
        'warning',
      );
    }
  };

  const handleCopyEditorText = async () => {
    try {
      await navigator.clipboard.writeText(editorText);
      showToast('Conteúdo copiado para a área de transferência.', 'success');
    } catch {
      showToast('Não foi possível copiar para a área de transferência.', 'error');
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (inVirtualSystem) {
      showToast(
        'A estrutura de sistema (/sistema/extensoes/extensoes) é gerenciada pelo sistema. Crie pastas na raiz (/) ou em documentos do Firestore.',
        'info',
      );
      return;
    }
    const err = validateCollectionFolderName(newFolderName);
    if (err) {
      showToast(err, 'error');
      return;
    }
    const cleanName = newFolderName.trim();

    if (currentSegments.length === 0) {
      registerCustomRootCollection(cleanName);
      if (newFolderCreateSeed) {
        try {
          await saveTextFileToFirestore(
            [cleanName],
            'init',
            JSON.stringify(
              {
                name: cleanName,
                kind: 'Arquivo de Texto (JSON)',
                createdAt: new Date().toISOString(),
                note: 'Documento inicial criado para materializar a pasta/coleção no Firestore.',
              },
              null,
              2,
            ),
            false,
          );
        } catch (seedErr) {
          showToast(
            seedErr instanceof Error ? seedErr.message : 'Pasta registrada localmente.',
            'warning',
          );
        }
      }
      setNewFolderOpen(false);
      setNewFolderName('');
      await refreshRootTree();
      navigateTo([cleanName]);
      showToast(`Pasta "${cleanName}" aberta no navegador de arquivos.`, 'success');
    } else if (activeEntry && activeEntry.kind === 'text-file') {
      const docPathKey = `${currentSegments.join('/')}/${activeEntry.rawId}`;
      registerSubcollection(docPathKey, cleanName);
      if (newFolderCreateSeed) {
        try {
          await saveTextFileToFirestore(
            [...currentSegments, activeEntry.rawId, cleanName],
            'init',
            JSON.stringify(
              {
                parentDocument: activeEntry.rawId,
                subcollection: cleanName,
                createdAt: new Date().toISOString(),
              },
              null,
              2,
            ),
            false,
          );
        } catch {
          // Ignore if blocked by rules
        }
      }
      setNewFolderOpen(false);
      setNewFolderName('');
      navigateTo([...currentSegments, activeEntry.rawId, cleanName]);
      showToast(`Subpasta "${cleanName}" aberta.`, 'success');
    }
  };

  const handleCreateTextFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (currentSegments.length === 0 || inVirtualSystem) return;
    setSavingFile(true);
    try {
      const created = await createTextFileInFirestore(currentSegments, newFileName, newFileBody);
      setNewFileOpen(false);
      setNewFileName('');
      await loadDirectory(currentSegments);
      await refreshRootTree();
      openEntry(created);
      if (currentSegments[0] === 'articlesdoc') {
        await onDatabaseMutated?.();
      }
      showToast(`Arquivo de texto "${created.name}" criado no Firebase.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao criar arquivo texto.', 'error');
    } finally {
      setSavingFile(false);
    }
  };

  const handleRenameFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEntry || activeEntry.kind !== 'text-file' || activeEntry.isVirtualSystem || currentSegments.length === 0) {
      return;
    }
    setSavingFile(true);
    try {
      const renamed = await renameTextFileInFirestore(
        currentSegments,
        activeEntry.rawId,
        renameTarget,
        editorText,
      );
      setRenameOpen(false);
      await loadDirectory(currentSegments);
      openEntry(renamed);
      if (currentSegments[0] === 'articlesdoc') {
        await onDatabaseMutated?.();
      }
      showToast(`Arquivo renomeado para "${renamed.name}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao renomear arquivo.', 'error');
    } finally {
      setSavingFile(false);
    }
  };

  const handleExecuteDelete = async () => {
    if (!confirmDeleteTarget) return;
    setDeleting(true);
    try {
      if (confirmDeleteTarget.mode === 'custom-app') {
        const toRemove = new Set(confirmDeleteTarget.docIds);
        const nextCustom = (settings.customExtensionApps || []).filter((a) => !toRemove.has(a.id));
        await updateSettings({ customExtensionApps: nextCustom }, user?.email);
        if (activeEntry && toRemove.has(activeEntry.rawId)) {
          setActiveEntry(null);
          setEditorText('');
          setEditorDirty(false);
          setMobileInspectorOpen(false);
        }
        setConfirmDeleteTarget(null);
        setSelectedIds(new Set());
        showToast(`${toRemove.size} aplicação(ões) personalizada(s) removida(s).`, 'success');
        return;
      }

      if (currentSegments.length === 0) return;
      const count = await deleteTextFilesFromFirestore(
        currentSegments,
        confirmDeleteTarget.docIds,
      );
      if (activeEntry && confirmDeleteTarget.docIds.includes(activeEntry.rawId)) {
        setActiveEntry(null);
        setEditorText('');
        setEditorDirty(false);
        setMobileInspectorOpen(false);
      }
      setConfirmDeleteTarget(null);
      setSelectedIds(new Set());
      await loadDirectory(currentSegments);
      await refreshRootTree();
      if (currentSegments[0] === 'articlesdoc') {
        await onDatabaseMutated?.();
      }
      showToast(`${count} arquivo(s) de texto removido(s) do Firebase.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao excluir item.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || currentSegments.length === 0) return;

    if (inExtensionsAppFolder) {
      const nextCustom = [...(settings.customExtensionApps || [])];
      let added = 0;
      for (const file of Array.from(fileList)) {
        try {
          const rawText = await file.text();
          let parsed: Record<string, unknown> = {};
          try {
            parsed = parseJsonTextContent(rawText);
          } catch {
            parsed = { sourceText: rawText };
          }
          const baseId = stripJsonOrTxtExtension(file.name)
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, '_')
            .replace(/^_+|_+$/g, '');
          if (!baseId || isBuiltInExtensionId(baseId)) continue;
          const idx = nextCustom.findIndex((c) => c.id === baseId);
          const appObj: CustomEditableApp = {
            id: baseId,
            name: typeof parsed.name === 'string' && parsed.name ? parsed.name : file.name,
            description:
              typeof parsed.description === 'string'
                ? parsed.description
                : 'Aplicação editável importada de arquivo.',
            version: typeof parsed.version === 'string' && parsed.version ? parsed.version : '1.0.0',
            category: 'ui',
            enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
            configJson: parsed,
            updatedAt: new Date().toISOString(),
          };
          if (idx >= 0) nextCustom[idx] = appObj;
          else nextCustom.push(appObj);
          added += 1;
        } catch {
          // Skip invalid file
        }
      }
      e.target.value = '';
      if (added > 0) {
        await updateSettings({ customExtensionApps: nextCustom }, user?.email);
        showToast(`${added} aplicação(ões) editável(is) adicionada(s) em extensoes.`, 'success');
      }
      return;
    }

    if (inVirtualSystem) {
      e.target.value = '';
      return;
    }

    let imported = 0;
    let firstErr: string | null = null;

    for (const file of Array.from(fileList)) {
      try {
        const classified = classifyAsOsType(file.name);
        const rawText = await file.text();
        let jsonBodyText = rawText;

        try {
          parseJsonTextContent(rawText);
        } catch {
          jsonBodyText = JSON.stringify(
            {
              fileName: file.name,
              fileType: classified.typeLabel,
              mimeType: 'text/plain',
              textContent: rawText,
              importedAt: new Date().toISOString(),
            },
            null,
            2,
          );
        }

        const baseId = stripJsonOrTxtExtension(file.name);
        await saveTextFileToFirestore(
          currentSegments,
          baseId,
          jsonBodyText,
          currentSegments[0] === 'articlesdoc',
        );
        imported += 1;
      } catch (err) {
        if (!firstErr) {
          firstErr = err instanceof Error ? err.message : `Erro ao importar ${file.name}.`;
        }
      }
    }

    e.target.value = '';
    if (imported > 0) {
      await loadDirectory(currentSegments);
      await refreshRootTree();
      if (currentSegments[0] === 'articlesdoc') {
        await onDatabaseMutated?.();
      }
      showToast(
        `${imported} arquivo(s) de texto/JSON enviado(s) para "${currentSegments.join('/')}".`,
        'success',
      );
    }
    if (firstErr) {
      showToast(firstErr, 'error');
    }
  };

  const handleBulkDownloadAsText = () => {
    if (selectedDownloadableEntries.length === 0) return;
    if (selectedDownloadableEntries.length === 1) {
      const only = selectedDownloadableEntries[0];
      downloadEntryAsTextFile(
        only.name,
        only.textContent || '{}',
        only.kind === 'editable-app' ? 'app' : 'txt',
      );
      showToast(`"${only.name}" baixado como arquivo de texto.`, 'success');
      return;
    }

    const bundle = {
      folder: listing?.path || '/',
      exportedAt: new Date().toISOString(),
      files: selectedDownloadableEntries.map((f) => ({
        filename: f.name,
        classification: f.typeLabel,
        mimeType: f.mimeType,
        content: f.rawData || {},
      })),
    };
    downloadEntryAsTextFile(
      `${currentSegments.join('-') || 'sistema'}-export`,
      JSON.stringify(bundle, null, 2),
      'txt',
    );
    showToast(
      `${selectedDownloadableEntries.length} arquivo(s) exportado(s) em pacote texto.`,
      'success',
    );
  };

  const handleOpenSubcollection = () => {
    if (!activeEntry || activeEntry.kind !== 'text-file' || activeEntry.isVirtualSystem) return;
    const err = validateCollectionFolderName(subcollectionInput);
    if (err) {
      showToast(err, 'error');
      return;
    }
    const cleanSub = subcollectionInput.trim();
    const docPathKey = `${currentSegments.join('/')}/${activeEntry.rawId}`;
    registerSubcollection(docPathKey, cleanSub);
    setSubcollectionInput('');
    navigateTo([...currentSegments, activeEntry.rawId, cleanSub]);
  };

  const syncFormFieldsIntoEditorJson = (
    nextName: string,
    nextVersion: string,
    nextDesc: string,
  ) => {
    try {
      const parsed = parseJsonTextContent(editorText);
      const updated = {
        ...parsed,
        name: nextName,
        version: nextVersion,
        description: nextDesc,
      };
      setEditorText(JSON.stringify(updated, null, 2));
      setEditorDirty(true);
    } catch {
      // Keep text intact if user is mid-edit on JSON
    }
  };

  const syncUserMgmtFieldsIntoEditorJson = (patch: {
    requireBanReason?: boolean;
    allowNewUserRecords?: boolean;
    maxUsersPerQuery?: number;
  }) => {
    try {
      const parsed = parseJsonTextContent(editorText);
      const updated = {
        ...parsed,
        ...patch,
      };
      setEditorText(JSON.stringify(updated, null, 2));
      setEditorDirty(true);
    } catch {
      // Keep text intact if user is mid-edit on JSON
    }
  };

  const renderInspectorPanel = (isModal = false) => {
    if (!activeEntry) {
      return (
        <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-500 dark:text-slate-400">
          <FileText className="w-10 h-10 mb-2 opacity-40" />
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Nenhum arquivo selecionado
          </p>
          <p className="text-[11px] mt-1 max-w-xs">
            Abra uma <strong>Pasta</strong> (como <code>sistema/extensoes/extensoes</code>) ou
            selecione um <strong>Arquivo de Texto</strong> (JSON) ou{' '}
            <strong>Arquivo de Aplicação Editável</strong> para visualizar e editar.
          </p>
        </div>
      );
    }

    const appInfo = activeEntry.kind === 'editable-app' ? activeEntry.editableApp : null;

    return (
      <div className="flex flex-col h-full">
        {/* Inspector Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/40 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {appInfo ? (
              <AppWindow className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
            ) : (
              <FileText className="w-4 h-4 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
            )}
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {activeEntry.name}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {activeEntry.typeLabel} ·{' '}
                <span className="tabular-nums">{formatFileSize(activeEntry.sizeBytes)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {!isModal && (
              <button
                type="button"
                onClick={() => setEditorExpanded((v) => !v)}
                className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                title={editorExpanded ? 'Restaurar largura' : 'Expandir editor'}
                aria-label={editorExpanded ? 'Restaurar largura' : 'Expandir editor'}
              >
                {editorExpanded ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setActiveEntry(null);
                setMobileInspectorOpen(false);
              }}
              className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
              aria-label="Fechar editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* File Actions Bar */}
        <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-1.5 text-[11px] bg-white dark:bg-slate-900 shrink-0">
          <button
            type="button"
            disabled={savingFile || !jsonSyntaxStatus?.valid}
            onClick={() => void handleSaveActiveFile()}
            className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white font-semibold cursor-pointer disabled:opacity-45"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingFile ? 'Salvando...' : appInfo ? 'Salvar Aplicação' : 'Salvar'}</span>
          </button>

          {appInfo && (
            <button
              type="button"
              disabled={appInfo.required}
              onClick={() => void handleToggleEditableAppState(activeEntry)}
              className={`inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg font-semibold transition-colors ${
                appInfo.required
                  ? 'bg-[#1a5f7a]/15 text-[#1a5f7a] dark:text-[#61a5c2] cursor-not-allowed'
                  : appInfo.enabled
                    ? 'bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer'
                    : 'bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-100 cursor-pointer'
              }`}
            >
              {appInfo.required ? <Lock className="w-3.5 h-3.5" /> : <Power className="w-3.5 h-3.5" />}
              <span>{appInfo.required ? 'Obrigatória' : appInfo.enabled ? 'Ativa' : 'Inativa'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleFormatEditorText}
            className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
          >
            <span>Formatar</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopyEditorText()}
            className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copiar</span>
          </button>

          {appInfo ? (
            <>
              <button
                type="button"
                onClick={() => downloadEntryAsTextFile(activeEntry.name, editorText, 'app')}
                className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar .app.txt</span>
              </button>
              {((appInfo.id === USER_MANAGEMENT_APP_ID &&
                settings.userManagementApp &&
                Object.keys(settings.userManagementApp).length > 0) ||
                (!appInfo.isCustom &&
                  settings.extensionOverrides?.[appInfo.id as ExtensionId])) && (
                <button
                  type="button"
                  onClick={() => void handleResetBuiltInAppDefaults()}
                  className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restaurar Padrão</span>
                </button>
              )}
              {appInfo.isCustom && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmDeleteTarget({
                      mode: 'custom-app',
                      docIds: [appInfo.id],
                      label: activeEntry.name,
                      hasProtected: false,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir App</span>
                </button>
              )}
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => downloadEntryAsTextFile(activeEntry.name, editorText, 'txt')}
                className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar .txt</span>
              </button>
              <button
                type="button"
                onClick={() => downloadEntryAsTextFile(activeEntry.name, editorText, 'json')}
                className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Baixar .json</span>
              </button>
              {!activeEntry.isVirtualSystem && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setRenameTarget(activeEntry.name);
                      setRenameOpen((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Renomear</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDeleteTarget({
                        mode: 'firestore-doc',
                        docIds: [activeEntry.rawId],
                        label: activeEntry.name,
                        hasProtected: Boolean(activeEntry.isSystemProtected),
                      })
                    }
                    className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir</span>
                  </button>
                </>
              )}
            </>
          )}
        </div>

        {/* Rename Inline Bar */}
        {renameOpen && !activeEntry.isVirtualSystem && (
          <form
            onSubmit={(e) => void handleRenameFile(e)}
            className="px-3 py-2 bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs shrink-0"
          >
            <input
              type="text"
              value={renameTarget}
              onChange={(e) => setRenameTarget(e.target.value)}
              placeholder="novo-nome.json"
              className="flex-1 px-2.5 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-base sm:text-xs text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={savingFile}
              className="px-3 min-h-[36px] rounded-lg bg-[#1a5f7a] text-white font-semibold cursor-pointer"
            >
              Aplicar
            </button>
            <button
              type="button"
              onClick={() => setRenameOpen(false)}
              className="px-2.5 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
          </form>
        )}

        {/* Protected File Notice */}
        {activeEntry.isSystemProtected && !appInfo && (
          <div className="px-3 py-2 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/60 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2 shrink-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              Arquivo de sistema protegido ({activeEntry.rawId}). Alterações afetam configurações globais.
            </span>
          </div>
        )}

        {/* Scrollable Inspector Body */}
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Editable App Properties & Runtime Controls */}
          {appInfo && (
            <div className="space-y-3 pb-3 border-b border-slate-200 dark:border-slate-800 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Nome da Aplicação
                  </label>
                  <input
                    type="text"
                    value={appNameInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAppNameInput(val);
                      syncFormFieldsIntoEditorJson(val, appVersionInput, appDescInput);
                    }}
                    className="w-full px-2.5 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Versão
                  </label>
                  <input
                    type="text"
                    value={appVersionInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAppVersionInput(val);
                      syncFormFieldsIntoEditorJson(appNameInput, val, appDescInput);
                    }}
                    className="w-full px-2.5 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono text-base sm:text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  Descrição Funcional
                </label>
                <input
                  type="text"
                  value={appDescInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setAppDescInput(val);
                    syncFormFieldsIntoEditorJson(appNameInput, appVersionInput, val);
                  }}
                  className="w-full px-2.5 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-white"
                />
              </div>

              {/* Specialized Quick Settings for System Apps */}
              {appInfo.id === 'ext_link_guard' && (
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                    <span>Prefixo URL de Endereçamento Externo</span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-1.5">
                    <input
                      type="url"
                      value={redirectPrefixInput}
                      onChange={(e) => setRedirectPrefixInput(e.target.value)}
                      disabled={!isExtensionEnabled('ext_link_guard')}
                      className="flex-1 px-2.5 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-base sm:text-xs"
                    />
                    <button
                      type="button"
                      disabled={!isExtensionEnabled('ext_link_guard')}
                      onClick={async () => {
                        const normalized = normalizeRedirectPrefix(redirectPrefixInput);
                        if (!normalized) {
                          showToast('Informe um URL válido iniciando com https:// ou http://.', 'error');
                          return;
                        }
                        await updateSettings({ externalRedirectPrefix: normalized }, user?.email);
                        setRedirectPrefixInput(normalized);
                        showToast('URL de redirecionamento atualizado.', 'success');
                      }}
                      className="px-3 min-h-[36px] rounded-lg bg-[#1a5f7a] text-white font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Aplicar URL
                    </button>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 truncate">
                    Exemplo: {formatExternalUrl('https://scielo.org/')}
                  </div>
                </div>
              )}

              {appInfo.id === 'ext_theme_switcher' && (
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Palette className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                    <span>Tema Padrão Global ({ALL_THEME_OPTIONS.length} temas)</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {ALL_THEME_OPTIONS.map((themeOpt) => {
                      const activeGlobal = settings.defaultTheme || effectiveTheme;
                      const isSelected = activeGlobal === themeOpt.id;
                      return (
                        <button
                          key={themeOpt.id}
                          type="button"
                          disabled={!appInfo.enabled}
                          onClick={async () => {
                            const res = await setAdminDefaultTheme(themeOpt.id, user?.email);
                            showToast(
                              res.syncedWithCloud
                                ? `Tema global definido: ${themeOpt.label}`
                                : `Tema salvo localmente (${themeOpt.label}).`,
                              res.syncedWithCloud ? 'success' : 'info',
                            );
                          }}
                          className={`p-1.5 rounded-lg border text-left text-[11px] cursor-pointer disabled:opacity-45 ${
                            isSelected
                              ? 'border-[#1a5f7a] ring-1 ring-[#1a5f7a] bg-sky-50/60 dark:bg-sky-950/30 font-bold'
                              : 'border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-1 mb-1">
                            <span
                              className="w-2.5 h-2.5 rounded-xs border border-black/20"
                              style={{ backgroundColor: themeOpt.swatchHeader }}
                            />
                            <span
                              className="w-2.5 h-2.5 rounded-xs border border-black/20"
                              style={{ backgroundColor: themeOpt.swatchBg }}
                            />
                            <span
                              className="w-2.5 h-2.5 rounded-xs border border-black/20"
                              style={{ backgroundColor: themeOpt.swatchAccent }}
                            />
                          </div>
                          <div className="truncate">{themeOpt.label}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {appInfo.id === USER_MANAGEMENT_APP_ID && (
                <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2.5">
                  <div className="font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                    <span>Parâmetros de Execução — Gestão de Usuários (/users)</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                    <label className="flex items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-slate-200">
                      <span>Limite de usuários por consulta</span>
                      <input
                        type="number"
                        min={50}
                        max={1000}
                        step={10}
                        value={userMgmtMaxUsers}
                        onChange={(e) => {
                          const parsed = Number(e.target.value);
                          const clamped = Number.isFinite(parsed)
                            ? Math.max(50, Math.min(1000, Math.round(parsed)))
                            : 500;
                          setUserMgmtMaxUsers(clamped);
                          syncUserMgmtFieldsIntoEditorJson({ maxUsersPerQuery: clamped });
                        }}
                        className="w-24 px-2 min-h-[32px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-base sm:text-xs tabular-nums"
                      />
                    </label>
                    <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={userMgmtRequireBanReason}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setUserMgmtRequireBanReason(checked);
                          syncUserMgmtFieldsIntoEditorJson({ requireBanReason: checked });
                        }}
                        className="accent-[#1a5f7a] w-4 h-4"
                      />
                      <span>Exigir motivo obrigatório ao banir</span>
                    </label>
                    <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-slate-200 cursor-pointer sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={userMgmtAllowNewRecords}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setUserMgmtAllowNewRecords(checked);
                          syncUserMgmtFieldsIntoEditorJson({ allowNewUserRecords: checked });
                        }}
                        className="accent-[#1a5f7a] w-4 h-4"
                      />
                      <span>Permitir criar novos registros de usuários em /users</span>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {onOpenUserManagement && (
                      <button
                        type="button"
                        onClick={onOpenUserManagement}
                        className="inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white font-semibold cursor-pointer"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Abrir Gestão de Usuários</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => navigateTo(['users'])}
                      className="inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 font-semibold cursor-pointer"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                      <span>Abrir pasta /users</span>
                    </button>
                  </div>
                </div>
              )}

              {(appInfo.id === 'ext_archive_ai_shield' || appInfo.id === 'ext_robots_txt') &&
                onOpenRobotsModal && (
                  <button
                    type="button"
                    onClick={onOpenRobotsModal}
                    className="inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 text-[#1a5f7a] dark:text-[#61a5c2] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>Abrir Inspetor robots.txt</span>
                  </button>
                )}
            </div>
          )}

          {/* Code / Plain Text Editor Area */}
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-mono text-slate-500 dark:text-slate-400 truncate">
                Caminho: {activeEntry.path}
              </span>
              {jsonSyntaxStatus && (
                <span
                  className={`font-semibold ${
                    jsonSyntaxStatus.valid
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {jsonSyntaxStatus.valid
                    ? editorDirty
                      ? 'Manifesto/Texto válido (não salvo)'
                      : 'Sincronizado'
                    : `Erro de sintaxe: ${jsonSyntaxStatus.error}`}
                </span>
              )}
            </div>

            <textarea
              value={editorText}
              onChange={(e) => {
                setEditorText(e.target.value);
                setEditorDirty(true);
              }}
              spellCheck={false}
              aria-label={`Conteúdo editável de ${activeEntry.name}`}
              className="w-full min-h-[240px] p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-base sm:text-xs leading-relaxed focus:outline-none focus:border-[#1a5f7a] resize-y"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              {!appInfo && !activeEntry.isVirtualSystem ? (
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={touchLastModified}
                    onChange={(e) => setTouchLastModified(e.target.checked)}
                    className="accent-[#1a5f7a] w-3.5 h-3.5"
                  />
                  <span>Atualizar lastModified ao salvar</span>
                </label>
              ) : (
                <span>
                  Tipo: <strong>{activeEntry.typeLabel}</strong>
                </span>
              )}
              <span className="tabular-nums font-mono">
                {editorText.split('\n').length} linhas · {formatFileSize(new Blob([editorText]).size)}
              </span>
            </div>
          </div>

          {/* Open Nested Subcollection Folder (Firestore docs only) */}
          {!appInfo && !activeEntry.isVirtualSystem && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs">
              <input
                type="text"
                value={subcollectionInput}
                onChange={(e) => setSubcollectionInput(e.target.value)}
                placeholder="Abrir/criar subpasta neste documento..."
                className="flex-1 px-2.5 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={handleOpenSubcollection}
                className="inline-flex items-center gap-1 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer shrink-0"
              >
                <FolderOpen className="w-3.5 h-3.5 text-amber-600" />
                <span>Abrir Subpasta</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Admin navigation and OS file browser are strictly restricted to administrators
  if (!user || !isAdmin) {
    return null;
  }

  return (
    <section
      aria-label={titleOverride || 'Navegador de Arquivos do Sistema e Firebase'}
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
    >
      {/* OS Explorer Window Title Bar */}
      <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <HardDrive className="w-5 h-5 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              {titleOverride || 'Navegador de Arquivos — Sistema & Banco Firebase'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Coleções = Pastas · JSON = Arquivo de Texto · /sistema/gestao_usuarios.app & Extensões = Arquivo de Aplicação Editável
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('details')}
              className={`inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'details'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              title="Visualização em Lista / Detalhes"
            >
              <ListIcon className="w-3.5 h-3.5" />
              <span>Detalhes</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex items-center gap-1 px-2.5 min-h-[32px] rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                viewMode === 'grid'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
              title="Visualização em Ícones"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Ícones</span>
            </button>
          </div>
        </div>
      </div>

      {/* OS Toolbar: History, Address Bar, Search & File Operations */}
      <div className="px-3 sm:px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5 bg-white dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          {/* Back / Forward / Up / Refresh */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={historyIndex <= 0}
              onClick={handleBack}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              title="Voltar"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={historyIndex >= history.length - 1}
              onClick={handleForward}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              title="Avançar"
              aria-label="Avançar"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={currentSegments.length === 0}
              onClick={handleUpFolder}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              title="Pasta acima"
              aria-label="Pasta acima"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                void loadDirectory(currentSegments);
                void refreshRootTree();
              }}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              title="Atualizar pasta"
              aria-label="Atualizar pasta"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {/* OS Breadcrumb / Editable Address Bar */}
          {editingAddress ? (
            <form onSubmit={(e) => void handleAddressSubmit(e)} className="flex-1 min-w-[200px] flex gap-1.5">
              <input
                type="text"
                autoFocus
                value={addressInput}
                onChange={(e) => setAddressInput(e.target.value)}
                onBlur={() => setEditingAddress(false)}
                placeholder="/sistema/gestao_usuarios.app ou /sistema/extensoes/extensoes"
                className="flex-1 px-3 min-h-[38px] rounded-lg border border-[#1a5f7a] bg-white dark:bg-slate-800 font-mono text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none"
              />
              <button
                type="submit"
                onMouseDown={(e) => e.preventDefault()}
                className="px-3 min-h-[38px] rounded-lg bg-[#1a5f7a] text-white text-xs font-semibold cursor-pointer"
              >
                Ir
              </button>
            </form>
          ) : (
            <div
              onClick={() => {
                setAddressInput(listing?.path || '/');
                setEditingAddress(true);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setAddressInput(listing?.path || '/');
                  setEditingAddress(true);
                }
              }}
              title="Clique para digitar um caminho (ex: /sistema/gestao_usuarios.app)"
              className="flex-1 min-w-[200px] min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 flex items-center gap-1 overflow-x-auto no-scrollbar text-xs cursor-text"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  navigateTo([]);
                }}
                className="inline-flex items-center gap-1 px-1.5 py-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 font-semibold text-slate-800 dark:text-slate-100 whitespace-nowrap cursor-pointer"
              >
                <HardDrive className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                <span>Raiz (/)</span>
              </button>
              {currentSegments.map((seg, idx) => {
                const clickable = inVirtualSystem || idx % 2 === 0;
                return (
                  <div key={`${seg}-${idx}`} className="inline-flex items-center gap-1 shrink-0">
                    <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (clickable) {
                          navigateTo(currentSegments.slice(0, idx + 1));
                        }
                      }}
                      className={`px-1.5 py-1 rounded whitespace-nowrap ${
                        clickable
                          ? 'hover:bg-slate-200/70 dark:hover:bg-slate-700 font-semibold text-slate-800 dark:text-slate-100 cursor-pointer'
                          : 'text-slate-500 dark:text-slate-400 font-mono cursor-default'
                      }`}
                    >
                      {seg}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Search inside current folder */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar pasta, texto ou app..."
              className="w-full pl-8 pr-3 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
            />
          </div>
        </div>

        {/* Action Strip & Type Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
            {!inVirtualSystem && (
              <button
                type="button"
                onClick={() => {
                  setNewFileOpen(false);
                  setNewAppOpen(false);
                  setNewFolderOpen((v) => !v);
                }}
                className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <FolderPlus className="w-3.5 h-3.5 text-amber-600" />
                <span>Nova Pasta</span>
              </button>
            )}

            {inExtensionsAppFolder && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setNewFolderOpen(false);
                    setNewFileOpen(false);
                    setNewAppOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <AppWindow className="w-3.5 h-3.5" />
                  <span>Nova Aplicação Editável</span>
                </button>

                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Instalar Aplicação (.app / .json)</span>
                </button>
              </>
            )}

            {currentSegments[0]?.toLowerCase() === 'users' && onOpenUserManagement && (
              <button
                type="button"
                onClick={onOpenUserManagement}
                className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Gerenciar Usuários</span>
              </button>
            )}

            {currentSegments.length > 0 && !inVirtualSystem && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setNewFolderOpen(false);
                    setNewAppOpen(false);
                    setNewFileBody(JSON.stringify(TEXT_FILE_TEMPLATES[newFileTemplate], null, 2));
                    setNewFileOpen((v) => !v);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FilePlus className="w-3.5 h-3.5" />
                  <span>Novo Arquivo de Texto</span>
                </button>

                <button
                  type="button"
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                  <span>Enviar (.json / .txt)</span>
                </button>
              </>
            )}

            <input
              ref={uploadInputRef}
              type="file"
              multiple
              accept=".app,.json,.txt,application/json,text/plain"
              onChange={(e) => void handleUploadFiles(e)}
              className="hidden"
            />

            {selectedDownloadableEntries.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleBulkDownloadAsText}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar ({selectedDownloadableEntries.length})</span>
                </button>
                {!inVirtualSystem && (
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmDeleteTarget({
                        mode: 'firestore-doc',
                        docIds: selectedDownloadableEntries.map((f) => f.rawId),
                        label: `${selectedDownloadableEntries.length} arquivo(s) selecionado(s)`,
                        hasProtected: selectedDownloadableEntries.some((f) => f.isSystemProtected),
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Excluir ({selectedDownloadableEntries.length})</span>
                  </button>
                )}
              </>
            )}
          </div>

          {/* Classification Filter */}
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs overflow-x-auto no-scrollbar shrink-0">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'folder', label: 'Pastas' },
                { id: 'text-file', label: 'Arquivos de Texto' },
                { id: 'editable-app', label: 'Aplicações Editáveis' },
              ] as { id: TypeFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-2.5 min-h-[30px] rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  typeFilter === opt.id
                    ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Inline Create Folder Panel */}
        {newFolderOpen && !inVirtualSystem && (
          <form
            onSubmit={(e) => void handleCreateFolder(e)}
            className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs"
          >
            <div className="font-bold text-slate-800 dark:text-slate-100">
              {currentSegments.length === 0
                ? 'Nova Pasta (Coleção Raiz no Firestore)'
                : activeEntry
                  ? `Nova Subpasta em ${activeEntry.rawId}`
                  : 'Abrir Coleção Raiz no Firestore'}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Ex: logs_auditoria ou comentarios"
                className="flex-1 px-3 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-base sm:text-xs text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-4 min-h-[40px] rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white font-semibold cursor-pointer"
              >
                Criar / Abrir Pasta
              </button>
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="px-3 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
            </div>
            <label className="inline-flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={newFolderCreateSeed}
                onChange={(e) => setNewFolderCreateSeed(e.target.checked)}
                className="accent-[#1a5f7a]"
              />
              <span>
                Criar arquivo texto inicial (<code>init.json</code>) para gravar a pasta imediatamente no Firebase
              </span>
            </label>
          </form>
        )}

        {/* Inline Create Editable App Panel */}
        {newAppOpen && inExtensionsAppFolder && (
          <form
            onSubmit={(e) => void handleCreateCustomApp(e)}
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs"
          >
            <div className="font-bold text-slate-900 dark:text-white">
              Criar Novo Arquivo de Aplicação Editável em /sistema/extensoes/extensoes
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input
                type="text"
                value={newAppId}
                onChange={(e) => setNewAppId(e.target.value)}
                placeholder="ID (ex: ext_meu_modulo)"
                className="px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-base sm:text-xs"
              />
              <input
                type="text"
                value={newAppName}
                onChange={(e) => setNewAppName(e.target.value)}
                placeholder="Nome da Aplicação"
                className="sm:col-span-2 px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-xs"
              />
              <input
                type="text"
                value={newAppVersion}
                onChange={(e) => setNewAppVersion(e.target.value)}
                placeholder="Versão (1.0.0)"
                className="px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-base sm:text-xs"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newAppDesc}
                onChange={(e) => setNewAppDesc(e.target.value)}
                placeholder="Descrição da extensão / aplicação"
                className="sm:col-span-2 px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-xs"
              />
              <select
                value={newAppCategory}
                onChange={(e) => setNewAppCategory(e.target.value as ExtensionCategory)}
                className="px-3 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-xs"
              >
                <option value="ui">Aparência & Interface</option>
                <option value="search-engine">Buscadores</option>
                <option value="importer">Importação & Tempo Real</option>
                <option value="verification">Auditoria</option>
                <option value="citation">Citações</option>
                <option value="security">Segurança</option>
              </select>
            </div>
            <textarea
              value={newAppConfigText}
              onChange={(e) => setNewAppConfigText(e.target.value)}
              rows={4}
              spellCheck={false}
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewAppOpen(false)}
                className="px-3.5 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 min-h-[36px] rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white font-semibold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Criar Aplicação</span>
              </button>
            </div>
          </form>
        )}

        {/* Inline Create Text File Panel */}
        {newFileOpen && currentSegments.length > 0 && !inVirtualSystem && (
          <form
            onSubmit={(e) => void handleCreateTextFile(e)}
            className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-slate-900 dark:text-white">
                Criar Novo Arquivo de Texto (JSON) em {listing?.path}
              </span>
              <select
                value={newFileTemplate}
                onChange={(e) => {
                  const nextTpl = e.target.value as 'generic' | 'article' | 'notification';
                  setNewFileTemplate(nextTpl);
                  setNewFileBody(JSON.stringify(TEXT_FILE_TEMPLATES[nextTpl], null, 2));
                }}
                className="px-2.5 min-h-[34px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-xs"
              >
                <option value="generic">Modelo: Texto JSON Genérico</option>
                <option value="article">Modelo: Artigo (articlesdoc)</option>
                <option value="notification">Modelo: Notificação</option>
              </select>
            </div>
            <input
              type="text"
              value={newFileName}
              onChange={(e) => setNewFileName(e.target.value)}
              placeholder="Nome do arquivo (ex: config-extra.json) — deixe em branco para ID automático"
              className="w-full px-3 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-base sm:text-xs text-slate-900 dark:text-white"
            />
            <textarea
              value={newFileBody}
              onChange={(e) => setNewFileBody(e.target.value)}
              rows={6}
              spellCheck={false}
              className="w-full p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-base sm:text-xs text-slate-900 dark:text-white"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFileOpen(false)}
                className="px-3.5 min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingFile}
                className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{savingFile ? 'Gravando...' : 'Criar Arquivo Texto'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Inline Delete Confirmation */}
        {confirmDeleteTarget && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-rose-800 dark:text-rose-200">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Excluir permanentemente <strong>{confirmDeleteTarget.label}</strong>?
                {confirmDeleteTarget.hasProtected
                  ? ' Atenção: inclui arquivo protegido de sistema!'
                  : ''}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleExecuteDelete()}
                className="px-3.5 min-h-[36px] rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-semibold cursor-pointer disabled:opacity-50"
              >
                {deleting ? 'Excluindo...' : 'Confirmar Exclusão'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteTarget(null)}
                className="px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main OS Explorer Body: Left Folders Tree + Center Directory + Right Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[245px_1fr] min-h-[490px]">
        {/* Left Navigation Tree (Pastas) */}
        <aside className="border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="px-2 py-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Navegação de Pastas
            </div>
            <button
              type="button"
              onClick={() => navigateTo([])}
              className={`w-full flex items-center justify-between gap-2 px-2.5 min-h-[36px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                currentSegments.length === 0
                  ? 'bg-[#1a5f7a] text-white'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800'
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <HardDrive className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Raiz (/)</span>
              </span>
              <span className="tabular-nums text-[11px] opacity-80">{rootFolders.length}</span>
            </button>

            <div className="pl-2 space-y-0.5">
              {rootFolders.map((folder) => {
                const isSistemaFolder = folder.rawId === 'sistema';
                const activeRoot =
                  currentSegments[0]?.toLowerCase() === folder.rawId.toLowerCase();
                return (
                  <div key={folder.id} className="space-y-0.5">
                    <div className="flex items-center gap-1 group">
                      <button
                        type="button"
                        onClick={() => navigateTo([folder.rawId])}
                        className={`flex-1 flex items-center justify-between gap-2 px-2.5 min-h-[34px] rounded-lg text-xs transition-colors cursor-pointer min-w-0 ${
                          activeRoot && currentSegments.length === 1
                            ? 'bg-[#1a5f7a]/15 text-[#1a5f7a] dark:text-[#61a5c2] font-bold'
                            : activeRoot
                              ? 'text-[#1a5f7a] dark:text-[#61a5c2] font-semibold'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 font-medium'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 truncate">
                          {activeRoot ? (
                            <FolderOpen className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          ) : (
                            <Folder className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          )}
                          <span className="truncate">{folder.name}</span>
                        </span>
                        <span className="tabular-nums text-[11px] text-slate-400">
                          {folder.sizeBytes}
                        </span>
                      </button>
                      {!folder.isSystemProtected && (
                        <button
                          type="button"
                          onClick={() => {
                            removeCustomRootCollection(folder.rawId);
                            void refreshRootTree();
                            if (currentSegments[0] === folder.rawId) navigateTo([]);
                          }}
                          title="Remover atalho da pasta personalizada"
                          className="opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </div>

                    {/* Nested /sistema -> gestao_usuarios.app + extensoes -> extensoes tree always visible for OS clarity */}
                    {isSistemaFolder && (
                      <div className="pl-4 space-y-0.5 border-l border-slate-200 dark:border-slate-800 ml-3">
                        <button
                          type="button"
                          onClick={openUserManagementApp}
                          className={`w-full flex items-center gap-1.5 px-2 min-h-[30px] rounded-lg text-xs transition-colors cursor-pointer ${
                            activeEntry?.rawId === USER_MANAGEMENT_APP_ID
                              ? 'bg-indigo-600 text-white font-bold'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                          }`}
                        >
                          <AppWindow
                            className={`w-3.5 h-3.5 shrink-0 ${
                              activeEntry?.rawId === USER_MANAGEMENT_APP_ID
                                ? 'text-white'
                                : 'text-indigo-600 dark:text-indigo-400'
                            }`}
                          />
                          <span className="truncate font-mono text-[11px]">
                            gestao_usuarios.app
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => navigateTo(['sistema', 'extensoes'])}
                          className={`w-full flex items-center justify-between gap-2 px-2 min-h-[30px] rounded-lg text-xs transition-colors cursor-pointer ${
                            currentSegments.length === 2 &&
                            currentSegments[0] === 'sistema' &&
                            currentSegments[1] === 'extensoes'
                              ? 'bg-[#1a5f7a]/15 text-[#1a5f7a] dark:text-[#61a5c2] font-bold'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                          }`}
                        >
                          <span className="inline-flex items-center gap-1.5 truncate">
                            <Folder className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                            <span className="truncate">extensoes</span>
                          </span>
                          <span className="tabular-nums text-[11px] text-slate-400">1</span>
                        </button>

                        <div className="pl-3.5 border-l border-slate-200 dark:border-slate-800 ml-2.5">
                          <button
                            type="button"
                            onClick={() => navigateTo(['sistema', 'extensoes', 'extensoes'])}
                            className={`w-full flex items-center justify-between gap-2 px-2 min-h-[30px] rounded-lg text-xs transition-colors cursor-pointer ${
                              inExtensionsAppFolder
                                ? 'bg-[#1a5f7a] text-white font-bold'
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                            }`}
                          >
                            <span className="inline-flex items-center gap-1.5 truncate">
                              <FolderOpen
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  inExtensionsAppFolder ? 'text-amber-300' : 'text-amber-600'
                                }`}
                              />
                              <span className="truncate">extensoes</span>
                            </span>
                            <span className="tabular-nums text-[11px] opacity-80">
                              {EXTENSION_REGISTRY.length + (settings.customExtensionApps?.length || 0)}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Admin-only quick navigation block inside OS sidebar */}
          {isAdmin && (
            <div className="space-y-1 pt-3 border-t border-slate-200 dark:border-slate-800">
              <div className="px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Navegação Admin</span>
              </div>
              <button
                type="button"
                onClick={openUserManagementApp}
                className={`w-full flex items-center gap-2 px-2.5 min-h-[32px] rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  activeEntry?.rawId === USER_MANAGEMENT_APP_ID
                    ? 'bg-indigo-600 text-white font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`}
              >
                <AppWindow className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Gestão Usuários (.app)</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo(['sistema', 'extensoes', 'extensoes'])}
                className={`w-full flex items-center gap-2 px-2.5 min-h-[32px] rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  inExtensionsAppFolder
                    ? 'bg-indigo-600 text-white font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`}
              >
                <AppWindow className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Extensões (.app)</span>
              </button>
              <button
                type="button"
                onClick={() => navigateTo(['users'])}
                className={`w-full flex items-center gap-2 px-2.5 min-h-[32px] rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  currentSegments[0]?.toLowerCase() === 'users'
                    ? 'bg-[#1a5f7a] text-white font-semibold'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`}
              >
                <Folder className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span className="truncate">Pasta /users</span>
              </button>
              {onOpenUserManagement && (
                <button
                  type="button"
                  onClick={onOpenUserManagement}
                  className="w-full flex items-center gap-2 px-2.5 min-h-[32px] rounded-lg text-xs font-semibold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/60 cursor-pointer transition-colors"
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Gerenciar Usuários</span>
                </button>
              )}
            </div>
          )}

          {/* Classification Reference */}
          <div className="hidden lg:block p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] text-slate-500 dark:text-slate-400 space-y-1.5">
            <div className="font-bold text-slate-700 dark:text-slate-200">
              Classificação de Arquivos
            </div>
            <div className="flex items-center gap-1.5">
              <Folder className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Coleções / Dir. = Pasta</span>
            </div>
            <div className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
              <span>JSON = Arquivo de Texto</span>
            </div>
            <div className="flex items-center gap-1.5">
              <AppWindow className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
              <span>Extensões = Aplic. Editável</span>
            </div>
          </div>
        </aside>

        {/* Center File Area + Optional Right Split Inspector */}
        <div
          className={`grid grid-cols-1 min-w-0 ${
            activeEntry
              ? editorExpanded
                ? 'xl:grid-cols-[280px_1fr]'
                : 'xl:grid-cols-[1.1fr_1fr]'
              : ''
          }`}
        >
          {/* Directory Listing */}
          <div className="min-w-0 overflow-x-auto flex flex-col">
            {loadError ? (
              <div className="p-6 text-center space-y-2">
                <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
                <p className="text-xs font-semibold text-rose-700 dark:text-rose-400 break-words">
                  {loadError}
                </p>
                <button
                  type="button"
                  onClick={() => void loadDirectory(currentSegments)}
                  className="px-4 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Tentar novamente
                </button>
              </div>
            ) : loading ? (
              <div className="p-4 space-y-2">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800/70 animate-pulse"
                  />
                ))}
              </div>
            ) : visibleEntries.length === 0 ? (
              <div className="p-10 text-center space-y-2 text-slate-500 dark:text-slate-400">
                <FolderOpen className="w-10 h-10 mx-auto text-amber-600/60" />
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  {searchQuery
                    ? 'Nenhum item corresponde à busca nesta pasta'
                    : 'Esta pasta está vazia'}
                </p>
                <p className="text-xs">
                  {inVirtualSystem
                    ? 'Ajuste os filtros acima para visualizar as pastas ou arquivos.'
                    : currentSegments.length > 0
                      ? 'Crie um novo Arquivo de Texto (JSON) ou envie arquivos .json / .txt do computador.'
                      : 'Adicione ou abra uma coleção para visualizar seus arquivos.'}
                </p>
                {currentSegments.length > 0 && !inVirtualSystem && !searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setNewFileBody(JSON.stringify(TEXT_FILE_TEMPLATES[newFileTemplate], null, 2));
                      setNewFileOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 min-h-[38px] rounded-lg bg-[#1a5f7a] text-white text-xs font-semibold cursor-pointer mt-2"
                  >
                    <FilePlus className="w-3.5 h-3.5" />
                    <span>Criar Primeiro Arquivo de Texto</span>
                  </button>
                )}
              </div>
            ) : viewMode === 'details' ? (
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pl-3 pr-2 w-8">
                      {listing && listing.files.length > 0 && (
                        <input
                          type="checkbox"
                          aria-label="Selecionar todos os arquivos"
                          checked={
                            listing.files.length > 0 &&
                            listing.files.every((f) => selectedIds.has(f.id))
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedIds(new Set(listing.files.map((f) => f.id)));
                            } else {
                              setSelectedIds(new Set());
                            }
                          }}
                          className="accent-[#1a5f7a] w-3.5 h-3.5"
                        />
                      )}
                    </th>
                    <th className="py-2.5 pr-3 font-semibold">Nome</th>
                    <th className="py-2.5 pr-3 font-semibold whitespace-nowrap">Tipo</th>
                    <th className="py-2.5 pr-3 font-semibold text-right whitespace-nowrap">Tamanho</th>
                    <th className="py-2.5 pr-3 font-semibold whitespace-nowrap hidden sm:table-cell">
                      Modificado
                    </th>
                    <th className="py-2.5 pr-3 font-semibold text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {visibleEntries.map((entry) => {
                    const isSelected = activeEntry?.id === entry.id;
                    const isChecked = selectedIds.has(entry.id);
                    const appMeta = entry.editableApp;
                    return (
                      <tr
                        key={entry.id}
                        onClick={() => openEntry(entry)}
                        onDoubleClick={() => openEntry(entry)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-sky-50/80 dark:bg-sky-950/40'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                        }`}
                      >
                        <td
                          className="py-2 pl-3 pr-2"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {entry.kind !== 'folder' && (
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => toggleSelectEntry(entry.id)}
                              aria-label={`Selecionar ${entry.name}`}
                              className="accent-[#1a5f7a] w-3.5 h-3.5"
                            />
                          )}
                        </td>
                        <td className="py-2 pr-3 min-w-[180px] max-w-[320px]">
                          <div className="flex items-center gap-2.5">
                            {entry.kind === 'folder' ? (
                              <Folder className="w-4 h-4 text-amber-600 shrink-0" />
                            ) : entry.kind === 'editable-app' ? (
                              <AppWindow
                                className={`w-4 h-4 shrink-0 ${
                                  appMeta?.enabled
                                    ? 'text-indigo-600 dark:text-indigo-400'
                                    : 'text-slate-400'
                                }`}
                              />
                            ) : (
                              <FileText className="w-4 h-4 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white truncate font-mono text-[12px]">
                                {entry.name}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {entry.previewSummary}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap text-slate-600 dark:text-slate-300">
                          {entry.typeLabel}
                        </td>
                        <td className="py-2 pr-3 text-right whitespace-nowrap tabular-nums text-slate-600 dark:text-slate-300 font-mono">
                          {entry.kind === 'folder'
                            ? `${entry.sizeBytes} ${entry.sizeBytes === 1 ? 'item' : 'itens'}`
                            : formatFileSize(entry.sizeBytes)}
                        </td>
                        <td className="py-2 pr-3 whitespace-nowrap tabular-nums text-slate-500 dark:text-slate-400 hidden sm:table-cell">
                          {entry.modifiedAt
                            ? entry.modifiedAt.toLocaleString('pt-BR', {
                                dateStyle: 'short',
                                timeStyle: 'short',
                              })
                            : '—'}
                        </td>
                        <td
                          className="py-2 pr-3 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {entry.kind === 'folder' ? (
                            <button
                              type="button"
                              onClick={() => openEntry(entry)}
                              className="px-2.5 min-h-[30px] rounded border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                            >
                              Abrir Pasta
                            </button>
                          ) : appMeta ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={appMeta.required}
                                onClick={() => void handleToggleEditableAppState(entry)}
                                className={`inline-flex items-center gap-1 px-2 min-h-[30px] rounded text-[11px] font-semibold transition-colors ${
                                  appMeta.required
                                    ? 'bg-[#1a5f7a]/15 text-[#1a5f7a] dark:text-[#61a5c2] cursor-not-allowed'
                                    : appMeta.enabled
                                      ? 'bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer'
                                      : 'bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-100 cursor-pointer'
                                }`}
                              >
                                {appMeta.required ? (
                                  <Lock className="w-3 h-3" />
                                ) : (
                                  <Power className="w-3 h-3" />
                                )}
                                <span>
                                  {appMeta.required ? 'Protegida' : appMeta.enabled ? 'Ativa' : 'Inativa'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEntry(entry)}
                                title="Editar aplicação"
                                className="min-w-[30px] min-h-[30px] inline-flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  downloadEntryAsTextFile(
                                    entry.name,
                                    entry.textContent || '{}',
                                    'txt',
                                  )
                                }
                                title="Baixar como Arquivo de Texto (.txt)"
                                className="min-w-[30px] min-h-[30px] inline-flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                              {!entry.isVirtualSystem && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmDeleteTarget({
                                      mode: 'firestore-doc',
                                      docIds: [entry.rawId],
                                      label: entry.name,
                                      hasProtected: Boolean(entry.isSystemProtected),
                                    })
                                  }
                                  title="Excluir arquivo"
                                  className="min-w-[30px] min-h-[30px] inline-flex items-center justify-center rounded border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div className="p-3 sm:p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                {visibleEntries.map((entry) => {
                  const isSelected = activeEntry?.id === entry.id;
                  const isChecked = selectedIds.has(entry.id);
                  const appMeta = entry.editableApp;
                  return (
                    <div
                      key={entry.id}
                      onClick={() => openEntry(entry)}
                      className={`relative p-3 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 min-h-[120px] ${
                        isSelected
                          ? 'border-[#1a5f7a] bg-sky-50/70 dark:bg-sky-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                      }`}
                    >
                      {entry.kind !== 'folder' && (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectEntry(entry.id)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Selecionar ${entry.name}`}
                          className="accent-[#1a5f7a] w-3.5 h-3.5 absolute top-2.5 right-2.5"
                        />
                      )}
                      <div className="flex items-center justify-between gap-2">
                        {entry.kind === 'folder' ? (
                          <Folder className="w-8 h-8 text-amber-600 shrink-0" />
                        ) : entry.kind === 'editable-app' ? (
                          <AppWindow
                            className={`w-8 h-8 shrink-0 ${
                              appMeta?.enabled
                                ? 'text-indigo-600 dark:text-indigo-400'
                                : 'text-slate-400'
                            }`}
                          />
                        ) : (
                          <FileText className="w-8 h-8 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-slate-900 dark:text-white truncate">
                          {entry.name}
                        </div>
                        {appMeta && (
                          <div className="text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate">
                            {appMeta.name}
                          </div>
                        )}
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {entry.typeLabel} ·{' '}
                          <span className="tabular-nums">
                            {entry.kind === 'folder'
                              ? `${entry.sizeBytes} ${entry.sizeBytes === 1 ? 'item' : 'itens'}`
                              : formatFileSize(entry.sizeBytes)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Desktop Docked Inspector / Editor */}
          {activeEntry && (
            <div className="hidden xl:flex flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-w-0">
              {renderInspectorPanel(false)}
            </div>
          )}
        </div>
      </div>

      {/* Mobile & Tablet (< xl) Modal Inspector / Editor */}
      {activeEntry && mobileInspectorOpen && (
        <div
          className="xl:hidden fixed inset-0 z-[110] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileInspectorOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label={`Editor de ${activeEntry.name}`}
        >
          <div className="bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl max-w-2xl w-full max-h-[92vh] h-[85vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            {renderInspectorPanel(true)}
          </div>
        </div>
      )}

      {/* OS Explorer Status Bar */}
      <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-2 tabular-nums">
          <span>
            {visibleEntries.length} {visibleEntries.length === 1 ? 'item' : 'itens'}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {listing?.folders.length || 0} pasta(s) /{' '}
            {listing?.files.filter((f) => f.kind === 'text-file').length || 0} texto(s) /{' '}
            {listing?.files.filter((f) => f.kind === 'editable-app').length || 0} aplicação(ões) editável(is)
          </span>
          {selectedDownloadableEntries.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#1a5f7a] dark:text-[#61a5c2]">
                {selectedDownloadableEntries.length} selecionado(s)
              </span>
            </>
          )}
        </div>
        <div className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span>Caminho atual: {listing?.path || '/'}</span>
        </div>
      </div>
    </section>
  );
}
