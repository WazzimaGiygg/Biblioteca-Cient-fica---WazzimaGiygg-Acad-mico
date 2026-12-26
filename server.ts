import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const MAX_HTML_BYTES = 1_500_000;
const FETCH_TIMEOUT_MS = 8000;

interface DetectedMetaItem {
  title: string;
  description: string;
  authors: string[];
  journal?: string;
  doi?: string;
  pdfUrl?: string;
  originalUrl: string;
  year?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  language?: string;
  keywords?: string[];
  citedByCount?: number;
  sourceKind: string;
}

function isPublicIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return false;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a >= 224) return false;
  return true;
}

function isPublicIp(address: string): boolean {
  const normalized = address.trim().toLowerCase();
  if (net.isIPv4(normalized)) {
    return isPublicIpv4(normalized);
  }
  if (net.isIPv6(normalized)) {
    if (normalized === '::1' || normalized === '::') return false;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return false;
    if (normalized.startsWith('fe8') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
      return false;
    }
    if (normalized.startsWith('::ffff:')) {
      return isPublicIpv4(normalized.slice(7));
    }
    return true;
  }
  return false;
}

async function validateExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Apenas URLs HTTP/HTTPS são permitidas.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credenciais embutidas na URL não são permitidas.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    throw new Error('Destino de rede local não permitido.');
  }

  if (net.isIP(hostname)) {
    if (!isPublicIp(hostname)) {
      throw new Error('Endereço IP privado ou reservado não permitido.');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('Não foi possível resolver o domínio informado.');
  }
  for (const rec of records) {
    if (!isPublicIp(rec.address)) {
      throw new Error('O domínio aponta para um endereço de rede reservado.');
    }
  }
  return parsed;
}

async function fetchPublicHtml(initialUrl: string): Promise<{ finalUrl: string; html: string; status: number }> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop < 4; hop += 1) {
    const validated = await validateExternalUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const response = await fetch(validated.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent':
            'Mozilla/5.0 (compatible; WazzimaGiyggAcademico/2.0; +https://wazzimagiygg.com)',
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get('location');
        if (!location) {
          throw new Error('Redirecionamento inválido do servidor remoto.');
        }
        currentUrl = new URL(location, validated.toString()).toString();
        continue;
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType && !contentType.includes('html') && !contentType.includes('xml') && !contentType.includes('text')) {
        return { finalUrl: validated.toString(), html: '', status: response.status };
      }

      const reader = response.body?.getReader();
      if (!reader) {
        return { finalUrl: validated.toString(), html: '', status: response.status };
      }

      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          chunks.push(value);
          if (total >= MAX_HTML_BYTES) {
            await reader.cancel().catch(() => {});
            break;
          }
        }
      }

      const combined = Buffer.concat(chunks.map((c) => Buffer.from(c)));
      return {
        finalUrl: validated.toString(),
        html: combined.toString('utf8'),
        status: response.status,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error('Limite de redirecionamentos excedido.');
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#(\d+);/g, (_, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCharCode(n) : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' '));
}

function extractMetaTags(html: string): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const metaRegex = /<meta\s+([^>]{1,600})>/gi;
  let match: RegExpExecArray | null;

  while ((match = metaRegex.exec(html)) !== null) {
    const attrs = match[1];
    const nameMatch = /(?:name|property)\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const contentMatch = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const rawKey = (nameMatch?.[1] || nameMatch?.[2] || '').trim().toLowerCase();
    const rawVal = decodeHtmlEntities(contentMatch?.[1] || contentMatch?.[2] || '');
    if (rawKey && rawVal) {
      const list = map.get(rawKey) || [];
      list.push(rawVal);
      map.set(rawKey, list);
    }
  }
  return map;
}

function parseGoogleScholarProfileRows(html: string, baseUrl: string): DetectedMetaItem[] {
  const items: DetectedMetaItem[] = [];
  const rowRegex = /<tr[^>]*class="[^"]*gsc_a_tr[^"]*"[^>]*>([\s\S]*?)<\/tr>/gi;
  let match: RegExpExecArray | null;

  while ((match = rowRegex.exec(html)) !== null && items.length < 30) {
    const rowHtml = match[1];
    const titleLinkMatch = /<a[^>]*href="([^"]*)"[^>]*class="[^"]*gsc_a_at[^"]*"[^>]*>([\s\S]*?)<\/a>/i.exec(rowHtml)
      || /<a[^>]*class="[^"]*gsc_a_at[^"]*"[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/i.exec(rowHtml);
    if (!titleLinkMatch) continue;

    const href = decodeHtmlEntities(titleLinkMatch[1]);
    const title = stripTags(titleLinkMatch[2]);
    if (!title) continue;

    const grayMatches = Array.from(rowHtml.matchAll(/<div[^>]*class="[^"]*gs_gray[^"]*"[^>]*>([\s\S]*?)<\/div>/gi));
    const authorsRaw = grayMatches[0] ? stripTags(grayMatches[0][1]) : '';
    const journalRaw = grayMatches[1] ? stripTags(grayMatches[1][1]) : '';
    const authors = authorsRaw
      ? authorsRaw.split(',').map((a) => a.trim()).filter(Boolean)
      : [];

    const citesMatch = /<a[^>]*class="[^"]*gsc_a_ac[^"]*"[^>]*>(\d+)<\/a>/i.exec(rowHtml);
    const yearMatch = /<span[^>]*class="[^"]*gsc_a_h[^"]*"[^>]*>(\d{4})<\/span>/i.exec(rowHtml);

    let fullLink = baseUrl;
    try {
      fullLink = new URL(href, baseUrl).toString();
    } catch {
      fullLink = baseUrl;
    }

    items.push({
      title,
      description: journalRaw ? `Publicação listada no perfil do Google Acadêmico (${journalRaw}).` : 'Artigo detectado em perfil do Google Acadêmico.',
      authors,
      journal: journalRaw || 'Google Acadêmico',
      originalUrl: fullLink,
      year: yearMatch?.[1],
      citedByCount: citesMatch ? Number(citesMatch[1]) : undefined,
      sourceKind: 'Google Acadêmico (Perfil)',
    });
  }
  return items;
}

function parseGoogleScholarSearchResults(html: string, baseUrl: string): DetectedMetaItem[] {
  const items: DetectedMetaItem[] = [];
  const cardRegex = /<div[^>]*class="[^"]*gs_r\b[^"]*gs_or\b[^"]*"[^>]*>([\s\S]*?)(?=<div[^>]*class="[^"]*gs_r\b[^"]*gs_or\b|<div[^>]*id="gs_res_ccl_bot"|<\/body>)/gi;
  let match: RegExpExecArray | null;

  while ((match = cardRegex.exec(html)) !== null && items.length < 20) {
    const outerBlock = match[1];
    const titleMatch = /<h3[^>]*class="[^"]*gs_rt[^"]*"[^>]*>([\s\S]*?)<\/h3>/i.exec(outerBlock);
    if (!titleMatch) continue;

    const hrefMatch = /href="([^"]+)"/i.exec(titleMatch[1]);
    const title = stripTags(titleMatch[1]).replace(/^\[(?:PDF|HTML|BOOK|LIVRO|CITATION|CITAÇÃO)\]\s*/i, '');
    if (!title) continue;

    const authorMetaMatch = /<div[^>]*class="[^"]*gs_a[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(outerBlock);
    const snippetMatch = /<div[^>]*class="[^"]*gs_rs[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(outerBlock);
    const pdfHrefMatch = /<div[^>]*class="[^"]*gs_or_ggsm[^"]*"[^>]*>[\s\S]*?<a[^>]*href="([^"]+)"/i.exec(outerBlock);
    const citedByMatch = /(?:Citado por|Cited by|Citado por)\s+(\d+)/i.exec(stripTags(outerBlock));

    const metaText = authorMetaMatch ? stripTags(authorMetaMatch[1]) : '';
    const segments = metaText.split(' - ');
    const authors = (segments[0] || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s && s !== '...' && s !== '…');
    const yearMatch = /\b(18\d{2}|19\d{2}|20\d{2})\b/.exec(metaText);

    let fullUrl = baseUrl;
    if (hrefMatch?.[1]) {
      try {
        fullUrl = new URL(decodeHtmlEntities(hrefMatch[1]), baseUrl).toString();
      } catch {
        fullUrl = baseUrl;
      }
    }

    let pdfUrl: string | undefined;
    if (pdfHrefMatch?.[1]) {
      try {
        pdfUrl = new URL(decodeHtmlEntities(pdfHrefMatch[1]), baseUrl).toString();
      } catch {
        pdfUrl = undefined;
      }
    }

    items.push({
      title,
      description: snippetMatch ? stripTags(snippetMatch[1]) : '',
      authors,
      journal: segments[1]?.trim() || 'Google Acadêmico',
      originalUrl: fullUrl,
      pdfUrl,
      year: yearMatch?.[1],
      citedByCount: citedByMatch ? Number(citedByMatch[1]) : undefined,
      sourceKind: 'Google Acadêmico',
    });
  }

  return items;
}

function buildMetaItemFromTags(
  meta: Map<string, string[]>,
  html: string,
  finalUrl: string,
): DetectedMetaItem | null {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const rawTitle =
    meta.get('citation_title')?.[0] ||
    meta.get('dc.title')?.[0] ||
    meta.get('og:title')?.[0] ||
    (titleMatch ? stripTags(titleMatch[1]) : '');

  const title = rawTitle.trim();
  if (!title || /sorry|captcha|robot|just a moment/i.test(title)) {
    return null;
  }

  const authors = [
    ...(meta.get('citation_author') || []),
    ...(meta.get('dc.creator') || []),
    ...(meta.get('author') || []),
  ]
    .map((a) => a.trim())
    .filter((a, idx, arr) => Boolean(a) && arr.indexOf(a) === idx);

  const description =
    meta.get('citation_abstract')?.[0] ||
    meta.get('dc.description')?.[0] ||
    meta.get('description')?.[0] ||
    meta.get('og:description')?.[0] ||
    '';

  const rawDate =
    meta.get('citation_publication_date')?.[0] ||
    meta.get('citation_date')?.[0] ||
    meta.get('dc.date')?.[0] ||
    '';
  const yearMatch = /\b(19\d{2}|20\d{2})\b/.exec(rawDate);

  const rawDoi =
    meta.get('citation_doi')?.[0] ||
    meta.get('dc.identifier')?.find((v) => /10\.\d{4,9}\//.test(v)) ||
    '';
  const doiMatch = /(10\.\d{4,9}\/[^\s"<>]+)/i.exec(rawDoi || html.slice(0, 40000));

  const firstPage = meta.get('citation_firstpage')?.[0];
  const lastPage = meta.get('citation_lastpage')?.[0];
  const pages = firstPage && lastPage ? `${firstPage}-${lastPage}` : firstPage || undefined;

  const keywordsRaw = (meta.get('citation_keywords') || meta.get('keywords') || []).join(',');
  const keywords = keywordsRaw
    .split(/[;,]/)
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 8);

  const hasCitationTags = Boolean(meta.get('citation_title')?.[0] || meta.get('dc.title')?.[0]);

  return {
    title,
    description,
    authors,
    journal:
      meta.get('citation_journal_title')?.[0] ||
      meta.get('citation_conference_title')?.[0] ||
      meta.get('dc.publisher')?.[0] ||
      meta.get('og:site_name')?.[0],
    doi: doiMatch?.[1]?.replace(/[.,;)\]]+$/, ''),
    pdfUrl: meta.get('citation_pdf_url')?.[0],
    originalUrl: finalUrl,
    year: yearMatch?.[1],
    volume: meta.get('citation_volume')?.[0],
    issue: meta.get('citation_issue')?.[0],
    pages,
    language: meta.get('citation_language')?.[0] || meta.get('dc.language')?.[0],
    keywords,
    sourceKind: hasCitationTags
      ? 'Google Acadêmico (Metadados citation_*)'
      : 'Página Científica Detectada',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  const SETTINGS_DIR = path.resolve(__dirname, '.data');
  const SETTINGS_FILE_PATH = path.resolve(SETTINGS_DIR, 'system-settings.json');
  let cachedSystemSettings: Record<string, unknown> | null = null;

  async function loadServerSystemSettings(): Promise<Record<string, unknown> | null> {
    if (cachedSystemSettings) return cachedSystemSettings;
    try {
      const raw = await fs.readFile(SETTINGS_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        cachedSystemSettings = parsed as Record<string, unknown>;
        return cachedSystemSettings;
      }
    } catch {
      // Settings file not yet created
    }
    return null;
  }

  async function saveServerSystemSettings(data: Record<string, unknown>): Promise<void> {
    cachedSystemSettings = data;
    try {
      await fs.mkdir(SETTINGS_DIR, { recursive: true });
      await fs.writeFile(SETTINGS_FILE_PATH, JSON.stringify(data, null, 2), 'utf8');
    } catch {
      // Keep in memory if filesystem is read-only
    }
  }

  interface RepoErrorLogEntry {
    id: string;
    timestamp: string;
    repoId: string;
    repoLabel?: string;
    source: 'server' | 'client';
    queryText: string;
    statusCode?: number;
    errorMessage: string;
    durationMs?: number;
    page?: number;
    scope?: string;
    method?: string;
  }

  const REPO_ERROR_LOGS_FILE_PATH = path.resolve(SETTINGS_DIR, 'repo-error-logs.json');
  const MAX_REPO_ERROR_LOGS = 500;
  let cachedRepoErrorLogs: RepoErrorLogEntry[] | null = null;
  let repoErrorLogsWriteQueue: Promise<void> = Promise.resolve();
  let repoErrorLogsFlushTimer: ReturnType<typeof setTimeout> | null = null;
  const repoReportRateMap = new Map<string, { count: number; resetAt: number }>();

  function sanitizeLogText(value: unknown, maxLen: number): string {
    if (typeof value !== 'string') return '';
    return value
      .replace(/[\u0000-\u001F\u007F]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  async function loadRepoErrorLogs(): Promise<RepoErrorLogEntry[]> {
    if (cachedRepoErrorLogs) return cachedRepoErrorLogs;
    try {
      const raw = await fs.readFile(REPO_ERROR_LOGS_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        cachedRepoErrorLogs = parsed
          .filter(
            (item): item is RepoErrorLogEntry =>
              Boolean(
                item &&
                  typeof item === 'object' &&
                  typeof (item as RepoErrorLogEntry).id === 'string' &&
                  typeof (item as RepoErrorLogEntry).repoId === 'string',
              ),
          )
          .slice(0, MAX_REPO_ERROR_LOGS);
        return cachedRepoErrorLogs;
      }
    } catch {
      // Log file not yet created
    }
    cachedRepoErrorLogs = [];
    return cachedRepoErrorLogs;
  }

  function flushRepoErrorLogsToDisk(immediate = false): void {
    const performWrite = async () => {
      const snapshot = cachedRepoErrorLogs ? [...cachedRepoErrorLogs] : [];
      try {
        await fs.mkdir(SETTINGS_DIR, { recursive: true });
        const tmpPath = `${REPO_ERROR_LOGS_FILE_PATH}.tmp`;
        await fs.writeFile(tmpPath, JSON.stringify(snapshot, null, 2), 'utf8');
        await fs.rename(tmpPath, REPO_ERROR_LOGS_FILE_PATH);
      } catch {
        // Keep in memory if filesystem is read-only
      }
    };

    if (repoErrorLogsFlushTimer) {
      clearTimeout(repoErrorLogsFlushTimer);
      repoErrorLogsFlushTimer = null;
    }

    if (immediate) {
      repoErrorLogsWriteQueue = repoErrorLogsWriteQueue.then(performWrite, performWrite);
      return;
    }

    repoErrorLogsFlushTimer = setTimeout(() => {
      repoErrorLogsFlushTimer = null;
      repoErrorLogsWriteQueue = repoErrorLogsWriteQueue.then(performWrite, performWrite);
    }, 300);
  }

  async function recordRepoErrorLog(input: {
    repoId: string;
    repoLabel?: string;
    source: 'server' | 'client';
    queryText?: string;
    statusCode?: number;
    errorMessage: string;
    durationMs?: number;
    page?: number;
    scope?: string;
    method?: string;
  }): Promise<RepoErrorLogEntry | null> {
    const cleanRepoId = sanitizeLogText(input.repoId, 80).replace(/[^a-zA-Z0-9_.-]/g, '');
    const cleanError = sanitizeLogText(input.errorMessage, 500);
    if (!cleanRepoId || !cleanError) return null;

    const list = await loadRepoErrorLogs();
    if (input.source === 'client') {
      const nowMs = Date.now();
      const recentServerMatch = list.slice(0, 30).find(
        (existing) =>
          existing.source === 'server' &&
          existing.repoId.toLowerCase() === cleanRepoId.toLowerCase() &&
          nowMs - Date.parse(existing.timestamp) < 4000,
      );
      if (recentServerMatch) {
        return recentServerMatch;
      }
    }

    const entry: RepoErrorLogEntry = {
      id: `${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`,
      timestamp: new Date().toISOString(),
      repoId: cleanRepoId,
      ...(input.repoLabel ? { repoLabel: sanitizeLogText(input.repoLabel, 120) } : {}),
      source: input.source === 'client' ? 'client' : 'server',
      queryText: sanitizeLogText(input.queryText || '', 240),
      ...(typeof input.statusCode === 'number' && Number.isFinite(input.statusCode)
        ? { statusCode: Math.max(0, Math.min(599, Math.round(input.statusCode))) }
        : {}),
      errorMessage: cleanError,
      ...(typeof input.durationMs === 'number' && Number.isFinite(input.durationMs)
        ? { durationMs: Math.max(0, Math.round(input.durationMs)) }
        : {}),
      ...(typeof input.page === 'number' && Number.isInteger(input.page) && input.page >= 1
        ? { page: Math.min(1000, input.page) }
        : {}),
      ...(input.scope ? { scope: sanitizeLogText(input.scope, 32) } : {}),
      ...(input.method ? { method: sanitizeLogText(input.method, 120) } : {}),
    };

    list.unshift(entry);
    if (list.length > MAX_REPO_ERROR_LOGS) {
      list.length = MAX_REPO_ERROR_LOGS;
    }
    flushRepoErrorLogsToDisk(false);
    return entry;
  }

  function isServerExtEnabled(
    settingsObj: Record<string, unknown> | null,
    extId: string,
  ): boolean {
    const extStates = settingsObj?.extensionStates;
    if (extStates && typeof extStates === 'object' && !Array.isArray(extStates)) {
      const val = (extStates as Record<string, unknown>)[extId];
      if (typeof val === 'boolean') return val;
    }
    return true;
  }

  const ALLOWED_AI_BOT_REGEX = /google-extended|gemini|deepseek/i;
  const WAYBACK_BOT_REGEX =
    /ia_archiver|archive\.org_bot|wayback|internetarchivebot|archive\.today|archive\.ph|archive\.is/i;
  const BLOCKED_CHATBOT_REGEX =
    /gptbot|chatgpt-user|oai-searchbot|claudebot|claude-web|anthropic-ai|perplexitybot|perplexity-user|ccbot|bytespider|meta-externalagent|facebookbot|amazonbot|applebot-extended|cohere-ai|diffbot|youbot|omgilibot|timpibot|grokbot|xai-bot|mistralai|ai2bot/i;
  const WIKIMEDIA_BOT_REGEX =
    /wikimedia|wikipedia|pywikibot|mediawiki|citoid|restbase|wikibot|wmflabs|toolforge/i;
  const WIKIMEDIA_REFERRER_REGEX =
    /https?:\/\/([^/]+\.)?(wikipedia\.org|wikimedia\.org|wikidata\.org|wikisource\.org|wiktionary\.org|mediawiki\.org|wmflabs\.org|toolforge\.org)/i;
  const ARCHIVE_REFERRER_REGEX =
    /https?:\/\/([^/]+\.)?(web\.archive\.org|archive\.org|archive\.today|archive\.ph|archive\.is|webcache\.googleusercontent\.com)/i;

  function buildSiteRobotsTxt(settingsObj: Record<string, unknown> | null): string {
    const archiveAiShield = isServerExtEnabled(settingsObj, 'ext_archive_ai_shield');
    const wikimediaAntiCopy = isServerExtEnabled(settingsObj, 'ext_wikimedia_anti_copy');

    const lines = [
      '# WazzimaGiygg Acadêmico - Biblioteca Científica Livre e Gratuita',
      '# https://cientifico.wazzimagiygg.com/',
      '',
      'User-agent: Googlebot',
      'Allow: /',
      '',
      'User-agent: Googlebot-Scholar',
      'Allow: /',
      '',
      '# IA Autorizada (WAD.08.R9.02)',
      'User-agent: Google-Extended',
      'Allow: /',
      '',
      'User-agent: Gemini-Deep-Research',
      'Allow: /',
      '',
      'User-agent: DeepSeekBot',
      'Allow: /',
      '',
      'User-agent: deepseek-ai',
      'Allow: /',
      '',
    ];

    if (archiveAiShield) {
      lines.push(
        '# Proteção Anti-Wayback Machine & Arquivadores (WAD.08.R9.02 / WAD.08.T2.02)',
        'User-agent: ia_archiver',
        'Disallow: /',
        '',
        'User-agent: archive.org_bot',
        'Disallow: /',
        '',
        'User-agent: Wayback',
        'Disallow: /',
        '',
        'User-agent: archive.today',
        'Disallow: /',
        '',
        'User-agent: InternetArchiveBot',
        'Disallow: /',
        '',
        '# Proteção Anti-Chatbots de IA (Exceto Gemini e DeepSeek)',
        ...[
          'GPTBot',
          'ChatGPT-User',
          'OAI-SearchBot',
          'ClaudeBot',
          'Claude-Web',
          'anthropic-ai',
          'PerplexityBot',
          'Perplexity-User',
          'CCBot',
          'Bytespider',
          'Meta-ExternalAgent',
          'FacebookBot',
          'Amazonbot',
          'Applebot-Extended',
          'cohere-ai',
          'Diffbot',
          'YouBot',
          'Omgilibot',
          'Timpibot',
          'GrokBot',
          'xAI-Bot',
        ].flatMap((bot) => [`User-agent: ${bot}`, 'Disallow: /', '']),
      );
    }

    if (wikimediaAntiCopy) {
      lines.push(
        '# Proteção Anti-Cópia Wikipédia & Wikimedia Foundation (WAD.08.T2.02 / WAD.08.NM.02)',
        ...[
          'Wikimedia',
          'Wikipedia',
          'Wikibot',
          'Pywikibot',
          'MediaWiki',
          'Citoid',
          'Restbase',
        ].flatMap((bot) => [`User-agent: ${bot}`, 'Disallow: /', '']),
      );
    }

    lines.push(
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      '',
      'Sitemap: https://cientifico.wazzimagiygg.com/sitemap.xml',
      '',
    );

    return lines.join('\n');
  }

  // Middleware de proteção WAD.08 (Wayback Machine, Chatbots exceto Gemini/DeepSeek, Wikipédia/Wikimedia)
  app.use(async (req: Request, res: Response, next) => {
    const reqPath = (req.path || '/').toLowerCase();
    const settingsObj = await loadServerSystemSettings();
    const archiveAiShield = isServerExtEnabled(settingsObj, 'ext_archive_ai_shield');
    const wikimediaAntiCopy = isServerExtEnabled(settingsObj, 'ext_wikimedia_anti_copy');

    if (archiveAiShield) {
      res.setHeader('X-Robots-Tag', 'noarchive');
      res.setHeader('X-AI-Crawler-Policy', 'allow=Gemini,DeepSeek; disallow=all');
    }
    if (wikimediaAntiCopy) {
      res.setHeader('TDM-Reservation', '1');
      res.setHeader('X-Wikimedia-Protection', 'enforced');
    }

    // Permitir leitura de /robots.txt, /sitemap.xml e endpoints administrativos de configuração/logs
    if (
      reqPath === '/robots.txt' ||
      reqPath === '/sitemap.xml' ||
      reqPath === '/api/system/settings' ||
      reqPath === '/api/repo-errors/report' ||
      reqPath.startsWith('/api/admin/repo-errors')
    ) {
      next();
      return;
    }

    const ua = String(req.headers['user-agent'] || '');
    const referer = String(req.headers.referer || '');
    const via = String(req.headers.via || '');

    if (
      wikimediaAntiCopy &&
      (WIKIMEDIA_BOT_REGEX.test(ua) || WIKIMEDIA_REFERRER_REGEX.test(referer))
    ) {
      res.setHeader('X-Robots-Tag', 'noarchive, noindex');
      res.status(403).json({
        error:
          'Acesso bloqueado pela extensão WAD.08.NM.02: raspagem e cópia pela Wikipédia / Wikimedia Foundation não permitidas.',
      });
      return;
    }

    if (archiveAiShield) {
      if (
        WAYBACK_BOT_REGEX.test(ua) ||
        WAYBACK_BOT_REGEX.test(via) ||
        ARCHIVE_REFERRER_REGEX.test(referer)
      ) {
        res.setHeader('X-Robots-Tag', 'noarchive, noindex');
        res.status(403).json({
          error:
            'Acesso bloqueado pela extensão WAD.08.R9.02: arquivamento no Wayback Machine desabilitado.',
        });
        return;
      }

      if (BLOCKED_CHATBOT_REGEX.test(ua) && !ALLOWED_AI_BOT_REGEX.test(ua)) {
        res.setHeader('X-Robots-Tag', 'noarchive, noindex');
        res.status(403).json({
          error:
            'Robô de chatbot bloqueado pela política WAD.08.R9.02. Apenas Gemini e DeepSeek são permitidos.',
        });
        return;
      }
    }

    next();
  });

  app.post('/api/scholar/detect-url', async (req: Request, res: Response) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    if (!rawUrl || rawUrl.length > 2048) {
      res.status(400).json({ error: 'URL inválida para detecção.' });
      return;
    }

    let parsedInput: URL;
    try {
      parsedInput = new URL(rawUrl);
    } catch {
      res.status(400).json({ error: 'Formato de URL inválido.' });
      return;
    }

    const isScholarHost = /(^|\.)scholar\.google\./i.test(parsedInput.hostname);
    const extractedParams = {
      query:
        parsedInput.searchParams.get('q') ||
        parsedInput.searchParams.get('as_q') ||
        parsedInput.searchParams.get('as_epq') ||
        '',
      author: parsedInput.searchParams.get('as_sauthors') || '',
      cluster: parsedInput.searchParams.get('cluster') || '',
      cites: parsedInput.searchParams.get('cites') || '',
      userId: parsedInput.searchParams.get('user') || '',
      yearStart: parsedInput.searchParams.get('as_ylo') || '',
      yearEnd: parsedInput.searchParams.get('as_yhi') || '',
    };

    try {
      const { finalUrl, html, status } = await fetchPublicHtml(rawUrl);
      const blockedByCaptcha =
        status === 429 ||
        status === 403 ||
        /sorry\/index|not a robot|gs_captcha_ccl|recaptcha/i.test(html);

      if (!html || blockedByCaptcha) {
        res.json({
          finalUrl,
          isScholarHost,
          blockedByCaptcha: true,
          extractedParams,
          items: [],
        });
        return;
      }

      const items: DetectedMetaItem[] = [];
      if (isScholarHost) {
        if (parsedInput.pathname.includes('/citations')) {
          items.push(...parseGoogleScholarProfileRows(html, finalUrl));
        }
        if (items.length === 0) {
          items.push(...parseGoogleScholarSearchResults(html, finalUrl));
        }
      }

      if (items.length === 0) {
        const meta = extractMetaTags(html);
        const single = buildMetaItemFromTags(meta, html, finalUrl);
        if (single) items.push(single);
      }

      res.json({
        finalUrl,
        isScholarHost,
        blockedByCaptcha: false,
        extractedParams,
        items,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Falha ao consultar URL informada.';
      res.status(422).json({
        error: msg,
        isScholarHost,
        extractedParams,
        items: [],
      });
    }
  });

  app.post('/api/scholar/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 300) : '';
    const scope =
      req.body?.scope === 'title' || req.body?.scope === 'author' || req.body?.scope === 'abstract'
        ? (req.body.scope as 'title' | 'author' | 'abstract')
        : 'all';
    const languageFilter =
      req.body?.languageFilter === 'pt-BR' ||
      req.body?.languageFilter === 'en-US' ||
      req.body?.languageFilter === 'es-ES'
        ? (req.body.languageFilter as string)
        : 'all';
    const rawYearStart = typeof req.body?.yearStart === 'string' ? req.body.yearStart.trim() : '';
    const rawYearEnd = typeof req.body?.yearEnd === 'string' ? req.body.yearEnd.trim() : '';
    const yearStart = /^\d{4}$/.test(rawYearStart) ? rawYearStart : '';
    const yearEnd = /^\d{4}$/.test(rawYearEnd) ? rawYearEnd : '';
    const sortBy = req.body?.sortBy === 'recent' ? 'recent' : 'relevance';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;

    const effectiveTerm = rawQuery || 'ciência pesquisa acadêmica';
    let scopedTerm = effectiveTerm;
    if (scope === 'title' && !/intitle:/i.test(scopedTerm)) {
      scopedTerm = `intitle:${scopedTerm}`;
    } else if (scope === 'author' && !/author:/i.test(scopedTerm)) {
      scopedTerm = `author:"${scopedTerm.replace(/"/g, '')}"`;
    }

    const scholarUrl = new URL('https://scholar.google.com/scholar');
    scholarUrl.searchParams.set('q', scopedTerm);
    scholarUrl.searchParams.set(
      'hl',
      languageFilter === 'en-US' ? 'en' : languageFilter === 'es-ES' ? 'es' : 'pt-BR',
    );
    if (yearStart) scholarUrl.searchParams.set('as_ylo', yearStart);
    if (yearEnd) scholarUrl.searchParams.set('as_yhi', yearEnd);
    if (sortBy === 'recent') scholarUrl.searchParams.set('scisbd', '1');
    if (page > 1) scholarUrl.searchParams.set('start', String((page - 1) * 10));

    try {
      const { html, status } = await fetchPublicHtml(scholarUrl.toString());
      const blockedByCaptcha =
        status === 429 ||
        status === 403 ||
        !html ||
        /sorry\/index|not a robot|gs_captcha_ccl|recaptcha/i.test(html);

      if (blockedByCaptcha) {
        res.json({
          blockedByCaptcha: true,
          scholarSearchUrl: scholarUrl.toString(),
          items: [],
        });
        return;
      }

      const items = parseGoogleScholarSearchResults(html, scholarUrl.toString());
      res.json({
        blockedByCaptcha: items.length === 0,
        scholarSearchUrl: scholarUrl.toString(),
        items,
      });
    } catch {
      res.json({
        blockedByCaptcha: true,
        scholarSearchUrl: scholarUrl.toString(),
        items: [],
      });
    }
  });

  // Middleware automático: registra qualquer erro (HTTP >= 400) em consultas /api/repos/*
  app.use((req: Request, res: Response, next) => {
    if (req.method !== 'POST' || !req.path.startsWith('/api/repos/')) {
      next();
      return;
    }

    const startTime = Date.now();
    const repoId = req.path.slice('/api/repos/'.length).replace(/\/+$/, '').slice(0, 80);
    let logged = false;
    let capturedErrorMsg = '';

    const originalJson = res.json.bind(res);
    res.json = ((body: unknown) => {
      if (res.statusCode >= 400 && body && typeof body === 'object') {
        const obj = body as Record<string, unknown>;
        if (typeof obj.error === 'string' && obj.error.trim()) {
          capturedErrorMsg = obj.error.trim();
        } else if (typeof obj.message === 'string' && obj.message.trim()) {
          capturedErrorMsg = obj.message.trim();
        }
      }
      return originalJson(body);
    }) as typeof res.json;

    res.on('finish', () => {
      if (logged || res.statusCode < 400) return;
      logged = true;
      const bodyObj = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
      const pageNum = Number(bodyObj.page);
      void recordRepoErrorLog({
        repoId: repoId || 'unknown',
        source: 'server',
        queryText: typeof bodyObj.queryText === 'string' ? bodyObj.queryText : '',
        statusCode: res.statusCode,
        errorMessage: capturedErrorMsg || `Falha na consulta ao repositório (HTTP ${res.statusCode}).`,
        durationMs: Date.now() - startTime,
        page: Number.isInteger(pageNum) && pageNum >= 1 ? pageNum : undefined,
        scope: typeof bodyObj.scope === 'string' ? bodyObj.scope : undefined,
        method: `POST ${req.path}`,
      });
    });

    next();
  });

  app.post('/api/repos/arxiv', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const scope =
      req.body?.scope === 'title' || req.body?.scope === 'author' || req.body?.scope === 'abstract'
        ? (req.body.scope as 'title' | 'author' | 'abstract')
        : 'all';
    const sortBy = req.body?.sortBy === 'recent' ? 'submittedDate' : 'relevance';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'machine learning quantum physics').replace(/[()"]/g, ' ').trim();
    const fieldPrefix =
      scope === 'title' ? 'ti:' : scope === 'author' ? 'au:' : scope === 'abstract' ? 'abs:' : 'all:';
    const searchExpr = cleanTerm
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 8)
      .map((t: string) => `${fieldPrefix}${t}`)
      .join(' AND ');

    const arxivUrl = new URL('https://export.arxiv.org/api/query');
    arxivUrl.searchParams.set('search_query', searchExpr || 'all:science');
    arxivUrl.searchParams.set('start', String((page - 1) * perPage));
    arxivUrl.searchParams.set('max_results', String(perPage));
    arxivUrl.searchParams.set('sortBy', sortBy);
    arxivUrl.searchParams.set('sortOrder', 'descending');

    try {
      const { html: xml } = await fetchPublicHtml(arxivUrl.toString());
      if (!xml) {
        res.json({ totalCount: 0, items: [] });
        return;
      }

      const totalMatch = /<opensearch:totalResults[^>]*>(\d+)<\/opensearch:totalResults>/i.exec(xml);
      const totalCount = totalMatch ? Number(totalMatch[1]) : 0;

      const entries: Array<{
        id: string;
        title: string;
        summary: string;
        authors: string[];
        published: string;
        landingUrl: string;
        pdfUrl?: string;
        doi?: string;
        category?: string;
      }> = [];

      const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
      let match: RegExpExecArray | null;
      while ((match = entryRegex.exec(xml)) !== null && entries.length < perPage) {
        const block = match[1];
        const idRaw = /<id>([\s\S]*?)<\/id>/i.exec(block)?.[1]?.trim() || '';
        const titleRaw = /<title>([\s\S]*?)<\/title>/i.exec(block)?.[1] || '';
        const summaryRaw = /<summary>([\s\S]*?)<\/summary>/i.exec(block)?.[1] || '';
        const publishedRaw = /<published>([\s\S]*?)<\/published>/i.exec(block)?.[1]?.trim() || '';
        const doiRaw = /<arxiv:doi[^>]*>([\s\S]*?)<\/arxiv:doi>/i.exec(block)?.[1]?.trim();
        const catMatch = /<arxiv:primary_category[^>]*term="([^"]+)"/i.exec(block)?.[1];

        const authors = Array.from(
          block.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>[\s\S]*?<\/author>/gi),
        )
          .map((m) => decodeHtmlEntities(m[1]))
          .filter(Boolean);

        const pdfMatch = /<link[^>]*title="pdf"[^>]*href="([^"]+)"/i.exec(block)?.[1]
          || /<link[^>]*href="([^"]+)"[^>]*title="pdf"/i.exec(block)?.[1];

        const title = decodeHtmlEntities(titleRaw);
        const summary = decodeHtmlEntities(summaryRaw);
        if (!title) continue;

        const cleanId = idRaw.replace(/^https?:\/\/arxiv\.org\/abs\//i, '').trim();
        entries.push({
          id: cleanId || title,
          title,
          summary,
          authors,
          published: publishedRaw,
          landingUrl: idRaw.startsWith('http') ? idRaw : `https://arxiv.org/abs/${cleanId}`,
          pdfUrl: pdfMatch || (cleanId ? `https://arxiv.org/pdf/${cleanId}.pdf` : undefined),
          doi: doiRaw,
          category: catMatch,
        });
      }

      res.json({
        totalCount: totalCount || entries.length,
        items: entries,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar arXiv.' });
    }
  });

  app.post('/api/repos/osf', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const scope =
      req.body?.scope === 'title' || req.body?.scope === 'author' || req.body?.scope === 'abstract'
        ? (req.body.scope as 'title' | 'author' | 'abstract')
        : 'all';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'science').replace(/[()"]/g, ' ').trim();
    const osfUrl = new URL('https://api.osf.io/v2/preprints/');
    if (scope === 'abstract') {
      osfUrl.searchParams.set('filter[description]', cleanTerm);
    } else {
      osfUrl.searchParams.set('filter[title]', cleanTerm);
    }
    osfUrl.searchParams.set('page', String(page));
    osfUrl.searchParams.set('page[size]', String(perPage));
    osfUrl.searchParams.append('embed', 'contributors');
    osfUrl.searchParams.append('embed', 'provider');

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(osfUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `OSF HTTP ${upstream.status}` });
        return;
      }

      const data = (await upstream.json()) as {
        links?: { meta?: { total?: number } };
        data?: Array<{
          id: string;
          attributes?: {
            title?: string;
            description?: string;
            date_published?: string;
            date_created?: string;
            doi?: string | null;
            tags?: string[];
            subjects?: Array<Array<{ text?: string }>>;
          };
          links?: {
            html?: string;
            preprint_doi?: string;
          };
          embeds?: {
            provider?: { data?: { attributes?: { name?: string } } };
            contributors?: {
              data?: Array<{
                embeds?: { users?: { data?: { attributes?: { full_name?: string } } } };
              }>;
            };
          };
        }>;
      };

      const totalCount = data.links?.meta?.total || data.data?.length || 0;
      const items = (data.data || []).map((entry) => {
        const attrs = entry.attributes || {};
        const doiFromLink = entry.links?.preprint_doi
          ? entry.links.preprint_doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
          : undefined;
        const cleanDoi = attrs.doi
          ? attrs.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
          : doiFromLink;
        const authors = (entry.embeds?.contributors?.data || [])
          .map((c) => c.embeds?.users?.data?.attributes?.full_name?.trim() || '')
          .filter(Boolean);
        const subjectNames = (attrs.subjects || [])
          .flat()
          .map((s) => s.text?.trim() || '')
          .filter(Boolean);
        const keywords = Array.from(new Set([...(attrs.tags || []), ...subjectNames])).slice(0, 6);
        const providerName = entry.embeds?.provider?.data?.attributes?.name || 'OSF Preprints';
        return {
          id: entry.id,
          title: attrs.title?.trim() || `OSF Preprint #${entry.id}`,
          summary: attrs.description?.trim() || '',
          authors,
          published: attrs.date_published || attrs.date_created || '',
          landingUrl: entry.links?.html || `https://osf.io/${entry.id}/`,
          doi: cleanDoi,
          provider: providerName,
          keywords,
        };
      });

      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar OSF Preprints.' });
    }
  });

  app.post('/api/repos/nasa', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'space science').replace(/[()"]/g, ' ').trim();
    const nasaUrl = new URL('https://ntrs.nasa.gov/api/citations/search');
    nasaUrl.searchParams.set('q', cleanTerm);
    nasaUrl.searchParams.set('page[size]', String(perPage));
    nasaUrl.searchParams.set('page[from]', String((page - 1) * perPage));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(nasaUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA NTRS HTTP ${upstream.status}` });
        return;
      }

      const data = (await upstream.json()) as {
        stats?: { total?: number };
        results?: Array<{
          id?: number | string;
          title?: string;
          abstract?: string;
          distributionDate?: string;
          keywords?: string[];
          subjectCategories?: string[];
          stiType?: string;
          center?: { name?: string };
          authorAffiliations?: Array<{
            meta?: { author?: { name?: string } };
          }>;
          downloads?: Array<{
            links?: { pdf?: string };
          }>;
        }>;
      };

      const items = (data.results || []).map((entry) => {
        const idStr = String(entry.id || '');
        const rawPdf = entry.downloads?.find((d) => d.links?.pdf)?.links?.pdf;
        const pdfUrl = rawPdf
          ? rawPdf.startsWith('http')
            ? rawPdf
            : `https://ntrs.nasa.gov${rawPdf}`
          : undefined;
        const authors = (entry.authorAffiliations || [])
          .map((a) => a.meta?.author?.name?.trim() || '')
          .filter(Boolean);
        const keywords = Array.from(
          new Set([...(entry.keywords || []), ...(entry.subjectCategories || [])]),
        ).slice(0, 6);
        return {
          id: idStr,
          title: entry.title?.trim() || `NASA NTRS #${idStr}`,
          summary: entry.abstract?.trim() || '',
          authors,
          published: entry.distributionDate || '',
          landingUrl: idStr ? `https://ntrs.nasa.gov/citations/${encodeURIComponent(idStr)}` : 'https://ntrs.nasa.gov/',
          pdfUrl,
          center: entry.center?.name || 'NASA Technical Reports Server',
          keywords,
        };
      });

      res.json({
        totalCount: data.stats?.total || items.length,
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA NTRS.' });
    }
  });

  app.post('/api/repos/worldbank', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'economic development').replace(/[()"]/g, ' ').trim();
    const wbUrl = new URL('https://search.worldbank.org/api/v2/wds');
    wbUrl.searchParams.set('format', 'json');
    wbUrl.searchParams.set('qterm', cleanTerm);
    wbUrl.searchParams.set('rows', String(perPage));
    wbUrl.searchParams.set('os', String((page - 1) * perPage));
    wbUrl.searchParams.set('fl', 'id,display_title,authors,abstracts,docdt,url,pdfurl,docty,lang');

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(wbUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `World Bank HTTP ${upstream.status}` });
        return;
      }

      const data = (await upstream.json()) as {
        total?: number;
        documents?: Record<string, Record<string, unknown>>;
      };

      const rawDocs = Object.values(data.documents || {}).filter(
        (d): d is Record<string, unknown> => Boolean(d && typeof d === 'object' && typeof d.id === 'string'),
      );

      const items = rawDocs.map((d) => {
        const idStr = String(d.id || '');
        const authorsObj = d.authors as Record<string, { author?: string }> | undefined;
        const authors = authorsObj
          ? Object.values(authorsObj)
              .map((a) => (typeof a?.author === 'string' ? a.author.trim() : ''))
              .filter(Boolean)
          : [];
        const absObj = d.abstracts as { 'cdata!'?: string } | string | undefined;
        const rawAbstract =
          typeof absObj === 'string'
            ? absObj
            : typeof absObj?.['cdata!'] === 'string'
              ? absObj['cdata!']
              : '';
        const rawUrl = typeof d.url === 'string' ? d.url.replace(/^http:\/\//i, 'https://') : '';
        const rawPdf = typeof d.pdfurl === 'string' ? d.pdfurl.replace(/^http:\/\//i, 'https://') : '';
        return {
          id: idStr,
          title: String(d.display_title || `World Bank #${idStr}`).replace(/\s+/g, ' ').trim(),
          summary: rawAbstract.replace(/\s+/g, ' ').trim(),
          authors,
          published: typeof d.docdt === 'string' ? d.docdt : '',
          landingUrl: rawUrl || `https://documents.worldbank.org/en/publication/documents-reports/documentdetail/${encodeURIComponent(idStr)}`,
          pdfUrl: rawPdf || undefined,
          docType: typeof d.docty === 'string' ? d.docty : 'World Bank Research',
          lang: typeof d.lang === 'string' ? d.lang : 'English',
        };
      });

      res.json({
        totalCount: Number(data.total || items.length),
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Banco Mundial.' });
    }
  });

  app.post('/api/repos/dryad', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'science').replace(/[()"]/g, ' ').trim();
    const dryadUrl = new URL('https://datadryad.org/api/v2/search');
    dryadUrl.searchParams.set('q', cleanTerm);
    dryadUrl.searchParams.set('page', String(page));
    dryadUrl.searchParams.set('per_page', String(perPage));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(dryadUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Dryad HTTP ${upstream.status}` });
        return;
      }

      const data = (await upstream.json()) as {
        total?: number;
        _embedded?: {
          'stash:datasets'?: Array<{
            id?: number;
            identifier?: string;
            title?: string;
            abstract?: string;
            publicationDate?: string;
            keywords?: string[];
            sharingLink?: string;
            license?: string;
            authors?: Array<{ firstName?: string; lastName?: string; affiliation?: string }>;
          }>;
        };
      };

      const rows = data._embedded?.['stash:datasets'] || [];
      const items = rows.map((entry) => {
        const cleanDoi = (entry.identifier || '').replace(/^doi:/i, '').replace(/^https?:\/\/(dx\.)?doi\.org\//i, '');
        const authors = (entry.authors || [])
          .map((a) => [a.firstName, a.lastName].filter(Boolean).join(' ').trim())
          .filter(Boolean);
        const landingUrl = (entry.sharingLink || (cleanDoi ? `https://doi.org/${cleanDoi}` : 'https://datadryad.org/')).replace(
          /^http:\/\//i,
          'https://',
        );
        return {
          id: String(entry.id || cleanDoi),
          doi: cleanDoi || undefined,
          title: entry.title?.trim() || `Dryad #${entry.id}`,
          summary: (entry.abstract || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          authors,
          published: entry.publicationDate || '',
          landingUrl,
          keywords: (entry.keywords || []).slice(0, 6),
          license: entry.license || undefined,
        };
      });

      res.json({
        totalCount: Number(data.total || items.length),
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Dryad.' });
    }
  });

  app.post('/api/repos/undl', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'sustainable development').replace(/[()"]/g, ' ').trim();
    const undlUrl = new URL('https://digitallibrary.un.org/search');
    undlUrl.searchParams.set('p', cleanTerm);
    undlUrl.searchParams.set('of', 'recjson');
    undlUrl.searchParams.set('rg', String(perPage));
    undlUrl.searchParams.set('jrec', String((page - 1) * perPage + 1));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(undlUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `UN Digital Library HTTP ${upstream.status}` });
        return;
      }

      const rawList = (await upstream.json()) as Array<{
        recid?: number | string;
        title?: { title?: string; subtitle?: string } | string;
        abstract_french?: { summary?: string };
        language?: string | string[];
        collection?: { primary?: string };
        files?: Array<{ url?: string; format?: string }>;
      }>;

      const records = Array.isArray(rawList) ? rawList : [];
      const items = records.map((rec) => {
        const idStr = String(rec.recid || '');
        const titleObj = rec.title;
        const rawTitle =
          typeof titleObj === 'string'
            ? titleObj
            : [titleObj?.title, titleObj?.subtitle].filter(Boolean).join(' ');
        const title = rawTitle.replace(/\s*[:/]\s*$/, '').replace(/\s+/g, ' ').trim() || `UN Record #${idStr}`;
        const langVal = Array.isArray(rec.language) ? rec.language[0] : rec.language;
        const pdfUrl = rec.files?.find((f) => typeof f.url === 'string' && /\.pdf/i.test(f.url))?.url;
        return {
          id: idStr,
          title,
          summary: `Documento oficial catalogado na Biblioteca Digital da ONU (Registro #${idStr})${rec.collection?.primary ? ` — Coleção: ${rec.collection.primary}` : ''}.`,
          landingUrl: idStr ? `https://digitallibrary.un.org/record/${encodeURIComponent(idStr)}` : 'https://digitallibrary.un.org/',
          pdfUrl: pdfUrl ? pdfUrl.replace(/^http:\/\//i, 'https://') : undefined,
          lang: typeof langVal === 'string' ? langVal : 'eng',
          collection: rec.collection?.primary || 'United Nations',
        };
      });

      res.json({
        totalCount: items.length >= perPage ? page * perPage + perPage * 5 : (page - 1) * perPage + items.length,
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Biblioteca Digital da ONU.' });
    }
  });

  app.post('/api/repos/mitdspace', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'science').replace(/[()"]/g, ' ').trim();
    const mitUrl = new URL('https://dspace.mit.edu/server/api/discover/search/objects');
    mitUrl.searchParams.set('query', cleanTerm);
    mitUrl.searchParams.set('page', String(page - 1));
    mitUrl.searchParams.set('size', String(perPage));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(mitUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `MIT DSpace HTTP ${upstream.status}` });
        return;
      }

      const data = (await upstream.json()) as {
        _embedded?: {
          searchResult?: {
            page?: { totalElements?: number };
            _embedded?: {
              objects?: Array<{
                _embedded?: {
                  indexableObject?: {
                    id?: string;
                    name?: string;
                    handle?: string;
                    metadata?: Record<string, Array<{ value?: string }>>;
                  };
                };
              }>;
            };
          };
        };
      };

      const sr = data._embedded?.searchResult;
      const objs = sr?._embedded?.objects || [];
      const items = objs
        .map((entry) => entry._embedded?.indexableObject)
        .filter((obj): obj is NonNullable<typeof obj> => Boolean(obj && obj.name))
        .map((obj) => {
          const md = obj.metadata || {};
          const uri = md['dc.identifier.uri']?.[0]?.value;
          const authors = (md['dc.contributor.author'] || []).map((a) => a.value?.trim() || '').filter(Boolean);
          const issued = md['dc.date.issued']?.[0]?.value || '';
          const abs = md['dc.description.abstract']?.[0]?.value || '';
          const keywords = (md['dc.subject'] || []).map((s) => s.value?.trim() || '').filter(Boolean).slice(0, 6);
          const handle = obj.handle || obj.id || '';
          return {
            id: handle,
            title: obj.name?.trim() || handle,
            summary: abs.trim(),
            authors,
            published: issued,
            landingUrl: uri || (handle ? `https://dspace.mit.edu/handle/${handle}` : 'https://dspace.mit.edu/'),
            keywords,
          };
        });

      res.json({
        totalCount: sr?.page?.totalElements || items.length,
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar MIT DSpace.' });
    }
  });

  app.post('/api/repos/osti', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'renewable energy').replace(/[()"]/g, ' ').trim();
    const ostiUrl = new URL('https://www.osti.gov/api/v1/records');
    ostiUrl.searchParams.set('q', cleanTerm);
    ostiUrl.searchParams.set('rows', String(perPage));
    ostiUrl.searchParams.set('page', String(page));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(ostiUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `OSTI HTTP ${upstream.status}` });
        return;
      }

      const rawTotal = Number(upstream.headers.get('x-total-count') || 0);
      const rows = (await upstream.json()) as Array<{
        osti_id?: string | number;
        title?: string;
        description?: string;
        doi?: string;
        authors?: string[];
        publication_date?: string;
        entry_date?: string;
        journal_name?: string;
        subjects?: string[];
      }>;

      const list = Array.isArray(rows) ? rows : [];
      const items = list.map((r) => {
        const idStr = String(r.osti_id || '');
        const cleanDoi = r.doi ? r.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
        const authors = (r.authors || [])
          .map((a) => a.replace(/\s*\[.*$/, '').trim())
          .filter(Boolean);
        return {
          id: idStr,
          doi: cleanDoi,
          title: r.title?.trim() || `OSTI #${idStr}`,
          summary: r.description?.trim() || '',
          authors,
          published: r.publication_date || r.entry_date || '',
          landingUrl: cleanDoi ? `https://doi.org/${cleanDoi}` : `https://www.osti.gov/biblio/${encodeURIComponent(idStr)}`,
          journal: r.journal_name || 'OSTI.gov (U.S. Dept. of Energy)',
          keywords: (r.subjects || []).slice(0, 6),
        };
      });

      res.json({
        totalCount: rawTotal > 0 ? rawTotal : items.length >= perPage ? page * perPage + perPage * 5 : items.length,
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar OSTI.gov.' });
    }
  });

  app.post('/api/repos/usgs', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'geology').replace(/[()"]/g, ' ').trim();
    const usgsUrl = new URL('https://pubs.er.usgs.gov/pubs-services/publication/');
    usgsUrl.searchParams.set('q', cleanTerm);
    usgsUrl.searchParams.set('page_number', String(page));
    usgsUrl.searchParams.set('page_size', String(perPage));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(usgsUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `USGS HTTP ${upstream.status}` });
        return;
      }

      const data = (await upstream.json()) as {
        recordCount?: number;
        records?: Array<{
          id?: number | string;
          indexId?: string;
          title?: string;
          docAbstract?: string;
          doi?: string;
          publicationYear?: string;
          seriesTitle?: { text?: string };
          contributors?: {
            authors?: Array<{ text?: string }>;
          };
          links?: Array<{ url?: string; type?: { text?: string } }>;
        }>;
      };

      const items = (data.records || []).map((r) => {
        const idStr = String(r.indexId || r.id || '');
        const cleanDoi = r.doi ? r.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
        const pdfLink = (r.links || []).find(
          (l) => l.url && /\.pdf/i.test(l.url),
        )?.url;
        const authors = (r.contributors?.authors || [])
          .map((a) => a.text?.trim() || '')
          .filter(Boolean);
        return {
          id: idStr,
          doi: cleanDoi,
          title: (r.title || `USGS #${idStr}`).replace(/<[^>]+>/g, '').trim(),
          summary: (r.docAbstract || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          authors,
          published: r.publicationYear ? `${r.publicationYear}-01-01` : '',
          landingUrl: cleanDoi
            ? `https://doi.org/${cleanDoi}`
            : `https://pubs.usgs.gov/publication/${encodeURIComponent(idStr)}`,
          pdfUrl: pdfLink ? pdfLink.replace(/^http:\/\//i, 'https://') : undefined,
          journal: r.seriesTitle?.text || 'USGS Publications Warehouse',
        };
      });

      res.json({
        totalCount: Number(data.recordCount || items.length),
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar USGS Publications.' });
    }
  });

  app.post('/api/repos/medlineplus', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'medicine').replace(/[()"]/g, ' ').trim();
    const mpUrl = new URL('https://wsearch.nlm.nih.gov/ws/query');
    mpUrl.searchParams.set('db', 'healthTopics');
    mpUrl.searchParams.set('term', cleanTerm);
    mpUrl.searchParams.set('retstart', String((page - 1) * perPage));
    mpUrl.searchParams.set('retmax', String(perPage));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(mpUrl.toString(), {
        headers: {
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `MedlinePlus HTTP ${upstream.status}` });
        return;
      }

      const xml = await upstream.text();
      const countMatch = /<count>(\d+)<\/count>/i.exec(xml);
      const totalCount = countMatch ? Number(countMatch[1]) : 0;

      const items: Array<{
        id: string;
        title: string;
        summary: string;
        landingUrl: string;
        organization: string;
      }> = [];

      const docRegex = /<document[^>]*url="([^"]+)"[^>]*>([\s\S]*?)<\/document>/gi;
      let match: RegExpExecArray | null;
      while ((match = docRegex.exec(xml)) !== null && items.length < perPage) {
        const docUrl = match[1];
        const block = match[2];
        const titleMatch = /<content name="title">([\s\S]*?)<\/content>/i.exec(block)?.[1] || '';
        const sumMatch = /<content name="FullSummary">([\s\S]*?)<\/content>/i.exec(block)?.[1] || '';
        const orgMatch = /<content name="organizationName">([\s\S]*?)<\/content>/i.exec(block)?.[1] || 'National Library of Medicine';
        const title = decodeHtmlEntities(decodeHtmlEntities(titleMatch)).replace(/<[^>]+>/g, '').trim();
        const summary = decodeHtmlEntities(decodeHtmlEntities(sumMatch)).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
        if (!title) continue;
        items.push({
          id: docUrl.replace(/[^a-zA-Z0-9]+/g, '-').slice(-40),
          title,
          summary,
          landingUrl: docUrl,
          organization: decodeHtmlEntities(orgMatch).replace(/<[^>]+>/g, '').trim() || 'National Library of Medicine',
        });
      }

      res.json({
        totalCount: totalCount || items.length,
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar MedlinePlus.' });
    }
  });

  const stripCdataAndHtml = (raw: string): string =>
    decodeHtmlEntities(raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1'))
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  async function handleDspace7Proxy(
    req: Request,
    res: Response,
    config: { baseUrl: string; fallbackHandleOrigin: string; defaultTerm: string; label: string },
  ) {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || config.defaultTerm).replace(/[()"]/g, ' ').trim();
    const targetUrl = new URL(`${config.baseUrl}/server/api/discover/search/objects`);
    targetUrl.searchParams.set('query', cleanTerm);
    targetUrl.searchParams.set('page', String(page - 1));
    targetUrl.searchParams.set('size', String(perPage));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `${config.label} HTTP ${upstream.status}` });
        return;
      }

      const data = (await upstream.json()) as {
        _embedded?: {
          searchResult?: {
            page?: { totalElements?: number };
            _embedded?: {
              objects?: Array<{
                _embedded?: {
                  indexableObject?: {
                    id?: string;
                    name?: string;
                    handle?: string;
                    metadata?: Record<string, Array<{ value?: string }>>;
                  };
                };
              }>;
            };
          };
        };
      };

      const sr = data._embedded?.searchResult;
      const objs = sr?._embedded?.objects || [];
      const items = objs
        .map((entry) => entry._embedded?.indexableObject)
        .filter((obj): obj is NonNullable<typeof obj> => {
          if (!obj) return false;
          const fallbackTitle = obj.metadata?.['dc.title']?.[0]?.value?.trim();
          return Boolean(obj.name?.trim() || fallbackTitle);
        })
        .slice(0, perPage)
        .map((obj) => {
          const md = obj.metadata || {};
          const resolvedTitle =
            obj.name?.replace(/<[^>]+>/g, '').trim() ||
            md['dc.title']?.[0]?.value?.replace(/<[^>]+>/g, '').trim() ||
            '';
          const uri = md['dc.identifier.uri']?.[0]?.value;
          const doiRaw = md['dc.identifier.doi']?.[0]?.value;
          const doi = doiRaw ? doiRaw.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim() : undefined;
          const authors = (md['dc.contributor.author'] || [])
            .map((a) => a.value?.trim() || '')
            .filter(Boolean);
          const issued = md['dc.date.issued']?.[0]?.value || '';
          const abs = md['dc.description.abstract']?.[0]?.value || md['dc.description']?.[0]?.value || '';
          const keywords = (md['dc.subject'] || [])
            .map((s) => s.value?.trim() || '')
            .filter(Boolean)
            .slice(0, 6);
          const handle = obj.handle || obj.id || '';
          const landingUrl =
            uri && /^https?:\/\//i.test(uri)
              ? uri
              : handle
                ? `${config.fallbackHandleOrigin}/handle/${handle}`
                : config.fallbackHandleOrigin;
          return {
            id: handle,
            doi,
            title: resolvedTitle || handle,
            summary: abs.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
            authors,
            published: issued,
            landingUrl,
            keywords,
            journal: md['dc.publisher']?.[0]?.value?.trim() || config.label,
          };
        });

      res.json({
        totalCount: Number(sr?.page?.totalElements || items.length),
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: `Falha ao consultar ${config.label}.` });
    }
  }

  async function handleInvenioRdmProxy(
    req: Request,
    res: Response,
    config: { apiBaseUrl: string; defaultTerm: string; label: string; fallbackOrigin: string },
  ) {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || config.defaultTerm).replace(/[()"]/g, ' ').trim();
    const targetUrl = new URL(`${config.apiBaseUrl}/records`);
    targetUrl.searchParams.set('q', cleanTerm);
    targetUrl.searchParams.set('page', String(page));
    targetUrl.searchParams.set('size', String(perPage));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `${config.label} HTTP ${upstream.status}` });
        return;
      }

      const data = (await upstream.json()) as {
        hits?: {
          total?: number;
          hits?: Array<{
            id?: string;
            created?: string;
            pids?: { doi?: { identifier?: string } };
            links?: { self_html?: string; doi?: string };
            metadata?: {
              title?: string;
              description?: string;
              publication_date?: string;
              publisher?: string;
              creators?: Array<{ person_or_org?: { name?: string } }>;
              subjects?: Array<{ subject?: string }>;
            };
          }>;
        };
      };

      const hits = data.hits?.hits || [];
      const items = hits.slice(0, perPage).map((h) => {
        const md = h.metadata || {};
        const doi = h.pids?.doi?.identifier?.trim();
        const authors = (md.creators || [])
          .map((c) => c.person_or_org?.name?.trim() || '')
          .filter(Boolean);
        const keywords = (md.subjects || [])
          .map((s) => s.subject?.trim() || '')
          .filter(Boolean)
          .slice(0, 6);
        const idStr = String(h.id || '');
        const landingUrl =
          h.links?.self_html && /^https?:\/\//i.test(h.links.self_html)
            ? h.links.self_html
            : doi
              ? `https://doi.org/${doi}`
              : config.fallbackOrigin;
        return {
          id: idStr,
          doi,
          title: (md.title || `${config.label} #${idStr}`).replace(/<[^>]+>/g, '').trim(),
          summary: (md.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          authors,
          published: md.publication_date || h.created || '',
          landingUrl,
          keywords,
          journal: md.publisher || config.label,
        };
      });

      res.json({
        totalCount: Number(data.hits?.total || items.length),
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: `Falha ao consultar ${config.label}.` });
    }
  }

  app.post('/api/repos/jstage', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'science').replace(/[()"]/g, ' ').trim();
    const jstageUrl = new URL('https://api.jstage.jst.go.jp/searchapi/do');
    jstageUrl.searchParams.set('service', '3');
    jstageUrl.searchParams.set('keyword', cleanTerm);
    jstageUrl.searchParams.set('count', String(perPage));
    jstageUrl.searchParams.set('start', String((page - 1) * perPage + 1));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(jstageUrl.toString(), {
        headers: {
          Accept: 'application/atom+xml, application/xml, text/xml',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `J-STAGE HTTP ${upstream.status}` });
        return;
      }

      const xml = await upstream.text();
      const totalMatch = /<opensearch:totalResults>(\d+)<\/opensearch:totalResults>/i.exec(xml);
      const totalCount = totalMatch ? Number(totalMatch[1]) : 0;

      const items: Array<{
        id: string;
        doi?: string;
        title: string;
        summary: string;
        authors: string[];
        published: string;
        landingUrl: string;
        journal: string;
        volume?: string;
        issue?: string;
        pages?: string;
      }> = [];

      const entryRegex = /<entry>([\s\S]*?)<\/entry>/gi;
      let match: RegExpExecArray | null;
      while ((match = entryRegex.exec(xml)) !== null && items.length < perPage) {
        const block = match[1];
        const enTitle = /<article_title>[\s\S]*?<en>([\s\S]*?)<\/en>/i.exec(block)?.[1] || '';
        const jaTitle = /<article_title>[\s\S]*?<ja>([\s\S]*?)<\/ja>/i.exec(block)?.[1] || '';
        const fallbackTitle = /<title>([\s\S]*?)<\/title>/i.exec(block)?.[1] || '';
        const title = stripCdataAndHtml(enTitle || jaTitle || fallbackTitle);
        if (!title) continue;

        const enLink = /<article_link>[\s\S]*?<en>([\s\S]*?)<\/en>/i.exec(block)?.[1]?.trim() || '';
        const jaLink = /<article_link>[\s\S]*?<ja>([\s\S]*?)<\/ja>/i.exec(block)?.[1]?.trim() || '';
        const idLink = /<id>([\s\S]*?)<\/id>/i.exec(block)?.[1]?.trim() || '';
        const landingUrl = decodeHtmlEntities(enLink || jaLink || idLink || 'https://www.jstage.jst.go.jp/');

        const authorScope =
          /<author>[\s\S]*?<en>([\s\S]*?)<\/en>/i.exec(block)?.[1] ||
          /<author>[\s\S]*?<ja>([\s\S]*?)<\/ja>/i.exec(block)?.[1] ||
          '';
        const authors: string[] = [];
        const nameRegex = /<name>([\s\S]*?)<\/name>/gi;
        let nameMatch: RegExpExecArray | null;
        while ((nameMatch = nameRegex.exec(authorScope)) !== null) {
          const cleaned = stripCdataAndHtml(nameMatch[1]);
          if (cleaned) authors.push(cleaned);
        }

        const doiRaw = /<prism:doi>([\s\S]*?)<\/prism:doi>/i.exec(block)?.[1]?.trim();
        const doi = doiRaw ? doiRaw.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') : undefined;
        const journalEn = /<material_title>[\s\S]*?<en>([\s\S]*?)<\/en>/i.exec(block)?.[1] || '';
        const journalJa = /<material_title>[\s\S]*?<ja>([\s\S]*?)<\/ja>/i.exec(block)?.[1] || '';
        const journal = stripCdataAndHtml(journalEn || journalJa) || 'J-STAGE';
        const pubYear = /<pubyear>(\d{4})<\/pubyear>/i.exec(block)?.[1] || '';
        const updated = /<updated>([^<]+)<\/updated>/i.exec(block)?.[1] || '';
        const volume = /<prism:volume>([^<]+)<\/prism:volume>/i.exec(block)?.[1]?.trim();
        const issue = /<prism:number>([^<]+)<\/prism:number>/i.exec(block)?.[1]?.trim();
        const startPage = /<prism:startingPage>([^<]+)<\/prism:startingPage>/i.exec(block)?.[1]?.trim();
        const endPage = /<prism:endingPage>([^<]+)<\/prism:endingPage>/i.exec(block)?.[1]?.trim();
        const pages = startPage ? (endPage ? `${startPage}-${endPage}` : startPage) : undefined;

        const idToken = (doi || landingUrl).replace(/[^a-zA-Z0-9]+/g, '-').slice(-48);
        items.push({
          id: idToken,
          doi,
          title,
          summary: `${journal}${pubYear ? ` (${pubYear})` : ''}${volume ? `, v. ${volume}` : ''}${issue ? `, n. ${issue}` : ''}${pages ? `, p. ${pages}` : ''}.`,
          authors,
          published: pubYear ? `${pubYear}-01-01` : updated,
          landingUrl,
          journal,
          volume,
          issue,
          pages,
        });
      }

      res.json({
        totalCount: totalCount || items.length,
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar J-STAGE.' });
    }
  });

  app.post('/api/repos/cepal', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.cepal.org',
      fallbackHandleOrigin: 'https://repositorio.cepal.org',
      defaultTerm: 'desarrollo sostenible',
      label: 'CEPAL / ONU',
    });
  });

  app.post('/api/repos/unesp', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unesp.br',
      fallbackHandleOrigin: 'https://repositorio.unesp.br',
      defaultTerm: 'ciencia',
      label: 'UNESP Repositório',
    });
  });

  app.post('/api/repos/nber', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'economy').replace(/[()"]/g, ' ').trim();
    const nberUrl = new URL(
      'https://www.nber.org/api/v1/working_page_listing/contentType/working_paper/_/_/search',
    );
    nberUrl.searchParams.set('q', cleanTerm);
    nberUrl.searchParams.set('page', String(page));
    nberUrl.searchParams.set('perPage', String(perPage));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(nberUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NBER HTTP ${upstream.status}` });
        return;
      }

      const data = (await upstream.json()) as {
        totalResults?: number;
        results?: Array<{
          nid?: string;
          id?: string;
          title?: string;
          abstract?: string;
          authors?: string[];
          displaydate?: string;
          url?: string;
        }>;
      };

      const items = (data.results || [])
        .filter((r) => r && r.title)
        .slice(0, perPage)
        .map((r) => {
          const relUrl = r.url && r.url.startsWith('/') ? r.url : '';
          const paperNum = /\/papers\/(w\d+)/i.exec(relUrl)?.[1];
          const doi = paperNum ? `10.3386/${paperNum.toLowerCase()}` : undefined;
          const landingUrl = relUrl ? `https://www.nber.org${relUrl}` : 'https://www.nber.org/papers';
          const authors = (r.authors || [])
            .map((a) => decodeHtmlEntities(String(a)).replace(/<[^>]+>/g, '').trim())
            .filter(Boolean);
          const yearMatch = /\b(19|20)\d{2}\b/.exec(r.displaydate || '');
          return {
            id: paperNum || String(r.nid || r.id || ''),
            doi,
            title: decodeHtmlEntities(String(r.title)).replace(/<[^>]+>/g, '').trim(),
            summary: decodeHtmlEntities(String(r.abstract || ''))
              .replace(/<[^>]+>/g, ' ')
              .replace(/\s+/g, ' ')
              .trim(),
            authors,
            published: yearMatch ? `${yearMatch[0]}-01-01` : '',
            landingUrl,
            journal: 'NBER Working Papers',
          };
        });

      res.json({
        totalCount: Number(data.totalResults || items.length),
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NBER Working Papers.' });
    }
  });

  app.post('/api/repos/caltechdata', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://data.caltech.edu/api',
      defaultTerm: 'physics',
      label: 'CaltechDATA',
      fallbackOrigin: 'https://data.caltech.edu',
    });
  });

  app.post('/api/repos/b2share', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://b2share.eudat.eu/api',
      defaultTerm: 'climate',
      label: 'EUDAT B2SHARE',
      fallbackOrigin: 'https://b2share.eudat.eu',
    });
  });

  async function handleDataverseProxy(
    req: Request,
    res: Response,
    config: { apiOrigin: string; defaultTerm: string; label: string },
  ) {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || config.defaultTerm).replace(/[()"]/g, ' ').trim();
    const dvUrl = new URL(`${config.apiOrigin}/api/search`);
    dvUrl.searchParams.set('q', cleanTerm);
    dvUrl.searchParams.set('type', 'dataset');
    dvUrl.searchParams.set('start', String((page - 1) * perPage));
    dvUrl.searchParams.set('per_page', String(perPage));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(dvUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `${config.label} HTTP ${upstream.status}` });
        return;
      }

      const data = (await upstream.json()) as {
        data?: {
          total_count?: number;
          items?: Array<{
            name?: string;
            global_id?: string;
            url?: string;
            description?: string;
            published_at?: string;
            publisher?: string;
            name_of_dataverse?: string;
            authors?: string[];
            keywords?: string[];
            subjects?: string[];
          }>;
        };
      };

      const rows = data.data?.items || [];
      const items = rows
        .filter((r) => r && r.name)
        .slice(0, perPage)
        .map((r) => {
          const rawGlobalId = r.global_id || '';
          const doi = rawGlobalId.startsWith('doi:') ? rawGlobalId.slice(4).trim() : undefined;
          const landingUrl =
            r.url && /^https?:\/\//i.test(r.url)
              ? r.url
              : doi
                ? `https://doi.org/${doi}`
                : config.apiOrigin;
          const keywords = [...(r.keywords || []), ...(r.subjects || [])]
            .map((k) => String(k).trim())
            .filter(Boolean)
            .slice(0, 6);
          return {
            id: (doi || r.name || '').replace(/[^a-zA-Z0-9]+/g, '-').slice(-48),
            doi,
            title: String(r.name).replace(/<[^>]+>/g, '').trim(),
            summary: String(r.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
            authors: (r.authors || []).map((a) => String(a).trim()).filter(Boolean),
            published: r.published_at || '',
            landingUrl,
            keywords,
            journal: r.publisher || r.name_of_dataverse || config.label,
          };
        });

      res.json({
        totalCount: Number(data.data?.total_count || items.length),
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: `Falha ao consultar ${config.label}.` });
    }
  }

  app.post('/api/repos/ufmg', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufmg.br',
      fallbackHandleOrigin: 'https://repositorio.ufmg.br',
      defaultTerm: 'ciencia',
      label: 'UFMG Repositório',
    });
  });

  app.post('/api/repos/ufba', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufba.br',
      fallbackHandleOrigin: 'https://repositorio.ufba.br',
      defaultTerm: 'ciencia',
      label: 'UFBA Repositório',
    });
  });

  app.post('/api/repos/ipea', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ipea.gov.br',
      fallbackHandleOrigin: 'https://repositorio.ipea.gov.br',
      defaultTerm: 'economia',
      label: 'IPEA Repositório',
    });
  });

  app.post('/api/repos/conicet', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ri.conicet.gov.ar',
      fallbackHandleOrigin: 'https://ri.conicet.gov.ar',
      defaultTerm: 'energia',
      label: 'CONICET Digital',
    });
  });

  app.post('/api/repos/borealis', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://borealisdata.ca',
      defaultTerm: 'climate',
      label: 'Borealis',
    });
  });

  app.post('/api/repos/dataversenl', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.nl',
      defaultTerm: 'climate',
      label: 'DataverseNL',
    });
  });

  app.post('/api/repos/heidata', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://heidata.uni-heidelberg.de',
      defaultTerm: 'quantum',
      label: 'heiDATA',
    });
  });

  app.post('/api/repos/tuwien', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://researchdata.tuwien.ac.at/api',
      defaultTerm: 'quantum',
      label: 'TU Wien Research Data',
      fallbackOrigin: 'https://researchdata.tuwien.ac.at',
    });
  });

  app.post('/api/repos/uporto', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio-aberto.up.pt',
      fallbackHandleOrigin: 'https://repositorio-aberto.up.pt',
      defaultTerm: 'ciencia',
      label: 'UPorto Repositório Aberto',
    });
  });

  app.post('/api/repos/cernopendata', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;

    const cleanTerm = (rawQuery || 'higgs').replace(/[()"]/g, ' ').trim();
    const cernUrl = new URL('https://opendata.cern.ch/api/records');
    cernUrl.searchParams.set('q', cleanTerm);
    cernUrl.searchParams.set('page', String(page));
    cernUrl.searchParams.set('size', String(perPage));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(cernUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `CERN Open Data HTTP ${upstream.status}` });
        return;
      }

      const data = (await upstream.json()) as {
        hits?: {
          total?: number;
          hits?: Array<{
            id?: string | number;
            created?: string;
            metadata?: {
              recid?: string | number;
              title?: string;
              doi?: string;
              publisher?: string;
              date_published?: string;
              date_created?: string[];
              abstract?: { description?: string } | string;
              authors?: Array<{ name?: string }>;
              keywords?: string[];
              experiment?: string[];
            };
          }>;
        };
      };

      const hits = data.hits?.hits || [];
      const items = hits.slice(0, perPage).map((h) => {
        const md = h.metadata || {};
        const recid = String(md.recid || h.id || '');
        const absRaw = typeof md.abstract === 'string' ? md.abstract : md.abstract?.description || '';
        const authors = (md.authors || []).map((a) => a.name?.trim() || '').filter(Boolean);
        const keywords = [...(md.keywords || []), ...(md.experiment || [])]
          .map((k) => String(k).trim())
          .filter(Boolean)
          .slice(0, 6);
        const dateStr = md.date_published || md.date_created?.[0] || h.created || '';
        const doi = md.doi ? md.doi.replace(/^https?:\/\/(dx\.)?doi\.org\//i, '').trim() : undefined;
        return {
          id: recid,
          doi,
          title: (md.title || `CERN Open Data #${recid}`).replace(/<[^>]+>/g, '').trim(),
          summary: absRaw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          authors,
          published: dateStr,
          landingUrl: recid ? `https://opendata.cern.ch/record/${encodeURIComponent(recid)}` : 'https://opendata.cern.ch/',
          keywords,
          journal: md.publisher || 'CERN Open Data',
        };
      });

      res.json({
        totalCount: Number(data.hits?.total || items.length),
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar CERN Open Data.' });
    }
  });

  app.post('/api/repos/ufrj', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://pantheon.ufrj.br',
      fallbackHandleOrigin: 'https://pantheon.ufrj.br',
      defaultTerm: 'ciencia',
      label: 'UFRJ Pantheon',
    });
  });

  app.post('/api/repos/ufu', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufu.br',
      fallbackHandleOrigin: 'https://repositorio.ufu.br',
      defaultTerm: 'ciencia',
      label: 'UFU Repositório',
    });
  });

  app.post('/api/repos/ufla', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufla.br',
      fallbackHandleOrigin: 'https://repositorio.ufla.br',
      defaultTerm: 'agricultura',
      label: 'UFLA Repositório',
    });
  });

  app.post('/api/repos/ufes', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufes.br',
      fallbackHandleOrigin: 'https://repositorio.ufes.br',
      defaultTerm: 'ciencia',
      label: 'UFES Repositório',
    });
  });

  app.post('/api/repos/uniandes', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uniandes.edu.co',
      fallbackHandleOrigin: 'https://repositorio.uniandes.edu.co',
      defaultTerm: 'economia',
      label: 'Uniandes Séneca',
    });
  });

  app.post('/api/repos/pucp', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.pucp.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.pucp.edu.pe',
      defaultTerm: 'economia',
      label: 'PUCP Repositório',
    });
  });

  app.post('/api/repos/northwestern', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://prism.northwestern.edu/api',
      defaultTerm: 'cancer',
      label: 'Northwestern Prism',
      fallbackOrigin: 'https://prism.northwestern.edu',
    });
  });

  app.post('/api/repos/nyu', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://ultraviolet.library.nyu.edu/api',
      defaultTerm: 'data',
      label: 'NYU UltraViolet',
      fallbackOrigin: 'https://ultraviolet.library.nyu.edu',
    });
  });

  app.post('/api/repos/ulisboa', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ulisboa.pt',
      fallbackHandleOrigin: 'https://repositorio.ulisboa.pt',
      defaultTerm: 'ciencia',
      label: 'ULisboa Repositório',
    });
  });

  app.post('/api/repos/upv', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://riunet.upv.es',
      fallbackHandleOrigin: 'https://riunet.upv.es',
      defaultTerm: 'energia',
      label: 'UPV RiuNet',
    });
  });

  app.post('/api/repos/iscte', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.iscte-iul.pt',
      fallbackHandleOrigin: 'https://repositorio.iscte-iul.pt',
      defaultTerm: 'economia',
      label: 'ISCTE-IUL Repositório',
    });
  });

  app.post('/api/repos/ufscar', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufscar.br',
      fallbackHandleOrigin: 'https://repositorio.ufscar.br',
      defaultTerm: 'ciencia',
      label: 'UFSCar Repositório',
    });
  });

  app.post('/api/repos/ufjf', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufjf.br',
      fallbackHandleOrigin: 'https://repositorio.ufjf.br',
      defaultTerm: 'ciencia',
      label: 'UFJF Repositório',
    });
  });

  app.post('/api/repos/udelar', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://www.colibri.udelar.edu.uy',
      fallbackHandleOrigin: 'https://www.colibri.udelar.edu.uy',
      defaultTerm: 'educacion',
      label: 'UdelaR Colibrí',
    });
  });

  app.post('/api/repos/csuc', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.csuc.cat',
      defaultTerm: 'climate',
      label: 'CORA / CSUC',
    });
  });

  app.post('/api/repos/qdr', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://data.qdr.syr.edu',
      defaultTerm: 'policy',
      label: 'QDR Syracuse',
    });
  });

  app.post('/api/repos/tugraz', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://repository.tugraz.at/api',
      defaultTerm: 'energy',
      label: 'TU Graz Repository',
      fallbackOrigin: 'https://repository.tugraz.at',
    });
  });

  app.post('/api/repos/fau', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://open.fau.de',
      fallbackHandleOrigin: 'https://open.fau.de',
      defaultTerm: 'physics',
      label: 'FAU OPEN',
    });
  });

  app.post('/api/repos/ufam', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://tede.ufam.edu.br',
      fallbackHandleOrigin: 'https://tede.ufam.edu.br',
      defaultTerm: 'amazonia',
      label: 'UFAM TEDE',
    });
  });

  app.post('/api/repos/ufms', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufms.br',
      fallbackHandleOrigin: 'https://repositorio.ufms.br',
      defaultTerm: 'ciencia',
      label: 'UFMS Repositório',
    });
  });

  app.post('/api/repos/ufpa', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufpa.br',
      fallbackHandleOrigin: 'https://repositorio.ufpa.br',
      defaultTerm: 'amazonia',
      label: 'UFPA Repositório',
    });
  });

  app.post('/api/repos/furg', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.furg.br',
      fallbackHandleOrigin: 'https://repositorio.furg.br',
      defaultTerm: 'oceano',
      label: 'FURG Repositório',
    });
  });

  app.post('/api/repos/darus', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://darus.uni-stuttgart.de',
      defaultTerm: 'simulation',
      label: 'DaRUS',
    });
  });

  app.post('/api/repos/dataverseno', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.no',
      defaultTerm: 'climate',
      label: 'DataverseNO',
    });
  });

  app.post('/api/repos/unimi', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.unimi.it',
      defaultTerm: 'climate',
      label: 'UniMi Dataverse',
    });
  });

  app.post('/api/repos/ufv', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://locus.ufv.br',
      fallbackHandleOrigin: 'https://locus.ufv.br',
      defaultTerm: 'ciencia',
      label: 'UFV Locus',
    });
  });

  app.post('/api/repos/rcaap', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://comum.rcaap.pt',
      fallbackHandleOrigin: 'https://comum.rcaap.pt',
      defaultTerm: 'ciencia',
      label: 'RCAAP Comum',
    });
  });

  app.post('/api/repos/uac', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uac.pt',
      fallbackHandleOrigin: 'https://repositorio.uac.pt',
      defaultTerm: 'science',
      label: 'UAc Repositório',
    });
  });

  app.post('/api/repos/utad', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.utad.pt',
      fallbackHandleOrigin: 'https://repositorio.utad.pt',
      defaultTerm: 'ciencia',
      label: 'UTAD Repositório',
    });
  });

  app.post('/api/repos/osu', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://kb.osu.edu',
      fallbackHandleOrigin: 'https://kb.osu.edu',
      defaultTerm: 'science',
      label: 'Ohio State Knowledge Bank',
    });
  });

  app.post('/api/repos/uva', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.lib.virginia.edu',
      defaultTerm: 'climate',
      label: 'UVA LibraData',
    });
  });

  app.post('/api/repos/aussda', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://data.aussda.at',
      defaultTerm: 'society',
      label: 'AUSSDA',
    });
  });

  app.post('/api/repos/fzjuelich', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://data.fz-juelich.de',
      defaultTerm: 'energy',
      label: 'Jülich DATA',
    });
  });

  app.post('/api/repos/crossda', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://data.crossda.hr',
      defaultTerm: 'society',
      label: 'CROSSDA',
    });
  });

  app.post('/api/repos/pku', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://opendata.pku.edu.cn',
      defaultTerm: 'science',
      label: 'PKU Open Data',
    });
  });

  app.post('/api/repos/ifmg', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifmg.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifmg.edu.br',
      defaultTerm: 'ciencia',
      label: 'IFMG Repositório',
    });
  });

  app.post('/api/repos/ipl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ipl.pt',
      fallbackHandleOrigin: 'https://repositorio.ipl.pt',
      defaultTerm: 'ciencia',
      label: 'IPL Repositório',
    });
  });

  app.post('/api/repos/ipb', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://bibliotecadigital.ipb.pt',
      fallbackHandleOrigin: 'https://bibliotecadigital.ipb.pt',
      defaultTerm: 'ciencia',
      label: 'IPB Biblioteca Digital',
    });
  });

  app.post('/api/repos/okr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://openknowledge.worldbank.org',
      fallbackHandleOrigin: 'https://openknowledge.worldbank.org',
      defaultTerm: 'climate',
      label: 'Open Knowledge Repository',
    });
  });

  app.post('/api/repos/uottawa', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ruor.uottawa.ca',
      fallbackHandleOrigin: 'https://ruor.uottawa.ca',
      defaultTerm: 'health',
      label: 'uO Research',
    });
  });

  app.post('/api/repos/auckland', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://researchspace.auckland.ac.nz',
      fallbackHandleOrigin: 'https://researchspace.auckland.ac.nz',
      defaultTerm: 'science',
      label: 'ResearchSpace Auckland',
    });
  });

  app.post('/api/repos/ub', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://diposit.ub.edu',
      fallbackHandleOrigin: 'https://diposit.ub.edu',
      defaultTerm: 'ciencia',
      label: 'Dipòsit UB',
    });
  });

  app.post('/api/repos/us', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://idus.us.es',
      fallbackHandleOrigin: 'https://idus.us.es',
      defaultTerm: 'ciencia',
      label: 'idUS Sevilla',
    });
  });

  app.post('/api/repos/asu', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.asu.edu',
      defaultTerm: 'climate',
      label: 'ASU Dataverse',
    });
  });

  app.post('/api/repos/fiu', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.fiu.edu',
      defaultTerm: 'climate',
      label: 'FIU Dataverse',
    });
  });

  app.post('/api/repos/penn', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.upenn.edu',
      fallbackHandleOrigin: 'https://repository.upenn.edu',
      defaultTerm: 'medicine',
      label: 'Penn ScholarlyCommons',
    });
  });

  app.post('/api/repos/vt', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://vtechworks.lib.vt.edu',
      fallbackHandleOrigin: 'https://vtechworks.lib.vt.edu',
      defaultTerm: 'engineering',
      label: 'VTechWorks',
    });
  });

  app.post('/api/repos/udel', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.udel.edu',
      defaultTerm: 'science',
      label: 'UD Dataverse',
    });
  });

  app.post('/api/repos/nus', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://scholarbank.nus.edu.sg',
      fallbackHandleOrigin: 'https://scholarbank.nus.edu.sg',
      defaultTerm: 'science',
      label: 'ScholarBank@NUS',
    });
  });

  app.post('/api/repos/upza', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.up.ac.za',
      fallbackHandleOrigin: 'https://repository.up.ac.za',
      defaultTerm: 'health',
      label: 'UPSpace Pretoria',
    });
  });

  app.post('/api/repos/dut', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://openscholar.dut.ac.za',
      fallbackHandleOrigin: 'https://openscholar.dut.ac.za',
      defaultTerm: 'science',
      label: 'OpenScholar DUT',
    });
  });

  app.post('/api/repos/uibadan', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.ui.edu.ng',
      fallbackHandleOrigin: 'https://repository.ui.edu.ng',
      defaultTerm: 'health',
      label: 'UI Repository',
    });
  });

  app.post('/api/repos/ifba', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifba.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifba.edu.br',
      defaultTerm: 'ciencia',
      label: 'IFBA Repositório',
    });
  });

  app.post('/api/repos/ufca', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufca.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ufca.edu.br',
      defaultTerm: 'ciencia',
      label: 'UFCA Repositório',
    });
  });

  app.post('/api/repos/ismt', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ismt.pt',
      fallbackHandleOrigin: 'https://repositorio.ismt.pt',
      defaultTerm: 'ciencia',
      label: 'ISMT Repositório',
    });
  });

  app.post('/api/repos/yale', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.yale.edu',
      defaultTerm: 'science',
      label: 'Yale Dataverse',
    });
  });

  app.post('/api/repos/dartmouth', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.dartmouth.edu',
      defaultTerm: 'science',
      label: 'Dartmouth Dataverse',
    });
  });

  app.post('/api/repos/uoregon', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://scholarsbank.uoregon.edu',
      fallbackHandleOrigin: 'https://scholarsbank.uoregon.edu',
      defaultTerm: 'science',
      label: 'Scholars\' Bank Oregon',
    });
  });

  app.post('/api/repos/unbca', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.lib.unb.ca',
      defaultTerm: 'science',
      label: 'UNB Dataverse',
    });
  });

  app.post('/api/repos/gupea', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://gupea.ub.gu.se',
      fallbackHandleOrigin: 'https://gupea.ub.gu.se',
      defaultTerm: 'health',
      label: 'GUPEA Gothenburg',
    });
  });

  app.post('/api/repos/ucp', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ucp.pt',
      fallbackHandleOrigin: 'https://repositorio.ucp.pt',
      defaultTerm: 'ciencia',
      label: 'UCP Repositório',
    });
  });

  app.post('/api/repos/ualg', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://sapientia.ualg.pt',
      fallbackHandleOrigin: 'https://sapientia.ualg.pt',
      defaultTerm: 'ciencia',
      label: 'Sapientia UAlg',
    });
  });

  app.post('/api/repos/utppa', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ridda2.utp.ac.pa',
      fallbackHandleOrigin: 'https://ridda2.utp.ac.pa',
      defaultTerm: 'ciencia',
      label: 'RIDDA2 UTP',
    });
  });

  app.post('/api/repos/unipampa', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unipampa.edu.br',
      fallbackHandleOrigin: 'https://repositorio.unipampa.edu.br',
      defaultTerm: 'ciencia',
      label: 'UNIPAMPA Repositório',
    });
  });

  app.post('/api/repos/unila', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.unila.edu.br',
      fallbackHandleOrigin: 'https://dspace.unila.edu.br',
      defaultTerm: 'ciencia',
      label: 'UNILA DSpace',
    });
  });

  app.post('/api/repos/adelaide', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://digital.library.adelaide.edu.au',
      fallbackHandleOrigin: 'https://digital.library.adelaide.edu.au',
      defaultTerm: 'science',
      label: 'Adelaide Digital Library',
    });
  });

  app.post('/api/repos/umass', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://scholarworks.umass.edu',
      fallbackHandleOrigin: 'https://scholarworks.umass.edu',
      defaultTerm: 'science',
      label: 'ScholarWorks@UMass',
    });
  });

  app.post('/api/repos/wisc', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://minds.wisconsin.edu',
      fallbackHandleOrigin: 'https://minds.wisconsin.edu',
      defaultTerm: 'science',
      label: 'MINDS@UW',
    });
  });

  app.post('/api/repos/ucd', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://researchrepository.ucd.ie',
      fallbackHandleOrigin: 'https://researchrepository.ucd.ie',
      defaultTerm: 'science',
      label: 'UCD Research Repository',
    });
  });

  app.post('/api/repos/ucc', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://cora.ucc.ie',
      fallbackHandleOrigin: 'https://cora.ucc.ie',
      defaultTerm: 'science',
      label: 'CORA Cork',
    });
  });

  app.post('/api/repos/manitoba', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://mspace.lib.umanitoba.ca',
      fallbackHandleOrigin: 'https://mspace.lib.umanitoba.ca',
      defaultTerm: 'health',
      label: 'MSpace Manitoba',
    });
  });

  app.post('/api/repos/uwc', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://etd.uwc.ac.za',
      fallbackHandleOrigin: 'https://etd.uwc.ac.za',
      defaultTerm: 'health',
      label: 'UWC ETD',
    });
  });

  app.post('/api/repos/uma', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://digituma.uma.pt',
      fallbackHandleOrigin: 'https://digituma.uma.pt',
      defaultTerm: 'ciencia',
      label: 'DigitUMa Madeira',
    });
  });

  app.post('/api/repos/ipcb', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ipcb.pt',
      fallbackHandleOrigin: 'https://repositorio.ipcb.pt',
      defaultTerm: 'ciencia',
      label: 'IPCB Repositório',
    });
  });

  app.post('/api/repos/ifb', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifb.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifb.edu.br',
      defaultTerm: 'ciencia',
      label: 'IFB Repositório',
    });
  });

  app.post('/api/repos/umn', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://conservancy.umn.edu',
      fallbackHandleOrigin: 'https://conservancy.umn.edu',
      defaultTerm: 'science',
      label: 'Digital Conservancy Minnesota',
    });
  });

  app.post('/api/repos/iuindy', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://scholarworks.indianapolis.iu.edu',
      fallbackHandleOrigin: 'https://scholarworks.indianapolis.iu.edu',
      defaultTerm: 'health',
      label: 'IU Indianapolis ScholarWorks',
    });
  });

  app.post('/api/repos/comillas', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.comillas.edu',
      fallbackHandleOrigin: 'https://repositorio.comillas.edu',
      defaultTerm: 'ciencia',
      label: 'Comillas Repositório',
    });
  });

  app.post('/api/repos/udspace', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://udspace.udel.edu',
      fallbackHandleOrigin: 'https://udspace.udel.edu',
      defaultTerm: 'science',
      label: 'UDSpace Delaware',
    });
  });

  app.post('/api/repos/temple', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://scholarshare.temple.edu',
      fallbackHandleOrigin: 'https://scholarshare.temple.edu',
      defaultTerm: 'health',
      label: 'Temple ScholarShare',
    });
  });

  app.post('/api/repos/tudortmund', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://eldorado.tu-dortmund.de',
      fallbackHandleOrigin: 'https://eldorado.tu-dortmund.de',
      defaultTerm: 'science',
      label: 'Eldorado TU Dortmund',
    });
  });

  app.post('/api/repos/gmu', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.orc.gmu.edu',
      defaultTerm: 'science',
      label: 'Mason Dataverse',
    });
  });

  app.post('/api/repos/ipbeja', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ipbeja.pt',
      fallbackHandleOrigin: 'https://repositorio.ipbeja.pt',
      defaultTerm: 'ciencia',
      label: 'IPBeja Repositório',
    });
  });

  app.post('/api/repos/ufersa', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufersa.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ufersa.edu.br',
      defaultTerm: 'ciencia',
      label: 'UFERSA Repositório',
    });
  });

  app.post('/api/repos/uepg', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ri.uepg.br',
      fallbackHandleOrigin: 'https://ri.uepg.br',
      defaultTerm: 'ciencia',
      label: 'RI UEPG',
    });
  });

  app.post('/api/repos/ifsc', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifsc.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifsc.edu.br',
      defaultTerm: 'ciencia',
      label: 'IFSC Repositório',
    });
  });

  app.post('/api/repos/ifce', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifce.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifce.edu.br',
      defaultTerm: 'ciencia',
      label: 'IFCE Repositório',
    });
  });

  app.post('/api/repos/dansarch', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://archaeology.datastations.nl',
      defaultTerm: 'data',
      label: 'DANS Archaeology',
    });
  });

  app.post('/api/repos/dansssh', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://ssh.datastations.nl',
      defaultTerm: 'data',
      label: 'DANS Social Sciences',
    });
  });

  app.post('/api/repos/danslife', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://lifesciences.datastations.nl',
      defaultTerm: 'data',
      label: 'DANS Life Sciences',
    });
  });

  app.post('/api/repos/dansphys', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://phys-techsciences.datastations.nl',
      defaultTerm: 'data',
      label: 'DANS Physical & Tech',
    });
  });

  app.post('/api/repos/mainz', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://openscience.ub.uni-mainz.de',
      fallbackHandleOrigin: 'https://openscience.ub.uni-mainz.de',
      defaultTerm: 'science',
      label: 'Gutenberg Open Science',
    });
  });

  app.post('/api/repos/giessen', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://jlupub.ub.uni-giessen.de',
      fallbackHandleOrigin: 'https://jlupub.ub.uni-giessen.de',
      defaultTerm: 'science',
      label: 'JLUpub Giessen',
    });
  });

  app.post('/api/repos/ipv', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ipv.pt',
      fallbackHandleOrigin: 'https://repositorio.ipv.pt',
      defaultTerm: 'ciencia',
      label: 'IPV Repositório',
    });
  });

  app.post('/api/repos/pucpdatos', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://datos.pucp.edu.pe',
      defaultTerm: 'data',
      label: 'PUCP Datos',
    });
  });

  app.post('/api/repos/ifap', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifap.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifap.edu.br',
      defaultTerm: 'ciencia',
      label: 'IFAP Repositório',
    });
  });

  app.post('/api/repos/ifms', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifms.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifms.edu.br',
      defaultTerm: 'ciencia',
      label: 'IFMS Repositório',
    });
  });

  app.post('/api/repos/unibas', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://edoc.unibas.ch',
      fallbackHandleOrigin: 'https://edoc.unibas.ch',
      defaultTerm: 'science',
      label: 'edoc.unibas.ch (Basel)',
    });
  });

  app.post('/api/repos/upc', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://upcommons.upc.edu',
      fallbackHandleOrigin: 'https://upcommons.upc.edu',
      defaultTerm: 'science',
      label: 'UPCommons UPC',
    });
  });

  app.post('/api/repos/ucalgary', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://prism.ucalgary.ca',
      fallbackHandleOrigin: 'https://prism.ucalgary.ca',
      defaultTerm: 'science',
      label: 'PRISM UCalgary',
    });
  });

  app.post('/api/repos/wits', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://wiredspace.wits.ac.za',
      fallbackHandleOrigin: 'https://wiredspace.wits.ac.za',
      defaultTerm: 'science',
      label: 'WIReDSpace Wits',
    });
  });

  app.post('/api/repos/dalhousie', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dalspace.library.dal.ca',
      fallbackHandleOrigin: 'https://dalspace.library.dal.ca',
      defaultTerm: 'science',
      label: 'DalSpace Dalhousie',
    });
  });

  app.post('/api/repos/javeriana', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.javeriana.edu.co',
      fallbackHandleOrigin: 'https://repository.javeriana.edu.co',
      defaultTerm: 'science',
      label: 'Javeriana Repositório',
    });
  });

  app.post('/api/repos/upf', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositori.upf.edu',
      fallbackHandleOrigin: 'https://repositori.upf.edu',
      defaultTerm: 'science',
      label: 'e-Repositori UPF',
    });
  });

  app.post('/api/repos/uv', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://roderic.uv.es',
      fallbackHandleOrigin: 'https://roderic.uv.es',
      defaultTerm: 'science',
      label: 'RODERIC Valencia',
    });
  });

  app.post('/api/repos/aut', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://openrepository.aut.ac.nz',
      fallbackHandleOrigin: 'https://openrepository.aut.ac.nz',
      defaultTerm: 'science',
      label: 'Tuwhera AUT',
    });
  });

  app.post('/api/repos/mak', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://makir.mak.ac.ug',
      fallbackHandleOrigin: 'https://makir.mak.ac.ug',
      defaultTerm: 'science',
      label: 'MakIR Makerere',
    });
  });

  app.post('/api/repos/repod', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://repod.icm.edu.pl',
      defaultTerm: 'data',
      label: 'RepOD ICM',
    });
  });

  app.post('/api/repos/fiocruz', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dadosdepesquisa.fiocruz.br',
      defaultTerm: 'data',
      label: 'Arca Dados Fiocruz',
    });
  });

  app.post('/api/repos/udea', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://bibliotecadigital.udea.edu.co',
      fallbackHandleOrigin: 'https://bibliotecadigital.udea.edu.co',
      defaultTerm: 'ciencia',
      label: 'Biblioteca Digital UdeA',
    });
  });

  app.post('/api/repos/usil', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.usil.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.usil.edu.pe',
      defaultTerm: 'ciencia',
      label: 'Repositorio USIL',
    });
  });

  app.post('/api/repos/udl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositori.udl.cat',
      fallbackHandleOrigin: 'https://repositori.udl.cat',
      defaultTerm: 'science',
      label: 'Repositori UdL',
    });
  });

  app.post('/api/repos/upna', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://academica-e.unavarra.es',
      fallbackHandleOrigin: 'https://academica-e.unavarra.es',
      defaultTerm: 'science',
      label: 'Academica-e UPNA',
    });
  });

  app.post('/api/repos/ual', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ual.es',
      fallbackHandleOrigin: 'https://repositorio.ual.es',
      defaultTerm: 'science',
      label: 'Repositorio UAL',
    });
  });

  app.post('/api/repos/ujaen', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ruja.ujaen.es',
      fallbackHandleOrigin: 'https://ruja.ujaen.es',
      defaultTerm: 'science',
      label: 'RUJA Jaén',
    });
  });

  app.post('/api/repos/ifro', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifro.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifro.edu.br',
      defaultTerm: 'ciencia',
      label: 'IFRO Repositório',
    });
  });

  app.post('/api/repos/ubu', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://riubu.ubu.es',
      fallbackHandleOrigin: 'https://riubu.ubu.es',
      defaultTerm: 'science',
      label: 'RIUBU Burgos',
    });
  });

  app.post('/api/repos/ifpe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifpe.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifpe.edu.br',
      defaultTerm: 'ciencia',
      label: 'IFPE Repositório',
    });
  });

  app.post('/api/repos/ucla', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.ucla.edu',
      defaultTerm: 'data',
      label: 'UCLA Dataverse',
    });
  });

  app.post('/api/repos/redu', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://redu.unicamp.br',
      defaultTerm: 'data',
      label: 'REDU Unicamp',
    });
  });

  app.post('/api/repos/icarda', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://data.mel.cgiar.org',
      defaultTerm: 'data',
      label: 'CGIAR MEL Data',
    });
  });

  app.post('/api/repos/jagiellonian', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ruj.uj.edu.pl',
      fallbackHandleOrigin: 'https://ruj.uj.edu.pl',
      defaultTerm: 'science',
      label: 'RUJ Jagiellonian',
    });
  });

  app.post('/api/repos/uce', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://www.dspace.uce.edu.ec',
      fallbackHandleOrigin: 'https://www.dspace.uce.edu.ec',
      defaultTerm: 'ciencia',
      label: 'UCE DSpace',
    });
  });

  app.post('/api/repos/bu', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://open.bu.edu',
      fallbackHandleOrigin: 'https://open.bu.edu',
      defaultTerm: 'science',
      label: 'OpenBU Boston Univ.',
    });
  });

  app.post('/api/repos/ucuenca', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.ucuenca.edu.ec',
      fallbackHandleOrigin: 'https://dspace.ucuenca.edu.ec',
      defaultTerm: 'ciencia',
      label: 'UCuenca DSpace',
    });
  });

  app.post('/api/repos/espol', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://www.dspace.espol.edu.ec',
      fallbackHandleOrigin: 'https://www.dspace.espol.edu.ec',
      defaultTerm: 'ciencia',
      label: 'ESPOL DSpace',
    });
  });

  app.post('/api/repos/bilkent', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.bilkent.edu.tr',
      fallbackHandleOrigin: 'https://repository.bilkent.edu.tr',
      defaultTerm: 'science',
      label: 'Bilkent Repository',
    });
  });

  app.post('/api/repos/konstanz', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://kops.uni-konstanz.de',
      fallbackHandleOrigin: 'https://kops.uni-konstanz.de',
      defaultTerm: 'science',
      label: 'KOPS Konstanz',
    });
  });

  app.post('/api/repos/quqa', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://qspace.qu.edu.qa',
      fallbackHandleOrigin: 'https://qspace.qu.edu.qa',
      defaultTerm: 'science',
      label: 'QSpace Qatar Univ.',
    });
  });

  app.post('/api/repos/huberlin', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://edoc.hu-berlin.de',
      fallbackHandleOrigin: 'https://edoc.hu-berlin.de',
      defaultTerm: 'science',
      label: 'edoc HU-Berlin',
    });
  });

  app.post('/api/repos/elte', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://edit.elte.hu',
      fallbackHandleOrigin: 'https://edit.elte.hu',
      defaultTerm: 'science',
      label: 'ELTE EDIT',
    });
  });

  app.post('/api/repos/hannover', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repo.uni-hannover.de',
      fallbackHandleOrigin: 'https://repo.uni-hannover.de',
      defaultTerm: 'science',
      label: 'Hannover Repo',
    });
  });

  app.post('/api/repos/upatras', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://nemertes.library.upatras.gr',
      fallbackHandleOrigin: 'https://nemertes.library.upatras.gr',
      defaultTerm: 'science',
      label: 'Nemertes Patras',
    });
  });

  app.post('/api/repos/arizona', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.arizona.edu',
      fallbackHandleOrigin: 'https://repository.arizona.edu',
      defaultTerm: 'science',
      label: 'UA Repository',
    });
  });

  app.post('/api/repos/upc_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorioacademico.upc.edu.pe',
      fallbackHandleOrigin: 'https://repositorioacademico.upc.edu.pe',
      defaultTerm: 'ciencia',
      label: 'UPC Repositório',
    });
  });

  app.post('/api/repos/itu', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://polen.itu.edu.tr',
      fallbackHandleOrigin: 'https://polen.itu.edu.tr',
      defaultTerm: 'science',
      label: 'POLEN ITU',
    });
  });

  app.post('/api/repos/unc_ar', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://rdu.unc.edu.ar',
      fallbackHandleOrigin: 'https://rdu.unc.edu.ar',
      defaultTerm: 'ciencia',
      label: 'RDU UNC',
    });
  });

  app.post('/api/repos/ku_us', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://kuscholarworks.ku.edu',
      fallbackHandleOrigin: 'https://kuscholarworks.ku.edu',
      defaultTerm: 'science',
      label: 'KU ScholarWorks',
    });
  });

  app.post('/api/repos/aub', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://scholarworks.aub.edu.lb',
      fallbackHandleOrigin: 'https://scholarworks.aub.edu.lb',
      defaultTerm: 'science',
      label: 'ScholarWorks AUB',
    });
  });

  app.post('/api/repos/unr_ar', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://rephip.unr.edu.ar',
      fallbackHandleOrigin: 'https://rephip.unr.edu.ar',
      defaultTerm: 'ciencia',
      label: 'RepHip UNR',
    });
  });

  app.post('/api/repos/ukzn', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://researchspace.ukzn.ac.za',
      fallbackHandleOrigin: 'https://researchspace.ukzn.ac.za',
      defaultTerm: 'science',
      label: 'ResearchSpace UKZN',
    });
  });

  app.post('/api/repos/hacettepe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://openaccess.hacettepe.edu.tr',
      fallbackHandleOrigin: 'https://openaccess.hacettepe.edu.tr',
      defaultTerm: 'science',
      label: 'Hacettepe Open Access',
    });
  });

  app.post('/api/repos/knust', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ir.knust.edu.gh',
      fallbackHandleOrigin: 'https://ir.knust.edu.gh',
      defaultTerm: 'science',
      label: 'KNUSTSpace',
    });
  });

  app.post('/api/repos/unsaac', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unsaac.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unsaac.edu.pe',
      defaultTerm: 'ciencia',
      label: 'UNSAAC Repositório',
    });
  });

  app.post('/api/repos/upch', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.upch.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.upch.edu.pe',
      defaultTerm: 'ciencia',
      label: 'UPCH Cayetano Heredia',
    });
  });

  app.post('/api/repos/strathke', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://su-plus.strathmore.edu',
      fallbackHandleOrigin: 'https://su-plus.strathmore.edu',
      defaultTerm: 'science',
      label: 'SU+ Strathmore',
    });
  });

  app.post('/api/repos/ifrr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifrr.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifrr.edu.br',
      defaultTerm: 'ciencia',
      label: 'IFRR Repositório',
    });
  });

  app.post('/api/repos/ntu_dr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dr.ntu.edu.sg',
      fallbackHandleOrigin: 'https://dr.ntu.edu.sg',
      defaultTerm: 'energy',
      label: 'DR-NTU',
    });
  });

  app.post('/api/repos/kyoto', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.kulib.kyoto-u.ac.jp',
      fallbackHandleOrigin: 'https://repository.kulib.kyoto-u.ac.jp',
      defaultTerm: 'energy',
      label: 'Kyoto KURENAI',
    });
  });

  app.post('/api/repos/ankara', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.ankara.edu.tr',
      fallbackHandleOrigin: 'https://dspace.ankara.edu.tr',
      defaultTerm: 'energy',
      label: 'Ankara Open Access',
    });
  });

  app.post('/api/repos/espe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.espe.edu.ec',
      fallbackHandleOrigin: 'https://repositorio.espe.edu.ec',
      defaultTerm: 'ciencia',
      label: 'ESPE Repositório',
    });
  });

  app.post('/api/repos/sun_za', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://scholar.sun.ac.za',
      fallbackHandleOrigin: 'https://scholar.sun.ac.za',
      defaultTerm: 'energy',
      label: 'SUNScholar',
    });
  });

  app.post('/api/repos/unne', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unne.edu.ar',
      fallbackHandleOrigin: 'https://repositorio.unne.edu.ar',
      defaultTerm: 'ciencia',
      label: 'UNNE Repositório',
    });
  });

  app.post('/api/repos/uu_nl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://studenttheses.uu.nl',
      fallbackHandleOrigin: 'https://studenttheses.uu.nl',
      defaultTerm: 'energy',
      label: 'Utrecht Theses',
    });
  });

  app.post('/api/repos/ua_es', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://rua.ua.es',
      fallbackHandleOrigin: 'https://rua.ua.es',
      defaultTerm: 'energy',
      label: 'RUA Alicante',
    });
  });

  app.post('/api/repos/uib_es', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.uib.es',
      fallbackHandleOrigin: 'https://dspace.uib.es',
      defaultTerm: 'energy',
      label: 'UIB Repositório',
    });
  });

  app.post('/api/repos/uva_es', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://uvadoc.uva.es',
      fallbackHandleOrigin: 'https://uvadoc.uva.es',
      defaultTerm: 'energy',
      label: 'UVaDOC Valladolid',
    });
  });

  app.post('/api/repos/amu_pl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repozytorium.amu.edu.pl',
      fallbackHandleOrigin: 'https://repozytorium.amu.edu.pl',
      defaultTerm: 'energy',
      label: 'AMUR Poznań',
    });
  });

  app.post('/api/repos/uni_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uni.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.uni.edu.pe',
      defaultTerm: 'energia',
      label: 'UNI Repositório',
    });
  });

  app.post('/api/repos/ntu_tw', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://scholars.lib.ntu.edu.tw',
      fallbackHandleOrigin: 'https://scholars.lib.ntu.edu.tw',
      defaultTerm: 'energy',
      label: 'NTU Scholars',
    });
  });

  app.post('/api/repos/mcmaster', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://macsphere.mcmaster.ca',
      fallbackHandleOrigin: 'https://macsphere.mcmaster.ca',
      defaultTerm: 'energy',
      label: 'MacSphere',
    });
  });

  app.post('/api/repos/uw_edu', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://digital.lib.washington.edu',
      fallbackHandleOrigin: 'https://digital.lib.washington.edu',
      defaultTerm: 'energy',
      label: 'UW ResearchWorks',
    });
  });

  app.post('/api/repos/lincoln_nz', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://researcharchive.lincoln.ac.nz',
      fallbackHandleOrigin: 'https://researcharchive.lincoln.ac.nz',
      defaultTerm: 'energy',
      label: 'Lincoln Archive',
    });
  });

  app.post('/api/repos/istanbul_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.istanbul.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.istanbul.edu.tr',
      defaultTerm: 'energy',
      label: 'Istanbul Open Access',
    });
  });

  app.post('/api/repos/marmara_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.marmara.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.marmara.edu.tr',
      defaultTerm: 'energy',
      label: 'Marmara Open Access',
    });
  });

  app.post('/api/repos/ul_ie', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://researchrepository.ul.ie',
      fallbackHandleOrigin: 'https://researchrepository.ul.ie',
      defaultTerm: 'energy',
      label: 'UL Limerick',
    });
  });

  app.post('/api/repos/selcuk_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.selcuk.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.selcuk.edu.tr',
      defaultTerm: 'energy',
      label: 'Selçuk Open Access',
    });
  });

  app.post('/api/repos/nuig_ie', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://researchrepository.universityofgalway.ie',
      fallbackHandleOrigin: 'https://researchrepository.universityofgalway.ie',
      defaultTerm: 'energy',
      label: 'Galway Repository',
    });
  });

  app.post('/api/repos/ucc_gh', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ir.ucc.edu.gh',
      fallbackHandleOrigin: 'https://ir.ucc.edu.gh',
      defaultTerm: 'energy',
      label: 'UCCSpace',
    });
  });

  app.post('/api/repos/tut_za', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://tutvital.tut.ac.za',
      fallbackHandleOrigin: 'https://tutvital.tut.ac.za',
      defaultTerm: 'energy',
      label: 'TUT Vital',
    });
  });

  app.post('/api/repos/cut_za', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ir.cut.ac.za',
      fallbackHandleOrigin: 'https://ir.cut.ac.za',
      defaultTerm: 'energy',
      label: 'CUT Repository',
    });
  });

  app.post('/api/repos/uam_mx', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://zaloamati.azc.uam.mx',
      fallbackHandleOrigin: 'https://zaloamati.azc.uam.mx',
      defaultTerm: 'energia',
      label: 'Zaloamati UAM',
    });
  });

  app.post('/api/repos/uvic_ca', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.library.uvic.ca',
      fallbackHandleOrigin: 'https://dspace.library.uvic.ca',
      defaultTerm: 'energy',
      label: 'UVicSpace',
    });
  });

  app.post('/api/repos/uis_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://noesis.uis.edu.co',
      fallbackHandleOrigin: 'https://noesis.uis.edu.co',
      defaultTerm: 'energia',
      label: 'Noesis UIS',
    });
  });

  app.post('/api/repos/udistrital', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.udistrital.edu.co',
      fallbackHandleOrigin: 'https://repository.udistrital.edu.co',
      defaultTerm: 'energia',
      label: 'RIUD Distrital',
    });
  });

  app.post('/api/repos/utn_ar', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ria.utn.edu.ar',
      fallbackHandleOrigin: 'https://ria.utn.edu.ar',
      defaultTerm: 'energy',
      label: 'RIA UTN',
    });
  });

  app.post('/api/repos/pucp_tesis', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://tesis.pucp.edu.pe',
      fallbackHandleOrigin: 'https://tesis.pucp.edu.pe',
      defaultTerm: 'energia',
      label: 'PUCP Tesis',
    });
  });

  app.post('/api/repos/usm_cl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.usm.cl',
      fallbackHandleOrigin: 'https://repositorio.usm.cl',
      defaultTerm: 'energy',
      label: 'USM Repositório',
    });
  });

  app.post('/api/repos/buap_mx', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorioinstitucional.buap.mx',
      fallbackHandleOrigin: 'https://repositorioinstitucional.buap.mx',
      defaultTerm: 'energy',
      label: 'BUAP Repositório',
    });
  });

  app.post('/api/repos/reunir', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://reunir.unir.net',
      fallbackHandleOrigin: 'https://reunir.unir.net',
      defaultTerm: 'energy',
      label: 'Re-UNIR',
    });
  });

  app.post('/api/repos/tec_cr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositoriotec.tec.ac.cr',
      fallbackHandleOrigin: 'https://repositoriotec.tec.ac.cr',
      defaultTerm: 'energia',
      label: 'TEC Repositório',
    });
  });

  app.post('/api/repos/puce_ec', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.puce.edu.ec',
      fallbackHandleOrigin: 'https://repositorio.puce.edu.ec',
      defaultTerm: 'energia',
      label: 'PUCE Repositório',
    });
  });

  app.post('/api/repos/utp_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.utp.edu.co',
      fallbackHandleOrigin: 'https://repositorio.utp.edu.co',
      defaultTerm: 'energia',
      label: 'UTP Pereira',
    });
  });

  app.post('/api/repos/tspace_ca', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://tspace.library.utoronto.ca',
      fallbackHandleOrigin: 'https://tspace.library.utoronto.ca',
      defaultTerm: 'energy',
      label: 'TSpace Toronto',
    });
  });

  app.post('/api/repos/qspace_ca', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://qspace.library.queensu.ca',
      fallbackHandleOrigin: 'https://qspace.library.queensu.ca',
      defaultTerm: 'energy',
      label: 'QSpace Queen’s',
    });
  });

  app.post('/api/repos/erepo_uef', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://erepo.uef.fi',
      fallbackHandleOrigin: 'https://erepo.uef.fi',
      defaultTerm: 'energy',
      label: 'eRepo UEF',
    });
  });

  app.post('/api/repos/york_ca', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://yorkspace.library.yorku.ca',
      fallbackHandleOrigin: 'https://yorkspace.library.yorku.ca',
      defaultTerm: 'energy',
      label: 'YorkSpace',
    });
  });

  app.post('/api/repos/cput_za', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://etd.cput.ac.za',
      fallbackHandleOrigin: 'https://etd.cput.ac.za',
      defaultTerm: 'energy',
      label: 'CPUT ETD',
    });
  });

  app.post('/api/repos/unza_zm', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.unza.zm',
      fallbackHandleOrigin: 'https://dspace.unza.zm',
      defaultTerm: 'energy',
      label: 'UNZA Repository',
    });
  });

  app.post('/api/repos/udp_cl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.udp.cl',
      fallbackHandleOrigin: 'https://repositorio.udp.cl',
      defaultTerm: 'energy',
      label: 'UDP Repositório',
    });
  });

  app.post('/api/repos/unilibre', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.unilibre.edu.co',
      fallbackHandleOrigin: 'https://repository.unilibre.edu.co',
      defaultTerm: 'energia',
      label: 'Unilibre Repositório',
    });
  });

  app.post('/api/repos/uniminuto', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.uniminuto.edu',
      fallbackHandleOrigin: 'https://repository.uniminuto.edu',
      defaultTerm: 'energia',
      label: 'UNIMINUTO',
    });
  });

  app.post('/api/repos/unalm_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.lamolina.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.lamolina.edu.pe',
      defaultTerm: 'energia',
      label: 'UNALM La Molina',
    });
  });

  app.post('/api/repos/ucsm_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ucsm.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.ucsm.edu.pe',
      defaultTerm: 'energia',
      label: 'UCSM Santa María',
    });
  });

  app.post('/api/repos/uoc', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://openaccess.uoc.edu',
      fallbackHandleOrigin: 'https://openaccess.uoc.edu',
      defaultTerm: 'energy',
      label: 'O2 UOC',
    });
  });

  app.post('/api/repos/uni_stuttgart', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://elib.uni-stuttgart.de',
      fallbackHandleOrigin: 'https://elib.uni-stuttgart.de',
      defaultTerm: 'energy',
      label: 'ELIB Stuttgart',
    });
  });

  app.post('/api/repos/unipi_gr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dione.lib.unipi.gr',
      fallbackHandleOrigin: 'https://dione.lib.unipi.gr',
      defaultTerm: 'energy',
      label: 'Dione Piraeus',
    });
  });

  app.post('/api/repos/uned_cr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uned.ac.cr',
      fallbackHandleOrigin: 'https://repositorio.uned.ac.cr',
      defaultTerm: 'educacion',
      label: 'UNED Costa Rica',
    });
  });

  app.post('/api/repos/goettingen_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://data.goettingen-research-online.de',
      defaultTerm: 'data',
      label: 'GRO.data Göttingen',
    });
  });

  app.post('/api/repos/unab_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.unab.edu.co',
      fallbackHandleOrigin: 'https://repository.unab.edu.co',
      defaultTerm: 'energia',
      label: 'UNAB Bucaramanga',
    });
  });

  app.post('/api/repos/unad_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.unad.edu.co',
      fallbackHandleOrigin: 'https://repository.unad.edu.co',
      defaultTerm: 'energy',
      label: 'UNAD Colômbia',
    });
  });

  app.post('/api/repos/aueb_gr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://www.pyxida.aueb.gr',
      fallbackHandleOrigin: 'https://www.pyxida.aueb.gr',
      defaultTerm: 'energy',
      label: 'PYXIDA AUEB',
    });
  });

  app.post('/api/repos/uncp_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uncp.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.uncp.edu.pe',
      defaultTerm: 'energia',
      label: 'UNCP Huancayo',
    });
  });

  app.post('/api/repos/bonn_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://bonndata.uni-bonn.de',
      defaultTerm: 'data',
      label: 'bonndata Bonn',
    });
  });

  app.post('/api/repos/lasalle_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ciencia.lasalle.edu.co',
      fallbackHandleOrigin: 'https://ciencia.lasalle.edu.co',
      defaultTerm: 'energia',
      label: 'Ciencia Unisalle',
    });
  });

  app.post('/api/repos/unco_ar', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://rdi.uncoma.edu.ar',
      fallbackHandleOrigin: 'https://rdi.uncoma.edu.ar',
      defaultTerm: 'energy',
      label: 'RDI UNComa',
    });
  });

  app.post('/api/repos/icesi', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.icesi.edu.co',
      fallbackHandleOrigin: 'https://repository.icesi.edu.co',
      defaultTerm: 'energia',
      label: 'Icesi Repositório',
    });
  });

  app.post('/api/repos/vut_cz', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.vut.cz',
      fallbackHandleOrigin: 'https://dspace.vut.cz',
      defaultTerm: 'energy',
      label: 'VUT Brno',
    });
  });

  app.post('/api/repos/cefetmg', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.cefetmg.br',
      fallbackHandleOrigin: 'https://repositorio.cefetmg.br',
      defaultTerm: 'energia',
      label: 'CEFET-MG',
    });
  });

  app.post('/api/repos/nottingham', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://eprints.nottingham.ac.uk',
      fallbackHandleOrigin: 'https://eprints.nottingham.ac.uk',
      defaultTerm: 'energy',
      label: 'Nottingham Repository',
    });
  });

  app.post('/api/repos/uandes_cl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uandes.cl',
      fallbackHandleOrigin: 'https://repositorio.uandes.cl',
      defaultTerm: 'energia',
      label: 'UAndes Repositório',
    });
  });

  app.post('/api/repos/pucrs', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://tede2.pucrs.br',
      fallbackHandleOrigin: 'https://tede2.pucrs.br',
      defaultTerm: 'energia',
      label: 'TEDE PUCRS',
    });
  });

  app.post('/api/repos/ucr_cr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ucr.ac.cr',
      fallbackHandleOrigin: 'https://repositorio.ucr.ac.cr',
      defaultTerm: 'energia',
      label: 'Kérwá UCR',
    });
  });

  app.post('/api/repos/rodbuk', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://rodbuk.pl',
      defaultTerm: 'data',
      label: 'RODBUK Cracóvia',
    });
  });

  app.post('/api/repos/uba_ar', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.filo.uba.ar',
      fallbackHandleOrigin: 'https://repositorio.filo.uba.ar',
      defaultTerm: 'energia',
      label: 'UBA FFyL',
    });
  });

  app.post('/api/repos/eciencia_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://edatos.consorciomadrono.es',
      defaultTerm: 'data',
      label: 'e-CienciaDatos',
    });
  });

  app.post('/api/repos/esan', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.esan.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.esan.edu.pe',
      defaultTerm: 'energia',
      label: 'ESAN Repositório',
    });
  });

  app.post('/api/repos/sciencespo', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://data.sciencespo.fr',
      defaultTerm: 'data',
      label: 'Sciences Po Data',
    });
  });

  app.post('/api/repos/cuhk_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://researchdata.cuhk.edu.hk',
      defaultTerm: 'data',
      label: 'CUHK Research Data',
    });
  });

  app.post('/api/repos/cip_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://data.cipotato.org',
      defaultTerm: 'data',
      label: 'CIP Dataverse',
    });
  });

  app.post('/api/repos/ifal_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifal.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifal.edu.br',
      defaultTerm: 'energia',
      label: 'IFAL Repositório',
    });
  });

  app.post('/api/repos/ufcspa_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufcspa.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ufcspa.edu.br',
      defaultTerm: 'energia',
      label: 'UFCSPA Repositório',
    });
  });

  app.post('/api/repos/cifor_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://data.cifor.org',
      defaultTerm: 'forest',
      label: 'CIFOR Data',
    });
  });

  app.post('/api/repos/umk_pl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repozytorium.umk.pl',
      fallbackHandleOrigin: 'https://repozytorium.umk.pl',
      defaultTerm: 'energy',
      label: 'UMK Repozytorium',
    });
  });

  app.post('/api/repos/brin_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://data.brin.go.id',
      defaultTerm: 'energy',
      label: 'BRIN Dataverse',
    });
  });

  app.post('/api/repos/enap_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.enap.gov.br',
      fallbackHandleOrigin: 'https://repositorio.enap.gov.br',
      defaultTerm: 'energia',
      label: 'ENAP Repositório',
    });
  });

  app.post('/api/repos/nycu_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.lib.nycu.edu.tw',
      defaultTerm: 'energy',
      label: 'NYCU Dataverse',
    });
  });

  app.post('/api/repos/lida_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://lida.dataverse.lt',
      defaultTerm: 'energy',
      label: 'LiDA Dataverse',
    });
  });

  app.post('/api/repos/ulpgc_es', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://accedacris.ulpgc.es',
      fallbackHandleOrigin: 'https://accedacris.ulpgc.es',
      defaultTerm: 'energia',
      label: 'AccedaCRIS ULPGC',
    });
  });

  app.post('/api/repos/uw_warsaw', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repozytorium.uw.edu.pl',
      fallbackHandleOrigin: 'https://repozytorium.uw.edu.pl',
      defaultTerm: 'energy',
      label: 'UW Repozytorium',
    });
  });

  app.post('/api/repos/odissei_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://portal.odissei.nl',
      defaultTerm: 'energy',
      label: 'ODISSEI Portal',
    });
  });

  app.post('/api/repos/vsb_cz', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.vsb.cz',
      fallbackHandleOrigin: 'https://dspace.vsb.cz',
      defaultTerm: 'energy',
      label: 'VSB-TUO Ostrava',
    });
  });

  app.post('/api/repos/up_cz', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dk.upce.cz',
      fallbackHandleOrigin: 'https://dk.upce.cz',
      defaultTerm: 'energy',
      label: 'UPCE Pardubice',
    });
  });

  app.post('/api/repos/tul_cz', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.tul.cz',
      fallbackHandleOrigin: 'https://dspace.tul.cz',
      defaultTerm: 'energy',
      label: 'TUL Liberec',
    });
  });

  app.post('/api/repos/iyte_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://openaccess.iyte.edu.tr',
      fallbackHandleOrigin: 'https://openaccess.iyte.edu.tr',
      defaultTerm: 'energy',
      label: 'IYTE Izmir',
    });
  });

  app.post('/api/repos/uludag_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.uludag.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.uludag.edu.tr',
      defaultTerm: 'energy',
      label: 'Bursa Uludağ',
    });
  });

  app.post('/api/repos/mackenzie_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://adelpha-api.mackenzie.br',
      fallbackHandleOrigin: 'https://dspace.mackenzie.br',
      defaultTerm: 'energia',
      label: 'Mackenzie Adelpha',
    });
  });

  app.post('/api/repos/bau_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.bahcesehir.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.bahcesehir.edu.tr',
      defaultTerm: 'energy',
      label: 'Bahçeşehir Univ.',
    });
  });

  app.post('/api/repos/balikesir_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.balikesir.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.balikesir.edu.tr',
      defaultTerm: 'energy',
      label: 'Balıkesir Univ.',
    });
  });

  app.post('/api/repos/ur_pl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repozytorium.ur.edu.pl',
      fallbackHandleOrigin: 'https://repozytorium.ur.edu.pl',
      defaultTerm: 'energy',
      label: 'UR Rzeszów',
    });
  });

  app.post('/api/repos/kul_pl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repozytorium.kul.pl',
      fallbackHandleOrigin: 'https://repozytorium.kul.pl',
      defaultTerm: 'energy',
      label: 'KUL Lublin',
    });
  });

  app.post('/api/repos/p_lodz', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repozytorium.p.lodz.pl',
      fallbackHandleOrigin: 'https://repozytorium.p.lodz.pl',
      defaultTerm: 'energy',
      label: 'Łódź Univ. of Tech.',
    });
  });

  app.post('/api/repos/nie_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://researchdata.nie.edu.sg',
      defaultTerm: 'data',
      label: 'NIE Data Repository',
    });
  });

  app.post('/api/repos/unesc_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unesc.net',
      fallbackHandleOrigin: 'https://repositorio.unesc.net',
      defaultTerm: 'energia',
      label: 'UNESC Repositório',
    });
  });

  app.post('/api/repos/ipp_pt', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://recipp.ipp.pt',
      fallbackHandleOrigin: 'https://recipp.ipp.pt',
      defaultTerm: 'energia',
      label: 'RECIPP Porto',
    });
  });

  app.post('/api/repos/beykoz_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.beykoz.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.beykoz.edu.tr',
      defaultTerm: 'energy',
      label: 'Beykoz Univ.',
    });
  });

  app.post('/api/repos/kuleuven_be', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://lirias.kuleuven.be',
      fallbackHandleOrigin: 'https://lirias.kuleuven.be',
      defaultTerm: 'energy',
      label: 'Lirias KU Leuven',
    });
  });

  app.post('/api/repos/uu_repo_nl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.library.uu.nl',
      fallbackHandleOrigin: 'https://dspace.library.uu.nl',
      defaultTerm: 'energy',
      label: 'Utrecht Univ. Repo',
    });
  });

  app.post('/api/repos/gtu_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.gtu.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.gtu.edu.tr',
      defaultTerm: 'energy',
      label: 'GTU Gebze Tech',
    });
  });

  app.post('/api/repos/dicle_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.dicle.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.dicle.edu.tr',
      defaultTerm: 'energy',
      label: 'Dicle Univ.',
    });
  });

  app.post('/api/repos/omu_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.omu.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.omu.edu.tr',
      defaultTerm: 'energy',
      label: 'OMU Samsun',
    });
  });

  app.post('/api/repos/comu_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.comu.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.comu.edu.tr',
      defaultTerm: 'energy',
      label: 'COMU Çanakkale',
    });
  });

  app.post('/api/repos/pau_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://gcris.pau.edu.tr',
      fallbackHandleOrigin: 'https://gcris.pau.edu.tr',
      defaultTerm: 'energy',
      label: 'PAU Pamukkale',
    });
  });

  app.post('/api/repos/izu_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://openaccess.izu.edu.tr',
      fallbackHandleOrigin: 'https://openaccess.izu.edu.tr',
      defaultTerm: 'energy',
      label: 'IZU Istanbul',
    });
  });

  app.post('/api/repos/ihu_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://openaccess.ihu.edu.tr',
      fallbackHandleOrigin: 'https://openaccess.ihu.edu.tr',
      defaultTerm: 'energy',
      label: 'IHU Ibn Haldun',
    });
  });

  app.post('/api/repos/ipsantarem_pt', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ipsantarem.pt',
      fallbackHandleOrigin: 'https://repositorio.ipsantarem.pt',
      defaultTerm: 'energia',
      label: 'IPSantarém Repositório',
    });
  });

  app.post('/api/repos/cut_cy', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ktisis.cut.ac.cy',
      fallbackHandleOrigin: 'https://ktisis.cut.ac.cy',
      defaultTerm: 'energy',
      label: 'Ktisis CUT',
    });
  });

  app.post('/api/repos/unlu_ar', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ri.unlu.edu.ar',
      fallbackHandleOrigin: 'https://ri.unlu.edu.ar',
      defaultTerm: 'energia',
      label: 'RI UNLu Luján',
    });
  });

  app.post('/api/repos/btu_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.btu.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.btu.edu.tr',
      defaultTerm: 'energy',
      label: 'Bursa Tech Univ.',
    });
  });

  app.post('/api/repos/bartin_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.bartin.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.bartin.edu.tr',
      defaultTerm: 'energy',
      label: 'Bartın Univ.',
    });
  });

  app.post('/api/repos/uskudar_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://openaccess.uskudar.edu.tr',
      fallbackHandleOrigin: 'https://openaccess.uskudar.edu.tr',
      defaultTerm: 'energy',
      label: 'Üsküdar Univ.',
    });
  });

  app.post('/api/repos/usak_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.usak.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.usak.edu.tr',
      defaultTerm: 'energy',
      label: 'Uşak Univ.',
    });
  });

  app.post('/api/repos/sinop_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.sinop.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.sinop.edu.tr',
      defaultTerm: 'energy',
      label: 'Sinop Univ.',
    });
  });

  app.post('/api/repos/erzurum_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.erzurum.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.erzurum.edu.tr',
      defaultTerm: 'energy',
      label: 'Erzurum Tech Univ.',
    });
  });

  app.post('/api/repos/ohu_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.ohu.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.ohu.edu.tr',
      defaultTerm: 'energy',
      label: 'Ömer Halisdemir Univ.',
    });
  });

  app.post('/api/repos/adnan_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://adudspace.adu.edu.tr',
      fallbackHandleOrigin: 'https://adudspace.adu.edu.tr',
      defaultTerm: 'energy',
      label: 'Aydın Adnan Menderes',
    });
  });

  app.post('/api/repos/cankiri_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.karatekin.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.karatekin.edu.tr',
      defaultTerm: 'energy',
      label: 'Çankırı Karatekin',
    });
  });

  app.post('/api/repos/utk_us', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://trace.tennessee.edu',
      fallbackHandleOrigin: 'https://trace.tennessee.edu',
      defaultTerm: 'energy',
      label: 'TRACE Tennessee',
    });
  });

  app.post('/api/repos/unimelb_au', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://minerva-access.unimelb.edu.au',
      fallbackHandleOrigin: 'https://minerva-access.unimelb.edu.au',
      defaultTerm: 'energy',
      label: 'Minerva Access Melbourne',
    });
  });

  app.post('/api/repos/ucs_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ucs.br',
      fallbackHandleOrigin: 'https://repositorio.ucs.br',
      defaultTerm: 'energia',
      label: 'UCS Repositório',
    });
  });

  app.post('/api/repos/ibict_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ridi.ibict.br',
      fallbackHandleOrigin: 'https://ridi.ibict.br',
      defaultTerm: 'energia',
      label: 'RIDI IBICT',
    });
  });

  app.post('/api/repos/ifrj_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifrj.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifrj.edu.br',
      defaultTerm: 'energia',
      label: 'IFRJ Repositório',
    });
  });

  app.post('/api/repos/uniube_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uniube.br',
      fallbackHandleOrigin: 'https://repositorio.uniube.br',
      defaultTerm: 'energia',
      label: 'Uniube Repositório',
    });
  });

  app.post('/api/repos/adattar_hu', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://adattar.unideb.hu',
      defaultTerm: 'data',
      label: 'Adattár Debrecen',
    });
  });

  app.post('/api/repos/emu_ee', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.emu.ee',
      fallbackHandleOrigin: 'https://dspace.emu.ee',
      defaultTerm: 'energy',
      label: 'EMU DSpace',
    });
  });

  app.post('/api/repos/najah_ps', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.najah.edu',
      fallbackHandleOrigin: 'https://repository.najah.edu',
      defaultTerm: 'energy',
      label: 'An-Najah Repo',
    });
  });

  app.post('/api/repos/bracu_bd', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.bracu.ac.bd',
      fallbackHandleOrigin: 'https://dspace.bracu.ac.bd',
      defaultTerm: 'energy',
      label: 'BRAC Univ. Repo',
    });
  });

  app.post('/api/repos/nsu_bd', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.northsouth.edu',
      fallbackHandleOrigin: 'https://repository.northsouth.edu',
      defaultTerm: 'energy',
      label: 'North South Univ.',
    });
  });

  app.post('/api/repos/univen_za', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://univendspace.univen.ac.za',
      fallbackHandleOrigin: 'https://univendspace.univen.ac.za',
      defaultTerm: 'energy',
      label: 'UniVen DSpace',
    });
  });

  app.post('/api/repos/jpl_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.jpl.nasa.gov',
      defaultTerm: 'data',
      label: 'NASA JPL Open Repository',
    });
  });

  app.post('/api/repos/whoi_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.whoi.edu',
      defaultTerm: 'data',
      label: 'MBLWHOI Library Dataverse',
    });
  });

  app.post('/api/repos/csda_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://archivdv.soc.cas.cz',
      defaultTerm: 'data',
      label: 'CSDA Dataverse',
    });
  });

  app.post('/api/repos/adp_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.adp.fdv.uni-lj.si',
      defaultTerm: 'data',
      label: 'ADP Dataverse',
    });
  });

  app.post('/api/repos/lv_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dv.dataverse.lv',
      defaultTerm: 'data',
      label: 'DataverseLV',
    });
  });

  app.post('/api/repos/cidacs_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.cidacs.org',
      defaultTerm: 'data',
      label: 'CIDACS Dataverse',
    });
  });

  app.post('/api/repos/ofd_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.openforestdata.pl',
      defaultTerm: 'data',
      label: 'Open Forest Data',
    });
  });

  app.post('/api/repos/issda_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://issda.ucd.ie',
      defaultTerm: 'data',
      label: 'ISSDA Dataverse',
    });
  });

  app.post('/api/repos/datadoi_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://datadoi.ee',
      defaultTerm: 'data',
      label: 'DATADOI',
    });
  });

  app.post('/api/repos/ua_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://opendata.nas.gov.ua',
      defaultTerm: 'data',
      label: 'DataverseUA',
    });
  });

  app.post('/api/repos/hkust_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataspace.ust.hk',
      defaultTerm: 'data',
      label: 'DataSpace@HKUST',
    });
  });

  app.post('/api/repos/iit_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.iit.it',
      defaultTerm: 'data',
      label: 'IIT Dataverse',
    });
  });

  app.post('/api/repos/vtti_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.vtti.vt.edu',
      defaultTerm: 'data',
      label: 'VTTI Dataverse',
    });
  });

  app.post('/api/repos/rsu_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.rsu.lv',
      defaultTerm: 'data',
      label: 'RSU Dataverse',
    });
  });

  app.post('/api/repos/uwyo_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.arcc.uwyo.edu',
      defaultTerm: 'data',
      label: 'Wyoming Data Repository',
    });
  });

  app.post('/api/repos/ipgp_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.ipgp.fr',
      defaultTerm: 'data',
      label: 'IPGP Research Collection',
    });
  });

  app.post('/api/repos/bsc_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.bsc.es',
      defaultTerm: 'data',
      label: 'BSC Dataverse',
    });
  });

  app.post('/api/repos/rda_unr_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.unr.edu.ar',
      defaultTerm: 'data',
      label: 'RDA-UNR Dataverse',
    });
  });

  app.post('/api/repos/dare_uol_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dare.uol.de',
      defaultTerm: 'data',
      label: 'DARE Oldenburg',
    });
  });

  app.post('/api/repos/soildata_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://repositorio.soildata.mapbiomas.org',
      defaultTerm: 'data',
      label: 'SoilData MapBiomas',
    });
  });

  app.post('/api/repos/datice_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.rhi.hi.is',
      defaultTerm: 'data',
      label: 'DATICE',
    });
  });

  app.post('/api/repos/datapb_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.ideal.ufpb.br',
      defaultTerm: 'data',
      label: 'DataPB UFPB',
    });
  });

  app.post('/api/repos/polen_fccn_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://datahub.polen.fccn.pt',
      defaultTerm: 'data',
      label: 'POLEN DataHub FCCN',
    });
  });

  app.post('/api/repos/resiliencia_cl_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://datospararesiliencia.cl',
      defaultTerm: 'data',
      label: 'Datos para Resiliencia',
    });
  });

  app.post('/api/repos/lore_list_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://lore.list.lu',
      defaultTerm: 'data',
      label: 'LORE LIST',
    });
  });

  app.post('/api/repos/uw_dane_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://danebadawcze.uw.edu.pl',
      defaultTerm: 'data',
      label: 'Dane Badawcze UW',
    });
  });

  app.post('/api/repos/datasets_up_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://datasets.up.edu.pe',
      defaultTerm: 'data',
      label: 'DatasetsUP',
    });
  });

  app.post('/api/repos/polyu_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://researchdata.lib.polyu.edu.hk',
      defaultTerm: 'data',
      label: 'PolyU Data',
    });
  });

  app.post('/api/repos/dados_ipb_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dados.ipb.pt',
      defaultTerm: 'data',
      label: 'DADOS IPB',
    });
  });

  app.post('/api/repos/fgv_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.fgv.br',
      defaultTerm: 'data',
      label: 'FGV Dataverse',
    });
  });

  app.post('/api/repos/deic_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.deic.dk',
      defaultTerm: 'data',
      label: 'DeiC Dataverse',
    });
  });

  app.post('/api/repos/ifdc_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.ifdc.org',
      defaultTerm: 'data',
      label: 'IFDC Dataverse',
    });
  });

  app.post('/api/repos/mincultura_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://investigacionartes.mincultura.gov.co',
      defaultTerm: 'data',
      label: 'MinCultura Artes',
    });
  });

  app.post('/api/repos/usach_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://datos.usach.cl',
      defaultTerm: 'data',
      label: 'USACH Datos',
    });
  });

  app.post('/api/repos/uff_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://app.uff.br/riuff',
      fallbackHandleOrigin: 'https://app.uff.br/riuff/handle',
      defaultTerm: 'ciencia',
      label: 'RI UFF',
    });
  });

  app.post('/api/repos/uneb_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://saberaberto.uneb.br',
      fallbackHandleOrigin: 'https://saberaberto.uneb.br/handle',
      defaultTerm: 'ciencia',
      label: 'Saber Aberto UNEB',
    });
  });

  app.post('/api/repos/stj_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://bdjur.stj.jus.br',
      fallbackHandleOrigin: 'https://bdjur.stj.jus.br/handle',
      defaultTerm: 'direito',
      label: 'BDJur STJ',
    });
  });

  app.post('/api/repos/uniceub_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uniceub.br',
      fallbackHandleOrigin: 'https://repositorio.uniceub.br/handle',
      defaultTerm: 'ciencia',
      label: 'RI UniCEUB',
    });
  });

  app.post('/api/repos/unifran_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unifran.edu.br',
      fallbackHandleOrigin: 'https://repositorio.unifran.edu.br/handle',
      defaultTerm: 'ciencia',
      label: 'RI UNIFRAN',
    });
  });

  app.post('/api/repos/unit_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://openrit.grupotiradentes.com',
      fallbackHandleOrigin: 'https://openrit.grupotiradentes.com/handle',
      defaultTerm: 'ciencia',
      label: 'OpenRIT UNIT',
    });
  });

  app.post('/api/repos/idp_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.idp.edu.br',
      fallbackHandleOrigin: 'https://repositorio.idp.edu.br/handle',
      defaultTerm: 'direito',
      label: 'RI IDP',
    });
  });

  app.post('/api/repos/mpeg_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.museu-goeldi.br',
      fallbackHandleOrigin: 'https://repositorio.museu-goeldi.br/handle',
      defaultTerm: 'amazonia',
      label: 'RI Museu Goeldi',
    });
  });

  app.post('/api/repos/unicap_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://tede2.unicap.br',
      fallbackHandleOrigin: 'https://tede2.unicap.br/handle',
      defaultTerm: 'ciencia',
      label: 'TEDE UNICAP',
    });
  });

  app.post('/api/repos/stf_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://bibliotecadigital.stf.jus.br',
      fallbackHandleOrigin: 'https://bibliotecadigital.stf.jus.br/handle',
      defaultTerm: 'direito',
      label: 'Biblioteca Digital STF',
    });
  });

  app.post('/api/repos/uvv_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uvv.br',
      fallbackHandleOrigin: 'https://repositorio.uvv.br/handle',
      defaultTerm: 'ciencia',
      label: 'RI UVV',
    });
  });

  app.post('/api/repos/uern_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uern.br',
      fallbackHandleOrigin: 'https://repositorio.uern.br/handle',
      defaultTerm: 'ciencia',
      label: 'RI UERN',
    });
  });

  app.post('/api/repos/embrapa_redape_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://www.redape.dados.embrapa.br',
      defaultTerm: 'data',
      label: 'Redape Embrapa',
    });
  });

  app.post('/api/repos/ifpr_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifpr.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifpr.edu.br/handle',
      defaultTerm: 'ciencia',
      label: 'RI IFPR',
    });
  });

  app.post('/api/repos/mpf_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://bibliotecadigital.mpf.mp.br',
      fallbackHandleOrigin: 'https://bibliotecadigital.mpf.mp.br/handle',
      defaultTerm: 'direito',
      label: 'BD MPF',
    });
  });

  app.post('/api/repos/sgb_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://rigeo.sgb.gov.br',
      fallbackHandleOrigin: 'https://rigeo.sgb.gov.br/handle',
      defaultTerm: 'geologia',
      label: 'RIGeo SGB/CPRM',
    });
  });

  app.post('/api/repos/uepb_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uepb.edu.br',
      fallbackHandleOrigin: 'https://repositorio.uepb.edu.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UEPB',
    });
  });

  app.post('/api/repos/unifoa_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unifoa.edu.br',
      fallbackHandleOrigin: 'https://repositorio.unifoa.edu.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UniFOA',
    });
  });

  app.post('/api/repos/uergs_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uergs.edu.br',
      fallbackHandleOrigin: 'https://repositorio.uergs.edu.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UERGS',
    });
  });

  app.post('/api/repos/cetem_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://mineralis.cetem.gov.br',
      fallbackHandleOrigin: 'https://mineralis.cetem.gov.br/handle',
      defaultTerm: 'brasil',
      label: 'Mineralis CETEM',
    });
  });

  app.post('/api/repos/ibict_repo_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ibict.br',
      fallbackHandleOrigin: 'https://repositorio.ibict.br/handle',
      defaultTerm: 'brasil',
      label: 'RI IBICT',
    });
  });

  app.post('/api/repos/tjmg_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://bd.tjmg.jus.br',
      fallbackHandleOrigin: 'https://bd.tjmg.jus.br/handle',
      defaultTerm: 'direito',
      label: 'BD TJMG',
    });
  });

  app.post('/api/repos/cefetrj_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.cefet-rj.br',
      fallbackHandleOrigin: 'https://repositorio.cefet-rj.br/handle',
      defaultTerm: 'brasil',
      label: 'RI CEFET-RJ',
    });
  });

  app.post('/api/repos/unespar_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unespar.edu.br',
      fallbackHandleOrigin: 'https://repositorio.unespar.edu.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UNESPAR',
    });
  });

  app.post('/api/repos/uenp_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uenp.edu.br',
      fallbackHandleOrigin: 'https://repositorio.uenp.edu.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UENP',
    });
  });

  app.post('/api/repos/unimontes_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unimontes.br',
      fallbackHandleOrigin: 'https://repositorio.unimontes.br/handle',
      defaultTerm: 'brasil',
      label: 'RI Unimontes',
    });
  });

  app.post('/api/repos/ucsal_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ri.ucsal.br',
      fallbackHandleOrigin: 'https://ri.ucsal.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UCSAL',
    });
  });

  app.post('/api/repos/ufopa_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufopa.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ufopa.edu.br/handle',
      defaultTerm: 'amazonia',
      label: 'RI UFOPA',
    });
  });

  app.post('/api/repos/unialfa_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unialfa.com.br',
      fallbackHandleOrigin: 'https://repositorio.unialfa.com.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UNIALFA',
    });
  });

  app.post('/api/repos/cesupa_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.cesupa.br',
      fallbackHandleOrigin: 'https://repositorio.cesupa.br/handle',
      defaultTerm: 'brasil',
      label: 'RI CESUPA',
    });
  });

  app.post('/api/repos/cetesb_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.cetesb.sp.gov.br',
      fallbackHandleOrigin: 'https://repositorio.cetesb.sp.gov.br/handle',
      defaultTerm: 'ambiental',
      label: 'RI CETESB',
    });
  });

  app.post('/api/repos/unifev_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unifev.edu.br',
      fallbackHandleOrigin: 'https://repositorio.unifev.edu.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UNIFEV',
    });
  });

  app.post('/api/repos/metodista_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.metodista.br',
      fallbackHandleOrigin: 'https://repositorio.metodista.br/handle',
      defaultTerm: 'brasil',
      label: 'RI Metodista',
    });
  });

  app.post('/api/repos/univasf_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.univasf.edu.br',
      fallbackHandleOrigin: 'https://repositorio.univasf.edu.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UNIVASF',
    });
  });

  app.post('/api/repos/unimar_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unimar.br',
      fallbackHandleOrigin: 'https://repositorio.unimar.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UNIMAR',
    });
  });

  app.post('/api/repos/iz_sp_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.iz.sp.gov.br',
      fallbackHandleOrigin: 'https://repositorio.iz.sp.gov.br/handle',
      defaultTerm: 'brasil',
      label: 'RI IZ-SP',
    });
  });

  app.post('/api/repos/iac_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.iac.sp.gov.br',
      fallbackHandleOrigin: 'https://repositorio.iac.sp.gov.br/handle',
      defaultTerm: 'brasil',
      label: 'RI IAC',
    });
  });

  app.post('/api/repos/uemg_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uemg.br',
      fallbackHandleOrigin: 'https://repositorio.uemg.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UEMG',
    });
  });

  app.post('/api/repos/trt12_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.trt12.jus.br',
      fallbackHandleOrigin: 'https://dspace.trt12.jus.br/handle',
      defaultTerm: 'trabalho',
      label: 'BD TRT-12',
    });
  });

  app.post('/api/repos/ifes_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifes.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifes.edu.br/handle',
      defaultTerm: 'brasil',
      label: 'RI IFES',
    });
  });

  app.post('/api/repos/uscs_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uscs.edu.br',
      fallbackHandleOrigin: 'https://repositorio.uscs.edu.br/handle',
      defaultTerm: 'brasil',
      label: 'RI USCS',
    });
  });

  app.post('/api/repos/puccamp_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.sis.puc-campinas.edu.br',
      fallbackHandleOrigin: 'https://repositorio.sis.puc-campinas.edu.br/handle',
      defaultTerm: 'brasil',
      label: 'RI PUC-Campinas',
    });
  });

  app.post('/api/repos/domhelder_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.domhelder.edu.br',
      fallbackHandleOrigin: 'https://repositorio.domhelder.edu.br/handle',
      defaultTerm: 'direito',
      label: 'RI Dom Helder',
    });
  });

  app.post('/api/repos/tjpa_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://bibliotecadigital.tjpa.jus.br',
      fallbackHandleOrigin: 'https://bibliotecadigital.tjpa.jus.br/handle',
      defaultTerm: 'direito',
      label: 'BD TJPA',
    });
  });

  app.post('/api/repos/depositadados_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://depositadados.ibict.br',
      defaultTerm: '*',
      label: 'Deposita Dados IBICT',
    });
  });

  app.post('/api/repos/unemat_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unemat.br',
      fallbackHandleOrigin: 'https://repositorio.unemat.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UNEMAT',
    });
  });

  app.post('/api/repos/ufg_rdp_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dadosdepesquisa.ufg.br',
      defaultTerm: '*',
      label: 'RDP UFG',
    });
  });

  app.post('/api/repos/lattesdata_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://lattesdata.cnpq.br',
      defaultTerm: '*',
      label: 'LattesData CNPq',
    });
  });

  app.post('/api/repos/ifto_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ifto.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ifto.edu.br/handle',
      defaultTerm: 'educacao',
      label: 'RI IFTO',
    });
  });

  app.post('/api/repos/iris_paho', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://iris.paho.org',
      fallbackHandleOrigin: 'https://iris.paho.org/handle',
      defaultTerm: 'brasil',
      label: 'IRIS OPAS/OMS',
    });
  });

  app.post('/api/repos/udesc_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio-api.udesc.br',
      fallbackHandleOrigin: 'https://repositorio.udesc.br/handle',
      defaultTerm: 'brasil',
      label: 'RI UDESC',
    });
  });

  app.post('/api/repos/inep_riep_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://riep.inep.gov.br',
      fallbackHandleOrigin: 'https://riep.inep.gov.br/handle',
      defaultTerm: 'educacao',
      label: 'RIEP INEP',
    });
  });

  app.post('/api/repos/usb_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://bibliotecadigital.usb.edu.co',
      fallbackHandleOrigin: 'https://bibliotecadigital.usb.edu.co/handle',
      defaultTerm: 'brasil',
      label: 'BD USB Colômbia',
    });
  });

  app.post('/api/repos/uniatlantico_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uniatlantico.edu.co',
      fallbackHandleOrigin: 'https://repositorio.uniatlantico.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI Uniatlántico',
    });
  });

  app.post('/api/repos/ubi_pt', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ubibliorum.ubi.pt',
      fallbackHandleOrigin: 'https://ubibliorum.ubi.pt/handle',
      defaultTerm: 'brasil',
      label: 'uBibliorum UBI',
    });
  });

  app.post('/api/repos/ipleiria_pt', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://iconline.ipleiria.pt',
      fallbackHandleOrigin: 'https://iconline.ipleiria.pt/handle',
      defaultTerm: 'brasil',
      label: 'IC-Online IPLeiria',
    });
  });

  app.post('/api/repos/up_mz', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.up.ac.mz',
      fallbackHandleOrigin: 'https://repositorio.up.ac.mz/handle',
      defaultTerm: 'educacao',
      label: 'RI UP Maputo',
    });
  });

  app.post('/api/repos/unbosque_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unbosque.edu.co',
      fallbackHandleOrigin: 'https://repositorio.unbosque.edu.co/handle',
      defaultTerm: 'salud',
      label: 'RI Univ. El Bosque',
    });
  });

  app.post('/api/repos/unicordoba_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unicordoba.edu.co',
      fallbackHandleOrigin: 'https://repositorio.unicordoba.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI Univ. de Córdoba',
    });
  });

  app.post('/api/repos/ut_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.ut.edu.co',
      fallbackHandleOrigin: 'https://repository.ut.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI Univ. del Tolima',
    });
  });

  app.post('/api/repos/ucn_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ucn.edu.co',
      fallbackHandleOrigin: 'https://repositorio.ucn.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI UCN Colômbia',
    });
  });

  app.post('/api/repos/ucaldas_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ucaldas.edu.co',
      fallbackHandleOrigin: 'https://repositorio.ucaldas.edu.co/handle',
      defaultTerm: 'brasil',
      label: 'RI Univ. de Caldas',
    });
  });

  app.post('/api/repos/cgu_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://basedeconhecimento.cgu.gov.br',
      fallbackHandleOrigin: 'https://basedeconhecimento.cgu.gov.br/handle',
      defaultTerm: 'brasil',
      label: 'Base de Conhecimento CGU',
    });
  });

  app.post('/api/repos/esp_mg_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.institucional.esp.mg.gov.br',
      fallbackHandleOrigin: 'https://repositorio.institucional.esp.mg.gov.br/handle',
      defaultTerm: 'saude',
      label: 'RI ESP-MG',
    });
  });

  app.post('/api/repos/unfv_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unfv.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unfv.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UNFV',
    });
  });

  app.post('/api/repos/upeu_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.upeu.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.upeu.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UPeU',
    });
  });

  app.post('/api/repos/unap_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unap.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unap.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UNAP Puno',
    });
  });

  app.post('/api/repos/unjbg_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unjbg.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unjbg.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UNJBG Tacna',
    });
  });

  app.post('/api/repos/unc_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unc.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unc.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UNC Cajamarca',
    });
  });

  app.post('/api/repos/uss_cl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uss.cl',
      fallbackHandleOrigin: 'https://repositorio.uss.cl/handle',
      defaultTerm: 'educacion',
      label: 'RI USS',
    });
  });

  app.post('/api/repos/unsch_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unsch.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unsch.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UNSCH Ayacucho',
    });
  });

  app.post('/api/repos/rpsico_ar', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://rpsico.mdp.edu.ar',
      fallbackHandleOrigin: 'https://rpsico.mdp.edu.ar/handle',
      defaultTerm: 'psicologia',
      label: 'RPSico UNMdP',
    });
  });

  app.post('/api/repos/unamad_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unamad.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unamad.edu.pe/handle',
      defaultTerm: 'amazonia',
      label: 'RI UNAMAD',
    });
  });

  app.post('/api/repos/unj_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unj.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unj.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UNJ Jaén',
    });
  });

  app.post('/api/repos/trt3_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://as1.trt3.jus.br/bd-trt3',
      fallbackHandleOrigin: 'https://as1.trt3.jus.br/bd-trt3/handle',
      defaultTerm: 'trabalho',
      label: 'BD TRT-3',
    });
  });

  app.post('/api/repos/camara_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://bd-rest.camara.leg.br',
      fallbackHandleOrigin: 'https://bd.camara.leg.br/bd/handle',
      defaultTerm: 'brasil',
      label: 'BD Câmara dos Deputados',
    });
  });

  app.post('/api/repos/umng_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.unimilitar.edu.co',
      fallbackHandleOrigin: 'https://repository.unimilitar.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI UMNG',
    });
  });

  app.post('/api/repos/iteso_mx', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://rei.iteso.mx',
      fallbackHandleOrigin: 'https://rei.iteso.mx/handle',
      defaultTerm: 'educacion',
      label: 'REI ITESO',
    });
  });

  app.post('/api/repos/utem_cl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.utem.cl',
      fallbackHandleOrigin: 'https://repositorio.utem.cl/handle',
      defaultTerm: 'educacion',
      label: 'RI UTEM',
    });
  });

  app.post('/api/repos/unica_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unica.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unica.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UNICA Ica',
    });
  });

  app.post('/api/repos/elpoli_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.elpoli.edu.co',
      fallbackHandleOrigin: 'https://repositorio.elpoli.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI El Poli',
    });
  });

  app.post('/api/repos/udca_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.udca.edu.co',
      fallbackHandleOrigin: 'https://repository.udca.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI U.D.C.A',
    });
  });

  app.post('/api/repos/usco_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositoriousco.co',
      fallbackHandleOrigin: 'https://repositoriousco.co/handle',
      defaultTerm: 'educacion',
      label: 'RI USCO',
    });
  });

  app.post('/api/repos/unamba_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unamba.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unamba.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UNAMBA Apurímac',
    });
  });

  app.post('/api/repos/udh_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.udh.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.udh.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UDH Huánuco',
    });
  });

  app.post('/api/repos/unju_ar', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ri.unju.edu.ar',
      fallbackHandleOrigin: 'https://ri.unju.edu.ar/handle',
      defaultTerm: 'educacion',
      label: 'RI UNJu Jujuy',
    });
  });

  app.post('/api/repos/ufam_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://riu.ufam.edu.br',
      fallbackHandleOrigin: 'https://riu.ufam.edu.br/handle',
      defaultTerm: 'educacao',
      label: 'RIU UFAM',
    });
  });

  app.post('/api/repos/uea_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ri.uea.edu.br',
      fallbackHandleOrigin: 'https://ri.uea.edu.br/handle',
      defaultTerm: 'educacao',
      label: 'RI UEA',
    });
  });

  app.post('/api/repos/uemasul_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uemasul.edu.br',
      fallbackHandleOrigin: 'https://repositorio.uemasul.edu.br/handle',
      defaultTerm: 'educacao',
      label: 'RI UEMASUL',
    });
  });

  app.post('/api/repos/ucp_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ucp.edu.co',
      fallbackHandleOrigin: 'https://repositorio.ucp.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI UCP Pereira',
    });
  });

  app.post('/api/repos/ces_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.ces.edu.co',
      fallbackHandleOrigin: 'https://repository.ces.edu.co/handle',
      defaultTerm: 'salud',
      label: 'RI CES Medellín',
    });
  });

  app.post('/api/repos/umariana_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.umariana.edu.co',
      fallbackHandleOrigin: 'https://repositorio.umariana.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI Univ. Mariana',
    });
  });

  app.post('/api/repos/ean_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.universidadean.edu.co',
      fallbackHandleOrigin: 'https://repository.universidadean.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI Univ. EAN',
    });
  });

  app.post('/api/repos/uniquindio_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://bdigital.uniquindio.edu.co',
      fallbackHandleOrigin: 'https://bdigital.uniquindio.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'BD Uniquindío',
    });
  });

  app.post('/api/repos/unibague_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unibague.edu.co',
      fallbackHandleOrigin: 'https://repositorio.unibague.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI Unibagué',
    });
  });

  app.post('/api/repos/untumbes_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.untumbes.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.untumbes.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UNTumbes',
    });
  });

  app.post('/api/repos/ucundinamarca_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ucundinamarca.edu.co',
      fallbackHandleOrigin: 'https://repositorio.ucundinamarca.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI UCundinamarca',
    });
  });

  app.post('/api/repos/uwiener_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uwiener.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.uwiener.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI Univ. Wiener',
    });
  });

  app.post('/api/repos/pmgo_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.pm.go.gov.br',
      fallbackHandleOrigin: 'https://dspace.pm.go.gov.br/handle',
      defaultTerm: 'seguranca',
      label: 'DSpace PMGO',
    });
  });

  app.post('/api/repos/cmmg_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.cmmg.edu.br',
      fallbackHandleOrigin: 'https://repositorio.cmmg.edu.br/handle',
      defaultTerm: 'saude',
      label: 'RI CMMG',
    });
  });

  app.post('/api/repos/ucacue_ec', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.ucacue.edu.ec',
      fallbackHandleOrigin: 'https://dspace.ucacue.edu.ec/handle',
      defaultTerm: 'educacion',
      label: 'RI UCACUE',
    });
  });

  app.post('/api/repos/uah_cl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uahurtado.cl',
      fallbackHandleOrigin: 'https://repositorio.uahurtado.cl/handle',
      defaultTerm: 'educacion',
      label: 'RI UAH',
    });
  });

  app.post('/api/repos/uabc_mx', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorioinstitucional.uabc.mx',
      fallbackHandleOrigin: 'https://repositorioinstitucional.uabc.mx/handle',
      defaultTerm: 'educacion',
      label: 'RI UABC',
    });
  });

  app.post('/api/repos/up_mx', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://scripta.up.edu.mx',
      fallbackHandleOrigin: 'https://scripta.up.edu.mx/handle',
      defaultTerm: 'educacion',
      label: 'Scripta UP',
    });
  });

  app.post('/api/repos/uarm_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uarm.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.uarm.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UARM',
    });
  });

  app.post('/api/repos/uv_mx', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://cdigital.uv.mx',
      fallbackHandleOrigin: 'https://cdigital.uv.mx/handle',
      defaultTerm: 'educacion',
      label: 'CDigital UV',
    });
  });

  app.post('/api/repos/udem_mx', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.udem.edu.mx',
      fallbackHandleOrigin: 'https://repositorio.udem.edu.mx/handle',
      defaultTerm: 'educacion',
      label: 'RI UDEM',
    });
  });

  app.post('/api/repos/ibero_mx', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ri.ibero.mx',
      fallbackHandleOrigin: 'https://ri.ibero.mx/handle',
      defaultTerm: 'educacion',
      label: 'RI IBERO',
    });
  });

  app.post('/api/repos/utn_cr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.utn.ac.cr',
      fallbackHandleOrigin: 'https://repositorio.utn.ac.cr/handle',
      defaultTerm: 'educacion',
      label: 'RI UTN Costa Rica',
    });
  });

  app.post('/api/repos/uniclaretiana_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uniclaretiana.edu.co',
      fallbackHandleOrigin: 'https://repositorio.uniclaretiana.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI Uniclaretiana',
    });
  });

  app.post('/api/repos/ufsj_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ufsj.edu.br',
      fallbackHandleOrigin: 'https://repositorio.ufsj.edu.br/handle',
      defaultTerm: 'educacao',
      label: 'RI UFSJ',
    });
  });

  app.post('/api/repos/unifal_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unifal-mg.edu.br',
      fallbackHandleOrigin: 'https://repositorio.unifal-mg.edu.br/handle',
      defaultTerm: 'educacao',
      label: 'RI UNIFAL-MG',
    });
  });

  app.post('/api/repos/urosario_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.urosario.edu.co',
      fallbackHandleOrigin: 'https://repository.urosario.edu.co/handle',
      defaultTerm: 'derecho',
      label: 'RI Univ. del Rosario',
    });
  });

  app.post('/api/repos/udec_cl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.udec.cl',
      fallbackHandleOrigin: 'https://repositorio.udec.cl/handle',
      defaultTerm: 'educacion',
      label: 'RI UdeC',
    });
  });

  app.post('/api/repos/unas_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unas.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unas.edu.pe/handle',
      defaultTerm: 'agricultura',
      label: 'RI UNAS',
    });
  });

  app.post('/api/repos/ujat_mx', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://ri.ujat.mx',
      fallbackHandleOrigin: 'https://ri.ujat.mx/handle',
      defaultTerm: 'educacion',
      label: 'RI UJAT',
    });
  });

  app.post('/api/repos/uft_cl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uft.cl',
      fallbackHandleOrigin: 'https://repositorio.uft.cl/handle',
      defaultTerm: 'educacion',
      label: 'RI UFT',
    });
  });

  app.post('/api/repos/uvm_cl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uvm.cl',
      fallbackHandleOrigin: 'https://repositorio.uvm.cl/handle',
      defaultTerm: 'educacion',
      label: 'RI UVM',
    });
  });

  app.post('/api/repos/unlz_ar', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unlz.edu.ar',
      fallbackHandleOrigin: 'https://repositorio.unlz.edu.ar/handle',
      defaultTerm: 'educacion',
      label: 'RI UNLZ',
    });
  });

  app.post('/api/repos/unah_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unah.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unah.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UNAH',
    });
  });

  app.post('/api/repos/unse_ar', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unse.edu.ar',
      fallbackHandleOrigin: 'https://repositorio.unse.edu.ar/handle',
      defaultTerm: 'educacion',
      label: 'RI UNSE',
    });
  });

  app.post('/api/repos/ucentral_cl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ucentral.cl',
      fallbackHandleOrigin: 'https://repositorio.ucentral.cl/handle',
      defaultTerm: 'educacion',
      label: 'RI UCentral',
    });
  });

  app.post('/api/repos/uji_es', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositori.uji.es',
      fallbackHandleOrigin: 'https://repositori.uji.es/xmlui/handle',
      defaultTerm: 'educacion',
      label: 'Repositori UJI',
    });
  });

  app.post('/api/repos/upct_es', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.upct.es',
      fallbackHandleOrigin: 'https://repositorio.upct.es/handle',
      defaultTerm: 'ingenieria',
      label: 'RI UPCT',
    });
  });

  app.post('/api/repos/unileon_es', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://buleria.unileon.es',
      fallbackHandleOrigin: 'https://buleria.unileon.es/handle',
      defaultTerm: 'educacion',
      label: 'BULERIA ULE',
    });
  });

  app.post('/api/repos/uct_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uct.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.uct.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UCT',
    });
  });

  app.post('/api/repos/umh_es', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.umh.es',
      fallbackHandleOrigin: 'https://dspace.umh.es/handle',
      defaultTerm: 'educacion',
      label: 'RI UMH',
    });
  });

  app.post('/api/repos/zamorano_hn', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://bdigital.zamorano.edu',
      fallbackHandleOrigin: 'https://bdigital.zamorano.edu/handle',
      defaultTerm: 'agricultura',
      label: 'BD Zamorano',
    });
  });

  app.post('/api/repos/unae_ec', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unae.edu.ec',
      fallbackHandleOrigin: 'https://repositorio.unae.edu.ec/handle',
      defaultTerm: 'educacion',
      label: 'RI UNAE',
    });
  });

  app.post('/api/repos/uees_ec', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uees.edu.ec',
      fallbackHandleOrigin: 'https://repositorio.uees.edu.ec/handle',
      defaultTerm: 'educacion',
      label: 'RI UEES',
    });
  });

  app.post('/api/repos/ort_uy', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://rad.ort.edu.uy',
      fallbackHandleOrigin: 'https://rad.ort.edu.uy/handle',
      defaultTerm: 'educacion',
      label: 'RAD ORT Uruguay',
    });
  });

  app.post('/api/repos/ucjc_es', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ucjc.edu',
      fallbackHandleOrigin: 'https://repositorio.ucjc.edu/handle',
      defaultTerm: 'educacion',
      label: 'RI UCJC',
    });
  });

  app.post('/api/repos/upec_ec', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.upec.edu.ec',
      fallbackHandleOrigin: 'https://repositorio.upec.edu.ec/handle',
      defaultTerm: 'educacion',
      label: 'RI UPEC',
    });
  });

  app.post('/api/repos/unaj_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unaj.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.unaj.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UNAJ',
    });
  });

  async function handleVuFindProxy(
    req: Request,
    res: Response,
    config: { apiUrl: string; recordBaseUrl: string; defaultTerm: string; label: string; timeoutMs?: number },
  ) {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const cleanTerm = (rawQuery || config.defaultTerm).replace(/[()"]/g, ' ').trim();
    const targetUrl = new URL(config.apiUrl);
    targetUrl.searchParams.set('lookfor', cleanTerm);
    targetUrl.searchParams.set('page', String(page));
    targetUrl.searchParams.set('limit', String(perPage));
    for (const f of ['id', 'title', 'authors', 'publicationDates', 'urls', 'summary', 'subjects', 'institutions']) {
      targetUrl.searchParams.append('field[]', f);
    }

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), config.timeoutMs ?? 9000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `${config.label} HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        resultCount?: number;
        records?: Array<{
          id?: string;
          title?: string;
          authors?: { primary?: Record<string, unknown>; secondary?: Record<string, unknown> };
          publicationDates?: string[];
          urls?: Array<{ url?: string }>;
          summary?: string[];
          subjects?: Array<string[] | string>;
          institutions?: string[];
        }>;
      };
      const items = (data.records || [])
        .filter((rec) => Boolean(rec?.title?.trim()))
        .slice(0, perPage)
        .map((rec) => {
          const id = rec.id || '';
          const primaryAuthors = rec.authors?.primary && !Array.isArray(rec.authors.primary) ? Object.keys(rec.authors.primary) : [];
          const secondaryAuthors = rec.authors?.secondary && !Array.isArray(rec.authors.secondary) ? Object.keys(rec.authors.secondary) : [];
          const authors = [...primaryAuthors, ...secondaryAuthors].filter(Boolean).slice(0, 8);
          const firstUrl = rec.urls?.find((u) => u?.url && /^https?:\/\//i.test(u.url))?.url;
          const landingUrl = firstUrl || `${config.recordBaseUrl}${encodeURIComponent(id)}`;
          const rawSubjects = (rec.subjects || []).flat().filter((s): s is string => typeof s === 'string' && !/^https?:\/\//i.test(s));
          return {
            id,
            title: String(rec.title || '').replace(/<[^>]+>/g, '').trim(),
            summary: String(rec.summary?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
            authors,
            published: String(rec.publicationDates?.[0] || ''),
            landingUrl,
            keywords: rawSubjects.slice(0, 6),
            journal: rec.institutions?.[0] || config.label,
          };
        });
      res.json({ totalCount: Number(data.resultCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: `Falha ao consultar ${config.label}.` });
    }
  }

  app.post('/api/repos/alicia_pe', async (req: Request, res: Response) => {
    await handleVuFindProxy(req, res, {
      apiUrl: 'https://alicia.concytec.gob.pe/vufind/api/v1/search',
      recordBaseUrl: 'https://alicia.concytec.gob.pe/vufind/Record/',
      defaultTerm: 'educacion',
      label: 'ALICIA CONCYTEC Peru',
    });
  });

  app.post('/api/repos/rraae_ec', async (req: Request, res: Response) => {
    await handleVuFindProxy(req, res, {
      apiUrl: 'https://rraae.cedia.edu.ec/vufind/api/v1/search',
      recordBaseUrl: 'https://rraae.cedia.edu.ec/vufind/Record/',
      defaultTerm: 'educacion',
      label: 'RRAAE CEDIA Equador',
    });
  });

  app.post('/api/repos/duzce_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.duzce.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.duzce.edu.tr/handle',
      defaultTerm: 'science',
      label: 'Düzce Open Access',
    });
  });

  app.post('/api/repos/helsinki_fi', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://helda.helsinki.fi',
      fallbackHandleOrigin: 'https://helda.helsinki.fi/handle',
      defaultTerm: 'education',
      label: 'HELDA Helsinki',
    });
  });

  app.post('/api/repos/gatech_us', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.gatech.edu',
      fallbackHandleOrigin: 'https://repository.gatech.edu/handle',
      defaultTerm: 'engineering',
      label: 'SMARTech Georgia Tech',
    });
  });

  app.post('/api/repos/suny_us', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.sunyconnect.suny.edu',
      fallbackHandleOrigin: 'https://dspace.sunyconnect.suny.edu/handle',
      defaultTerm: 'education',
      label: 'SOAR SUNY',
    });
  });

  app.post('/api/repos/usherbrooke_ca', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://savoirs.usherbrooke.ca',
      fallbackHandleOrigin: 'https://savoirs.usherbrooke.ca/handle',
      defaultTerm: 'science',
      label: 'Savoirs UdeS',
    });
  });

  app.post('/api/repos/kastamonu_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.kastamonu.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.kastamonu.edu.tr/handle',
      defaultTerm: 'science',
      label: 'Kastamonu Open Access',
    });
  });

  app.post('/api/repos/sua_tz', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://www.suaire.sua.ac.tz',
      fallbackHandleOrigin: 'https://www.suaire.sua.ac.tz/handle',
      defaultTerm: 'agriculture',
      label: 'SUAIRE Tanzania',
    });
  });

  app.post('/api/repos/ege_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.ege.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.ege.edu.tr/handle',
      defaultTerm: 'science',
      label: 'Ege Open Access',
    });
  });

  app.post('/api/repos/baskent_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.baskent.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.baskent.edu.tr/handle',
      defaultTerm: 'health',
      label: 'Başkent Open Access',
    });
  });

  app.post('/api/repos/karabuk_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.karabuk.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.karabuk.edu.tr/handle',
      defaultTerm: 'engineering',
      label: 'Karabük Open Access',
    });
  });

  app.post('/api/repos/up_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.up.edu.br',
      fallbackHandleOrigin: 'https://repositorio.up.edu.br/handle',
      defaultTerm: 'educacao',
      label: 'RI Universidade Positivo',
    });
  });

  app.post('/api/repos/cgspace_global', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://cgspace.cgiar.org',
      fallbackHandleOrigin: 'https://cgspace.cgiar.org/handle',
      defaultTerm: 'agriculture',
      label: 'CGSpace CGIAR',
    });
  });

  app.post('/api/repos/necmettin_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.erbakan.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.erbakan.edu.tr/handle',
      defaultTerm: 'science',
      label: 'Necmettin Erbakan Open Access',
    });
  });

  app.post('/api/repos/une_pe', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.une.edu.pe',
      fallbackHandleOrigin: 'https://repositorio.une.edu.pe/handle',
      defaultTerm: 'educacion',
      label: 'RI UNE La Cantuta',
    });
  });

  app.post('/api/repos/ufs_za', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://scholar.ufs.ac.za',
      fallbackHandleOrigin: 'https://scholar.ufs.ac.za/handle',
      defaultTerm: 'science',
      label: 'KovsieScholar UFS',
    });
  });

  app.post('/api/repos/utadeo_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://expeditiorepositorio.utadeo.edu.co',
      fallbackHandleOrigin: 'https://expeditiorepositorio.utadeo.edu.co/handle',
      defaultTerm: 'diseno',
      label: 'Expeditio UTadeo',
    });
  });

  app.post('/api/repos/uan_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.uan.edu.co',
      fallbackHandleOrigin: 'https://repositorio.uan.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI UAN',
    });
  });

  app.post('/api/repos/ugc_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.ugc.edu.co',
      fallbackHandleOrigin: 'https://repository.ugc.edu.co/handle',
      defaultTerm: 'derecho',
      label: 'RI UGC',
    });
  });

  app.post('/api/repos/poligran_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://alejandria.poligran.edu.co',
      fallbackHandleOrigin: 'https://alejandria.poligran.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'Alejandría PoliGran',
    });
  });

  app.post('/api/repos/kent_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.kent.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.kent.edu.tr/handle',
      defaultTerm: 'science',
      label: 'İstanbul Kent Open Access',
    });
  });

  app.post('/api/repos/unimayor_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unimayor.edu.co',
      fallbackHandleOrigin: 'https://repositorio.unimayor.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI Unimayor Cauca',
    });
  });

  app.post('/api/repos/ucn_cl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ucn.cl',
      fallbackHandleOrigin: 'https://repositorio.ucn.cl/handle',
      defaultTerm: 'ingenieria',
      label: 'RI UCN Chile',
    });
  });

  app.post('/api/repos/ufv_locus_br', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://www.locus.ufv.br',
      fallbackHandleOrigin: 'https://www.locus.ufv.br/handle',
      defaultTerm: 'agricultura',
      label: 'LOCUS UFV',
    });
  });

  app.post('/api/repos/sibdi_ucr_cr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.sibdi.ucr.ac.cr',
      fallbackHandleOrigin: 'https://repositorio.sibdi.ucr.ac.cr/handle',
      defaultTerm: 'salud',
      label: 'SIBDI UCR',
    });
  });

  app.post('/api/repos/uja_es', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://crea.ujaen.es',
      fallbackHandleOrigin: 'https://crea.ujaen.es/handle',
      defaultTerm: 'educacion',
      label: 'CREA UJA',
    });
  });

  app.post('/api/repos/nu_kz', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://nur.nu.edu.kz',
      fallbackHandleOrigin: 'https://nur.nu.edu.kz/handle',
      defaultTerm: 'energy',
      label: 'NUR Nazarbayev Univ.',
    });
  });

  app.post('/api/repos/gelisim_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.gelisim.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.gelisim.edu.tr/handle',
      defaultTerm: 'education',
      label: 'İstanbul Gelişim Open Access',
    });
  });

  app.post('/api/repos/umecit_pa', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.umecit.edu.pa',
      fallbackHandleOrigin: 'https://repositorio.umecit.edu.pa/handle',
      defaultTerm: 'educacion',
      label: 'RI UMECIT',
    });
  });

  app.post('/api/repos/ulacit_cr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.ulacit.ac.cr',
      fallbackHandleOrigin: 'https://repositorio.ulacit.ac.cr/handle',
      defaultTerm: 'educacion',
      label: 'RI ULACIT',
    });
  });

  app.post('/api/repos/lasallista_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.unilasallista.edu.co',
      fallbackHandleOrigin: 'https://repository.unilasallista.edu.co/handle',
      defaultTerm: 'salud',
      label: 'RI Unilasallista',
    });
  });

  app.post('/api/repos/udb_sv', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://rd.udb.edu.sv',
      fallbackHandleOrigin: 'https://rd.udb.edu.sv/handle',
      defaultTerm: 'ingenieria',
      label: 'RD UDB',
    });
  });

  app.post('/api/repos/fenerbahce_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.fbu.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.fbu.edu.tr/handle',
      defaultTerm: 'health',
      label: 'Fenerbahçe Univ. Open Access',
    });
  });

  app.post('/api/repos/unac_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.unac.edu.co',
      fallbackHandleOrigin: 'https://repository.unac.edu.co/handle',
      defaultTerm: 'educacion',
      label: 'RI UNAC',
    });
  });

  app.post('/api/repos/uamerica_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.uamerica.edu.co',
      fallbackHandleOrigin: 'https://repository.uamerica.edu.co/handle',
      defaultTerm: 'ingenieria',
      label: 'RI UAmérica',
    });
  });

  app.post('/api/repos/missouri_us', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://mospace.umsystem.edu',
      fallbackHandleOrigin: 'https://mospace.umsystem.edu/handle',
      defaultTerm: 'science',
      label: 'MOspace Univ. of Missouri',
    });
  });

  app.post('/api/repos/acu_au', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acuresearchbank.acu.edu.au',
      fallbackHandleOrigin: 'https://acuresearchbank.acu.edu.au/handle',
      defaultTerm: 'education',
      label: 'ACU Research Bank',
    });
  });

  app.post('/api/repos/iica_org', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.iica.int',
      fallbackHandleOrigin: 'https://repositorio.iica.int/handle',
      defaultTerm: 'agricultura',
      label: 'RI IICA',
    });
  });

  app.post('/api/repos/tu_darmstadt_de', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://tuprints.ulb.tu-darmstadt.de',
      fallbackHandleOrigin: 'https://tuprints.ulb.tu-darmstadt.de/handle',
      defaultTerm: 'energy',
      label: 'TUprints TU Darmstadt',
    });
  });

  app.post('/api/repos/radboud_theses_nl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://theses.ubn.ru.nl',
      fallbackHandleOrigin: 'https://theses.ubn.ru.nl/handle',
      defaultTerm: 'health',
      label: 'Radboud Univ. Theses',
    });
  });

  app.post('/api/repos/cimmyt_org', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.cimmyt.org',
      fallbackHandleOrigin: 'https://repository.cimmyt.org/handle',
      defaultTerm: 'wheat',
      label: 'CIMMYT Repository',
    });
  });

  app.post('/api/repos/viu_ca', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://viurrspace.ca',
      fallbackHandleOrigin: 'https://viurrspace.ca/handle',
      defaultTerm: 'education',
      label: 'VIURRSpace',
    });
  });

  app.post('/api/repos/ouc_cy', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://kypseli.ouc.ac.cy',
      fallbackHandleOrigin: 'https://kypseli.ouc.ac.cy/handle',
      defaultTerm: 'education',
      label: 'Kypseli OUC',
    });
  });

  app.post('/api/repos/lakehead_ca', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://knowledgecommons.lakeheadu.ca',
      fallbackHandleOrigin: 'https://knowledgecommons.lakeheadu.ca/handle',
      defaultTerm: 'health',
      label: 'Knowledge Commons Lakehead',
    });
  });

  app.post('/api/repos/uop_gr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://amitos.library.uop.gr',
      fallbackHandleOrigin: 'https://amitos.library.uop.gr/handle',
      defaultTerm: 'science',
      label: 'Amitos UoP',
    });
  });

  app.post('/api/repos/unimeta_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unimeta.edu.co',
      fallbackHandleOrigin: 'https://repositorio.unimeta.edu.co/handle',
      defaultTerm: 'derecho',
      label: 'RI Unimeta',
    });
  });

  app.post('/api/repos/kapadokya_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.kapadokya.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.kapadokya.edu.tr/handle',
      defaultTerm: 'science',
      label: 'Kapadokya Open Access',
    });
  });

  app.post('/api/repos/ticaret_tr', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://acikerisim.ticaret.edu.tr',
      fallbackHandleOrigin: 'https://acikerisim.ticaret.edu.tr/handle',
      defaultTerm: 'economy',
      label: 'İstanbul Ticaret Open Access',
    });
  });

  app.post('/api/repos/uminho_pt_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://datarepositorium.uminho.pt',
      defaultTerm: 'data',
      label: 'DataRepositorium UMinho',
    });
  });

  app.post('/api/repos/epfl_ch', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://infoscience.epfl.ch',
      fallbackHandleOrigin: 'https://infoscience.epfl.ch/handle',
      defaultTerm: 'energy',
      label: 'Infoscience EPFL',
    });
  });

  app.post('/api/repos/aalto_fi', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://aaltodoc.aalto.fi',
      fallbackHandleOrigin: 'https://aaltodoc.aalto.fi/handle',
      defaultTerm: 'energy',
      label: 'Aaltodoc Aalto',
    });
  });

  app.post('/api/repos/utb_ec', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.utb.edu.ec',
      fallbackHandleOrigin: 'https://dspace.utb.edu.ec/handle',
      defaultTerm: 'educacion',
      label: 'DSpace UTB',
    });
  });

  app.post('/api/repos/utc_ec', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.utc.edu.ec',
      fallbackHandleOrigin: 'https://repositorio.utc.edu.ec/handle',
      defaultTerm: 'ciencias',
      label: 'RI UTC',
    });
  });

  app.post('/api/repos/upse_ec', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.upse.edu.ec',
      fallbackHandleOrigin: 'https://repositorio.upse.edu.ec/handle',
      defaultTerm: 'educacion',
      label: 'RI UPSE',
    });
  });

  app.post('/api/repos/uclv_cu', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.uclv.edu.cu',
      fallbackHandleOrigin: 'https://dspace.uclv.edu.cu/handle',
      defaultTerm: 'educacion',
      label: 'DSpace UCLV',
    });
  });

  app.post('/api/repos/ueb_ec', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace.ueb.edu.ec',
      fallbackHandleOrigin: 'https://dspace.ueb.edu.ec/handle',
      defaultTerm: 'educacion',
      label: 'DSpace UEB',
    });
  });

  app.post('/api/repos/unitec_hn', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.unitec.edu',
      fallbackHandleOrigin: 'https://repositorio.unitec.edu/handle',
      defaultTerm: 'educacion',
      label: 'RI UNITEC',
    });
  });

  app.post('/api/repos/fuc_co', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repositorio.fucsalud.edu.co',
      fallbackHandleOrigin: 'https://repositorio.fucsalud.edu.co/handle',
      defaultTerm: 'salud',
      label: 'RI FUCS',
    });
  });

  app.post('/api/repos/hsu_de', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://openhsu.ub.hsu-hh.de',
      fallbackHandleOrigin: 'https://openhsu.ub.hsu-hh.de/handle',
      defaultTerm: 'energy',
      label: 'OpenHSU',
    });
  });

  app.post('/api/repos/ibict_pesq_br_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://repositoriopesquisas.ibict.br',
      defaultTerm: 'dados',
      label: 'IBICT Repositório de Pesquisas',
    });
  });

  app.post('/api/repos/redcol_co_vf', async (req: Request, res: Response) => {
    await handleVuFindProxy(req, res, {
      apiUrl: 'https://redcol.minciencias.gov.co/vufind/api/v1/search',
      recordBaseUrl: 'https://redcol.minciencias.gov.co/vufind/Record/',
      defaultTerm: 'educacion',
      label: 'RedCol Minciencias Colômbia',
    });
  });

  app.post('/api/repos/arp_hu_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://repo.researchdata.hu',
      defaultTerm: 'data',
      label: 'ARP Research Data Hungria',
    });
  });

  app.post('/api/repos/caltech_authors_us_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://authors.library.caltech.edu/api',
      defaultTerm: 'physics',
      label: 'CaltechAUTHORS',
      fallbackOrigin: 'https://authors.library.caltech.edu',
    });
  });

  app.post('/api/repos/uchicago_us_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://knowledge.uchicago.edu/api',
      defaultTerm: 'data',
      label: 'Knowledge@UChicago',
      fallbackOrigin: 'https://knowledge.uchicago.edu',
    });
  });

  app.post('/api/repos/tudodata_de_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://data.tu-dortmund.de',
      defaultTerm: 'data',
      label: 'TUDOdata TU Dortmund',
    });
  });

  app.post('/api/repos/berkeley_us_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://datasets.lib.berkeley.edu',
      defaultTerm: 'data',
      label: 'UC Berkeley Library Dataverse',
    });
  });

  app.post('/api/repos/trr170_de_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://planetary-data-portal.org',
      defaultTerm: 'data',
      label: 'TRR170-DB Planetary Data',
    });
  });

  app.post('/api/repos/uliege_be_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.uliege.be',
      defaultTerm: 'data',
      label: 'ULiège Open Data',
    });
  });

  app.post('/api/repos/muenster_de_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://datastore.uni-muenster.de/api',
      defaultTerm: 'data',
      label: 'DataStore Münster',
      fallbackOrigin: 'https://datastore.uni-muenster.de',
    });
  });

  app.post('/api/repos/unive_it_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://datarepository.unive.it',
      defaultTerm: 'data',
      label: 'Ca’ Foscari Venezia Datarepository',
    });
  });

  app.post('/api/repos/cesa_co_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://opendata.cesa.edu.co',
      defaultTerm: 'data',
      label: 'CESA Datos Académicos',
    });
  });

  app.post('/api/repos/oasisbr_vf', async (req: Request, res: Response) => {
    await handleVuFindProxy(req, res, {
      apiUrl: 'https://oasisbr.ibict.br/vufind/api/v1/search',
      recordBaseUrl: 'https://oasisbr.ibict.br/vufind/Record/',
      defaultTerm: 'ciência',
      label: 'Oasisbr IBICT Brasil',
      timeoutMs: 18000,
    });
  });

  app.post('/api/repos/rogue_scholar_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://rogue-scholar.org/api',
      defaultTerm: 'data',
      label: 'Rogue Scholar',
      fallbackOrigin: 'https://rogue-scholar.org',
    });
  });

  app.post('/api/repos/cern_repo_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://repository.cern/api',
      defaultTerm: 'physics',
      label: 'CERN Scientific Repository',
      fallbackOrigin: 'https://repository.cern',
    });
  });

  app.post('/api/repos/icimod_himaldoc_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://lib.icimod.org/api',
      defaultTerm: 'climate',
      label: 'HIMALDOC ICIMOD',
      fallbackOrigin: 'https://lib.icimod.org',
    });
  });

  app.post('/api/repos/hcommons_works_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://works.hcommons.org/api',
      defaultTerm: 'data',
      label: 'Knowledge Commons Works',
      fallbackOrigin: 'https://works.hcommons.org',
    });
  });

  app.post('/api/repos/unesco_openscience_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://open-science.unesco.org/api',
      defaultTerm: 'data',
      label: 'UNESCO Open Science',
      fallbackOrigin: 'https://open-science.unesco.org',
    });
  });

  app.post('/api/repos/materialscloud_ch_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://archive.materialscloud.org/api',
      defaultTerm: 'data',
      label: 'Materials Cloud Archive',
      fallbackOrigin: 'https://archive.materialscloud.org',
    });
  });

  app.post('/api/repos/taltech_ee_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://data.taltech.ee/api',
      defaultTerm: 'data',
      label: 'TalTech Data Repository',
      fallbackOrigin: 'https://data.taltech.ee',
    });
  });

  app.post('/api/repos/bollandianum_be_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://museumbollandianum.be/api',
      defaultTerm: 'data',
      label: 'Museum Bollandianum',
      fallbackOrigin: 'https://museumbollandianum.be',
    });
  });

  app.post('/api/repos/msdlive_us_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://data.msdlive.org/api',
      defaultTerm: 'data',
      label: 'MSD-LIVE DOE',
      fallbackOrigin: 'https://data.msdlive.org',
    });
  });

  app.post('/api/repos/bamberg_de_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://fd-repo.uni-bamberg.de/api',
      defaultTerm: 'data',
      label: 'FD-Repo Uni Bamberg',
      fallbackOrigin: 'https://fd-repo.uni-bamberg.de',
    });
  });

  app.post('/api/repos/kth_se_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://datarepository.kth.se/api',
      defaultTerm: 'data',
      label: 'KTH Data Repository',
      fallbackOrigin: 'https://datarepository.kth.se',
    });
  });

  app.post('/api/repos/griffith_au', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://research-repository.griffith.edu.au',
      fallbackHandleOrigin: 'https://research-repository.griffith.edu.au/handle',
      defaultTerm: 'data',
      label: 'Griffith Research Repository',
    });
  });

  app.post('/api/repos/aperta_tr_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://aperta.ulakbim.gov.tr/api',
      defaultTerm: 'data',
      label: 'Aperta Turkey Open Archive',
      fallbackOrigin: 'https://aperta.ulakbim.gov.tr',
    });
  });

  app.post('/api/repos/loar_dk', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://loar.kb.dk',
      fallbackHandleOrigin: 'https://loar.kb.dk/handle',
      defaultTerm: 'data',
      label: 'LOAR Royal Danish Library',
    });
  });

  app.post('/api/repos/iochem_es', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://www.iochem-bd.org',
      fallbackHandleOrigin: 'https://www.iochem-bd.org/handle',
      defaultTerm: 'data',
      label: 'ioChem-BD',
    });
  });

  app.post('/api/repos/berd_nfdi_de_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://berd-platform.de/api',
      defaultTerm: 'data',
      label: 'BERD@NFDI Data Portal',
      fallbackOrigin: 'https://berd-platform.de',
    });
  });

  app.post('/api/repos/ebp_inp_pl', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://e-bp.inp.pan.pl',
      fallbackHandleOrigin: 'https://e-bp.inp.pan.pl/handle',
      defaultTerm: 'data',
      label: 'e-Biblioteka Prawnicza PAN',
    });
  });

  app.post('/api/repos/eosc_cz_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://datarepo.eosc.cz/api',
      defaultTerm: 'data',
      label: 'EOSC CZ Data Repository',
      fallbackOrigin: 'https://datarepo.eosc.cz',
    });
  });

  app.post('/api/repos/uibk_at_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://researchdata.uibk.ac.at/api',
      defaultTerm: 'data',
      label: 'Universität Innsbruck Research Data',
      fallbackOrigin: 'https://researchdata.uibk.ac.at',
    });
  });

  app.post('/api/repos/usm_data_my', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://opendata.usm.my',
      fallbackHandleOrigin: 'https://opendata.usm.my/handle',
      defaultTerm: 'data',
      label: 'OpenData@USM',
    });
  });

  app.post('/api/repos/clarin_pl_ds', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://clarin-pl.eu',
      fallbackHandleOrigin: 'https://clarin-pl.eu/repository/xmlui/handle',
      defaultTerm: 'data',
      label: 'CLARIN-PL Repository',
    });
  });

  app.post('/api/repos/uvci_ci_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://biblio.uvci.edu.ci/api',
      defaultTerm: 'data',
      label: 'UVCI Côte d’Ivoire',
      fallbackOrigin: 'https://biblio.uvci.edu.ci',
    });
  });

  app.post('/api/repos/uist_mk_ds', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.uist.edu.mk',
      fallbackHandleOrigin: 'https://repository.uist.edu.mk/handle',
      defaultTerm: 'data',
      label: 'UIST Digital Repository',
    });
  });

  app.post('/api/repos/clarin_it_ds', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://dspace-clarin-it.ilc.cnr.it',
      fallbackHandleOrigin: 'https://dspace-clarin-it.ilc.cnr.it/repository/xmlui/handle',
      defaultTerm: 'data',
      label: 'ILC-CNR CLARIN-IT',
    });
  });

  app.post('/api/repos/hhu_data_de_ds', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://researchdata.hhu.de',
      fallbackHandleOrigin: 'https://researchdata.hhu.de/handle',
      defaultTerm: 'data',
      label: 'HHU ResearchData',
    });
  });

  app.post('/api/repos/oedatarep_it_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://oedatarep.ct.ingv.it/api',
      defaultTerm: 'data',
      label: 'OEDataRep INGV',
      fallbackOrigin: 'https://oedatarep.ct.ingv.it',
    });
  });

  app.post('/api/repos/freidata_de_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://freidata.uni-freiburg.de/api',
      defaultTerm: 'data',
      label: 'FreiData Uni Freiburg',
      fallbackOrigin: 'https://freidata.uni-freiburg.de',
    });
  });

  app.post('/api/repos/clarin_lt_ds', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://clarin-repo.lt',
      fallbackHandleOrigin: 'https://clarin-repo.lt/handle',
      defaultTerm: 'data',
      label: 'CLARIN-LT',
    });
  });

  app.post('/api/repos/nurdata_kz_ds', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://nurdata.nu.edu.kz',
      fallbackHandleOrigin: 'https://nurdata.nu.edu.kz/handle',
      defaultTerm: 'data',
      label: 'NU Research Data Repository',
    });
  });

  app.post('/api/repos/nfdi4plants_de_inv', async (req: Request, res: Response) => {
    await handleInvenioRdmProxy(req, res, {
      apiBaseUrl: 'https://archive.nfdi4plants.org/api',
      defaultTerm: 'data',
      label: 'ARChive NFDI4Plants',
      fallbackOrigin: 'https://archive.nfdi4plants.org',
    });
  });

  app.post('/api/repos/udec_cl_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://datav.udec.cl',
      defaultTerm: '*',
      label: 'UdeC Datos Investigación',
    });
  });

  app.post('/api/repos/usc_us_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.carc.usc.edu',
      defaultTerm: '*',
      label: 'USC Dataverse',
    });
  });

  app.post('/api/repos/javeriana_co_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://dataverse.javeriana.edu.co',
      defaultTerm: '*',
      label: 'Javeriana Datos Investigación',
    });
  });

  app.post('/api/repos/clarin_dk_ds', async (req: Request, res: Response) => {
    await handleDspace7Proxy(req, res, {
      baseUrl: 'https://repository.clarin.dk',
      fallbackHandleOrigin: 'https://repository.clarin.dk/handle',
      defaultTerm: 'data',
      label: 'CLARIN-DK-UCPH Repository',
    });
  });

  app.post('/api/repos/udistrital_co_dv', async (req: Request, res: Response) => {
    await handleDataverseProxy(req, res, {
      apiOrigin: 'https://datosinvestigacion.udistrital.edu.co',
      defaultTerm: '*',
      label: 'UDistrital Datos Investigación',
    });
  });

  app.post('/api/repos/istex_fr', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'biology';
    const from = (page - 1) * perPage;
    const targetUrl = new URL('https://api.istex.fr/document/');
    targetUrl.searchParams.set('q', q);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('from', String(from));
    targetUrl.searchParams.set('output', 'id,title,author,publicationDate,doi,abstract,host,arkIstex,subject');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `ISTEX CNRS HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        total?: number;
        hits?: Array<{
          id?: string;
          title?: string;
          author?: Array<{ name?: string }>;
          publicationDate?: string;
          doi?: string[];
          abstract?: string;
          host?: { title?: string };
          arkIstex?: string;
          subject?: Array<{ value?: string }>;
        }>;
      };
      const items = (data.hits || [])
        .filter((h) => Boolean(h?.title?.trim()))
        .map((h) => {
          const doi = Array.isArray(h.doi) ? h.doi[0] : undefined;
          const landingUrl = doi
            ? `https://doi.org/${doi}`
            : h.arkIstex
              ? `https://api.istex.fr/${h.arkIstex}`
              : `https://api.istex.fr/document/${encodeURIComponent(h.id || '')}`;
          return {
            id: h.id || h.arkIstex || doi || '',
            title: String(h.title || '').trim(),
            summary: String(h.abstract || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
            authors: (h.author || []).map((a) => String(a?.name || '').trim()).filter(Boolean).slice(0, 8),
            published: String(h.publicationDate || ''),
            doi,
            landingUrl,
            keywords: (h.subject || []).map((s) => String(s?.value || '').trim()).filter(Boolean).slice(0, 6),
            journal: h.host?.title || 'ISTEX CNRS',
          };
        });
      res.json({ totalCount: Number(data.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar ISTEX CNRS.' });
    }
  });

  app.post('/api/repos/obis_marine', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'coral';
    const targetUrl = new URL('https://api.obis.org/v3/dataset');
    targetUrl.searchParams.set('q', q);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('after', String((page - 1) * perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `OBIS HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        total?: number;
        results?: Array<{
          id?: string;
          url?: string;
          published?: string;
          title?: string;
          abstract?: string;
          institute?: string;
          citation?: string;
        }>;
      };
      const items = (data.results || [])
        .filter((d) => Boolean(d?.title?.trim()))
        .map((d) => ({
          id: d.id || '',
          title: String(d.title || '').trim(),
          summary: String(d.abstract || d.citation || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          authors: d.institute ? [d.institute] : ['OBIS (UNESCO/IOC)'],
          published: String(d.published || '').slice(0, 10),
          landingUrl: d.url && /^https?:\/\//i.test(d.url) ? d.url : `https://obis.org/dataset/${encodeURIComponent(d.id || '')}`,
          keywords: ['OBIS', 'Biodiversidade Marinha'],
          journal: d.institute || 'OBIS Ocean Biodiversity (UNESCO/IOC)',
        }));
      res.json({ totalCount: Number(data.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar OBIS.' });
    }
  });

  app.post('/api/repos/nih_reporter_us', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const searchText = rawQuery || 'cancer';
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://api.reporter.nih.gov/v2/projects/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        body: JSON.stringify({
          criteria: { advanced_text_search: { search_text: searchText, search_field: 'all' } },
          offset: (page - 1) * perPage,
          limit: perPage,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NIH RePORTER HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { total?: number };
        results?: Array<{
          appl_id?: number;
          project_num?: string;
          project_title?: string;
          abstract_text?: string;
          fiscal_year?: number;
          project_detail_url?: string;
          organization?: { org_name?: string };
          principal_investigators?: Array<{ full_name?: string }>;
        }>;
      };
      const items = (data.results || [])
        .filter((r) => Boolean(r?.project_title?.trim()))
        .map((r) => ({
          id: String(r.appl_id || r.project_num || ''),
          title: String(r.project_title || '').trim(),
          summary: String(r.abstract_text || '').replace(/\s+/g, ' ').trim(),
          authors: (r.principal_investigators || []).map((p) => String(p?.full_name || '').replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 8),
          published: r.fiscal_year ? String(r.fiscal_year) : '',
          landingUrl: r.project_detail_url || `https://reporter.nih.gov/project-details/${encodeURIComponent(String(r.appl_id || ''))}`,
          keywords: r.project_num ? ['NIH Grant', r.project_num] : ['NIH Grant'],
          journal: r.organization?.org_name || 'NIH RePORTER (EUA)',
        }));
      res.json({ totalCount: Number(data.meta?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NIH RePORTER.' });
    }
  });

  app.post('/api/repos/reactome_pw', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://reactome.org/ContentService/search/query');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('types', 'Pathway');
    targetUrl.searchParams.set('Start row', String((page - 1) * perPage));
    targetUrl.searchParams.set('rows', String(perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Reactome HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        numberOfMatches?: number;
        results?: Array<{
          entries?: Array<{
            stId?: string;
            name?: string;
            summation?: string;
            species?: string[];
            exactType?: string;
          }>;
        }>;
      };
      const entries = (data.results || []).flatMap((g) => g.entries || []);
      const items = entries
        .filter((e) => Boolean(e?.name?.trim()))
        .slice(0, perPage)
        .map((e) => {
          const cleanName = String(e.name || '').replace(/<[^>]+>/g, '').trim();
          const stId = e.stId || '';
          return {
            id: stId || cleanName,
            title: cleanName,
            summary: String(e.summation || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
            authors: ['Reactome Consortium (EMBL-EBI / OICR / NYU)'],
            published: '',
            landingUrl: `https://reactome.org/PathwayBrowser/#/${encodeURIComponent(stId)}`,
            keywords: ['Reactome', 'Pathway', ...(e.species || []).slice(0, 2)],
            journal: 'Reactome Pathway Database',
          };
        });
      res.json({ totalCount: Number(data.numberOfMatches || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Reactome.' });
    }
  });

  app.post('/api/repos/europe_pmc_ppr', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const term = rawQuery || 'climate';
    const targetUrl = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
    targetUrl.searchParams.set('query', `(${term}) AND SRC:PPR`);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('pageSize', String(perPage));
    targetUrl.searchParams.set('page', String(page));
    targetUrl.searchParams.set('resultType', 'core');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Europe PMC Preprints HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        resultList?: {
          result?: Array<{
            id?: string;
            doi?: string;
            title?: string;
            abstractText?: string;
            authorString?: string;
            firstPublicationDate?: string;
            pubYear?: string;
            bookOrReportDetails?: { publisher?: string };
          }>;
        };
      };
      const items = (data.resultList?.result || [])
        .filter((r) => Boolean(r?.title?.trim()))
        .map((r) => ({
          id: r.id || r.doi || '',
          title: String(r.title || '').replace(/<[^>]+>/g, '').trim(),
          summary: String(r.abstractText || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
          authors: String(r.authorString || '').split(',').map((s) => s.trim().replace(/\.$/, '')).filter(Boolean).slice(0, 8),
          published: String(r.firstPublicationDate || r.pubYear || ''),
          doi: r.doi,
          landingUrl: r.doi
            ? `https://doi.org/${r.doi}`
            : `https://europepmc.org/article/PPR/${encodeURIComponent(r.id || '')}`,
          keywords: ['Preprint', r.bookOrReportDetails?.publisher || 'Europe PMC'].filter(Boolean),
          journal: r.bookOrReportDetails?.publisher || 'Europe PMC Preprints',
        }));
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Europe PMC Preprints.' });
    }
  });

  app.post('/api/repos/data_europa_eu', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'climate';
    const targetUrl = new URL('https://data.europa.eu/api/hub/search/search');
    targetUrl.searchParams.set('q', q);
    targetUrl.searchParams.set('filter', 'dataset');
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('page', String(page - 1));
    const pickLocalized = (obj: unknown): string => {
      if (typeof obj === 'string') return obj;
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const map = obj as Record<string, unknown>;
        for (const k of ['pt', 'en', 'es', 'fr', 'de', 'it']) {
          if (typeof map[k] === 'string' && String(map[k]).trim()) return String(map[k]).trim();
        }
        const first = Object.values(map).find((v) => typeof v === 'string' && String(v).trim());
        if (typeof first === 'string') return first.trim();
      }
      return '';
    };
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `data.europa.eu HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        result?: {
          count?: number;
          results?: Array<{
            id?: string;
            title?: unknown;
            description?: unknown;
            modified?: string;
            issued?: string;
            landing_page?: string[];
            publisher?: { name?: string };
            keywords?: Array<{ label?: string }>;
          }>;
        };
      };
      const items = (data.result?.results || [])
        .map((r) => {
          const title = pickLocalized(r.title);
          if (!title) return null;
          const landingUrl =
            Array.isArray(r.landing_page) && r.landing_page.find((u) => /^https?:\/\//i.test(u))
              ? r.landing_page.find((u) => /^https?:\/\//i.test(u))!
              : `https://data.europa.eu/data/datasets/${encodeURIComponent(r.id || '')}`;
          return {
            id: r.id || title,
            title,
            summary: pickLocalized(r.description).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
            authors: r.publisher?.name ? [r.publisher.name] : ['União Europeia'],
            published: String(r.issued || r.modified || '').slice(0, 10),
            landingUrl,
            keywords: (r.keywords || []).map((k) => String(k?.label || '').trim()).filter(Boolean).slice(0, 6),
            journal: r.publisher?.name || 'data.europa.eu',
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));
      res.json({ totalCount: Number(data.result?.count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar data.europa.eu.' });
    }
  });

  app.post('/api/repos/openreview_ml', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const term = rawQuery || 'transformer';
    const targetUrl = new URL('https://api2.openreview.net/notes/search');
    targetUrl.searchParams.set('term', term);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('offset', String((page - 1) * perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `OpenReview HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        count?: number;
        notes?: Array<{
          id?: string;
          cdate?: number;
          content?: {
            title?: { value?: string };
            abstract?: { value?: string };
            authors?: { value?: string[] };
            venue?: { value?: string };
            pdf?: { value?: string };
            html?: { value?: string };
            keywords?: { value?: string[] };
          };
        }>;
      };
      const items = (data.notes || [])
        .filter((n) => Boolean(n?.content?.title?.value?.trim()))
        .map((n) => {
          const pdfVal = n.content?.pdf?.value;
          const htmlVal = n.content?.html?.value;
          const landingUrl =
            htmlVal && /^https?:\/\//i.test(htmlVal)
              ? htmlVal
              : pdfVal && /^https?:\/\//i.test(pdfVal)
                ? pdfVal
                : `https://openreview.net/forum?id=${encodeURIComponent(n.id || '')}`;
          return {
            id: n.id || '',
            title: String(n.content?.title?.value || '').trim(),
            summary: String(n.content?.abstract?.value || '').replace(/\s+/g, ' ').trim(),
            authors: (n.content?.authors?.value || []).filter(Boolean).slice(0, 8),
            published: n.cdate ? new Date(n.cdate).toISOString().slice(0, 10) : '',
            landingUrl,
            keywords: (n.content?.keywords?.value || []).filter(Boolean).slice(0, 6),
            journal: n.content?.venue?.value || 'OpenReview',
          };
        });
      res.json({ totalCount: Number(data.count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar OpenReview.' });
    }
  });

  app.post('/api/repos/hf_papers_ai', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'diffusion';
    const targetUrl = new URL('https://huggingface.co/api/papers/search');
    targetUrl.searchParams.set('q', q);
    targetUrl.searchParams.set('limit', String(perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Hugging Face Papers HTTP ${upstream.status}` });
        return;
      }
      const rows = (await upstream.json()) as Array<{
        paper?: {
          id?: string;
          title?: string;
          summary?: string;
          publishedAt?: string;
          authors?: Array<{ name?: string }>;
        };
      }>;
      const items = (Array.isArray(rows) ? rows : [])
        .filter((r) => Boolean(r?.paper?.title?.trim()))
        .map((r) => {
          const p = r.paper!;
          return {
            id: p.id || '',
            title: String(p.title || '').trim(),
            summary: String(p.summary || '').replace(/\s+/g, ' ').trim(),
            authors: (p.authors || []).map((a) => String(a?.name || '').trim()).filter(Boolean).slice(0, 8),
            published: String(p.publishedAt || '').slice(0, 10),
            landingUrl: `https://huggingface.co/papers/${encodeURIComponent(p.id || '')}`,
            keywords: ['AI', 'arXiv', 'Hugging Face'],
            journal: 'Hugging Face Papers',
          };
        });
      res.json({ totalCount: items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Hugging Face Papers.' });
    }
  });

  app.post('/api/repos/nsf_awards_us', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const keyword = rawQuery || 'quantum';
    const targetUrl = new URL('https://api.nsf.gov/services/v1/awards.json');
    targetUrl.searchParams.set('keyword', keyword);
    targetUrl.searchParams.set('rpp', String(perPage));
    targetUrl.searchParams.set('offset', String((page - 1) * perPage + 1));
    targetUrl.searchParams.set('printFields', 'id,title,abstractText,piFirstName,piLastName,awardeeName,date,startDate');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NSF Awards HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        response?: {
          award?: Array<{
            id?: string;
            title?: string;
            abstractText?: string;
            piFirstName?: string;
            piLastName?: string;
            awardeeName?: string;
            date?: string;
            startDate?: string;
          }>;
        };
      };
      const items = (data.response?.award || [])
        .filter((a) => Boolean(a?.title?.trim()))
        .map((a) => {
          const pi = [a.piFirstName, a.piLastName].filter(Boolean).join(' ').trim();
          return {
            id: a.id || '',
            title: String(a.title || '').trim(),
            summary: String(a.abstractText || '').replace(/\s+/g, ' ').trim(),
            authors: pi ? [pi] : ['NSF'],
            published: String(a.startDate || a.date || ''),
            landingUrl: `https://www.nsf.gov/awardsearch/showAward?AWD_ID=${encodeURIComponent(a.id || '')}`,
            keywords: ['NSF Award', 'Projeto de Pesquisa'],
            journal: a.awardeeName || 'National Science Foundation (EUA)',
          };
        });
      res.json({ totalCount: items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NSF Awards.' });
    }
  });

  app.post('/api/repos/uniprot_lit_eu', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://rest.uniprot.org/citations/search');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `UniProt Literature HTTP ${upstream.status}` });
        return;
      }
      const totalHeader = Number(upstream.headers.get('x-total-results') || 0);
      const data = (await upstream.json()) as {
        results?: Array<{
          citation?: {
            id?: string;
            title?: string;
            authors?: string[];
            publicationDate?: string;
            journal?: string;
            literatureAbstract?: string;
            citationCrossReferences?: Array<{ database?: string; id?: string }>;
          };
        }>;
      };
      const items = (data.results || [])
        .map((r) => r.citation)
        .filter((c): c is NonNullable<typeof c> => Boolean(c?.title?.trim()))
        .map((c) => {
          const doi = c.citationCrossReferences?.find((x) => x.database === 'DOI')?.id;
          const pmid = c.citationCrossReferences?.find((x) => x.database === 'PubMed')?.id;
          return {
            id: c.id || doi || pmid || '',
            title: String(c.title || '').trim(),
            summary: String(c.literatureAbstract || '').replace(/\s+/g, ' ').trim(),
            authors: (c.authors || []).filter(Boolean).slice(0, 8),
            published: String(c.publicationDate || ''),
            doi,
            landingUrl: doi
              ? `https://doi.org/${doi}`
              : pmid
                ? `https://pubmed.ncbi.nlm.nih.gov/${encodeURIComponent(pmid)}/`
                : `https://www.uniprot.org/citations/${encodeURIComponent(c.id || '')}`,
            keywords: ['UniProt', 'Biologia Molecular'],
            journal: c.journal || 'UniProt Literature (EMBL-EBI / SIB)',
          };
        });
      res.json({ totalCount: totalHeader || items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar UniProt Literature.' });
    }
  });

  app.post('/api/repos/rcsb_pdb', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 15 ? rawPerPage : 10;
    const value = rawQuery || 'insulin';
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const r1 = await fetch('https://search.rcsb.org/rcsbsearch/v2/query', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        body: JSON.stringify({
          query: { type: 'terminal', service: 'full_text', parameters: { value } },
          return_type: 'entry',
          request_options: { paginate: { start: (page - 1) * perPage, rows: perPage } },
        }),
        signal: controller.signal,
      });
      if (!r1.ok) {
        clearTimeout(timeout);
        res.status(502).json({ totalCount: 0, items: [], error: `RCSB PDB HTTP ${r1.status}` });
        return;
      }
      const j1 = (await r1.json()) as { total_count?: number; result_set?: Array<{ identifier?: string }> };
      const ids = (j1.result_set || []).map((x) => x.identifier).filter((x): x is string => Boolean(x));
      const details = await Promise.all(
        ids.slice(0, 10).map(async (id) => {
          try {
            const r2 = await fetch(`https://data.rcsb.org/rest/v1/core/entry/${encodeURIComponent(id)}`, { signal: controller.signal });
            if (!r2.ok) return null;
            const d = (await r2.json()) as {
              struct?: { title?: string };
              rcsb_accession_info?: { initial_release_date?: string };
              rcsb_primary_citation?: {
                title?: string;
                rcsb_authors?: string[];
                rcsb_journal_abbrev?: string;
                pdbx_database_id_DOI?: string;
                year?: number;
              };
            };
            const cit = d.rcsb_primary_citation;
            const doi = cit?.pdbx_database_id_DOI;
            return {
              id,
              title: String(cit?.title || d.struct?.title || id).trim(),
              summary: d.struct?.title ? `Estrutura PDB ${id}: ${d.struct.title}` : '',
              authors: (cit?.rcsb_authors || []).filter(Boolean).slice(0, 8),
              published: cit?.year ? String(cit.year) : String(d.rcsb_accession_info?.initial_release_date || '').slice(0, 10),
              doi,
              landingUrl: doi ? `https://doi.org/${doi}` : `https://www.rcsb.org/structure/${encodeURIComponent(id)}`,
              keywords: ['PDB', 'Biologia Estrutural', id],
              journal: cit?.rcsb_journal_abbrev || 'RCSB Protein Data Bank',
            };
          } catch {
            return null;
          }
        }),
      );
      clearTimeout(timeout);
      const items = details.filter((x): x is NonNullable<typeof x> => Boolean(x));
      res.json({ totalCount: Number(j1.total_count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar RCSB PDB.' });
    }
  });

  app.post('/api/repos/gutendex_books', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const search = rawQuery || 'science';
    const startIndex = (page - 1) * 25 + 1;
    const decodeXml = (val: string) =>
      val
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
        .trim();

    const opdsUrl = new URL('https://www.gutenberg.org/ebooks/search/');
    opdsUrl.searchParams.set('query', search);
    opdsUrl.searchParams.set('format', 'opds');
    opdsUrl.searchParams.set('start_index', String(startIndex));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const upstream = await fetch(opdsUrl.toString(), {
        headers: {
          Accept: 'application/atom+xml, application/xml, text/xml',
          'User-Agent': 'WazzimaGiyggAcademico/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Project Gutenberg HTTP ${upstream.status}` });
        return;
      }
      const xml = (await upstream.text()).replace(/href="data:image[^"]*"/g, '');
      const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map((m) => m[1]);
      const items = entries
        .map((entry) => {
          const idMatch = entry.match(/<id>[^<]*\/ebooks\/(\d+)\.opds<\/id>/);
          const titleMatch = entry.match(/<title>([\s\S]*?)<\/title>/);
          const authorMatch = entry.match(/<content[^>]*>([\s\S]*?)<\/content>/);
          const id = idMatch ? idMatch[1] : '';
          const title = titleMatch ? decodeXml(titleMatch[1]) : '';
          const authorRaw = authorMatch ? decodeXml(authorMatch[1]) : '';
          if (!id || !title) return null;
          return {
            id,
            title,
            summary: authorRaw ? `Obra de domínio público por ${authorRaw} no Project Gutenberg.` : 'Obra de domínio público no Project Gutenberg.',
            authors: authorRaw
              ? authorRaw
                  .split(/;\s*|\s+and\s+/i)
                  .map((a) => a.trim())
                  .filter(Boolean)
                  .slice(0, 8)
              : [],
            published: '',
            landingUrl: `https://www.gutenberg.org/ebooks/${encodeURIComponent(id)}`,
            keywords: ['Domínio Público', 'Project Gutenberg', 'OPDS'],
            journal: 'Project Gutenberg (OPDS)',
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x))
        .slice(0, perPage);
      const totalMatch = xml.match(/<opensearch:totalResults>(\d+)<\/opensearch:totalResults>/);
      const totalCount = totalMatch ? Number(totalMatch[1]) : items.length === perPage ? page * 25 + 25 : (page - 1) * 25 + items.length;
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Project Gutenberg.' });
    }
  });

  interface RobotsGroup {
    userAgents: string[];
    allow: string[];
    disallow: string[];
    crawlDelay?: number;
  }

  function parseRobotsTxtContent(raw: string): { groups: RobotsGroup[]; sitemaps: string[] } {
    const groups: RobotsGroup[] = [];
    const sitemaps: string[] = [];
    let currentGroup: RobotsGroup | null = null;
    let sawRuleInGroup = false;

    const lines = raw.split(/\r?\n/).slice(0, 2000);
    for (const rawLine of lines) {
      const noComment = rawLine.replace(/#.*$/, '').trim();
      if (!noComment) continue;
      const colonIdx = noComment.indexOf(':');
      if (colonIdx <= 0) continue;

      const field = noComment.slice(0, colonIdx).trim().toLowerCase();
      const value = noComment.slice(colonIdx + 1).trim();

      if (field === 'user-agent') {
        if (!currentGroup || sawRuleInGroup) {
          currentGroup = { userAgents: [], allow: [], disallow: [] };
          groups.push(currentGroup);
          sawRuleInGroup = false;
        }
        if (value) {
          currentGroup.userAgents.push(value);
        }
      } else if (field === 'allow') {
        if (!currentGroup) {
          currentGroup = { userAgents: ['*'], allow: [], disallow: [] };
          groups.push(currentGroup);
        }
        sawRuleInGroup = true;
        if (value) currentGroup.allow.push(value);
      } else if (field === 'disallow') {
        if (!currentGroup) {
          currentGroup = { userAgents: ['*'], allow: [], disallow: [] };
          groups.push(currentGroup);
        }
        sawRuleInGroup = true;
        currentGroup.disallow.push(value);
      } else if (field === 'crawl-delay') {
        if (!currentGroup) {
          currentGroup = { userAgents: ['*'], allow: [], disallow: [] };
          groups.push(currentGroup);
        }
        sawRuleInGroup = true;
        const parsedDelay = Number(value);
        if (Number.isFinite(parsedDelay) && parsedDelay >= 0) {
          currentGroup.crawlDelay = parsedDelay;
        }
      } else if (field === 'sitemap') {
        if (/^https?:\/\//i.test(value) && !sitemaps.includes(value)) {
          sitemaps.push(value);
        }
      }
    }
    return { groups, sitemaps };
  }

  function matchesRobotsPattern(testPath: string, pattern: string): boolean {
    if (!pattern) return false;
    const escaped = pattern
      .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*');
    const anchoredEnd = pattern.endsWith('$') ? escaped.slice(0, -2) + '$' : escaped;
    try {
      const regex = new RegExp(`^${anchoredEnd}`);
      return regex.test(testPath);
    } catch {
      return testPath.startsWith(pattern);
    }
  }

  function evaluateRobotsAccess(
    groups: RobotsGroup[],
    targetAgent: string,
    targetPath: string,
  ): { allowed: boolean; matchedAgent: string | null; matchedRule: string | null } {
    const cleanAgent = (targetAgent || '*').toLowerCase();
    const cleanPath = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;

    let bestGroup: RobotsGroup | null = null;
    let bestAgentMatchLen = -1;

    for (const grp of groups) {
      for (const ua of grp.userAgents) {
        const uaLower = ua.toLowerCase();
        if (uaLower === '*') {
          if (bestAgentMatchLen < 1) {
            bestGroup = grp;
            bestAgentMatchLen = 1;
          }
        } else if (cleanAgent.includes(uaLower) && uaLower.length > bestAgentMatchLen) {
          bestGroup = grp;
          bestAgentMatchLen = uaLower.length;
        }
      }
    }

    if (!bestGroup) {
      return { allowed: true, matchedAgent: null, matchedRule: null };
    }

    let longestAllow = -1;
    let allowRule: string | null = null;
    for (const rule of bestGroup.allow) {
      if (rule && matchesRobotsPattern(cleanPath, rule) && rule.length > longestAllow) {
        longestAllow = rule.length;
        allowRule = `Allow: ${rule}`;
      }
    }

    let longestDisallow = -1;
    let disallowRule: string | null = null;
    for (const rule of bestGroup.disallow) {
      if (rule && matchesRobotsPattern(cleanPath, rule) && rule.length > longestDisallow) {
        longestDisallow = rule.length;
        disallowRule = `Disallow: ${rule}`;
      }
    }

    if (longestDisallow > longestAllow) {
      return {
        allowed: false,
        matchedAgent: bestGroup.userAgents.join(', '),
        matchedRule: disallowRule,
      };
    }

    return {
      allowed: true,
      matchedAgent: bestGroup.userAgents.join(', '),
      matchedRule: allowRule,
    };
  }

  app.get('/robots.txt', async (_req: Request, res: Response) => {
    const settingsObj = await loadServerSystemSettings();
    res.setHeader('Cache-Control', 'no-store');
    res.type('text/plain; charset=utf-8').send(buildSiteRobotsTxt(settingsObj));
  });

  app.get('/sitemap.xml', (_req: Request, res: Response) => {
    const base = 'https://cientifico.wazzimagiygg.com';
    const urls = [
      { loc: `${base}/`, priority: '1.0', changefreq: 'daily' },
      { loc: `${base}/?page=articles`, priority: '0.9', changefreq: 'daily' },
      { loc: `${base}/?page=metrics`, priority: '0.7', changefreq: 'weekly' },
      { loc: `${base}/?page=privacy`, priority: '0.5', changefreq: 'monthly' },
    ];
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      ...urls.map(
        (u) =>
          `  <url><loc>${u.loc}</loc><changefreq>${u.changefreq}</changefreq><priority>${u.priority}</priority></url>`,
      ),
      '</urlset>',
    ].join('\n');
    res.type('application/xml; charset=utf-8').send(xml);
  });

  app.post('/api/robots/search', async (req: Request, res: Response) => {
    const rawTarget = typeof req.body?.domainOrUrl === 'string' ? req.body.domainOrUrl.trim().slice(0, 300) : '';
    const testPath = typeof req.body?.testPath === 'string' && req.body.testPath.trim()
      ? req.body.testPath.trim().slice(0, 200)
      : '/';
    const testAgent = typeof req.body?.testAgent === 'string' && req.body.testAgent.trim()
      ? req.body.testAgent.trim().slice(0, 80)
      : 'Googlebot-Scholar';

    if (!rawTarget) {
      res.status(400).json({ error: 'Informe um domínio ou URL pública para buscar o robots.txt.' });
      return;
    }

    const normalizedLower = rawTarget.toLowerCase();
    if (normalizedLower === 'local' || normalizedLower === 'self') {
      const settingsObj = await loadServerSystemSettings();
      const dynamicRobots = buildSiteRobotsTxt(settingsObj);
      const parsed = parseRobotsTxtContent(dynamicRobots);
      res.json({
        targetRobotsUrl: 'https://cientifico.wazzimagiygg.com/robots.txt',
        finalUrl: 'https://cientifico.wazzimagiygg.com/robots.txt',
        status: 200,
        found: true,
        rawText: dynamicRobots,
        groups: parsed.groups,
        sitemaps: parsed.sitemaps,
        summary: {
          allowsGooglebot: evaluateRobotsAccess(parsed.groups, 'Googlebot', testPath).allowed,
          allowsScholarBot: evaluateRobotsAccess(parsed.groups, 'Googlebot-Scholar', testPath).allowed,
          hasWildcardDisallowAll: parsed.groups.some(
            (g) => g.userAgents.includes('*') && g.disallow.includes('/'),
          ),
        },
        pathEvaluation: evaluateRobotsAccess(parsed.groups, testAgent, testPath),
      });
      return;
    }

    let targetRobotsUrl = '';
    try {
      const withScheme = /^https?:\/\//i.test(rawTarget) ? rawTarget : `https://${rawTarget}`;
      const parsedUrl = new URL(withScheme);
      targetRobotsUrl = `${parsedUrl.origin}/robots.txt`;
    } catch {
      res.status(400).json({ error: 'Domínio ou URL inválida para consulta de robots.txt.' });
      return;
    }

    try {
      const { finalUrl, html: rawBody, status } = await fetchPublicHtml(targetRobotsUrl);
      const found = status >= 200 && status < 300 && rawBody.trim().length > 0 && !/<!doctype\s+html/i.test(rawBody.slice(0, 200));
      const cleanText = found ? rawBody.slice(0, 120_000) : '';
      const parsed = parseRobotsTxtContent(cleanText);

      res.json({
        targetRobotsUrl,
        finalUrl,
        status,
        found,
        rawText: cleanText,
        groups: parsed.groups,
        sitemaps: parsed.sitemaps,
        summary: {
          allowsGooglebot: evaluateRobotsAccess(parsed.groups, 'Googlebot', testPath).allowed,
          allowsScholarBot: evaluateRobotsAccess(parsed.groups, 'Googlebot-Scholar', testPath).allowed,
          hasWildcardDisallowAll: parsed.groups.some(
            (g) => g.userAgents.includes('*') && g.disallow.includes('/'),
          ),
        },
        pathEvaluation: evaluateRobotsAccess(parsed.groups, testAgent, testPath),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Não foi possível buscar o arquivo robots.txt deste domínio.',
      });
    }
  });

  // Shared Admin System Settings persistence & Firebase Admin Token verification
  const FIREBASE_PROJECT_ID = 'wzzm-ce3fc';
  const FIREBASE_ADMIN_UIDS = new Set([
    'sZxfMuOBPbXdR8nttVPXIN8QOOl1',
    '6aPqWVh8JVYL5NqEb78iDGPD7dH3',
  ]);
  const ALLOWED_THEMES = new Set([
    'light',
    'dark',
    'sepia',
    'win95',
    'winxp',
    'winme',
    'google',
    'wikidiota',
    'stardew',
    'maintenance',
  ]);
  const ALLOWED_SOURCES = new Set([
    'unified',
    'local',
    'scholar',
    'scielo',
    'global',
    'epmc',
    'doaj',
    'crossref',
    'arxiv',
    'zenodo',
    'plos',
    'hal',
  ]);
  let cachedCerts: Record<string, string> = {};
  let cachedCertsExpiresAt = 0;

  async function getFirebasePublicCerts(): Promise<Record<string, string>> {
    if (Date.now() < cachedCertsExpiresAt && Object.keys(cachedCerts).length > 0) {
      return cachedCerts;
    }
    const resp = await fetch(
      'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
    );
    if (!resp.ok) {
      throw new Error('Não foi possível obter chaves públicas de autenticação.');
    }
    const maxAgeMatch = /max-age=(\d+)/i.exec(resp.headers.get('cache-control') || '');
    const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3_600_000;
    const certs = (await resp.json()) as Record<string, string>;
    cachedCerts = certs;
    cachedCertsExpiresAt = Date.now() + Math.max(60_000, ttlMs);
    return certs;
  }

  async function verifyFirebaseAdminBearer(
    authHeader: string | undefined,
  ): Promise<{ uid: string; email?: string }> {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new Error('Token de autenticação ausente.');
    }
    const token = authHeader.slice(7).trim();
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new Error('Formato de token inválido.');
    }
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      sub?: string;
      exp?: number;
      iat?: number;
      email?: string;
    };

    if (header.alg !== 'RS256' || !header.kid) {
      throw new Error('Cabeçalho criptográfico inválido.');
    }
    const nowSec = Math.floor(Date.now() / 1000);
    if (
      payload.aud !== FIREBASE_PROJECT_ID ||
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      typeof payload.exp !== 'number' ||
      payload.exp <= nowSec ||
      typeof payload.iat !== 'number' ||
      payload.iat > nowSec + 300 ||
      !payload.sub
    ) {
      throw new Error('Sessão expirada ou inválida.');
    }

    const certs = await getFirebasePublicCerts();
    const cert = certs[header.kid];
    if (!cert) {
      throw new Error('Chave pública de assinatura não encontrada.');
    }
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    if (!verifier.verify(cert, sigB64, 'base64url')) {
      throw new Error('Assinatura do token inválida.');
    }

    if (!FIREBASE_ADMIN_UIDS.has(payload.sub)) {
      throw new Error('Acesso restrito a administradores.');
    }
    return { uid: payload.sub, email: payload.email };
  }

  function sanitizeIncomingSystemSettings(raw: unknown): Record<string, unknown> {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new Error('Payload de configurações inválido.');
    }
    const body = raw as Record<string, unknown>;
    const nextExtStates: Record<string, boolean> = {};
    if (body.extensionStates && typeof body.extensionStates === 'object' && !Array.isArray(body.extensionStates)) {
      for (const [k, v] of Object.entries(body.extensionStates as Record<string, unknown>)) {
        if (/^ext_[a-z0-9_]{2,40}$/.test(k) && typeof v === 'boolean') {
          nextExtStates[k] = v;
        }
      }
    }

    let safePrefix = 'https://wazzimagiygg.com/rv/?uid=';
    if (typeof body.externalRedirectPrefix === 'string') {
      const candidate = body.externalRedirectPrefix.trim();
      try {
        const parsed = new URL(candidate);
        if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password) {
          safePrefix = candidate.slice(0, 300);
        }
      } catch {
        // Keep safe default
      }
    }

    return {
      version: typeof body.version === 'string' ? body.version.slice(0, 24) : 'WAD.08',
      strictBootGate: typeof body.strictBootGate === 'boolean' ? body.strictBootGate : true,
      simulateBootFailure: typeof body.simulateBootFailure === 'boolean' ? body.simulateBootFailure : false,
      realtimeStreamingUnified:
        typeof body.realtimeStreamingUnified === 'boolean' ? body.realtimeStreamingUnified : true,
      realtimeFirestoreSync:
        typeof body.realtimeFirestoreSync === 'boolean' ? body.realtimeFirestoreSync : true,
      autoRunDuplicateBotsOnLoad:
        typeof body.autoRunDuplicateBotsOnLoad === 'boolean' ? body.autoRunDuplicateBotsOnLoad : true,
      autoOpenAccessOnlyDefault:
        typeof body.autoOpenAccessOnlyDefault === 'boolean' ? body.autoOpenAccessOnlyDefault : false,
      defaultDataSource:
        typeof body.defaultDataSource === 'string' && ALLOWED_SOURCES.has(body.defaultDataSource)
          ? body.defaultDataSource
          : 'unified',
      defaultTheme:
        typeof body.defaultTheme === 'string' && ALLOWED_THEMES.has(body.defaultTheme)
          ? body.defaultTheme
          : 'light',
      unifiedMaxPerRepo:
        typeof body.unifiedMaxPerRepo === 'number' &&
        Number.isFinite(body.unifiedMaxPerRepo) &&
        body.unifiedMaxPerRepo >= 2 &&
        body.unifiedMaxPerRepo <= 12
          ? Math.round(body.unifiedMaxPerRepo)
          : 5,
      externalRedirectPrefix: safePrefix,
      extensionStates: nextExtStates,
      extensionOverrides:
        body.extensionOverrides &&
        typeof body.extensionOverrides === 'object' &&
        !Array.isArray(body.extensionOverrides)
          ? body.extensionOverrides
          : {},
      customExtensionApps: Array.isArray(body.customExtensionApps)
        ? body.customExtensionApps.slice(0, 40)
        : [],
      untrustedArticles: Array.isArray(body.untrustedArticles)
        ? (() => {
            const seen = new Set<string>();
            const clean: Record<string, unknown>[] = [];
            for (const entry of body.untrustedArticles) {
              if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
              const obj = entry as Record<string, unknown>;
              const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 160) : '';
              const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 300) : '';
              if (!id || !title || seen.has(id)) continue;
              seen.add(id);
              let safeUrl: string | undefined;
              if (typeof obj.originalUrl === 'string' && obj.originalUrl.trim()) {
                try {
                  const parsed = new URL(obj.originalUrl.trim());
                  if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password) {
                    safeUrl = obj.originalUrl.trim().slice(0, 500);
                  }
                } catch {
                  safeUrl = undefined;
                }
              }
              const item: Record<string, unknown> = {
                id,
                title,
                reason:
                  typeof obj.reason === 'string' && obj.reason.trim()
                    ? obj.reason.trim().slice(0, 500)
                    : 'Marcado como não confiável pela administração.',
                flaggedAt:
                  typeof obj.flaggedAt === 'string' && Number.isFinite(Date.parse(obj.flaggedAt))
                    ? obj.flaggedAt
                    : new Date().toISOString(),
              };
              if (typeof obj.sourceRepo === 'string' && obj.sourceRepo.trim()) item.sourceRepo = obj.sourceRepo.trim().slice(0, 120);
              if (typeof obj.doi === 'string' && obj.doi.trim()) item.doi = obj.doi.trim().toLowerCase().slice(0, 160);
              if (typeof obj.openAlexId === 'string' && obj.openAlexId.trim()) item.openAlexId = obj.openAlexId.trim().toLowerCase().slice(0, 120);
              if (typeof obj.pmid === 'string' && obj.pmid.trim()) item.pmid = obj.pmid.trim().toLowerCase().slice(0, 64);
              if (safeUrl) item.originalUrl = safeUrl;
              if (typeof obj.uid === 'string' && obj.uid.trim()) item.uid = obj.uid.trim().slice(0, 160);
              if (typeof obj.articleId === 'string' && obj.articleId.trim()) item.articleId = obj.articleId.trim().slice(0, 160);
              if (Array.isArray(obj.authors)) {
                const authors = obj.authors
                  .map((a) => (typeof a === 'string' ? a.trim().slice(0, 100) : ''))
                  .filter(Boolean)
                  .slice(0, 10);
                if (authors.length > 0) item.authors = authors;
              }
              if (typeof obj.year === 'string' && /^\d{4}$/.test(obj.year.trim())) item.year = obj.year.trim();
              if (typeof obj.flaggedByEmail === 'string' && obj.flaggedByEmail.trim()) {
                item.flaggedByEmail = obj.flaggedByEmail.trim().slice(0, 120);
              }
              clean.push(item);
              if (clean.length >= 500) break;
            }
            return clean;
          })()
        : [],
      updatedAt: new Date().toISOString(),
      updatedByEmail: typeof body.updatedByEmail === 'string' ? body.updatedByEmail.slice(0, 120) : undefined,
    };
  }

  app.get('/api/system/settings', async (_req: Request, res: Response) => {
    const settings = await loadServerSystemSettings();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ settings });
  });

  app.post('/api/system/settings', async (req: Request, res: Response) => {
    let adminInfo: { uid: string; email?: string };
    try {
      adminInfo = await verifyFirebaseAdminBearer(req.headers.authorization);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não autorizado.';
      const status = msg.includes('restrito') ? 403 : 401;
      res.status(status).json({ error: msg });
      return;
    }

    try {
      const sanitized = sanitizeIncomingSystemSettings(req.body);
      sanitized.updatedByEmail = adminInfo.email || sanitized.updatedByEmail;
      await saveServerSystemSettings(sanitized);
      res.json({ ok: true, settings: sanitized });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Erro ao salvar configurações.' });
    }
  });

  // Registro limitado por taxa de erros ocorridos em consultas diretas do navegador (sem leitura de logs)
  app.post('/api/repo-errors/report', async (req: Request, res: Response) => {
    const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
      .split(',')[0]
      .trim();
    const now = Date.now();
    const bucket = repoReportRateMap.get(clientIp);
    if (!bucket || now >= bucket.resetAt) {
      repoReportRateMap.set(clientIp, { count: 1, resetAt: now + 60_000 });
    } else if (bucket.count >= 25) {
      res.status(429).json({ ok: false, error: 'Limite de relatos de erro excedido.' });
      return;
    } else {
      bucket.count += 1;
    }
    if (repoReportRateMap.size > 2000) {
      for (const [ip, b] of repoReportRateMap.entries()) {
        if (now >= b.resetAt) repoReportRateMap.delete(ip);
      }
    }

    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : null;
    if (!body) {
      res.status(400).json({ ok: false, error: 'Payload inválido.' });
      return;
    }

    const repoId = typeof body.repoId === 'string' ? body.repoId.trim() : '';
    const errorMessage = typeof body.errorMessage === 'string' ? body.errorMessage.trim() : '';
    if (!/^[a-zA-Z0-9_.-]{2,80}$/.test(repoId) || !errorMessage) {
      res.status(400).json({ ok: false, error: 'Dados de erro inválidos.' });
      return;
    }

    const statusCode = typeof body.statusCode === 'number' && Number.isFinite(body.statusCode) ? body.statusCode : undefined;
    const durationMs = typeof body.durationMs === 'number' && Number.isFinite(body.durationMs) ? body.durationMs : undefined;
    const pageNum = Number(body.page);

    await recordRepoErrorLog({
      repoId,
      repoLabel: typeof body.repoLabel === 'string' ? body.repoLabel : undefined,
      source: 'client',
      queryText: typeof body.queryText === 'string' ? body.queryText : '',
      statusCode,
      errorMessage,
      durationMs,
      page: Number.isInteger(pageNum) && pageNum >= 1 ? pageNum : undefined,
      scope: typeof body.scope === 'string' ? body.scope : undefined,
      method: typeof body.method === 'string' ? body.method : 'direct',
    });

    res.json({ ok: true });
  });

  // Leitura e gestão de logs de erro — ESTRITAMENTE restrito a administradores autenticados
  app.get('/api/admin/repo-errors', async (req: Request, res: Response) => {
    try {
      await verifyFirebaseAdminBearer(req.headers.authorization);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não autorizado.';
      const status = msg.includes('restrito') ? 403 : 401;
      res.status(status).json({ error: msg });
      return;
    }

    const allLogs = await loadRepoErrorLogs();
    const repoFilter = sanitizeLogText(req.query.repoId, 80).toLowerCase();
    const sourceFilter = req.query.source === 'server' || req.query.source === 'client' ? req.query.source : '';
    const statusFilter = typeof req.query.statusCode === 'string' && req.query.statusCode.trim() ? Number(req.query.statusCode) : NaN;
    const textFilter = sanitizeLogText(req.query.q, 120).toLowerCase();
    const rawLimit = Number(req.query.limit);
    const limit = Number.isInteger(rawLimit) && rawLimit >= 1 && rawLimit <= MAX_REPO_ERROR_LOGS ? rawLimit : 200;

    const filtered = allLogs.filter((entry) => {
      if (repoFilter && entry.repoId.toLowerCase() !== repoFilter) return false;
      if (sourceFilter && entry.source !== sourceFilter) return false;
      if (!Number.isNaN(statusFilter) && entry.statusCode !== statusFilter) return false;
      if (textFilter) {
        const hay = `${entry.repoId} ${entry.repoLabel || ''} ${entry.queryText} ${entry.errorMessage} ${entry.method || ''}`.toLowerCase();
        if (!hay.includes(textFilter)) return false;
      }
      return true;
    });

    const nowMs = Date.now();
    const dayAgoMs = nowMs - 86_400_000;
    const repoCounts = new Map<string, { repoId: string; repoLabel?: string; count: number; lastAt: string }>();
    let serverCount = 0;
    let clientCount = 0;
    let last24hCount = 0;

    for (const entry of allLogs) {
      if (entry.source === 'client') clientCount += 1;
      else serverCount += 1;
      const tMs = Date.parse(entry.timestamp);
      if (Number.isFinite(tMs) && tMs >= dayAgoMs) last24hCount += 1;
      const existing = repoCounts.get(entry.repoId);
      if (existing) {
        existing.count += 1;
      } else {
        repoCounts.set(entry.repoId, {
          repoId: entry.repoId,
          repoLabel: entry.repoLabel,
          count: 1,
          lastAt: entry.timestamp,
        });
      }
    }

    const topRepos = [...repoCounts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      logs: filtered.slice(0, limit),
      totalCount: filtered.length,
      totalStored: allLogs.length,
      summary: {
        total: allLogs.length,
        serverCount,
        clientCount,
        last24hCount,
        uniqueRepos: repoCounts.size,
        topRepos,
      },
    });
  });

  app.delete('/api/admin/repo-errors', async (req: Request, res: Response) => {
    try {
      await verifyFirebaseAdminBearer(req.headers.authorization);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não autorizado.';
      const status = msg.includes('restrito') ? 403 : 401;
      res.status(status).json({ error: msg });
      return;
    }

    const list = await loadRepoErrorLogs();
    const removedCount = list.length;
    cachedRepoErrorLogs = [];
    flushRepoErrorLogsToDisk(true);
    res.json({ ok: true, removedCount });
  });

  app.delete('/api/admin/repo-errors/:id', async (req: Request, res: Response) => {
    try {
      await verifyFirebaseAdminBearer(req.headers.authorization);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não autorizado.';
      const status = msg.includes('restrito') ? 403 : 401;
      res.status(status).json({ error: msg });
      return;
    }

    const targetId = sanitizeLogText(req.params.id, 80);
    const list = await loadRepoErrorLogs();
    const next = list.filter((item) => item.id !== targetId);
    if (next.length === list.length) {
      res.status(404).json({ ok: false, error: 'Registro de erro não encontrado.' });
      return;
    }
    cachedRepoErrorLogs = next;
    flushRepoErrorLogsToDisk(true);
    res.json({ ok: true });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
