import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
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
  List as ListIcon,
  Maximize2,
  Minimize2,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  AlertTriangle,
  X,
} from 'lucide-react';
import {
  classifyAsOsType,
  createTextFileInFirestore,
  deleteTextFilesFromFirestore,
  downloadEntryAsTextFile,
  formatFileSize,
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
  validateCollectionFolderName,
  type DirectoryListingResult,
  type ExplorerEntry,
} from '../services/firestoreExplorerService';
import { useToast } from './ToastContainer';

interface FirebaseFileExplorerProps {
  onDatabaseMutated?: () => Promise<void> | void;
}

type ViewMode = 'details' | 'grid';
type TypeFilter = 'all' | 'folder' | 'text-file';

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

export function FirebaseFileExplorer({ onDatabaseMutated }: FirebaseFileExplorerProps) {
  const { showToast } = useToast();

  // OS Navigation History
  const [history, setHistory] = useState<string[][]>([[]]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const currentSegments = history[historyIndex] || [];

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
  const [addressInput, setAddressInput] = useState('/');

  // Selection & Inspector
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeEntry, setActiveEntry] = useState<ExplorerEntry | null>(null);
  const [editorText, setEditorText] = useState('');
  const [editorDirty, setEditorDirty] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [touchLastModified, setTouchLastModified] = useState(true);
  const [editorExpanded, setEditorExpanded] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  // Inline OS Dialogs
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderCreateSeed, setNewFolderCreateSeed] = useState(true);

  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [newFileTemplate, setNewFileTemplate] = useState<'generic' | 'article' | 'notification'>('generic');
  const [newFileBody, setNewFileBody] = useState(JSON.stringify(TEXT_FILE_TEMPLATES.generic, null, 2));

  const [renameOpen, setRenameOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState('');

  const [subcollectionInput, setSubcollectionInput] = useState('');
  const [confirmDeleteTarget, setConfirmDeleteTarget] = useState<{
    docIds: string[];
    label: string;
    hasProtected: boolean;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const refreshRootTree = useCallback(async () => {
    try {
      const folders = await listAllRootFolders(true);
      setRootFolders(folders);
    } catch {
      // Non-fatal
    }
  }, []);

  const loadDirectory = useCallback(
    async (segments: string[]) => {
      setLoading(true);
      setLoadError(null);
      try {
        const res = await listExplorerDirectory(segments);
        setListing(res);
        setAddressInput(res.path);
        setSelectedIds(new Set());
        if (segments.length === 0) {
          setRootFolders(res.folders);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Erro ao listar pasta do Firestore.';
        setLoadError(msg);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void refreshRootTree();
  }, [refreshRootTree]);

  useEffect(() => {
    void loadDirectory(currentSegments);
  }, [currentSegments, loadDirectory]);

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
    if (currentSegments.length >= 3) {
      // Subcollection (/col/doc/sub) -> up to parent collection (/col)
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
      setMobileInspectorOpen(true);
    },
    [navigateTo, currentSegments],
  );

  const handleAddressSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const segments = parseExplorerAddressInput(addressInput);
    setEditingAddress(false);
    if (segments.length > 0 && segments.length % 2 === 0) {
      // Document path entered (e.g. /articlesdoc/docId): open parent folder & select doc
      const folderSegs = segments.slice(0, -1);
      const docId = stripJsonOrTxtExtension(segments[segments.length - 1]);
      navigateTo(folderSegs);
      try {
        const res = await listExplorerDirectory(folderSegs);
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

  const selectedFileEntries = useMemo(() => {
    if (!listing) return [];
    return listing.files.filter((f) => selectedIds.has(f.id));
  }, [listing, selectedIds]);

  const jsonSyntaxStatus = useMemo(() => {
    if (!activeEntry || activeEntry.kind !== 'text-file') return null;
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

  const handleSaveActiveFile = async () => {
    if (!activeEntry || activeEntry.kind !== 'text-file' || currentSegments.length === 0) return;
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
      showToast('Conteúdo do arquivo texto copiado.', 'success');
    } catch {
      showToast('Não foi possível copiar para a área de transferência.', 'error');
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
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
    if (currentSegments.length === 0) return;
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
    if (!activeEntry || activeEntry.kind !== 'text-file' || currentSegments.length === 0) return;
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
    if (!confirmDeleteTarget || currentSegments.length === 0) return;
    setDeleting(true);
    try {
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
      showToast(err instanceof Error ? err.message : 'Erro ao excluir arquivo(s).', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const handleUploadTextOrJsonFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0 || currentSegments.length === 0) return;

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
          // Plain .txt file: wrap as JSON object so Firestore persists it cleanly as Arquivo de Texto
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
    if (selectedFileEntries.length === 0) return;
    if (selectedFileEntries.length === 1) {
      const only = selectedFileEntries[0];
      downloadEntryAsTextFile(only.name, only.textContent || '{}', 'txt');
      showToast(`"${only.rawId}.txt" baixado como Arquivo de Texto.`, 'success');
      return;
    }

    const bundle = {
      folder: listing?.path || '/',
      classification: 'Arquivos de Texto (JSON · text/plain)',
      exportedAt: new Date().toISOString(),
      files: selectedFileEntries.map((f) => ({
        filename: f.name,
        classification: f.typeLabel,
        mimeType: f.mimeType,
        content: f.rawData || {},
      })),
    };
    downloadEntryAsTextFile(
      `${currentSegments.join('-') || 'firebase'}-export`,
      JSON.stringify(bundle, null, 2),
      'txt',
    );
    showToast(
      `${selectedFileEntries.length} arquivo(s) exportado(s) em um único Arquivo de Texto (.txt).`,
      'success',
    );
  };

  const handleOpenSubcollection = () => {
    if (!activeEntry || activeEntry.kind !== 'text-file') return;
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

  const renderInspectorPanel = (isModal = false) => {
    if (!activeEntry) {
      return (
        <div className="h-full flex flex-col items-center justify-center p-6 text-center text-slate-500 dark:text-slate-400">
          <FileText className="w-10 h-10 mb-2 opacity-40" />
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Nenhum arquivo selecionado
          </p>
          <p className="text-[11px] mt-1 max-w-xs">
            Clique em uma <strong>Pasta</strong> (coleção) para abrir ou selecione um{' '}
            <strong>Arquivo de Texto</strong> (JSON) para ler, editar, baixar ou excluir.
          </p>
        </div>
      );
    }

    return (
      <div className="flex flex-col h-full">
        {/* Inspector Header */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-slate-800/40 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <FileText className="w-4 h-4 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {activeEntry.name}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {activeEntry.typeLabel} (JSON · {activeEntry.mimeType}) ·{' '}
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
            <span>{savingFile ? 'Salvando...' : 'Salvar'}</span>
          </button>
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
        </div>

        {/* Rename Inline Bar */}
        {renameOpen && (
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
        {activeEntry.isSystemProtected && (
          <div className="px-3 py-2 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-900/60 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2 shrink-0">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              Arquivo de sistema protegido ({activeEntry.rawId}). Alterações afetam configurações globais.
            </span>
          </div>
        )}

        {/* Text Editor Area */}
        <div className="flex-1 flex flex-col min-h-[260px] p-3 gap-2">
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
                    ? 'JSON válido (alterações não salvas)'
                    : 'JSON válido · Sincronizado'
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
            aria-label={`Conteúdo do arquivo de texto ${activeEntry.name}`}
            className="flex-1 w-full min-h-[280px] p-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-mono text-base sm:text-xs leading-relaxed focus:outline-none focus:border-[#1a5f7a] resize-y"
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={touchLastModified}
                onChange={(e) => setTouchLastModified(e.target.checked)}
                className="accent-[#1a5f7a] w-3.5 h-3.5"
              />
              <span>Atualizar lastModified ao salvar</span>
            </label>
            <span className="tabular-nums font-mono">
              {editorText.split('\n').length} linhas · {formatFileSize(new Blob([editorText]).size)}
            </span>
          </div>

          {/* Open Nested Subcollection Folder */}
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
        </div>
      </div>
    );
  };

  return (
    <section
      aria-label="Navegador de Arquivos do Firebase"
      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden"
    >
      {/* OS Explorer Window Title Bar */}
      <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <HardDrive className="w-5 h-5 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              Gerenciador do Banco Firebase — Navegador de Arquivos
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Coleções classificadas como Pastas · Todos os arquivos JSON classificados como Arquivo de Texto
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
                placeholder="/articlesdoc ou /users"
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
              title="Clique para digitar um caminho de coleção"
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
                <span>Firebase</span>
              </button>
              {currentSegments.map((seg, idx) => (
                <div key={`${seg}-${idx}`} className="inline-flex items-center gap-1 shrink-0">
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (idx % 2 === 0) {
                        navigateTo(currentSegments.slice(0, idx + 1));
                      }
                    }}
                    className={`px-1.5 py-1 rounded whitespace-nowrap ${
                      idx % 2 === 0
                        ? 'hover:bg-slate-200/70 dark:hover:bg-slate-700 font-semibold text-slate-800 dark:text-slate-100 cursor-pointer'
                        : 'text-slate-500 dark:text-slate-400 font-mono cursor-default'
                    }`}
                  >
                    {seg}
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Search inside current folder */}
          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Pesquisar pasta ou arquivo..."
              className="w-full pl-8 pr-3 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-[#1a5f7a]"
            />
          </div>
        </div>

        {/* Action Strip & Type Filter */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
            <button
              type="button"
              onClick={() => {
                setNewFileOpen(false);
                setNewFolderOpen((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
            >
              <FolderPlus className="w-3.5 h-3.5 text-amber-600" />
              <span>Nova Pasta</span>
            </button>

            {currentSegments.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setNewFolderOpen(false);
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
                <input
                  ref={uploadInputRef}
                  type="file"
                  multiple
                  accept=".json,.txt,application/json,text/plain"
                  onChange={(e) => void handleUploadTextOrJsonFiles(e)}
                  className="hidden"
                />
              </>
            )}

            {selectedFileEntries.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={handleBulkDownloadAsText}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar .txt ({selectedFileEntries.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmDeleteTarget({
                      docIds: selectedFileEntries.map((f) => f.rawId),
                      label: `${selectedFileEntries.length} arquivo(s) selecionado(s)`,
                      hasProtected: selectedFileEntries.some((f) => f.isSystemProtected),
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir ({selectedFileEntries.length})</span>
                </button>
              </>
            )}
          </div>

          {/* Classification Filter */}
          <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs shrink-0">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'folder', label: 'Pastas' },
                { id: 'text-file', label: 'Arquivos de Texto' },
              ] as { id: TypeFilter; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTypeFilter(opt.id)}
                className={`px-2.5 min-h-[30px] rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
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
        {newFolderOpen && (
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

        {/* Inline Create Text File Panel */}
        {newFileOpen && currentSegments.length > 0 && (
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
                Excluir permanentemente <strong>{confirmDeleteTarget.label}</strong> do Firestore?
                {confirmDeleteTarget.hasProtected
                  ? ' Atenção: inclui documento protegido de sistema!'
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

      {/* Main OS Explorer Body: Left Folders Tree + Center Directory + Right Text File Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[230px_1fr] min-h-[480px]">
        {/* Left Navigation Tree (Pastas) */}
        <aside className="border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-3 flex flex-col justify-between gap-4">
          <div className="space-y-1">
            <div className="px-2 py-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
              Pastas do Banco (Coleções)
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
                <span className="truncate">Firebase (/)</span>
              </span>
              <span className="tabular-nums text-[11px] opacity-80">{rootFolders.length}</span>
            </button>

            <div className="pl-2 space-y-0.5">
              {rootFolders.map((folder) => {
                const active = currentSegments[0] === folder.rawId;
                return (
                  <div key={folder.id} className="flex items-center gap-1 group">
                    <button
                      type="button"
                      onClick={() => navigateTo([folder.rawId])}
                      className={`flex-1 flex items-center justify-between gap-2 px-2.5 min-h-[34px] rounded-lg text-xs transition-colors cursor-pointer min-w-0 ${
                        active
                          ? 'bg-[#1a5f7a]/12 text-[#1a5f7a] dark:text-[#61a5c2] font-bold'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 font-medium'
                      }`}
                    >
                      <span className="inline-flex items-center gap-2 truncate">
                        {active ? (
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
                );
              })}
            </div>
          </div>

          {/* Classification Reference */}
          <div className="hidden lg:block p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-[11px] text-slate-500 dark:text-slate-400 space-y-1">
            <div className="font-bold text-slate-700 dark:text-slate-200">
              Classificação de Tipos
            </div>
            <div className="flex items-center gap-1.5">
              <Folder className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>Coleções = Pasta</span>
            </div>
            <div className="flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
              <span>JSON = Arquivo de Texto</span>
            </div>
          </div>
        </aside>

        {/* Center File Area + Optional Right Split Inspector */}
        <div
          className={`grid grid-cols-1 min-w-0 ${
            activeEntry
              ? editorExpanded
                ? 'xl:grid-cols-[280px_1fr]'
                : 'xl:grid-cols-[1.15fr_1fr]'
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
                  {currentSegments.length > 0
                    ? 'Crie um novo Arquivo de Texto (JSON) ou envie arquivos .json / .txt do computador.'
                    : 'Adicione ou abra uma coleção para visualizar seus arquivos.'}
                </p>
                {currentSegments.length > 0 && !searchQuery && (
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
                          aria-label="Selecionar todos os arquivos texto"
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
                          {entry.kind === 'text-file' && (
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
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmDeleteTarget({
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
                  return (
                    <div
                      key={entry.id}
                      onClick={() => openEntry(entry)}
                      className={`relative p-3 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 min-h-[112px] ${
                        isSelected
                          ? 'border-[#1a5f7a] bg-sky-50/70 dark:bg-sky-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                      }`}
                    >
                      {entry.kind === 'text-file' && (
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectEntry(entry.id)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Selecionar ${entry.name}`}
                          className="accent-[#1a5f7a] w-3.5 h-3.5 absolute top-2.5 right-2.5"
                        />
                      )}
                      <div className="flex items-center gap-2">
                        {entry.kind === 'folder' ? (
                          <Folder className="w-8 h-8 text-amber-600 shrink-0" />
                        ) : (
                          <FileText className="w-8 h-8 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-mono text-xs font-bold text-slate-900 dark:text-white truncate">
                          {entry.name}
                        </div>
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

          {/* Desktop Docked Inspector / Text Editor */}
          {activeEntry && (
            <div className="hidden xl:flex flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-w-0">
              {renderInspectorPanel(false)}
            </div>
          )}
        </div>
      </div>

      {/* Mobile & Tablet (< xl) Modal Inspector / Text File Editor */}
      {activeEntry && mobileInspectorOpen && (
        <div
          className="xl:hidden fixed inset-0 z-[110] bg-black/70 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-2 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileInspectorOpen(false);
          }}
          role="dialog"
          aria-modal="true"
          aria-label={`Editor de Arquivo de Texto ${activeEntry.name}`}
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
            {listing?.folders.length || 0} pasta(s) / {listing?.files.length || 0} arquivo(s) de texto
          </span>
          {selectedFileEntries.length > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#1a5f7a] dark:text-[#61a5c2]">
                {selectedFileEntries.length} selecionado(s)
              </span>
            </>
          )}
        </div>
        <div className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span>Todos os arquivos JSON são classificados como Arquivo de Texto (text/plain)</span>
        </div>
      </div>
    </section>
  );
}
