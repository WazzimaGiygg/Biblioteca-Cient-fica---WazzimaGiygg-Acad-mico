import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import {
  EXTENSION_REGISTRY,
  createDefaultAdminSettings,
  type AdminSystemSettings,
  type ExtensionBootStatus,
  type ExtensionId,
  type ExtensionLoadDiagnostic,
  type UntrustedArticleRecord,
} from '../types/extensions';
import type { DataSourceMode } from '../types/academico';
import { type AppearanceTheme } from '../types/theme';
import {
  getEnabledRepositoryModes,
  loadSettingsFromSystem,
  readLocalSettings,
  saveSettingsToSystem,
  subscribeRemoteSystemSettings,
} from '../services/systemSettingsService';
import { syncLinkGuardRuntime } from '../utils/linkUtils';
import { syncContentProtectionRuntime } from '../utils/contentProtection';
import {
  buildAndVerifyExtensionDiagnostics,
  isExtensionBootVerified,
} from '../utils/extensionIntegrity';
import {
  buildUntrustedIndex,
  sanitizeUntrustedArticles,
  type UntrustedIndex,
} from '../utils/untrustedArticles';

interface ExtensionContextValue {
  bootStatus: ExtensionBootStatus;
  bootError: string | null;
  syncedWithCloud: boolean;
  allExtensionsVerified: boolean;
  diagnostics: ExtensionLoadDiagnostic[];
  settings: AdminSystemSettings;
  isExtensionEnabled: (id: ExtensionId) => boolean;
  enabledRepoModes: DataSourceMode[];
  reloadExtensions: (overrideBypassSim?: boolean) => Promise<void>;
  updateSettings: (
    patch: Partial<AdminSystemSettings>,
    adminEmail?: string | null,
  ) => Promise<{ syncedWithCloud: boolean }>;
  toggleExtension: (
    id: ExtensionId,
    enabled: boolean,
    adminEmail?: string | null,
  ) => Promise<{ syncedWithCloud: boolean }>;
  resetAllSettings: (adminEmail?: string | null) => Promise<{ syncedWithCloud: boolean }>;
  activeTheme: AppearanceTheme;
  effectiveTheme: AppearanceTheme;
  setActiveTheme: (theme: AppearanceTheme) => void;
  setAdminDefaultTheme: (
    theme: AppearanceTheme,
    adminEmail?: string | null,
  ) => Promise<{ syncedWithCloud: boolean }>;
  untrustedArticles: UntrustedArticleRecord[];
  untrustedIndex: UntrustedIndex;
  upsertUntrustedArticle: (
    record: UntrustedArticleRecord,
    adminEmail?: string | null,
  ) => Promise<{ syncedWithCloud: boolean }>;
  removeUntrustedArticle: (
    recordId: string,
    adminEmail?: string | null,
  ) => Promise<{ syncedWithCloud: boolean }>;
}

const ExtensionContext = createContext<ExtensionContextValue | null>(null);

export function ExtensionProvider({ children }: { children: React.ReactNode }) {
  const [bootStatus, setBootStatus] = useState<ExtensionBootStatus>('loading');
  const [bootError, setBootError] = useState<string | null>(null);
  const [syncedWithCloud, setSyncedWithCloud] = useState(false);
  const [settings, setSettings] = useState<AdminSystemSettings>(readLocalSettings);
  const [diagnostics, setDiagnostics] = useState<ExtensionLoadDiagnostic[]>([]);
  // Optional temporary session preview override; every fresh visit starts with settings.defaultTheme
  const [sessionUserTheme, setSessionUserTheme] = useState<AppearanceTheme | null>(null);

  const setActiveTheme = useCallback((nextTheme: AppearanceTheme) => {
    if (nextTheme === 'maintenance') return;
    setSessionUserTheme(nextTheme);
  }, []);

  const applyRuntimeAndVerify = useCallback(
    (
      nextSettings: AdminSystemSettings,
      simulateIncompleteIds: Set<ExtensionId> = new Set(),
    ) => {
      syncLinkGuardRuntime(
        nextSettings.extensionStates.ext_link_guard !== false,
        nextSettings.externalRedirectPrefix,
      );
      syncContentProtectionRuntime({
        archiveAiShieldEnabled: nextSettings.extensionStates.ext_archive_ai_shield !== false,
        wikimediaAntiCopyEnabled: nextSettings.extensionStates.ext_wikimedia_anti_copy !== false,
      });
      return buildAndVerifyExtensionDiagnostics(nextSettings, simulateIncompleteIds);
    },
    [],
  );

  const loadAndVerifyExtensions = useCallback(
    async (overrideBypassSim = false) => {
      setBootStatus('loading');
      setBootError(null);

      try {
        const {
          settings: loadedSettings,
          syncedWithCloud: cloudOk,
          integrityError,
        } = await loadSettingsFromSystem();
        setSyncedWithCloud(cloudOk);

        const urlParams = new URLSearchParams(window.location.search);
        const urlBlockTest = urlParams.get('ext_block_test') === '1';
        const urlPartialTest = urlParams.get('ext_partial_test') === '1';

        if (!overrideBypassSim && (loadedSettings.simulateBootFailure || urlBlockTest)) {
          const failedDiagnostics: ExtensionLoadDiagnostic[] = EXTENSION_REGISTRY.map((ext) => ({
            id: ext.id,
            name: ext.name,
            enabled: loadedSettings.extensionStates[ext.id] !== false,
            loaded: !ext.required,
            statusText: ext.required
              ? 'Falha na verificação obrigatória de integridade'
              : 'Suspensa pela regra WAD.08.GJ.01',
          }));
          setSettings(loadedSettings);
          setDiagnostics(failedDiagnostics);
          setBootError(
            'Regra WAD.08.GJ.01 acionada: as extensões essenciais não puderam ser validadas. O acesso ao site foi bloqueado.',
          );
          setBootStatus('blocked');
          return;
        }

        const simulatedFailedIds = new Set<ExtensionId>();
        if (!overrideBypassSim && urlPartialTest) {
          simulatedFailedIds.add('ext_citations_abnt');
          simulatedFailedIds.add('ext_link_guard');
        }

        const { diagnostics: verifiedDiagnostics, check } = applyRuntimeAndVerify(
          loadedSettings,
          simulatedFailedIds,
        );

        setSettings(loadedSettings);
        setDiagnostics(verifiedDiagnostics);

        if (integrityError) {
          setBootError(
            `${integrityError} O acesso foi impedido até que as extensões sejam restauradas corretamente.`,
          );
          setBootStatus('blocked');
          return;
        }

        if (!check.complete) {
          setBootError(
            check.reason ||
              `Carregamento incompleto: apenas ${check.verifiedCount} de ${check.expectedCount} extensões foram carregadas corretamente. Acesso impedido.`,
          );
          setBootStatus('blocked');
          return;
        }

        setBootStatus('ready');
      } catch (err) {
        setDiagnostics([]);
        setBootError(
          err instanceof Error
            ? err.message
            : 'Erro fatal ao carregar as extensões do WazzimaGiygg Acadêmico.',
        );
        setBootStatus('blocked');
      }
    },
    [applyRuntimeAndVerify],
  );

  useEffect(() => {
    void loadAndVerifyExtensions(false);
  }, [loadAndVerifyExtensions]);

  // Live updates if Firestore system_settings changes
  useEffect(() => {
    const unsubscribe = subscribeRemoteSystemSettings((remote) => {
      const { diagnostics: verifiedDiagnostics, check } = applyRuntimeAndVerify(remote);
      setSettings(remote);
      setDiagnostics(verifiedDiagnostics);
      setSyncedWithCloud(true);

      if (remote.simulateBootFailure || !check.complete) {
        setBootError(
          remote.simulateBootFailure
            ? 'Modo de bloqueio de boot ativado remotamente pelo Administrador.'
            : check.reason || 'Extensões incompletas ou inválidas após sincronização.',
        );
        setBootStatus('blocked');
      } else {
        setBootError(null);
        setBootStatus('ready');
      }
    });
    return () => unsubscribe();
  }, [applyRuntimeAndVerify]);

  const updateSettings = useCallback(
    async (patch: Partial<AdminSystemSettings>, adminEmail?: string | null) => {
      const next: AdminSystemSettings = {
        ...settings,
        ...patch,
        updatedAt: new Date().toISOString(),
        updatedByEmail: adminEmail || settings.updatedByEmail,
      };
      const { diagnostics: verifiedDiagnostics, check } = applyRuntimeAndVerify(next);
      setSettings(next);
      setDiagnostics(verifiedDiagnostics);
      if (!check.complete) {
        setBootError(check.reason || 'Falha de integridade após alteração das configurações.');
        setBootStatus('blocked');
      }
      const { syncedWithCloud: cloudOk } = await saveSettingsToSystem(next);
      setSyncedWithCloud(cloudOk);
      return { syncedWithCloud: cloudOk };
    },
    [applyRuntimeAndVerify, settings],
  );

  const setAdminDefaultTheme = useCallback(
    async (theme: AppearanceTheme, adminEmail?: string | null) => {
      setSessionUserTheme(null);
      return updateSettings({ defaultTheme: theme }, adminEmail);
    },
    [updateSettings],
  );

  const untrustedArticles = useMemo<UntrustedArticleRecord[]>(
    () => sanitizeUntrustedArticles(settings.untrustedArticles),
    [settings.untrustedArticles],
  );

  const untrustedIndex = useMemo<UntrustedIndex>(
    () => buildUntrustedIndex(untrustedArticles),
    [untrustedArticles],
  );

  const upsertUntrustedArticle = useCallback(
    async (record: UntrustedArticleRecord, adminEmail?: string | null) => {
      const existing = untrustedArticles.filter((r) => r.id !== record.id);
      const nextList = sanitizeUntrustedArticles([record, ...existing]);
      return updateSettings({ untrustedArticles: nextList }, adminEmail);
    },
    [untrustedArticles, updateSettings],
  );

  const removeUntrustedArticle = useCallback(
    async (recordId: string, adminEmail?: string | null) => {
      const nextList = untrustedArticles.filter((r) => r.id !== recordId);
      return updateSettings({ untrustedArticles: nextList }, adminEmail);
    },
    [untrustedArticles, updateSettings],
  );

  const toggleExtension = useCallback(
    async (id: ExtensionId, enabled: boolean, adminEmail?: string | null) => {
      const def = EXTENSION_REGISTRY.find((e) => e.id === id);
      const safeEnabled = def?.required ? true : enabled;
      const nextStates: Record<ExtensionId, boolean> = {
        ...settings.extensionStates,
        [id]: safeEnabled,
      };
      const next: AdminSystemSettings = {
        ...settings,
        extensionStates: nextStates,
        realtimeStreamingUnified:
          id === 'ext_realtime_unified' ? safeEnabled : settings.realtimeStreamingUnified,
        updatedAt: new Date().toISOString(),
        updatedByEmail: adminEmail || settings.updatedByEmail,
      };
      const { diagnostics: verifiedDiagnostics, check } = applyRuntimeAndVerify(next);
      setSettings(next);
      setDiagnostics(verifiedDiagnostics);
      if (!check.complete) {
        setBootError(check.reason || 'Falha ao validar integridade após alternar extensão.');
        setBootStatus('blocked');
      }
      const { syncedWithCloud: cloudOk } = await saveSettingsToSystem(next);
      setSyncedWithCloud(cloudOk);
      return { syncedWithCloud: cloudOk };
    },
    [applyRuntimeAndVerify, settings],
  );

  const resetAllSettings = useCallback(
    async (adminEmail?: string | null) => {
      const fresh = createDefaultAdminSettings();
      fresh.updatedByEmail = adminEmail || undefined;
      setSessionUserTheme(null);
      applyRuntimeAndVerify(fresh);
      setSettings(fresh);
      const { syncedWithCloud: cloudOk } = await saveSettingsToSystem(fresh);
      setSyncedWithCloud(cloudOk);
      await loadAndVerifyExtensions(true);
      return { syncedWithCloud: cloudOk };
    },
    [applyRuntimeAndVerify, loadAndVerifyExtensions],
  );

  const isExtensionEnabled = useCallback(
    (id: ExtensionId) => {
      const def = EXTENSION_REGISTRY.find((e) => e.id === id);
      if (def?.required) return true;
      return settings.extensionStates[id] !== false;
    },
    [settings.extensionStates],
  );

  const enabledRepoModes = useMemo<DataSourceMode[]>(
    () => getEnabledRepositoryModes(settings.extensionStates),
    [settings.extensionStates],
  );

  const allExtensionsVerified = useMemo(
    () => isExtensionBootVerified(bootStatus, diagnostics),
    [bootStatus, diagnostics],
  );

  const activeTheme: AppearanceTheme = sessionUserTheme ?? settings.defaultTheme ?? 'light';
  const effectiveTheme: AppearanceTheme =
    settings.extensionStates.ext_theme_switcher === false ? 'light' : activeTheme;

  return (
    <ExtensionContext.Provider
      value={{
        bootStatus,
        bootError,
        syncedWithCloud,
        allExtensionsVerified,
        diagnostics,
        settings,
        isExtensionEnabled,
        enabledRepoModes,
        reloadExtensions: loadAndVerifyExtensions,
        updateSettings,
        toggleExtension,
        resetAllSettings,
        activeTheme,
        effectiveTheme,
        setActiveTheme,
        setAdminDefaultTheme,
        untrustedArticles,
        untrustedIndex,
        upsertUntrustedArticle,
        removeUntrustedArticle,
      }}
    >
      {children}
    </ExtensionContext.Provider>
  );
}

export function useExtensions(): ExtensionContextValue {
  const ctx = useContext(ExtensionContext);
  if (!ctx) {
    throw new Error('useExtensions must be used within an ExtensionProvider');
  }
  return ctx;
}
