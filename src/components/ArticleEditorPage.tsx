import React, { useEffect, useRef, useState } from 'react';
import Quill from 'quill';
import {
  ArrowLeft,
  Save,
  Eye,
  X,
  Plus,
  Copy,
  ExternalLink,
  Share2,
  Users,
  GraduationCap,
  ShieldAlert,
  LogIn,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import {
  fetchArticleByDocId,
  findExistingDuplicateInFirestore,
  saveArticleDoc,
} from '../services/academicoService';
import { lookupScholarWorkByDoiOrTitle } from '../services/scholarApiService';
import type { AppRoute } from '../types/academico';
import { generateUID, sanitizeHtml, stripHtml } from '../utils/formatters';
import {
  WIKIMEDIA_RESTRICTED_MESSAGE,
  isWikimediaRestrictionActive,
  isWikimediaUrl,
} from '../utils/contentProtection';
import { useToast } from './ToastContainer';

interface ArticleEditorPageProps {
  articleId?: string;
  onNavigate: (route: AppRoute) => void;
}

export function ArticleEditorPage({ articleId, onNavigate }: ArticleEditorPageProps) {
  const { user, authReady, isAdmin, openLoginModal } = useAuth();
  const { t } = useI18n();
  const { showToast } = useToast();

  const [currentDocId, setCurrentDocId] = useState<string | null>(articleId || null);
  const [articleUid, setArticleUid] = useState<string>('');
  const [status, setStatus] = useState<'published' | 'draft'>('draft');
  const [title, setTitle] = useState('');
  const [language, setLanguage] = useState('');
  const [articleType, setArticleType] = useState('');
  const [originalUrl, setOriginalUrl] = useState('');
  const [description, setDescription] = useState('');
  const [authors, setAuthors] = useState<string[]>(['']);
  const [students, setStudents] = useState<string[]>([]);
  const [sourcesText, setSourcesText] = useState('');
  const [citation, setCitation] = useState('');
  const [contentHtml, setContentHtml] = useState('');
  const [doi, setDoi] = useState('');
  const [journal, setJournal] = useState('');
  const [volume, setVolume] = useState('');
  const [issue, setIssue] = useState('');
  const [pages, setPages] = useState('');
  const [citedByCount, setCitedByCount] = useState<number | undefined>(undefined);
  const [openAlexId, setOpenAlexId] = useState<string | undefined>(undefined);
  const [oaPdfUrl, setOaPdfUrl] = useState<string | undefined>(undefined);
  const [keywordsList, setKeywordsList] = useState<string[] | undefined>(undefined);
  const [doiLookupQuery, setDoiLookupQuery] = useState('');
  const [lookingUpDoi, setLookingUpDoi] = useState(false);

  const [loadingArticle, setLoadingArticle] = useState(Boolean(articleId));
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const editorContainerRef = useRef<HTMLDivElement>(null);
  const quillRef = useRef<Quill | null>(null);

  // Initialize Quill editor once when admin view is mounted
  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;
    const container = editorContainerRef.current;
    if (!container || quillRef.current) return;

    const editorEl = document.createElement('div');
    container.innerHTML = '';
    container.appendChild(editorEl);

    const quill = new Quill(editorEl, {
      theme: 'snow',
      placeholder: t.editor.contentPlaceholder,
      modules: {
        toolbar: [
          [{ header: [1, 2, 3, 4, 5, 6, false] }],
          ['bold', 'italic', 'underline', 'strike'],
          [{ list: 'ordered' }, { list: 'bullet' }],
          [{ script: 'sub' }, { script: 'super' }],
          [{ indent: '-1' }, { indent: '+1' }],
          [{ align: [] }],
          ['link', 'image'],
          ['clean'],
        ],
      },
    });

    quill.on('text-change', () => {
      setContentHtml(quill.root.innerHTML);
    });

    quillRef.current = quill;

    return () => {
      quillRef.current = null;
      container.innerHTML = '';
    };
  }, [authReady, user, isAdmin, t.editor.contentPlaceholder]);

  // Load existing article when editing
  useEffect(() => {
    let active = true;

    async function load() {
      if (!articleId || !isAdmin) {
        setLoadingArticle(false);
        return;
      }
      setLoadingArticle(true);
      try {
        const doc = await fetchArticleByDocId(articleId);
        if (!active) return;
        if (!doc) {
          showToast(t.reader.notFoundTitle, 'error');
          setLoadingArticle(false);
          return;
        }
        setCurrentDocId(doc.id);
        setArticleUid(doc.uid);
        setStatus(doc.status === 'published' ? 'published' : 'draft');
        setTitle(doc.title);
        setLanguage(doc.language);
        setArticleType(doc.type);
        setOriginalUrl(doc.originalUrl || '');
        setDescription(doc.description || '');
        setAuthors(doc.authors.length > 0 ? doc.authors : ['']);
        setStudents(doc.students || []);
        setSourcesText(doc.sources.join(', '));
        setCitation(doc.citation || '');
        setDoi(doc.doi || '');
        setJournal(doc.journal || '');
        setVolume(doc.volume || '');
        setIssue(doc.issue || '');
        setPages(doc.pages || '');
        setCitedByCount(doc.citedByCount);
        setOpenAlexId(doc.openAlexId);
        setOaPdfUrl(doc.oaPdfUrl);
        setKeywordsList(doc.keywords);

        const html = doc.formattedContent || doc.content || '';
        setContentHtml(html);
        if (quillRef.current) {
          quillRef.current.root.innerHTML = html;
        }
      } catch (error) {
        if (!active) return;
        showToast(error instanceof Error ? error.message : t.articles.error, 'error');
      } finally {
        if (active) setLoadingArticle(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [articleId, isAdmin, showToast, t.articles.error, t.reader.notFoundTitle]);

  // Sync HTML into Quill if Quill initializes slightly after article loads
  useEffect(() => {
    if (quillRef.current && contentHtml && quillRef.current.root.innerHTML !== contentHtml) {
      if (quillRef.current.getText().trim().length === 0) {
        quillRef.current.root.innerHTML = contentHtml;
      }
    }
  }, [contentHtml]);

  if (!authReady) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-8 py-16">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 text-center shadow-sm border border-slate-200 dark:border-slate-800">
          <div className="w-11 h-11 rounded-full border-4 border-slate-200 dark:border-slate-700 border-t-[#1a5f7a] animate-spin mx-auto" />
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-8 py-14">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center shadow-sm border border-slate-200 dark:border-slate-800">
          <LogIn className="w-12 h-12 text-[#1a5f7a] dark:text-[#61a5c2] mx-auto mb-4" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">{t.modals.login.title}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">{t.editor.loginRequired}</p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'articles' })}
              className="px-5 py-2.5 rounded-full border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              {t.actions.backToLibrary}
            </button>
            <button
              type="button"
              onClick={openLoginModal}
              className="px-6 py-2.5 rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold cursor-pointer"
            >
              {t.nav.login}
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (!isAdmin) {
    return (
      <main className="max-w-3xl mx-auto px-4 sm:px-8 py-14">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-10 text-center shadow-sm border border-rose-200 dark:border-rose-900/60">
          <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Acesso restrito</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">{t.editor.unauthorized}</p>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'home' })}
            className="px-6 py-2.5 rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold cursor-pointer"
          >
            {t.actions.backToLibrary}
          </button>
        </div>
      </main>
    );
  }

  const plainText = stripHtml(contentHtml);
  const wordCount = plainText ? plainText.split(/\s+/).filter(Boolean).length : 0;
  const charCount = plainText.length;

  const publicUrl = articleUid
    ? `${window.location.origin}/?uid=${encodeURIComponent(articleUid)}`
    : '';

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const cleanTitle = title.trim();
    const html = quillRef.current ? quillRef.current.root.innerHTML : contentHtml;

    if (!cleanTitle) {
      showToast('O título do artigo é obrigatório.', 'error');
      return;
    }
    if (!language) {
      showToast('Selecione o idioma do artigo.', 'error');
      return;
    }
    if (!articleType) {
      showToast('Selecione o tipo de artigo.', 'error');
      return;
    }
    if (!html || html === '<p><br></p>') {
      showToast('O conteúdo do artigo é obrigatório.', 'error');
      return;
    }
    if (
      isWikimediaRestrictionActive() &&
      ((originalUrl.trim() && isWikimediaUrl(originalUrl.trim())) ||
        (oaPdfUrl && isWikimediaUrl(oaPdfUrl)))
    ) {
      showToast(WIKIMEDIA_RESTRICTED_MESSAGE, 'error');
      return;
    }

    setSaving(true);
    try {
      const uidToUse = articleUid || generateUID(cleanTitle);
      if (!currentDocId) {
        const dup = await findExistingDuplicateInFirestore({
          title: cleanTitle,
          doi: doi.trim() || undefined,
          openAlexId,
          originalUrl: originalUrl.trim() || undefined,
          uid: uidToUse,
        });
        if (dup.isDuplicate) {
          showToast(
            `Artigo duplicado detectado (mesmo ${dup.reason}): "${dup.matchedArticle?.title || cleanTitle}" já existe no banco.`,
            'warning',
          );
          setSaving(false);
          return;
        }
      }

      const cleanAuthors = authors.map((a) => a.trim()).filter(Boolean);
      const cleanStudents = students.map((s) => s.trim()).filter(Boolean);
      const cleanSources = sourcesText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      const savedId = await saveArticleDoc({
        articleId: currentDocId,
        uid: uidToUse,
        userId: user.uid,
        userEmail: user.email,
        title: cleanTitle,
        description: description.trim(),
        formattedContent: html,
        originalUrl: originalUrl.trim(),
        sources: cleanSources,
        language,
        articleType,
        citation: citation.trim(),
        authors: cleanAuthors,
        students: cleanStudents,
        status,
        keywords: keywordsList,
        doi: doi.trim() || undefined,
        journal: journal.trim() || undefined,
        volume: volume.trim() || undefined,
        issue: issue.trim() || undefined,
        pages: pages.trim() || undefined,
        citedByCount,
        openAlexId,
        oaPdfUrl,
      });

      setArticleUid(uidToUse);
      if (currentDocId) {
        showToast('Artigo atualizado com sucesso!', 'success');
      } else {
        setCurrentDocId(savedId);
        window.history.replaceState({}, '', `/?page=add-article&id=${encodeURIComponent(savedId)}`);
        showToast(`Artigo criado com sucesso! ID: ${savedId.substring(0, 8)}`, 'success');
      }
    } catch (error) {
      showToast(
        `Erro ao salvar artigo: ${error instanceof Error ? error.message : 'Erro desconhecido'}`,
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCopyPublicLink = async () => {
    if (!publicUrl) return;
    try {
      await navigator.clipboard.writeText(publicUrl);
      showToast('Link copiado para a área de transferência!', 'success');
    } catch {
      showToast('Erro ao copiar link.', 'error');
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-3 sm:px-8 py-5 sm:py-8">
      <div className="mb-4 sm:mb-5">
        <button
          type="button"
          onClick={() => onNavigate({ page: 'articles' })}
          className="inline-flex items-center gap-2 px-4 min-h-[40px] rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.header.articles}</span>
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-10 shadow-sm border border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 sm:pb-5 mb-5 sm:mb-6 border-b border-slate-200 dark:border-slate-800">
          <h1 className="text-xl sm:text-3xl font-bold text-[#1a5f7a] dark:text-[#61a5c2]">
            {currentDocId ? t.editor.editTitle : t.editor.addTitle}
          </h1>
          <span
            className={`px-4 py-1.5 rounded-full text-xs font-bold ${
              status === 'published'
                ? 'bg-emerald-600 text-white'
                : 'bg-amber-400 text-slate-900'
            }`}
          >
            {status === 'published' ? t.editor.publishedOption : t.editor.draftOption}
          </span>
        </div>

        {loadingArticle ? (
          <div className="py-12 text-center text-slate-500 dark:text-slate-400">
            <div className="w-10 h-10 rounded-full border-4 border-slate-200 dark:border-slate-700 border-t-[#1a5f7a] animate-spin mx-auto mb-3" />
            <p className="text-sm">{t.editor.loadingArticle}</p>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
            {/* Smart DOI / Title Auto-Fill */}
            <div className="bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-900 rounded-2xl p-4">
              <div className="text-xs font-bold uppercase tracking-wider text-[#1a5f7a] dark:text-[#61a5c2] mb-2">
                Preencher Metadados Automaticamente por DOI ou Título (OpenAlex)
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={doiLookupQuery}
                  onChange={(e) => setDoiLookupQuery(e.target.value)}
                  placeholder="Ex: 10.1038/nature14539 ou título do artigo científico"
                  className="flex-1 px-3.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base sm:text-sm text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  disabled={lookingUpDoi || !doiLookupQuery.trim()}
                  onClick={() => {
                    setLookingUpDoi(true);
                    lookupScholarWorkByDoiOrTitle(doiLookupQuery)
                      .then((found) => {
                        if (!found) {
                          showToast('Nenhuma obra correspondente encontrada no índice global.', 'warning');
                          return;
                        }
                        setTitle(found.title);
                        setLanguage(found.language || 'pt-BR');
                        setArticleType(found.type || 'cientifico');
                        setOriginalUrl(found.oaPdfUrl || found.originalUrl || '');
                        setDescription(found.description.slice(0, 300));
                        setAuthors(found.authors.length > 0 ? found.authors : ['']);
                        setDoi(found.doi || '');
                        setJournal(found.journal || '');
                        setVolume(found.volume || '');
                        setIssue(found.issue || '');
                        setPages(found.pages || '');
                        setCitedByCount(found.citedByCount);
                        setOpenAlexId(found.openAlexId);
                        setOaPdfUrl(found.oaPdfUrl);
                        setKeywordsList(found.keywords);
                        setStatus('published');
                        const importedHtml = found.description
                          ? `<p>${found.description}</p>`
                          : '<p>Artigo importado pelo identificador DOI/título.</p>';
                        setContentHtml(importedHtml);
                        if (quillRef.current) {
                          quillRef.current.root.innerHTML = importedHtml;
                        }
                        showToast('Metadados importados com sucesso!', 'success');
                      })
                      .catch(() => {
                        showToast('Falha ao consultar metadados do DOI.', 'error');
                      })
                      .finally(() => setLookingUpDoi(false));
                  }}
                  className="px-4 min-h-[44px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {lookingUpDoi ? 'Buscando...' : 'Importar Metadados'}
                </button>
              </div>
            </div>

            {/* Status */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2">
                {t.editor.statusLabel}
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as 'published' | 'draft')}
                className="w-full sm:w-auto px-4 min-h-[44px] rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-base sm:text-sm font-medium focus:outline-none focus:border-[#1a5f7a]"
              >
                <option value="published">{t.editor.publishedOption}</option>
                <option value="draft">{t.editor.draftOption}</option>
              </select>
            </div>

            {/* Grid fields */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  {t.editor.titleLabel} <span className="text-rose-600">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t.editor.titlePlaceholder}
                  className="w-full px-4 min-h-[44px] rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a]"
                />
                <div className="text-right text-xs text-slate-400 mt-1 tabular-nums">
                  {title.length}/200
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  {t.editor.languageLabel} <span className="text-rose-600">*</span>
                </label>
                <select
                  required
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-4 min-h-[44px] rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a]"
                >
                  <option value="">{t.editor.selectPlaceholder}</option>
                  <option value="pt-BR">Português (Brasil)</option>
                  <option value="en-US">English (United States)</option>
                  <option value="es-ES">Español (España)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  {t.editor.typeLabel} <span className="text-rose-600">*</span>
                </label>
                <select
                  required
                  value={articleType}
                  onChange={(e) => setArticleType(e.target.value)}
                  className="w-full px-4 min-h-[44px] rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a]"
                >
                  <option value="">{t.editor.selectPlaceholder}</option>
                  {Object.entries(t.search.types)
                    .filter(([k]) => k !== 'all')
                    .map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  {t.editor.urlLabel}
                </label>
                <input
                  type="url"
                  value={originalUrl}
                  onChange={(e) => setOriginalUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-4 min-h-[44px] rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a]"
                />
                <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1">{t.editor.urlHelp}</span>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  DOI (Digital Object Identifier)
                </label>
                <input
                  type="text"
                  value={doi}
                  onChange={(e) => setDoi(e.target.value)}
                  placeholder="Ex: 10.1590/..."
                  className="w-full px-4 min-h-[44px] rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-mono text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a]"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                  Periódico / Revista / Editora
                </label>
                <input
                  type="text"
                  value={journal}
                  onChange={(e) => setJournal(e.target.value)}
                  placeholder="Ex: Revista Brasileira de Ciência, Nature"
                  className="w-full px-4 min-h-[44px] rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a]"
                />
              </div>
            </div>

            {/* Abstract */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                {t.editor.abstractLabel}
              </label>
              <textarea
                rows={3}
                maxLength={300}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={t.editor.abstractPlaceholder}
                className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a]"
              />
              <div className="text-right text-xs text-slate-400 mt-1 tabular-nums">
                {description.length}/300
              </div>
            </div>

            {/* Authors */}
            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700">
              <div className="text-sm font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-3">
                <Users className="w-4 h-4" />
                <span>{t.editor.authorsSection}</span>
              </div>
              <div className="space-y-2.5 mb-3">
                {authors.map((author, idx) => (
                  <div key={`author-${idx}`} className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={100}
                      value={author}
                      onChange={(e) =>
                        setAuthors((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                      }
                      placeholder={t.editor.authorPlaceholder}
                      className="flex-1 px-3.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setAuthors((prev) =>
                          prev.length > 1 ? prev.filter((_, i) => i !== idx) : [''],
                        )
                      }
                      className="w-10 h-10 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shrink-0 cursor-pointer"
                      aria-label="Remover autor"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setAuthors((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.editor.addAuthor}</span>
              </button>
            </div>

            {/* Students */}
            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 sm:p-5 border border-slate-200 dark:border-slate-700">
              <div className="text-sm font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2 mb-3">
                <GraduationCap className="w-4 h-4" />
                <span>{t.editor.studentsSection}</span>
              </div>
              {students.length > 0 && (
                <div className="space-y-2.5 mb-3">
                  {students.map((student, idx) => (
                    <div key={`student-${idx}`} className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={100}
                        value={student}
                        onChange={(e) =>
                          setStudents((prev) =>
                            prev.map((v, i) => (i === idx ? e.target.value : v)),
                          )
                        }
                        placeholder={t.editor.studentPlaceholder}
                        className="flex-1 px-3.5 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400 text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a]"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setStudents((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="w-10 h-10 rounded-full bg-rose-600 hover:bg-rose-700 text-white flex items-center justify-center shrink-0 cursor-pointer"
                        aria-label="Remover discente"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => setStudents((prev) => [...prev, ''])}
                className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.editor.addStudent}</span>
              </button>
            </div>

            {/* Quill Rich Text Editor */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                {t.editor.contentLabel} <span className="text-rose-600">*</span>
              </label>
              <div ref={editorContainerRef} className="bg-white dark:bg-slate-900 rounded-xl" />
              <div className="mt-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {wordCount} palavras · {charCount} caracteres
              </div>
            </div>

            {/* Sources */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                {t.editor.sourcesLabel}
              </label>
              <input
                type="text"
                value={sourcesText}
                onChange={(e) => setSourcesText(e.target.value)}
                placeholder={t.editor.sourcesPlaceholder}
                className="w-full px-4 min-h-[44px] rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a]"
              />
              <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1">{t.editor.sourcesHelp}</span>
            </div>

            {/* Citation */}
            <div>
              <label className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                {t.editor.citationLabel}
              </label>
              <textarea
                rows={3}
                value={citation}
                onChange={(e) => setCitation(e.target.value)}
                placeholder={t.editor.citationPlaceholder}
                className="w-full px-4 py-2.5 rounded-xl border-2 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 text-base sm:text-sm focus:outline-none focus:border-[#1a5f7a]"
              />
              <span className="block text-xs text-slate-500 dark:text-slate-400 mt-1">{t.editor.citationHelp}</span>
            </div>

            {/* Link Info */}
            {articleUid && (
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 space-y-3">
                <h4 className="text-sm font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
                  <Share2 className="w-4 h-4" />
                  <span>{t.editor.linksTitle}</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {t.editor.uidLabel}
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={articleUid}
                      className="w-full px-3 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-xs text-slate-700 dark:text-slate-200"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      {t.editor.publicLinkLabel}
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={publicUrl}
                      className="w-full px-3 min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-xs text-slate-700 dark:text-slate-200"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyPublicLink()}
                    className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{t.editor.copyLink}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate({ page: 'view-article', uid: articleUid })}
                    className="inline-flex items-center gap-1.5 px-4 min-h-[40px] rounded-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{t.editor.openLink}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Form Actions */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 sm:gap-3 pt-5 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setPreviewOpen(true)}
                className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold transition-colors cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                <span>{t.editor.preview}</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancelOpen(true)}
                className="inline-flex items-center gap-2 px-5 min-h-[42px] rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>{t.editor.cancel}</span>
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 min-h-[42px] rounded-full bg-gradient-to-r from-[#1a5f7a] to-[#2c7da0] hover:from-[#0d3b4f] hover:to-[#1a5f7a] text-white text-sm font-semibold shadow-sm transition-all cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? t.editor.saving : t.editor.save}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* In-app Preview Modal */}
      {previewOpen && (
        <div
          className="fixed inset-0 z-[105] bg-black/70 flex items-center justify-center p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewOpen(false);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-3xl w-full max-h-[85vh] overflow-y-auto shadow-2xl border border-slate-200 dark:border-slate-700">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between sticky top-0 bg-white dark:bg-slate-900 z-10">
              <h3 className="text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2]">{t.editor.preview}</h3>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 sm:p-8">
              <h1 className="text-2xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] pb-3 border-b-2 border-[#1a5f7a] mb-4">
                {title.trim() || 'Sem título'}
              </h1>
              <div className="text-sm font-medium text-emerald-800 dark:text-emerald-400 mb-6">
                {authors.filter((a) => a.trim()).join('; ') || t.articles.unknownAuthor}
              </div>
              <div
                className="article-prose text-base"
                dangerouslySetInnerHTML={{
                  __html: sanitizeHtml(quillRef.current?.root.innerHTML || contentHtml),
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Cancel Confirmation Modal */}
      {confirmCancelOpen && (
        <div
          className="fixed inset-0 z-[105] bg-black/70 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 dark:border-slate-700">
            <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2">{t.editor.cancel}</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300 mb-6">{t.editor.confirmCancel}</p>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmCancelOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Continuar editando
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmCancelOpen(false);
                  onNavigate({ page: 'articles' });
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
              >
                Descartar
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
