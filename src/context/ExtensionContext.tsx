import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import {
  EXTENSION_REGISTRY,
  createDefaultAdminSettings,
  type AdminSystemSettings,
  type ExtensionBootStatus,
  type ExtensionId,
  type ExtensionLoadDiagnostic,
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

interface ExtensionContextValue {
  bootStatus: ExtensionBootStatus;
  bootError: string | null;
  syncedWithCloud: boolean;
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

  const loadAndVerifyExtensions = useCallback(async (overrideBypassSim = false) => {
    setBootStatus('loading');
    setBootError(null);

    try {
      const { settings: loadedSettings, syncedWithCloud: cloudOk } = await loadSettingsFromSystem();
      setSyncedWithCloud(cloudOk);

      const urlParams = new URLSearchParams(window.location.search);
      const urlBlockTest = urlParams.get('ext_block_test') === '1';

      if (
        !overrideBypassSim &&
        loadedSettings.strictBootGate &&
        (loadedSettings.simulateBootFailure || urlBlockTest)
      ) {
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

      if (!Array.isArray(EXTENSION_REGISTRY) || EXTENSION_REGISTRY.length === 0) {
        throw new Error('Registro de extensões vazio ou corrompido.');
      }

      const loadedDiagnostics: ExtensionLoadDiagnostic[] = EXTENSION_REGISTRY.map((ext) => {
        const enabled = ext.required ? true : loadedSettings.extensionStates[ext.id] !== false;
        return {
          id: ext.id,
          name: ext.name,
          enabled,
          loaded: true,
          statusText: enabled ? `Ativa (${ext.version})` : 'Desativada pelo Administrador',
        };
      });

      const missingRequired = loadedDiagnostics.find(
        (d, idx) => EXTENSION_REGISTRY[idx].required && (!d.loaded || !d.enabled),
      );
      if (loadedSettings.strictBootGate && missingRequired) {
        setDiagnostics(loadedDiagnostics);
        setBootError(
          `Extensão obrigatória "${missingRequired.name}" não foi carregada. O site não pode abrir.`,
        );
        setBootStatus('blocked');
        return;
      }

      if (loadedDiagnostics.filter((d) => d.loaded).length === 0) {
        throw new Error('Nenhuma extensão foi carregada no runtime.');
      }

      syncLinkGuardRuntime(
        loadedSettings.extensionStates.ext_link_guard !== false,
        loadedSettings.externalRedirectPrefix,
      );
      syncContentProtectionRuntime({
        archiveAiShieldEnabled: loadedSettings.extensionStates.ext_archive_ai_shield !== false,
        wikimediaAntiCopyEnabled: loadedSettings.extensionStates.ext_wikimedia_anti_copy !== false,
      });
      setSettings(loadedSettings);
      setDiagnostics(loadedDiagnostics);
      setBootStatus('ready');
    } catch (err) {
      setBootError(
        err instanceof Error
          ? err.message
          : 'Erro fatal ao carregar as extensões do WazzimaGiygg Acadêmico.',
      );
      setBootStatus('blocked');
    }
  }, []);

  useEffect(() => {
    void loadAndVerifyExtensions(false);
  }, [loadAndVerifyExtensions]);

  // Live updates if Firestore system_settings changes
  useEffect(() => {
    const unsubscribe = subscribeRemoteSystemSettings((remote) => {
      syncLinkGuardRuntime(
        remote.extensionStates.ext_link_guard !== false,
        remote.externalRedirectPrefix,
      );
      syncContentProtectionRuntime({
        archiveAiShieldEnabled: remote.extensionStates.ext_archive_ai_shield !== false,
        wikimediaAntiCopyEnabled: remote.extensionStates.ext_wikimedia_anti_copy !== false,
      });
      setSettings(remote);
      setSyncedWithCloud(true);
    });
    return () => unsubscribe();
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<AdminSystemSettings>, adminEmail?: string | null) => {
      const next: AdminSystemSettings = {
        ...settings,
        ...patch,
        updatedAt: new Date().toISOString(),
        updatedByEmail: adminEmail || settings.updatedByEmail,
      };
      syncLinkGuardRuntime(
        next.extensionStates.ext_link_guard !== false,
        next.externalRedirectPrefix,
      );
      syncContentProtectionRuntime({
        archiveAiShieldEnabled: next.extensionStates.ext_archive_ai_shield !== false,
        wikimediaAntiCopyEnabled: next.extensionStates.ext_wikimedia_anti_copy !== false,
      });
      setSettings(next);
      const { syncedWithCloud: cloudOk } = await saveSettingsToSystem(next);
      setSyncedWithCloud(cloudOk);
      return { syncedWithCloud: cloudOk };
    },
    [settings],
  );

  const setAdminDefaultTheme = useCallback(
    async (theme: AppearanceTheme, adminEmail?: string | null) => {
      setSessionUserTheme(null);
      return updateSettings({ defaultTheme: theme }, adminEmail);
    },
    [updateSettings],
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
      syncLinkGuardRuntime(
        next.extensionStates.ext_link_guard !== false,
        next.externalRedirectPrefix,
      );
      syncContentProtectionRuntime({
        archiveAiShieldEnabled: next.extensionStates.ext_archive_ai_shield !== false,
        wikimediaAntiCopyEnabled: next.extensionStates.ext_wikimedia_anti_copy !== false,
      });
      setSettings(next);
      setDiagnostics((prev) =>
        prev.map((d) =>
          d.id === id
            ? {
                ...d,
                enabled: safeEnabled,
                statusText: safeEnabled ? `Ativa (${def?.version || '1.0'})` : 'Desativada pelo Administrador',
              }
            : d,
        ),
      );
      const { syncedWithCloud: cloudOk } = await saveSettingsToSystem(next);
      setSyncedWithCloud(cloudOk);
      return { syncedWithCloud: cloudOk };
    },
    [settings],
  );

  const resetAllSettings = useCallback(
    async (adminEmail?: string | null) => {
      const fresh = createDefaultAdminSettings();
      fresh.updatedByEmail = adminEmail || undefined;
      setSessionUserTheme(null);
      syncLinkGuardRuntime(
        fresh.extensionStates.ext_link_guard !== false,
        fresh.externalRedirectPrefix,
      );
      syncContentProtectionRuntime({
        archiveAiShieldEnabled: fresh.extensionStates.ext_archive_ai_shield !== false,
        wikimediaAntiCopyEnabled: fresh.extensionStates.ext_wikimedia_anti_copy !== false,
      });
      setSettings(fresh);
      const { syncedWithCloud: cloudOk } = await saveSettingsToSystem(fresh);
      setSyncedWithCloud(cloudOk);
      await loadAndVerifyExtensions(true);
      return { syncedWithCloud: cloudOk };
    },
    [loadAndVerifyExtensions],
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

  const activeTheme: AppearanceTheme = sessionUserTheme ?? settings.defaultTheme ?? 'light';
  const effectiveTheme: AppearanceTheme =
    settings.extensionStates.ext_theme_switcher === false ? 'light' : activeTheme;

  return (
    <ExtensionContext.Provider
      value={{
        bootStatus,
        bootError,
        syncedWithCloud,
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
