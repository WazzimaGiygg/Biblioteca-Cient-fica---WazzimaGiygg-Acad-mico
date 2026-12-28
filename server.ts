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

  app.post('/api/repos/ebi_pride', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const keyword = rawQuery || 'cancer';
    const targetUrl = new URL('https://www.ebi.ac.uk/pride/ws/archive/v2/search/projects');
    targetUrl.searchParams.set('keyword', keyword);
    targetUrl.searchParams.set('pageSize', String(perPage));
    targetUrl.searchParams.set('page', String(page - 1));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `PRIDE HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as Array<{
        accession?: string;
        title?: string;
        projectDescription?: string;
        doi?: string;
        publicationDate?: string;
        submitters?: string[];
        keywords?: string[];
        affiliations?: string[];
      }>;
      const list = Array.isArray(data) ? data : [];
      const items = list
        .filter((p) => Boolean(p?.accession && p?.title))
        .slice(0, perPage)
        .map((p) => {
          const acc = String(p.accession || '').trim();
          const doi = typeof p.doi === 'string' && p.doi.trim() ? p.doi.trim() : undefined;
          return {
            id: acc,
            title: String(p.title || acc).trim(),
            summary: String(p.projectDescription || '').replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: Array.isArray(p.submitters) ? p.submitters.map(String).filter(Boolean).slice(0, 8) : [],
            published: String(p.publicationDate || '').slice(0, 10),
            doi,
            landingUrl: `https://www.ebi.ac.uk/pride/archive/projects/${encodeURIComponent(acc)}`,
            keywords: Array.isArray(p.keywords) ? p.keywords.map(String).filter(Boolean).slice(0, 6) : ['Proteomics', 'PRIDE'],
            journal: p.affiliations?.[0] ? `PRIDE Archive — ${p.affiliations[0]}` : 'PRIDE Proteomics Archive (EMBL-EBI)',
          };
        });
      const totalCount = items.length === perPage ? page * perPage + perPage : (page - 1) * perPage + items.length;
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar PRIDE Archive.' });
    }
  });

  app.post('/api/repos/ebi_ols4', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'diabetes';
    const targetUrl = new URL('https://www.ebi.ac.uk/ols4/api/search');
    targetUrl.searchParams.set('q', q);
    targetUrl.searchParams.set('rows', String(perPage));
    targetUrl.searchParams.set('start', String((page - 1) * perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `OLS4 HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        response?: {
          numFound?: number;
          docs?: Array<{
            iri?: string;
            ontology_name?: string;
            short_form?: string;
            obo_id?: string;
            label?: string;
            description?: string[];
            type?: string;
          }>;
        };
      };
      const docs = data.response?.docs || [];
      const items = docs
        .filter((d) => Boolean(d?.label))
        .slice(0, perPage)
        .map((d) => {
          const id = String(d.obo_id || d.short_form || d.iri || '');
          const ont = String(d.ontology_name || 'ontology').trim();
          const desc = Array.isArray(d.description) && d.description[0] ? d.description[0] : '';
          return {
            id,
            title: String(d.label || id).trim(),
            summary: desc
              ? String(desc).replace(/\s+/g, ' ').trim().slice(0, 800)
              : `Termo ontológico (${id}) registrado na ontologia ${ont.toUpperCase()} via EMBL-EBI OLS4.`,
            authors: [`EMBL-EBI Ontology: ${ont.toUpperCase()}`],
            published: '',
            landingUrl:
              d.iri && /^https?:\/\//i.test(d.iri)
                ? `https://www.ebi.ac.uk/ols4/ontologies/${encodeURIComponent(ont)}/classes/${encodeURIComponent(encodeURIComponent(d.iri))}`
                : `https://www.ebi.ac.uk/ols4/search?q=${encodeURIComponent(q)}`,
            keywords: [ont.toUpperCase(), d.type || 'class', 'Ontology'].filter(Boolean).slice(0, 5),
            journal: `EMBL-EBI OLS4 (${ont.toUpperCase()})`,
          };
        });
      res.json({ totalCount: Number(data.response?.numFound || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI OLS4.' });
    }
  });

  app.post('/api/repos/ebi_interpro', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const search = rawQuery || 'kinase';
    const targetUrl = new URL('https://www.ebi.ac.uk/interpro/api/entry/interpro/');
    targetUrl.searchParams.set('search', search);
    targetUrl.searchParams.set('page_size', String(perPage));
    targetUrl.searchParams.set('page', String(page));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `InterPro HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          metadata?: {
            accession?: string;
            name?: string;
            type?: string;
            source_database?: string;
            go_terms?: Array<{ identifier?: string; name?: string }>;
          };
        }>;
      };
      const items = (data.results || [])
        .map((r) => r?.metadata)
        .filter((m): m is NonNullable<typeof m> => Boolean(m?.accession && m?.name))
        .slice(0, perPage)
        .map((m) => {
          const acc = String(m.accession || '').trim();
          const goNames = (m.go_terms || []).map((g) => g?.name).filter(Boolean).slice(0, 5);
          return {
            id: acc,
            title: `${String(m.name || acc).trim()} (${acc})`,
            summary: goNames.length
              ? `Entrada InterPro (${m.type || 'entry'}). Termos Gene Ontology: ${goNames.join('; ')}.`
              : `Família/domínio proteico classificado no InterPro (${m.type || 'entry'}).`,
            authors: ['EMBL-EBI InterPro Consortium'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/interpro/entry/InterPro/${encodeURIComponent(acc)}/`,
            keywords: [acc, m.type || 'domain', ...(m.go_terms || []).map((g) => String(g?.identifier || '')).filter(Boolean)].slice(0, 6),
            journal: 'InterPro Protein Families (EMBL-EBI)',
          };
        });
      res.json({ totalCount: Number(data.count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar InterPro.' });
    }
  });

  app.post('/api/repos/europe_pmc_pat', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const term = rawQuery || 'battery';
    const targetUrl = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
    targetUrl.searchParams.set('query', `SRC:PAT AND (${term})`);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('pageSize', String(perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Europe PMC Patents HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        resultList?: {
          result?: Array<{
            id?: string;
            title?: string;
            authorString?: string;
            pubYear?: string;
            firstPublicationDate?: string;
            abstractText?: string;
            citedByCount?: number;
          }>;
        };
      };
      const items = (data.resultList?.result || [])
        .filter((r) => Boolean(r?.id && r?.title))
        .slice(0, perPage)
        .map((r) => {
          const id = String(r.id || '').trim();
          const authors = r.authorString
            ? r.authorString.split(',').map((a) => a.trim()).filter(Boolean).slice(0, 8)
            : [];
          return {
            id,
            title: String(r.title || id).replace(/<[^>]+>/g, '').trim(),
            summary: r.abstractText
              ? String(r.abstractText).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 800)
              : `Patente indexada no Europe PMC (${id}).`,
            authors,
            published: String(r.firstPublicationDate || r.pubYear || '').slice(0, 10),
            landingUrl: `https://europepmc.org/article/PAT/${encodeURIComponent(id)}`,
            keywords: ['Patente', 'EPO/USPTO', id],
            journal: 'Europe PMC Patents',
            ...(typeof r.citedByCount === 'number' ? { citedByCount: r.citedByCount } : {}),
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Europe PMC Patents.' });
    }
  });

  app.post('/api/repos/uniprot_kb', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'insulin';
    const targetUrl = new URL('https://rest.uniprot.org/uniprotkb/search');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('format', 'json');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `UniProtKB HTTP ${upstream.status}` });
        return;
      }
      const totalHeader = Number(upstream.headers.get('x-total-results') || '0');
      const data = (await upstream.json()) as {
        results?: Array<{
          primaryAccession?: string;
          uniProtkbId?: string;
          entryType?: string;
          proteinDescription?: {
            recommendedName?: { fullName?: { value?: string } };
            submissionNames?: Array<{ fullName?: { value?: string } }>;
          };
          organism?: { scientificName?: string; commonName?: string };
          entryAudit?: { firstPublicDate?: string };
          genes?: Array<{ geneName?: { value?: string } }>;
        }>;
      };
      const items = (data.results || [])
        .filter((r) => Boolean(r?.primaryAccession))
        .slice(0, perPage)
        .map((r) => {
          const acc = String(r.primaryAccession || '').trim();
          const protName =
            r.proteinDescription?.recommendedName?.fullName?.value ||
            r.proteinDescription?.submissionNames?.[0]?.fullName?.value ||
            r.uniProtkbId ||
            acc;
          const org = r.organism?.scientificName || '';
          const gene = r.genes?.[0]?.geneName?.value || '';
          return {
            id: acc,
            title: org ? `${protName} — ${org} (${acc})` : `${protName} (${acc})`,
            summary: `${r.entryType || 'UniProtKB'} · ID: ${r.uniProtkbId || acc}${gene ? ` · Gene: ${gene}` : ''}${org ? ` · Organismo: ${org}` : ''}.`,
            authors: ['UniProt Consortium (EMBL-EBI / SIB / PIR)'],
            published: String(r.entryAudit?.firstPublicDate || '').slice(0, 10),
            landingUrl: `https://www.uniprot.org/uniprotkb/${encodeURIComponent(acc)}/entry`,
            keywords: [acc, gene, org, 'UniProtKB'].filter(Boolean).slice(0, 6),
            journal: 'UniProtKB Swiss-Prot / TrEMBL',
          };
        });
      res.json({ totalCount: totalHeader > 0 ? totalHeader : items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar UniProtKB.' });
    }
  });

  app.post('/api/repos/doaj_journals', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'ecology';
    const targetUrl = new URL(`https://doaj.org/api/search/journals/${encodeURIComponent(q)}`);
    targetUrl.searchParams.set('pageSize', String(perPage));
    targetUrl.searchParams.set('page', String(page));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `DOAJ Journals HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        total?: number;
        results?: Array<{
          id?: string;
          last_updated?: string;
          bibjson?: {
            title?: string;
            eissn?: string;
            pissn?: string;
            publisher?: { name?: string; country?: string };
            ref?: { journal?: string };
            subject?: Array<{ term?: string }>;
            language?: string[];
            apc?: { has_apc?: boolean };
          };
        }>;
      };
      const items = (data.results || [])
        .filter((r) => Boolean(r?.bibjson?.title))
        .slice(0, perPage)
        .map((r) => {
          const b = r.bibjson!;
          const id = String(r.id || b.eissn || b.pissn || b.title || '');
          const issn = b.eissn || b.pissn || '';
          const pubName = b.publisher?.name || 'Editora em Acesso Aberto';
          const country = b.publisher?.country ? ` (${b.publisher.country})` : '';
          const apcText = b.apc?.has_apc === false ? 'Sem taxa APC' : b.apc?.has_apc === true ? 'Com APC' : '';
          return {
            id,
            title: String(b.title || id).trim(),
            summary: `Periódico de acesso aberto publicado por ${pubName}${country}${issn ? ` · ISSN: ${issn}` : ''}${apcText ? ` · ${apcText}` : ''}.`,
            authors: [pubName],
            published: String(r.last_updated || '').slice(0, 10),
            landingUrl:
              b.ref?.journal && /^https?:\/\//i.test(b.ref.journal)
                ? b.ref.journal
                : `https://doaj.org/toc/${encodeURIComponent(issn || id)}`,
            keywords: (b.subject || []).map((s) => String(s?.term || '')).filter(Boolean).slice(0, 6),
            journal: 'DOAJ Open Access Journals',
          };
        });
      res.json({ totalCount: Number(data.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar DOAJ Journals.' });
    }
  });

  app.post('/api/repos/ror_orgs', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'university';
    const targetUrl = new URL('https://api.ror.org/organizations');
    targetUrl.searchParams.set('query', query);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `ROR HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        number_of_results?: number;
        items?: Array<{
          id?: string;
          established?: number;
          types?: string[];
          names?: Array<{ value?: string; types?: string[] }>;
          links?: Array<{ type?: string; value?: string }>;
          locations?: Array<{ geonames_details?: { name?: string; country_name?: string } }>;
        }>;
      };
      const items = (data.items || [])
        .filter((o) => Boolean(o?.id))
        .slice(0, perPage)
        .map((o) => {
          const rorId = String(o.id || '').trim();
          const displayName =
            o.names?.find((n) => n.types?.includes('ror_display'))?.value ||
            o.names?.[0]?.value ||
            rorId;
          const loc = o.locations?.[0]?.geonames_details;
          const place = [loc?.name, loc?.country_name].filter(Boolean).join(', ');
          const website = o.links?.find((l) => l.type === 'website')?.value || rorId;
          return {
            id: rorId.split('/').pop() || rorId,
            title: String(displayName).trim(),
            summary: `Organização de pesquisa registrada no ROR (${rorId})${place ? ` · ${place}` : ''}${o.established ? ` · Fundada em ${o.established}` : ''}.`,
            authors: place ? [place] : ['Research Organization Registry'],
            published: o.established ? String(o.established) : '',
            landingUrl: /^https?:\/\//i.test(website) ? website : rorId,
            keywords: [...(o.types || []), loc?.country_name || '', 'ROR'].filter(Boolean).slice(0, 6),
            journal: 'ROR Research Organization Registry',
          };
        });
      res.json({ totalCount: Number(data.number_of_results || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar ROR.' });
    }
  });

  app.post('/api/repos/pubchem_ncbi', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 15 ? rawPerPage : 10;
    const term = rawQuery || 'aspirin';
    const headers = { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' };
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const fetchDesc = async (compoundName: string) => {
        const u = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(compoundName)}/description/JSON`;
        const r = await fetch(u, { headers, signal: controller.signal });
        if (!r.ok) return [];
        const d = (await r.json()) as {
          InformationList?: {
            Information?: Array<{
              CID?: number;
              Title?: string;
              Description?: string;
              DescriptionSourceName?: string;
            }>;
          };
        };
        const grouped = new Map<number, { cid: number; title: string; desc: string; source: string }>();
        for (const info of d.InformationList?.Information || []) {
          if (!info.CID) continue;
          const prev = grouped.get(info.CID) || {
            cid: info.CID,
            title: info.Title || compoundName,
            desc: '',
            source: info.DescriptionSourceName || 'PubChem NCBI',
          };
          if (info.Title && !prev.title) prev.title = info.Title;
          if (info.Description && !prev.desc) {
            prev.desc = info.Description;
            prev.source = info.DescriptionSourceName || prev.source;
          }
          grouped.set(info.CID, prev);
        }
        return [...grouped.values()];
      };

      let matches = await fetchDesc(term);
      if (matches.length === 0) {
        const autoUrl = `https://pubchem.ncbi.nlm.nih.gov/rest/autocomplete/compound/${encodeURIComponent(term)}/json?limit=${Math.min(perPage, 5)}`;
        const autoRes = await fetch(autoUrl, { headers, signal: controller.signal });
        if (autoRes.ok) {
          const autoData = (await autoRes.json()) as { dictionary_terms?: { compound?: string[] } };
          const candidates = (autoData.dictionary_terms?.compound || []).slice(0, Math.min(perPage, 5));
          const settled = await Promise.all(candidates.map((name) => fetchDesc(name).catch(() => [])));
          const seen = new Set<number>();
          for (const arr of settled) {
            for (const item of arr) {
              if (!seen.has(item.cid)) {
                seen.add(item.cid);
                matches.push(item);
              }
            }
          }
        }
      }
      clearTimeout(timeout);

      const items = matches.slice(0, perPage).map((m) => ({
        id: `CID-${m.cid}`,
        title: `${m.title} (PubChem CID ${m.cid})`,
        summary: m.desc
          ? String(m.desc).replace(/\s+/g, ' ').trim().slice(0, 800)
          : `Registro químico no PubChem NCBI (CID ${m.cid}).`,
        authors: [m.source || 'PubChem / NCBI (NIH)'],
        published: '',
        landingUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${m.cid}`,
        keywords: ['Química', 'PubChem', `CID ${m.cid}`],
        journal: 'PubChem Compounds (NCBI / NIH)',
      }));
      res.json({ totalCount: items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar PubChem.' });
    }
  });

  app.post('/api/repos/checklistbank_col', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'panthera';
    const targetUrl = new URL('https://api.checklistbank.org/dataset/3/nameusage/search');
    targetUrl.searchParams.set('q', q);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('offset', String((page - 1) * perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Catalogue of Life HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        total?: number;
        result?: Array<{
          id?: string;
          classification?: Array<{ rank?: string; name?: string }>;
          usage?: {
            label?: string;
            status?: string;
            name?: { scientificName?: string; authorship?: string; rank?: string };
          };
        }>;
      };
      const items = (data.result || [])
        .filter((r) => Boolean(r?.id && (r.usage?.label || r.usage?.name?.scientificName)))
        .slice(0, perPage)
        .map((r) => {
          const id = String(r.id || '').trim();
          const sciName = r.usage?.name?.scientificName || r.usage?.label || id;
          const rank = r.usage?.name?.rank || '';
          const lineage = (r.classification || []).map((c) => c?.name).filter(Boolean).slice(0, 6).join(' › ');
          return {
            id,
            title: String(r.usage?.label || sciName).trim(),
            summary: `Táxon ${r.usage?.status || 'catalogado'}${rank ? ` (${rank})` : ''}${lineage ? `. Classificação: ${lineage}` : ''}.`,
            authors: r.usage?.name?.authorship ? [r.usage.name.authorship] : ['Catalogue of Life'],
            published: '',
            landingUrl: `https://www.catalogueoflife.org/data/taxon/${encodeURIComponent(id)}`,
            keywords: ['Taxonomia', 'Biodiversidade', rank || 'taxon'].filter(Boolean),
            journal: 'Catalogue of Life (ChecklistBank)',
          };
        });
      res.json({ totalCount: Number(data.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Catalogue of Life.' });
    }
  });

  app.post('/api/repos/inaturalist_taxa', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'panthera';
    const targetUrl = new URL('https://api.inaturalist.org/v1/taxa');
    targetUrl.searchParams.set('q', q);
    targetUrl.searchParams.set('per_page', String(perPage));
    targetUrl.searchParams.set('page', String(page));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `iNaturalist HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        total_results?: number;
        results?: Array<{
          id?: number;
          name?: string;
          rank?: string;
          preferred_common_name?: string;
          observations_count?: number;
          wikipedia_url?: string;
          wikipedia_summary?: string;
        }>;
      };
      const items = (data.results || [])
        .filter((t) => Boolean(t?.id && t?.name))
        .slice(0, perPage)
        .map((t) => {
          const id = String(t.id || '');
          const common = t.preferred_common_name ? ` — ${t.preferred_common_name}` : '';
          const obs = typeof t.observations_count === 'number' ? ` · ${t.observations_count.toLocaleString('pt-BR')} observações` : '';
          return {
            id,
            title: `${String(t.name || '').trim()}${common}`,
            summary: t.wikipedia_summary
              ? String(t.wikipedia_summary).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 800)
              : `Registro taxonômico (${t.rank || 'taxon'})${obs} no iNaturalist.`,
            authors: ['iNaturalist Biodiversity Network'],
            published: '',
            landingUrl: `https://www.inaturalist.org/taxa/${encodeURIComponent(id)}`,
            keywords: ['Biodiversidade', 'iNaturalist', t.rank || 'taxon'].filter(Boolean),
            journal: 'iNaturalist Biodiversity Taxa',
          };
        });
      res.json({ totalCount: Number(data.total_results || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar iNaturalist.' });
    }
  });

  app.post('/api/repos/worms_marine', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const term = rawQuery || 'Thunnus';
    const targetUrl = `https://www.marinespecies.org/rest/AphiaRecordsByName/${encodeURIComponent(term)}?like=true&marine_only=false`;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 204 || upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `WoRMS HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as Array<{
        AphiaID?: number;
        url?: string;
        scientificname?: string;
        authority?: string;
        rank?: string;
        status?: string;
        kingdom?: string;
        phylum?: string;
        class?: string;
        order?: string;
        family?: string;
        citation?: string;
      }>;
      const list = Array.isArray(data) ? data : [];
      const items = list
        .filter((r) => Boolean(r?.AphiaID && r?.scientificname))
        .slice(0, perPage)
        .map((r) => {
          const id = String(r.AphiaID || '');
          const tax = [r.kingdom, r.phylum, r.class, r.order, r.family].filter(Boolean).join(' › ');
          return {
            id: `aphia:${id}`,
            title: `${String(r.scientificname || '').trim()}${r.authority ? ` ${r.authority}` : ''}`,
            summary: r.citation
              ? String(r.citation).replace(/\s+/g, ' ').trim().slice(0, 800)
              : `Espécie marinha (${r.status || 'registrada'}, ${r.rank || 'taxon'}). ${tax}`,
            authors: r.authority ? [r.authority] : ['WoRMS Editorial Board'],
            published: '',
            landingUrl: r.url || `https://www.marinespecies.org/aphia.php?p=taxdetails&id=${encodeURIComponent(id)}`,
            keywords: ['Biologia Marinha', 'WoRMS', r.rank || 'taxon', r.family || ''].filter(Boolean).slice(0, 6),
            journal: 'WoRMS World Register of Marine Species',
          };
        });
      res.json({ totalCount: list.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar WoRMS.' });
    }
  });

  app.post('/api/repos/re3data_repos', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'climate';
    const targetUrl = new URL('https://www.re3data.org/api/beta/repositories');
    targetUrl.searchParams.set('query', q);
    const decodeXml = (val: string) =>
      val
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .trim();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/xml, text/xml', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `re3data HTTP ${upstream.status}` });
        return;
      }
      const xml = await upstream.text();
      const blocks = [...xml.matchAll(/<repository>([\s\S]*?)<\/repository>/g)].map((m) => m[1]);
      const items = blocks
        .slice(0, perPage)
        .map((block) => {
          const id = block.match(/<id>([\s\S]*?)<\/id>/)?.[1]?.trim() || '';
          const doiRaw = block.match(/<doi>([\s\S]*?)<\/doi>/)?.[1]?.trim() || '';
          const name = decodeXml(block.match(/<name>([\s\S]*?)<\/name>/)?.[1] || '');
          if (!id || !name) return null;
          const cleanDoi = doiRaw.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '').trim() || undefined;
          return {
            id,
            title: name,
            summary: `Repositório de dados de pesquisa catalogado no registro internacional re3data.org (${id}).`,
            authors: ['re3data.org Registry'],
            published: '',
            doi: cleanDoi,
            landingUrl: `https://www.re3data.org/repository/${encodeURIComponent(id)}`,
            keywords: ['Repositório de Dados', 're3data.org', id],
            journal: 're3data.org Research Data Repositories',
          };
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x));
      res.json({ totalCount: blocks.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar re3data.org.' });
    }
  });

  app.post('/api/repos/orcid_researchers', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'machine learning';
    const targetUrl = new URL('https://pub.orcid.org/v3.0/expanded-search/');
    targetUrl.searchParams.set('q', q);
    targetUrl.searchParams.set('rows', String(perPage));
    targetUrl.searchParams.set('start', String((page - 1) * perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `ORCID HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        'num-found'?: number;
        'expanded-result'?: Array<{
          'orcid-id'?: string;
          'given-names'?: string | null;
          'family-names'?: string | null;
          'credit-name'?: string | null;
          'institution-name'?: string[];
        }>;
      };
      const items = (data['expanded-result'] || [])
        .filter((r) => Boolean(r?.['orcid-id']))
        .slice(0, perPage)
        .map((r) => {
          const orcid = String(r['orcid-id'] || '').trim();
          const fullName = (
            r['credit-name'] ||
            [r['given-names'], r['family-names']].filter(Boolean).join(' ') ||
            orcid
          ).trim();
          const institutions = (r['institution-name'] || []).filter(Boolean).slice(0, 4);
          return {
            id: orcid,
            title: `${fullName} (ORCID: ${orcid})`,
            summary: institutions.length
              ? `Pesquisador registrado no ORCID. Afiliações: ${institutions.join('; ')}.`
              : `Perfil acadêmico verificado no ORCID (${orcid}).`,
            authors: [fullName],
            published: '',
            landingUrl: `https://orcid.org/${encodeURIComponent(orcid)}`,
            keywords: ['ORCID', 'Pesquisador', ...institutions.slice(0, 3)],
            journal: 'ORCID Researcher Registry',
          };
        });
      res.json({ totalCount: Number(data['num-found'] || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar ORCID.' });
    }
  });

  app.post('/api/repos/crossref_journals', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'physics';
    const targetUrl = new URL('https://api.crossref.org/journals');
    targetUrl.searchParams.set('query', q);
    targetUrl.searchParams.set('rows', String(perPage));
    targetUrl.searchParams.set('offset', String((page - 1) * perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0 (mailto:admin@wazzimagiygg.com)',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Crossref Journals HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        message?: {
          'total-results'?: number;
          items?: Array<{
            title?: string;
            publisher?: string;
            ISSN?: string[];
            counts?: { 'total-dois'?: number };
          }>;
        };
      };
      const items = (data.message?.items || [])
        .filter((j) => Boolean(j?.title))
        .slice(0, perPage)
        .map((j, idx) => {
          const issn = j.ISSN?.[0] || '';
          const totalDois = j.counts?.['total-dois'] || 0;
          return {
            id: issn || `crj-${page}-${idx}`,
            title: String(j.title || '').trim(),
            summary: `Periódico indexado na Crossref · Editora: ${j.publisher || 'Não informada'}${issn ? ` · ISSN: ${issn}` : ''}${totalDois ? ` · ${totalDois.toLocaleString('pt-BR')} DOIs registrados` : ''}.`,
            authors: j.publisher ? [j.publisher] : ['Crossref'],
            published: '',
            landingUrl: issn
              ? `https://search.crossref.org/search/works?q=${encodeURIComponent(issn)}&from_ui=yes`
              : `https://search.crossref.org/search/works?q=${encodeURIComponent(String(j.title || q))}&from_ui=yes`,
            keywords: ['Periódico', 'Crossref', ...(j.ISSN || []).slice(0, 2)],
            journal: j.publisher || 'Crossref Journals Directory',
          };
        });
      res.json({ totalCount: Number(data.message?.['total-results'] || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Crossref Journals.' });
    }
  });

  app.post('/api/repos/crossref_funders', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'cancer';
    const targetUrl = new URL('https://api.crossref.org/funders');
    targetUrl.searchParams.set('query', q);
    targetUrl.searchParams.set('rows', String(perPage));
    targetUrl.searchParams.set('offset', String((page - 1) * perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'WazzimaGiyggAcademico/1.0 (mailto:admin@wazzimagiygg.com)',
        },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Crossref Funders HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        message?: {
          'total-results'?: number;
          items?: Array<{
            id?: string;
            name?: string;
            location?: string;
            uri?: string;
            'alt-names'?: string[];
          }>;
        };
      };
      const items = (data.message?.items || [])
        .filter((f) => Boolean(f?.id && f?.name))
        .slice(0, perPage)
        .map((f) => {
          const id = String(f.id || '').trim();
          const doi = `10.13039/${id}`;
          return {
            id,
            title: String(f.name || id).trim(),
            summary: `Agência financiadora de pesquisa registrada na Crossref (${f.location || 'Internacional'}) · DOI: ${doi}.`,
            authors: [f.location || 'Crossref Funder Registry'],
            published: '',
            doi,
            landingUrl: `https://doi.org/${doi}`,
            keywords: ['Fomento', 'Crossref Funder', f.location || ''].filter(Boolean),
            journal: 'Crossref Funder Registry',
          };
        });
      res.json({ totalCount: Number(data.message?.['total-results'] || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Crossref Funders.' });
    }
  });

  app.post('/api/repos/osf_registrations', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'climate';
    const targetUrl = new URL('https://api.osf.io/v2/registrations/');
    targetUrl.searchParams.set('filter[title]', q);
    targetUrl.searchParams.set('page[size]', String(perPage));
    targetUrl.searchParams.set('page', String(page));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `OSF Registrations HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        links?: { meta?: { total?: number } };
        data?: Array<{
          id?: string;
          attributes?: {
            title?: string;
            description?: string;
            date_registered?: string;
            tags?: string[];
            registration_supplement?: string;
          };
          links?: { html?: string };
        }>;
      };
      const items = (data.data || [])
        .filter((d) => Boolean(d?.id && d.attributes?.title))
        .slice(0, perPage)
        .map((d) => {
          const id = String(d.id || '');
          const a = d.attributes!;
          return {
            id,
            title: String(a.title || id).trim(),
            summary: a.description
              ? String(a.description).replace(/\s+/g, ' ').trim().slice(0, 800)
              : `Pré-registro aberto de pesquisa no OSF (${a.registration_supplement || 'Registration'}).`,
            authors: ['Open Science Framework (OSF)'],
            published: String(a.date_registered || '').slice(0, 10),
            landingUrl: d.links?.html || `https://osf.io/${encodeURIComponent(id)}/`,
            keywords: (a.tags || []).filter(Boolean).slice(0, 6),
            journal: 'OSF Preregistrations',
          };
        });
      res.json({ totalCount: Number(data.links?.meta?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar OSF Preregistrations.' });
    }
  });

  app.post('/api/repos/osf_projects', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'psychology';
    const targetUrl = new URL('https://api.osf.io/v2/nodes/');
    targetUrl.searchParams.set('filter[title]', q);
    targetUrl.searchParams.set('page[size]', String(perPage));
    targetUrl.searchParams.set('page', String(page));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `OSF Projects HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        links?: { meta?: { total?: number } };
        data?: Array<{
          id?: string;
          attributes?: {
            title?: string;
            description?: string;
            date_created?: string;
            tags?: string[];
            category?: string;
          };
          links?: { html?: string };
        }>;
      };
      const items = (data.data || [])
        .filter((d) => Boolean(d?.id && d.attributes?.title))
        .slice(0, perPage)
        .map((d) => {
          const id = String(d.id || '');
          const a = d.attributes!;
          return {
            id,
            title: String(a.title || id).trim(),
            summary: a.description
              ? String(a.description).replace(/\s+/g, ' ').trim().slice(0, 800)
              : `Projeto científico público hospedado no OSF (${a.category || 'project'}).`,
            authors: ['Open Science Framework (OSF)'],
            published: String(a.date_created || '').slice(0, 10),
            landingUrl: d.links?.html || `https://osf.io/${encodeURIComponent(id)}/`,
            keywords: (a.tags || []).filter(Boolean).slice(0, 6),
            journal: 'OSF Research Projects',
          };
        });
      res.json({ totalCount: Number(data.links?.meta?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar OSF Projects.' });
    }
  });

  app.post('/api/repos/gbif_datasets', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'amazon';
    const targetUrl = new URL('https://api.gbif.org/v1/dataset/search');
    targetUrl.searchParams.set('q', q);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('offset', String((page - 1) * perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `GBIF Datasets HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          key?: string;
          title?: string;
          description?: string;
          publishingOrganizationTitle?: string;
          doi?: string;
          type?: string;
          pubDate?: string;
        }>;
      };
      const items = (data.results || [])
        .filter((r) => Boolean(r?.key && r?.title))
        .slice(0, perPage)
        .map((r) => {
          const key = String(r.key || '');
          const doi = typeof r.doi === 'string' && r.doi.trim() ? r.doi.trim() : undefined;
          return {
            id: key,
            title: String(r.title || key).trim(),
            summary: r.description
              ? String(r.description).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 800)
              : `Dataset de biodiversidade (${r.type || 'GBIF'}) publicado por ${r.publishingOrganizationTitle || 'instituição parceira GBIF'}.`,
            authors: r.publishingOrganizationTitle ? [r.publishingOrganizationTitle] : ['GBIF'],
            published: String(r.pubDate || '').slice(0, 10),
            doi,
            landingUrl: `https://www.gbif.org/dataset/${encodeURIComponent(key)}`,
            keywords: ['Biodiversidade', 'GBIF', r.type || 'dataset'].filter(Boolean),
            journal: 'GBIF Biodiversity Datasets',
          };
        });
      res.json({ totalCount: Number(data.count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar GBIF Datasets.' });
    }
  });

  app.post('/api/repos/nasa_cmr', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const keyword = rawQuery || 'carbon';
    const targetUrl = new URL('https://cmr.earthdata.nasa.gov/search/collections.json');
    targetUrl.searchParams.set('keyword', keyword);
    targetUrl.searchParams.set('page_size', String(perPage));
    targetUrl.searchParams.set('page_num', String(page));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA CMR HTTP ${upstream.status}` });
        return;
      }
      const totalHits = Number(upstream.headers.get('cmr-hits') || '0');
      const data = (await upstream.json()) as {
        feed?: {
          entry?: Array<{
            id?: string;
            title?: string;
            summary?: string;
            time_start?: string;
            data_center?: string;
            links?: Array<{ href?: string }>;
          }>;
        };
      };
      const items = (data.feed?.entry || [])
        .filter((e) => Boolean(e?.id && e?.title))
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '');
          const link = e.links?.find((l) => l.href && /^https?:\/\//i.test(l.href))?.href;
          return {
            id,
            title: String(e.title || id).trim(),
            summary: String(e.summary || '').replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: e.data_center ? [`NASA ${e.data_center}`] : ['NASA Earthdata CMR'],
            published: String(e.time_start || '').slice(0, 10),
            landingUrl: link || `https://search.earthdata.nasa.gov/search/granules?p=${encodeURIComponent(id)}`,
            keywords: ['NASA', 'Earthdata', e.data_center || 'CMR'].filter(Boolean),
            journal: 'NASA Earthdata CMR',
          };
        });
      res.json({ totalCount: totalHits > 0 ? totalHits : items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA CMR.' });
    }
  });

  app.post('/api/repos/nasa_images', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = rawQuery || 'nebula';
    const targetUrl = new URL('https://images-api.nasa.gov/search');
    targetUrl.searchParams.set('q', q);
    targetUrl.searchParams.set('page_size', String(perPage));
    targetUrl.searchParams.set('page', String(page));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA Images HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        collection?: {
          metadata?: { total_hits?: number };
          items?: Array<{
            data?: Array<{
              nasa_id?: string;
              title?: string;
              description?: string;
              date_created?: string;
              center?: string;
              keywords?: string[];
            }>;
          }>;
        };
      };
      const items = (data.collection?.items || [])
        .map((it) => it.data?.[0])
        .filter((d): d is NonNullable<typeof d> => Boolean(d?.nasa_id && d?.title))
        .slice(0, perPage)
        .map((d) => {
          const id = String(d.nasa_id || '');
          return {
            id,
            title: String(d.title || id).trim(),
            summary: String(d.description || '').replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: d.center ? [`NASA ${d.center}`] : ['NASA'],
            published: String(d.date_created || '').slice(0, 10),
            landingUrl: `https://images.nasa.gov/details/${encodeURIComponent(id)}`,
            keywords: (d.keywords || ['NASA', 'Astronomia']).slice(0, 6),
            journal: 'NASA Image & Video Library',
          };
        });
      res.json({ totalCount: Number(data.collection?.metadata?.total_hits || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA Images.' });
    }
  });

  app.post('/api/repos/europe_pmc_agr', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const term = rawQuery || 'soil';
    const targetUrl = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
    targetUrl.searchParams.set('query', `SRC:AGR AND (${term})`);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('pageSize', String(perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Europe PMC Agricola HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        resultList?: {
          result?: Array<{
            id?: string;
            title?: string;
            authorString?: string;
            pubYear?: string;
            firstPublicationDate?: string;
            journalTitle?: string;
            doi?: string;
          }>;
        };
      };
      const items = (data.resultList?.result || [])
        .filter((r) => Boolean(r?.id && r?.title))
        .slice(0, perPage)
        .map((r) => {
          const id = String(r.id || '');
          const doi = typeof r.doi === 'string' && r.doi.trim() ? r.doi.trim() : undefined;
          return {
            id,
            title: String(r.title || id).replace(/<[^>]+>/g, '').trim(),
            summary: `Registro agrícola indexado no Agricola (USDA / NAL) via Europe PMC${r.journalTitle ? ` — ${r.journalTitle}` : ''}.`,
            authors: r.authorString ? r.authorString.split(',').map((a) => a.trim()).filter(Boolean).slice(0, 8) : [],
            published: String(r.firstPublicationDate || r.pubYear || '').slice(0, 10),
            doi,
            landingUrl: doi ? `https://doi.org/${doi}` : `https://europepmc.org/article/AGR/${encodeURIComponent(id)}`,
            keywords: ['Agricultura', 'Agricola', 'USDA/NAL'],
            journal: r.journalTitle || 'Europe PMC Agricola (USDA / NAL)',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Europe PMC Agricola.' });
    }
  });

  app.post('/api/repos/openfda_drugs', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 180) : '';
    const rawPage = Number(req.body?.page);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 20 ? rawPage : 1;
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const q = (rawQuery || 'aspirin').replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'aspirin';
    const targetUrl = new URL('https://api.fda.gov/drug/label.json');
    targetUrl.searchParams.set('search', q);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String((page - 1) * perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          id?: string;
          effective_time?: string;
          indications_and_usage?: string[];
          description?: string[];
          openfda?: {
            brand_name?: string[];
            generic_name?: string[];
            manufacturer_name?: string[];
            pharm_class_epc?: string[];
          };
        }>;
      };
      const items = (data.results || [])
        .filter((r) => Boolean(r?.id))
        .slice(0, perPage)
        .map((r) => {
          const id = String(r.id || '');
          const brand = r.openfda?.brand_name?.[0];
          const generic = r.openfda?.generic_name?.[0];
          const title = brand && generic ? `${brand} (${generic})` : brand || generic || `Registro FDA ${id}`;
          const mfr = r.openfda?.manufacturer_name?.[0] || 'U.S. FDA';
          const descRaw = r.indications_and_usage?.[0] || r.description?.[0] || '';
          const eff = r.effective_time && /^\d{8}$/.test(r.effective_time)
            ? `${r.effective_time.slice(0, 4)}-${r.effective_time.slice(4, 6)}-${r.effective_time.slice(6, 8)}`
            : '';
          return {
            id,
            title,
            summary: descRaw
              ? String(descRaw).replace(/\s+/g, ' ').trim().slice(0, 800)
              : `Bula oficial registrada na U.S. Food and Drug Administration (${mfr}).`,
            authors: [mfr],
            published: eff,
            landingUrl: `https://labels.fda.gov/?search=${encodeURIComponent(brand || generic || id)}`,
            keywords: ['Farmacologia', 'FDA', ...(r.openfda?.pharm_class_epc || []).slice(0, 3)],
            journal: 'openFDA Drug Labels (FDA / EUA)',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA.' });
    }
  });

  app.post('/api/repos/who_gho', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const term = (rawQuery || 'health').replace(/'/g, '').trim() || 'health';
    const filter = `contains(IndicatorName,'${term}')`;
    const targetUrl = `https://ghoapi.azureedge.net/api/Indicator?$filter=${encodeURIComponent(filter)}&$top=${perPage}`;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `WHO GHO HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        value?: Array<{ IndicatorCode?: string; IndicatorName?: string; Language?: string }>;
      };
      const items = (data.value || [])
        .filter((v) => Boolean(v?.IndicatorCode && v?.IndicatorName))
        .slice(0, perPage)
        .map((v) => {
          const code = String(v.IndicatorCode || '').trim();
          return {
            id: code,
            title: String(v.IndicatorName || code).replace(/\s+/g, ' ').trim(),
            summary: `Indicador global de saúde pública da Organização Mundial da Saúde (Código: ${code}).`,
            authors: ['World Health Organization (WHO / OMS)'],
            published: '',
            landingUrl: `https://www.who.int/data/gho/data/indicators/indicator-details/GHO/${encodeURIComponent(code)}`,
            keywords: ['Saúde Pública', 'OMS/WHO', code],
            journal: 'WHO Global Health Observatory (OMS)',
          };
        });
      res.json({ totalCount: items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar WHO Global Health Observatory.' });
    }
  });

  app.post('/api/repos/uniprot_diseases', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://rest.uniprot.org/diseases/search');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `UniProt Diseases HTTP ${upstream.status}` });
        return;
      }
      const totalHeader = Number(upstream.headers.get('x-total-results') || '0');
      const data = (await upstream.json()) as {
        results?: Array<{
          id?: string;
          name?: string;
          acronym?: string;
          definition?: string;
          alternativeNames?: string[];
        }>;
      };
      const items = (data.results || [])
        .filter((d) => Boolean(d?.id && d?.name))
        .slice(0, perPage)
        .map((d) => {
          const id = String(d.id || '').trim();
          return {
            id,
            title: d.acronym ? `${d.name} (${d.acronym})` : String(d.name || id).trim(),
            summary: String(d.definition || '').replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: ['UniProt Consortium (EMBL-EBI / SIB)'],
            published: '',
            landingUrl: `https://www.uniprot.org/diseases/${encodeURIComponent(id)}`,
            keywords: ['Biomedicina', 'UniProt Diseases', d.acronym || id, ...(d.alternativeNames || []).slice(0, 2)].filter(Boolean),
            journal: 'UniProt Human Diseases',
          };
        });
      res.json({ totalCount: totalHeader > 0 ? totalHeader : items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar UniProt Diseases.' });
    }
  });

  app.post('/api/repos/europe_pmc_eth', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
    targetUrl.searchParams.set('query', `SRC:ETH AND (${query})`);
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
        res.status(502).json({ totalCount: 0, items: [], error: `Europe PMC Theses HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        resultList?: {
          result?: Array<{
            id?: string;
            source?: string;
            title?: string;
            abstractText?: string;
            authorString?: string;
            pubYear?: string;
            doi?: string;
            journalTitle?: string;
            fullTextUrlList?: { fullTextUrl?: Array<{ url?: string }> };
          }>;
        };
      };
      const items = (data.resultList?.result || [])
        .filter((r) => Boolean(r?.title))
        .slice(0, perPage)
        .map((r) => {
          const id = String(r.id || r.doi || '').trim();
          const fullUrl = r.fullTextUrlList?.fullTextUrl?.[0]?.url || '';
          const landingUrl = r.doi
            ? `https://doi.org/${encodeURIComponent(r.doi)}`
            : fullUrl || `https://europepmc.org/article/ETH/${encodeURIComponent(id)}`;
          return {
            id: id || landingUrl,
            title: String(r.title || '').replace(/\s+/g, ' ').trim(),
            summary: String(r.abstractText || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: r.authorString ? [String(r.authorString).trim()] : ['British Library EThOS'],
            published: r.pubYear ? `${r.pubYear}-01-01` : '',
            doi: r.doi || undefined,
            landingUrl,
            keywords: ['Teses', 'EThOS', 'Europe PMC', 'British Library'],
            journal: r.journalTitle || 'Europe PMC Theses (EThOS)',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Europe PMC Theses (EThOS).' });
    }
  });

  app.post('/api/repos/nobel_laureates', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const offset = (page - 1) * perPage;
    const qLower = rawQuery.toLowerCase();
    const catMap: Record<string, string> = {
      physics: 'phy', fisica: 'phy', 'física': 'phy',
      chemistry: 'che', quimica: 'che', 'química': 'che',
      medicine: 'med', medicina: 'med', physiology: 'med', fisiologia: 'med',
      literature: 'lit', literatura: 'lit',
      peace: 'pea', paz: 'pea',
      economics: 'eco', economia: 'eco',
    };
    const matchedCat = Object.entries(catMap).find(([k]) => qLower.includes(k))?.[1];
    const targetUrl = new URL('https://api.nobelprize.org/2.1/laureates');
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('offset', String(offset));
    if (matchedCat) {
      targetUrl.searchParams.set('nobelPrizeCategory', matchedCat);
    } else if (rawQuery) {
      targetUrl.searchParams.set('name', rawQuery);
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Nobel Prize API HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { count?: number };
        laureates?: Array<{
          id?: string;
          knownName?: { en?: string };
          fullName?: { en?: string };
          orgName?: { en?: string };
          birth?: { date?: string; place?: { country?: { en?: string } } };
          wikipedia?: { english?: string };
          nobelPrizes?: Array<{
            awardYear?: string;
            categoryFullName?: { en?: string };
            category?: { en?: string };
            motivation?: { en?: string };
            links?: Array<{ href?: string }>;
          }>;
        }>;
      };
      const items = (data.laureates || [])
        .slice(0, perPage)
        .map((l) => {
          const id = String(l.id || '').trim();
          const name = l.fullName?.en || l.knownName?.en || l.orgName?.en || `Laureate ${id}`;
          const prize = l.nobelPrizes?.[0];
          const year = prize?.awardYear || '';
          const category = prize?.category?.en || 'Nobel Prize';
          const motivation = prize?.motivation?.en || '';
          const country = l.birth?.place?.country?.en || '';
          const summaryParts = [
            prize?.categoryFullName?.en ? `${prize.categoryFullName.en}${year ? ` (${year})` : ''}.` : '',
            motivation ? `Motivação: ${motivation}` : '',
            country ? `País de origem: ${country}.` : '',
          ].filter(Boolean);
          const landingUrl = l.wikipedia?.english || `https://www.nobelprize.org/laureate/${encodeURIComponent(id)}`;
          return {
            id: id || name,
            title: `${name}${year ? ` — Nobel ${category} (${year})` : ''}`,
            summary: summaryParts.join(' ').slice(0, 800),
            authors: [name],
            published: year ? `${year}-12-10` : '',
            landingUrl,
            keywords: ['Prêmio Nobel', category, year].filter(Boolean),
            journal: 'Nobel Prize Archive',
          };
        });
      res.json({ totalCount: Number(data.meta?.count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Nobel Prize Archive.' });
    }
  });

  app.post('/api/repos/ebi_biostudies', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/biostudies');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'title,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI BioStudies HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          acc?: string;
          source?: string;
          fields?: { title?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const acc = String(e.acc || e.id || '').trim();
          const title = String(e.fields?.title?.[0] || acc).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const summary = String(e.fields?.description?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
          return {
            id: acc,
            title,
            summary,
            authors: ['EMBL-EBI BioStudies'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/biostudies/studies/${encodeURIComponent(acc)}`,
            keywords: ['BioStudies', 'EMBL-EBI', 'Biologia', e.source || 'study'].filter(Boolean),
            journal: 'EMBL-EBI BioStudies',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI BioStudies.' });
    }
  });

  app.post('/api/repos/ebi_metabolights', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/metabolights');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI MetaboLights HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const title = String(e.fields?.name?.[0] || id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const summary = String(e.fields?.description?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
          return {
            id,
            title,
            summary,
            authors: ['EMBL-EBI MetaboLights'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/metabolights/${encodeURIComponent(id)}`,
            keywords: ['Metabolômica', 'MetaboLights', 'EMBL-EBI', id].filter(Boolean),
            journal: 'EMBL-EBI MetaboLights',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI MetaboLights.' });
    }
  });

  app.post('/api/repos/ebi_rnacentral', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'ribosomal';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/rnacentral');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'description,species');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI RNAcentral HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { description?: string[]; species?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const desc = String(e.fields?.description?.[0] || id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const species = String(e.fields?.species?.[0] || '').trim();
          return {
            id,
            title: `${desc} (${id})`,
            summary: species ? `Sequência de RNA não codificante registrada no RNAcentral para ${species}.` : 'Sequência de RNA não codificante registrada no consórcio EMBL-EBI RNAcentral.',
            authors: ['RNAcentral Consortium (EMBL-EBI)'],
            published: '',
            landingUrl: `https://rnacentral.org/rna/${encodeURIComponent(id)}`,
            keywords: ['RNAcentral', 'ncRNA', 'Genômica', species].filter(Boolean),
            journal: 'EMBL-EBI RNAcentral',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI RNAcentral.' });
    }
  });

  app.post('/api/repos/ebi_biosamples', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'liver';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/biosamples');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI BioSamples HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = String(e.fields?.name?.[0] || id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const summary = String(e.fields?.description?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
          return {
            id,
            title: `${name} (${id})`,
            summary: summary || 'Amostra biológica catalogada no EMBL-EBI BioSamples.',
            authors: ['EMBL-EBI BioSamples'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/biosamples/samples/${encodeURIComponent(id)}`,
            keywords: ['BioSamples', 'EMBL-EBI', 'Amostras Biológicas', id].filter(Boolean),
            journal: 'EMBL-EBI BioSamples',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI BioSamples.' });
    }
  });

  app.post('/api/repos/uniprot_proteomes', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'human';
    const targetUrl = new URL('https://rest.uniprot.org/proteomes/search');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('format', 'json');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `UniProt Proteomes HTTP ${upstream.status}` });
        return;
      }
      const totalHeader = Number(upstream.headers.get('x-total-results') || '0');
      const data = (await upstream.json()) as {
        results?: Array<{
          id?: string;
          description?: string;
          proteomeType?: string;
          modified?: string;
          taxonomy?: { scientificName?: string; commonName?: string; taxonId?: number };
          proteinCount?: number;
        }>;
      };
      const items = (data.results || [])
        .filter((p) => Boolean(p?.id))
        .slice(0, perPage)
        .map((p) => {
          const id = String(p.id || '').trim();
          const org = p.taxonomy?.scientificName || id;
          const common = p.taxonomy?.commonName ? ` (${p.taxonomy.commonName})` : '';
          return {
            id,
            title: `${org}${common} — ${id}`,
            summary: [p.proteomeType, p.description].filter(Boolean).join(' — ').replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: ['UniProt Consortium (EMBL-EBI / SIB)'],
            published: p.modified || '',
            landingUrl: `https://www.uniprot.org/proteomes/${encodeURIComponent(id)}`,
            keywords: ['Proteômica', 'UniProt Proteomes', p.proteomeType || 'Proteome', id].filter(Boolean),
            journal: 'UniProt Proteomes',
          };
        });
      res.json({ totalCount: totalHeader > 0 ? totalHeader : items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar UniProt Proteomes.' });
    }
  });

  app.post('/api/repos/uniprot_taxonomy', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'homo sapiens';
    const targetUrl = new URL('https://rest.uniprot.org/taxonomy/search');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('format', 'json');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `UniProt Taxonomy HTTP ${upstream.status}` });
        return;
      }
      const totalHeader = Number(upstream.headers.get('x-total-results') || '0');
      const data = (await upstream.json()) as {
        results?: Array<{
          taxonId?: number;
          scientificName?: string;
          commonName?: string;
          rank?: string;
          parent?: { scientificName?: string };
          lineage?: Array<{ scientificName?: string }>;
        }>;
      };
      const items = (data.results || [])
        .filter((t) => Boolean(t?.taxonId && t?.scientificName))
        .slice(0, perPage)
        .map((t) => {
          const id = String(t.taxonId);
          const lineageText = (t.lineage || []).slice(0, 6).map((l) => l.scientificName).filter(Boolean).join(' > ');
          return {
            id,
            title: t.commonName ? `${t.scientificName} (${t.commonName})` : String(t.scientificName),
            summary: [
              t.rank ? `Classificação: ${t.rank}.` : '',
              t.parent?.scientificName ? `Grupo pai: ${t.parent.scientificName}.` : '',
              lineageText ? `Linhagem: ${lineageText}.` : '',
            ].filter(Boolean).join(' ').slice(0, 800),
            authors: ['UniProt Taxonomy (EMBL-EBI / NCBI)'],
            published: '',
            landingUrl: `https://www.uniprot.org/taxonomy/${encodeURIComponent(id)}`,
            keywords: ['Taxonomia', 'UniProt Taxonomy', t.rank || 'taxon', `TaxonID:${id}`].filter(Boolean),
            journal: 'UniProt Taxonomy',
          };
        });
      res.json({ totalCount: totalHeader > 0 ? totalHeader : items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar UniProt Taxonomy.' });
    }
  });

  app.post('/api/repos/uniprot_keywords', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'kinase';
    const targetUrl = new URL('https://rest.uniprot.org/keywords/search');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('format', 'json');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `UniProt Keywords HTTP ${upstream.status}` });
        return;
      }
      const totalHeader = Number(upstream.headers.get('x-total-results') || '0');
      const data = (await upstream.json()) as {
        results?: Array<{
          keyword?: { id?: string; name?: string };
          definition?: string;
          category?: { name?: string };
          synonyms?: string[];
          statistics?: { reviewedProteinCount?: number };
        }>;
      };
      const items = (data.results || [])
        .filter((k) => Boolean(k?.keyword?.id && k?.keyword?.name))
        .slice(0, perPage)
        .map((k) => {
          const id = String(k.keyword?.id || '').trim();
          const name = String(k.keyword?.name || id).trim();
          const reviewed = k.statistics?.reviewedProteinCount;
          return {
            id,
            title: `${name} (${id})`,
            summary: [
              k.definition || '',
              k.category?.name ? `Categoria: ${k.category.name}.` : '',
              typeof reviewed === 'number' ? `Proteínas revisadas: ${reviewed}.` : '',
            ].filter(Boolean).join(' ').slice(0, 800),
            authors: ['UniProt Consortium (EMBL-EBI / SIB)'],
            published: '',
            landingUrl: `https://www.uniprot.org/keywords/${encodeURIComponent(id)}`,
            keywords: ['Ontologia', 'UniProt Keywords', k.category?.name || '', ...(k.synonyms || []).slice(0, 2)].filter(Boolean),
            journal: 'UniProt Keywords Ontology',
          };
        });
      res.json({ totalCount: totalHeader > 0 ? totalHeader : items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar UniProt Keywords.' });
    }
  });

  app.post('/api/repos/gbif_species', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const offset = (page - 1) * perPage;
    const query = rawQuery || 'panthera';
    const targetUrl = new URL('https://api.gbif.org/v1/species/search');
    targetUrl.searchParams.set('q', query);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('offset', String(offset));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `GBIF Species HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          key?: number;
          scientificName?: string;
          canonicalName?: string;
          rank?: string;
          taxonomicStatus?: string;
          kingdom?: string;
          phylum?: string;
          family?: string;
          genus?: string;
          authorship?: string;
        }>;
      };
      const items = (data.results || [])
        .filter((s) => Boolean(s?.key && (s?.scientificName || s?.canonicalName)))
        .slice(0, perPage)
        .map((s) => {
          const id = String(s.key);
          const name = s.scientificName || s.canonicalName || id;
          const summary = [
            s.rank ? `Posto: ${s.rank}.` : '',
            s.taxonomicStatus ? `Status: ${s.taxonomicStatus}.` : '',
            [s.kingdom, s.phylum, s.family, s.genus].filter(Boolean).length > 0
              ? `Classificação: ${[s.kingdom, s.phylum, s.family, s.genus].filter(Boolean).join(' / ')}.`
              : '',
          ].filter(Boolean).join(' ');
          return {
            id,
            title: name,
            summary: summary || 'Táxon catalogado no GBIF Species Backbone.',
            authors: s.authorship ? [s.authorship] : ['GBIF Backbone Taxonomy'],
            published: '',
            landingUrl: `https://www.gbif.org/species/${encodeURIComponent(id)}`,
            keywords: ['Biodiversidade', 'GBIF Species', s.kingdom || '', s.rank || ''].filter(Boolean),
            journal: 'GBIF Species Backbone',
          };
        });
      res.json({ totalCount: Number(data.count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar GBIF Species Backbone.' });
    }
  });

  app.post('/api/repos/openlibrary_authors', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const offset = (page - 1) * perPage;
    const query = rawQuery || 'einstein';
    const targetUrl = new URL('https://openlibrary.org/search/authors.json');
    targetUrl.searchParams.set('q', query);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('offset', String(offset));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Open Library Authors HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        numFound?: number;
        docs?: Array<{
          key?: string;
          name?: string;
          birth_date?: string;
          death_date?: string;
          top_work?: string;
          work_count?: number;
          top_subjects?: string[];
        }>;
      };
      const items = (data.docs || [])
        .filter((a) => Boolean(a?.key && a?.name))
        .slice(0, perPage)
        .map((a) => {
          const id = String(a.key || '').trim();
          const life = [a.birth_date, a.death_date].filter(Boolean).join(' – ');
          const summaryParts = [
            life ? `Período: ${life}.` : '',
            a.top_work ? `Obra principal: ${a.top_work}.` : '',
            typeof a.work_count === 'number' ? `Obras catalogadas: ${a.work_count}.` : '',
          ].filter(Boolean);
          return {
            id,
            title: String(a.name || id).trim(),
            summary: summaryParts.join(' ').slice(0, 800) || 'Autor catalogado no Open Library (Internet Archive).',
            authors: [String(a.name || '').trim()].filter(Boolean),
            published: '',
            landingUrl: `https://openlibrary.org/authors/${encodeURIComponent(id)}`,
            keywords: ['Autores', 'Open Library', ...(a.top_subjects || []).slice(0, 3)].filter(Boolean),
            journal: 'Open Library Authors',
          };
        });
      res.json({ totalCount: Number(data.numFound || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Open Library Authors.' });
    }
  });

  app.post('/api/repos/openfda_devices', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'heart';
    const targetUrl = new URL('https://api.fda.gov/device/classification.json');
    targetUrl.searchParams.set('search', `device_name:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Devices HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          product_code?: string;
          device_name?: string;
          device_class?: string;
          medical_specialty_description?: string;
          definition?: string;
          regulation_number?: string;
        }>;
      };
      const items = (data.results || [])
        .filter((d) => Boolean(d?.product_code || d?.device_name))
        .slice(0, perPage)
        .map((d) => {
          const code = String(d.product_code || '').trim();
          const name = String(d.device_name || code).trim();
          return {
            id: code || name,
            title: code ? `${name} (${code})` : name,
            summary: [
              d.definition || '',
              d.device_class ? `Classe FDA: ${d.device_class}.` : '',
              d.medical_specialty_description ? `Especialidade: ${d.medical_specialty_description}.` : '',
              d.regulation_number ? `Regulamentação: ${d.regulation_number}.` : '',
            ].filter(Boolean).join(' ').slice(0, 800),
            authors: ['U.S. Food and Drug Administration (openFDA)'],
            published: '',
            landingUrl: `https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfPCD/classification.cfm?id=${encodeURIComponent(code)}`,
            keywords: ['Dispositivos Médicos', 'openFDA', d.medical_specialty_description || '', d.device_class ? `Class ${d.device_class}` : ''].filter(Boolean),
            journal: 'openFDA Device Classification',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Device Classification.' });
    }
  });

  app.post('/api/repos/ena_portal_studies', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const offset = (page - 1) * perPage;
    const sanitized = rawQuery.replace(/["\\]/g, ' ').trim() || 'cancer';
    const targetUrl = new URL('https://www.ebi.ac.uk/ena/portal/api/search');
    targetUrl.searchParams.set('result', 'study');
    targetUrl.searchParams.set('query', `study_title="${sanitized}"`);
    targetUrl.searchParams.set('fields', 'study_accession,study_title,description,center_name,first_public');
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('offset', String(offset));
    targetUrl.searchParams.set('format', 'json');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `ENA Portal HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as Array<{
        study_accession?: string;
        study_title?: string;
        description?: string;
        center_name?: string;
        first_public?: string;
      }>;
      const list = Array.isArray(data) ? data : [];
      const items = list
        .filter((s) => Boolean(s?.study_accession))
        .slice(0, perPage)
        .map((s) => {
          const acc = String(s.study_accession || '').trim();
          return {
            id: acc,
            title: String(s.study_title || acc).replace(/\s+/g, ' ').trim(),
            summary: String(s.description || '').replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: s.center_name ? [String(s.center_name).trim()] : ['European Nucleotide Archive (EMBL-EBI)'],
            published: s.first_public || '',
            landingUrl: `https://www.ebi.ac.uk/ena/browser/view/${encodeURIComponent(acc)}`,
            keywords: ['Genômica', 'ENA', 'Sequenciamento', acc].filter(Boolean),
            journal: 'European Nucleotide Archive (EMBL-EBI)',
          };
        });
      res.json({ totalCount: items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar European Nucleotide Archive.' });
    }
  });

  app.post('/api/repos/europe_pmc_ctx', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
    targetUrl.searchParams.set('query', `SRC:CTX AND (${query})`);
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
        res.status(502).json({ totalCount: 0, items: [], error: `Europe PMC CTX HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        resultList?: {
          result?: Array<{
            id?: string;
            title?: string;
            abstractText?: string;
            authorString?: string;
            pubYear?: string;
            doi?: string;
            journalTitle?: string;
          }>;
        };
      };
      const items = (data.resultList?.result || [])
        .filter((r) => Boolean(r?.title))
        .slice(0, perPage)
        .map((r) => {
          const id = String(r.id || r.doi || '').trim();
          const landingUrl = r.doi
            ? `https://doi.org/${encodeURIComponent(r.doi)}`
            : `https://europepmc.org/article/CTX/${encodeURIComponent(id)}`;
          return {
            id: id || landingUrl,
            title: String(r.title || '').replace(/\s+/g, ' ').trim(),
            summary: String(r.abstractText || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: r.authorString ? [String(r.authorString).trim()] : ['Europe PMC CiteXplore'],
            published: r.pubYear ? `${r.pubYear}-01-01` : '',
            doi: r.doi || undefined,
            landingUrl,
            keywords: ['CiteXplore', 'Europe PMC', 'Referências'],
            journal: r.journalTitle || 'Europe PMC CiteXplore',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Europe PMC CiteXplore.' });
    }
  });

  app.post('/api/repos/europe_pmc_hir', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
    targetUrl.searchParams.set('query', `SRC:HIR AND (${query})`);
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
        res.status(502).json({ totalCount: 0, items: [], error: `Europe PMC HIR HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        resultList?: {
          result?: Array<{
            id?: string;
            title?: string;
            abstractText?: string;
            authorString?: string;
            pubYear?: string;
            doi?: string;
            journalTitle?: string;
          }>;
        };
      };
      const items = (data.resultList?.result || [])
        .filter((r) => Boolean(r?.title))
        .slice(0, perPage)
        .map((r) => {
          const id = String(r.id || r.doi || '').trim();
          const landingUrl = r.doi
            ? `https://doi.org/${encodeURIComponent(r.doi)}`
            : `https://europepmc.org/article/HIR/${encodeURIComponent(id)}`;
          return {
            id: id || landingUrl,
            title: String(r.title || '').replace(/\s+/g, ' ').trim(),
            summary: String(r.abstractText || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: r.authorString ? [String(r.authorString).trim()] : ['NHS Evidence / Europe PMC'],
            published: r.pubYear ? `${r.pubYear}-01-01` : '',
            doi: r.doi || undefined,
            landingUrl,
            keywords: ['Saúde Baseada em Evidências', 'NHS Evidence', 'Europe PMC'],
            journal: r.journalTitle || 'Europe PMC NHS Evidence',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Europe PMC NHS Evidence.' });
    }
  });

  app.post('/api/repos/ebi_biomodels', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'insulin';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/biomodels');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI BioModels HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = String(e.fields?.name?.[0] || id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const summary = String(e.fields?.description?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
          return {
            id,
            title: name,
            summary,
            authors: ['EMBL-EBI BioModels'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/biomodels/${encodeURIComponent(id)}`,
            keywords: ['Biologia de Sistemas', 'BioModels', 'EMBL-EBI', id].filter(Boolean),
            journal: 'EMBL-EBI BioModels',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI BioModels.' });
    }
  });

  app.post('/api/repos/ebi_atlas', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/atlas-experiments');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI Expression Atlas HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const desc = String(e.fields?.description?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const title = desc ? `${desc} (${id})` : id;
          return {
            id,
            title,
            summary: desc || 'Experimento de expressão gênica e proteica no EMBL-EBI Expression Atlas.',
            authors: ['EMBL-EBI Expression Atlas'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/gxa/experiments/${encodeURIComponent(id)}`,
            keywords: ['Expressão Gênica', 'Expression Atlas', 'EMBL-EBI', id].filter(Boolean),
            journal: 'EMBL-EBI Expression Atlas',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI Expression Atlas.' });
    }
  });

  app.post('/api/repos/ebi_eva', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/eva');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI EVA HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = String(e.fields?.name?.[0] || id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const summary = String(e.fields?.description?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
          return {
            id,
            title: `${name} (${id})`,
            summary: summary || 'Estudo de variação genética catalogado no European Variation Archive (EVA).',
            authors: ['EMBL-EBI European Variation Archive'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/eva/?eva-study=${encodeURIComponent(id)}`,
            keywords: ['Variação Genética', 'EVA', 'EMBL-EBI', id].filter(Boolean),
            journal: 'EMBL-EBI European Variation Archive',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar European Variation Archive.' });
    }
  });

  app.post('/api/repos/ebi_intact', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'BRCA1';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/intact-interactions');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI IntAct HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = String(e.fields?.name?.[0] || id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const descs = (e.fields?.description || []).filter(Boolean).join(' — ').slice(0, 800);
          return {
            id,
            title: `${name} (${id})`,
            summary: descs || 'Interação molecular curada no EMBL-EBI IntAct.',
            authors: ['EMBL-EBI IntAct'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/intact/search?query=${encodeURIComponent(id)}`,
            keywords: ['Interações Moleculares', 'IntAct', 'EMBL-EBI'].filter(Boolean),
            journal: 'EMBL-EBI IntAct',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI IntAct.' });
    }
  });

  app.post('/api/repos/uniprot_subcell', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'nucleus';
    const targetUrl = new URL('https://rest.uniprot.org/locations/search');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('format', 'json');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `UniProt Locations HTTP ${upstream.status}` });
        return;
      }
      const totalHeader = Number(upstream.headers.get('x-total-results') || '0');
      const data = (await upstream.json()) as {
        results?: Array<{
          id?: string;
          name?: string;
          definition?: string;
          category?: string;
          synonyms?: string[];
          statistics?: { reviewedProteinCount?: number };
        }>;
      };
      const items = (data.results || [])
        .filter((l) => Boolean(l?.id && l?.name))
        .slice(0, perPage)
        .map((l) => {
          const id = String(l.id || '').trim();
          const reviewed = l.statistics?.reviewedProteinCount;
          return {
            id,
            title: `${l.name} (${id})`,
            summary: [
              l.definition || '',
              l.category ? `Categoria: ${l.category}.` : '',
              typeof reviewed === 'number' ? `Proteínas revisadas: ${reviewed}.` : '',
            ].filter(Boolean).join(' ').slice(0, 800),
            authors: ['UniProt Consortium (EMBL-EBI / SIB)'],
            published: '',
            landingUrl: `https://www.uniprot.org/locations/${encodeURIComponent(id)}`,
            keywords: ['Biologia Celular', 'UniProt Locations', l.category || '', ...(l.synonyms || []).slice(0, 2)].filter(Boolean),
            journal: 'UniProt Subcellular Locations',
          };
        });
      res.json({ totalCount: totalHeader > 0 ? totalHeader : items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar UniProt Subcellular Locations.' });
    }
  });

  app.post('/api/repos/uniprot_databases', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'protein';
    const targetUrl = new URL('https://rest.uniprot.org/database/search');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('format', 'json');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `UniProt Databases HTTP ${upstream.status}` });
        return;
      }
      const totalHeader = Number(upstream.headers.get('x-total-results') || '0');
      const data = (await upstream.json()) as {
        results?: Array<{
          id?: string;
          name?: string;
          abbrev?: string;
          category?: string;
          doiId?: string;
          servers?: string[];
          statistics?: { reviewedProteinCount?: number };
        }>;
      };
      const items = (data.results || [])
        .filter((d) => Boolean(d?.id && d?.name))
        .slice(0, perPage)
        .map((d) => {
          const id = String(d.id || '').trim();
          const reviewed = d.statistics?.reviewedProteinCount;
          const landingUrl = d.servers?.[0] || `https://www.uniprot.org/database/${encodeURIComponent(id)}`;
          return {
            id,
            title: d.abbrev ? `${d.name} (${d.abbrev})` : String(d.name),
            summary: [
              d.category ? `Categoria: ${d.category}.` : '',
              typeof reviewed === 'number' ? `Proteínas revisadas integradas: ${reviewed}.` : '',
            ].filter(Boolean).join(' ') || 'Banco de dados bioinformático indexado pelo consórcio UniProt.',
            authors: ['UniProt Consortium (EMBL-EBI / SIB)'],
            published: '',
            doi: d.doiId || undefined,
            landingUrl,
            keywords: ['Bioinformática', 'UniProt Databases', d.category || '', d.abbrev || ''].filter(Boolean),
            journal: 'UniProt Cross-Referenced Databases',
          };
        });
      res.json({ totalCount: totalHeader > 0 ? totalHeader : items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar UniProt Databases.' });
    }
  });

  app.post('/api/repos/gbif_orgs', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const offset = (page - 1) * perPage;
    const query = rawQuery || 'museum';
    const targetUrl = new URL('https://api.gbif.org/v1/organization');
    targetUrl.searchParams.set('q', query);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('offset', String(offset));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `GBIF Organizations HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          key?: string;
          title?: string;
          description?: string;
          country?: string;
          city?: string;
          homepage?: string[];
          numPublishedDatasets?: number;
        }>;
      };
      const items = (data.results || [])
        .filter((o) => Boolean(o?.key && o?.title))
        .slice(0, perPage)
        .map((o) => {
          const id = String(o.key || '').trim();
          const location = [o.city, o.country].filter(Boolean).join(', ');
          const summaryParts = [
            o.description ? String(o.description).replace(/\s+/g, ' ').trim() : '',
            location ? `Localização: ${location}.` : '',
            typeof o.numPublishedDatasets === 'number' ? `Datasets publicados: ${o.numPublishedDatasets}.` : '',
          ].filter(Boolean);
          return {
            id,
            title: String(o.title || id).trim(),
            summary: summaryParts.join(' ').slice(0, 800) || 'Organização científica registrada no GBIF.',
            authors: [String(o.title || 'GBIF Publisher').trim()],
            published: '',
            landingUrl: `https://www.gbif.org/publisher/${encodeURIComponent(id)}`,
            keywords: ['Instituições', 'GBIF', o.country || ''].filter(Boolean),
            journal: 'GBIF Research Organizations',
          };
        });
      res.json({ totalCount: Number(data.count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar GBIF Organizations.' });
    }
  });

  app.post('/api/repos/openfda_food_recalls', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'milk';
    const targetUrl = new URL('https://api.fda.gov/food/enforcement.json');
    targetUrl.searchParams.set('search', `product_description:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Food Enforcement HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          event_id?: string;
          recall_number?: string;
          recalling_firm?: string;
          product_description?: string;
          reason_for_recall?: string;
          classification?: string;
          report_date?: string;
          status?: string;
        }>;
      };
      const items = (data.results || [])
        .slice(0, perPage)
        .map((r, idx) => {
          const id = String(r.recall_number || r.event_id || `fda-food-${skip + idx}`).trim();
          const rd = r.report_date && /^\d{8}$/.test(r.report_date)
            ? `${r.report_date.slice(0, 4)}-${r.report_date.slice(4, 6)}-${r.report_date.slice(6, 8)}`
            : '';
          return {
            id,
            title: `${r.recalling_firm || 'FDA Food Enforcement'} (${id})`,
            summary: [
              r.reason_for_recall ? `Motivo: ${r.reason_for_recall}` : '',
              r.product_description ? `Produto: ${r.product_description}` : '',
              r.classification ? `Classificação: ${r.classification}.` : '',
            ].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: ['U.S. Food and Drug Administration (openFDA)'],
            published: rd,
            landingUrl: `https://www.accessdata.fda.gov/scripts/ires/index.cfm?Event=${encodeURIComponent(String(r.event_id || ''))}`,
            keywords: ['Segurança Alimentar', 'openFDA', r.classification || '', r.status || ''].filter(Boolean),
            journal: 'openFDA Food Safety Recalls',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Food Safety Recalls.' });
    }
  });

  app.post('/api/repos/artic_artworks', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'impressionism';
    const targetUrl = new URL('https://api.artic.edu/api/v1/artworks/search');
    targetUrl.searchParams.set('q', query);
    targetUrl.searchParams.set('page', String(page));
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('fields', 'id,title,artist_title,date_display,medium_display,place_of_origin,is_public_domain');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Art Institute of Chicago HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        pagination?: { total?: number };
        data?: Array<{
          id?: number;
          title?: string;
          artist_title?: string;
          date_display?: string;
          medium_display?: string;
          place_of_origin?: string;
          is_public_domain?: boolean;
        }>;
      };
      const items = (data.data || [])
        .filter((a) => Boolean(a?.id && a?.title))
        .slice(0, perPage)
        .map((a) => {
          const id = String(a.id);
          const summary = [
            a.artist_title ? `Artista: ${a.artist_title}.` : '',
            a.date_display ? `Data: ${a.date_display}.` : '',
            a.medium_display ? `Técnica: ${a.medium_display}.` : '',
            a.place_of_origin ? `Origem: ${a.place_of_origin}.` : '',
            a.is_public_domain ? 'Domínio público (CC0).' : '',
          ].filter(Boolean).join(' ');
          return {
            id,
            title: String(a.title || id).trim(),
            summary: summary || 'Obra catalogada no Art Institute of Chicago.',
            authors: a.artist_title ? [a.artist_title] : ['Art Institute of Chicago'],
            published: '',
            landingUrl: `https://www.artic.edu/artworks/${encodeURIComponent(id)}`,
            keywords: ['História da Arte', 'Humanidades', 'Art Institute of Chicago', a.place_of_origin || ''].filter(Boolean),
            journal: 'Art Institute of Chicago Open Collection',
          };
        });
      res.json({ totalCount: Number(data.pagination?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Art Institute of Chicago.' });
    }
  });

  app.post('/api/repos/wellcome_works', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'malaria';
    const targetUrl = new URL('https://api.wellcomecollection.org/catalogue/v2/works');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('page', String(page));
    targetUrl.searchParams.set('pageSize', String(perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Wellcome Collection HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        totalResults?: number;
        results?: Array<{
          id?: string;
          title?: string;
          physicalDescription?: string;
          workType?: { label?: string };
        }>;
      };
      const items = (data.results || [])
        .filter((w) => Boolean(w?.id && w?.title))
        .slice(0, perPage)
        .map((w) => {
          const id = String(w.id || '').trim();
          const summary = [
            w.workType?.label ? `Formato: ${w.workType.label}.` : '',
            w.physicalDescription ? `Descrição: ${w.physicalDescription}` : '',
          ].filter(Boolean).join(' ').slice(0, 800);
          return {
            id,
            title: String(w.title || id).replace(/\s+/g, ' ').trim(),
            summary: summary || 'Obra catalogada no acervo histórico de saúde e ciência da Wellcome Collection.',
            authors: ['Wellcome Collection'],
            published: '',
            landingUrl: `https://wellcomecollection.org/works/${encodeURIComponent(id)}`,
            keywords: ['História da Medicina', 'Wellcome Collection', w.workType?.label || ''].filter(Boolean),
            journal: 'Wellcome Collection Catalogue',
          };
        });
      res.json({ totalCount: Number(data.totalResults || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Wellcome Collection.' });
    }
  });

  app.post('/api/repos/smithsonian_open', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'dinosaur';
    const apiKey = process.env.SMITHSONIAN_API_KEY || 'DEMO_KEY';
    const targetUrl = new URL('https://api.si.edu/openaccess/api/v1.0/search');
    targetUrl.searchParams.set('q', query);
    targetUrl.searchParams.set('rows', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('api_key', apiKey);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Smithsonian HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        response?: {
          rowCount?: number;
          rows?: Array<{
            id?: string;
            title?: string;
            unitCode?: string;
            url?: string;
            content?: {
              freetext?: {
                date?: Array<{ content?: string }>;
                name?: Array<{ label?: string; content?: string }>;
                notes?: Array<{ content?: string }>;
              };
              indexedStructured?: {
                topic?: string[];
              };
            };
          }>;
        };
      };
      const items = (data.response?.rows || [])
        .filter((r) => Boolean(r?.id && r?.title))
        .slice(0, perPage)
        .map((r) => {
          const id = String(r.id || '').trim();
          const authors = (r.content?.freetext?.name || [])
            .map((n) => n.content || '')
            .filter(Boolean)
            .slice(0, 4);
          const note = r.content?.freetext?.notes?.[0]?.content || '';
          const dateVal = r.content?.freetext?.date?.[0]?.content || '';
          const yearMatch = dateVal.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
          const topics = (r.content?.indexedStructured?.topic || []).slice(0, 3);
          return {
            id,
            title: String(r.title || id).replace(/\s+/g, ' ').trim(),
            summary: String(note || `Registro aberto do Smithsonian Institution (${r.unitCode || 'SI'}).`).replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: authors.length > 0 ? authors : ['Smithsonian Institution'],
            published: yearMatch ? `${yearMatch[1]}-01-01` : '',
            landingUrl: `https://www.si.edu/object/${encodeURIComponent(r.url || id)}`,
            keywords: ['Smithsonian', 'Acesso Aberto', r.unitCode || '', ...topics].filter(Boolean),
            journal: 'Smithsonian Institution Open Access',
          };
        });
      res.json({ totalCount: Number(data.response?.rowCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Smithsonian Open Access.' });
    }
  });

  app.post('/api/repos/cleveland_art', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const query = rawQuery || 'monet';
    const targetUrl = new URL('https://openaccess-api.clevelandart.org/api/artworks/');
    targetUrl.searchParams.set('q', query);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Cleveland Museum of Art HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        info?: { total?: number };
        data?: Array<{
          id?: number;
          title?: string;
          tombstone?: string;
          url?: string;
          creation_date?: string;
          department?: string;
          share_license_status?: string;
          creators?: Array<{ description?: string }>;
        }>;
      };
      const items = (data.data || [])
        .filter((a) => Boolean(a?.id && a?.title))
        .slice(0, perPage)
        .map((a) => {
          const id = String(a.id);
          const creators = (a.creators || []).map((c) => c.description || '').filter(Boolean);
          return {
            id,
            title: String(a.title || id).replace(/\s+/g, ' ').trim(),
            summary: String(a.tombstone || '').replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: creators.length > 0 ? creators : ['Cleveland Museum of Art'],
            published: '',
            landingUrl: a.url || `https://www.clevelandart.org/art/${encodeURIComponent(id)}`,
            keywords: ['História da Arte', 'CC0', 'Cleveland Museum of Art', a.department || ''].filter(Boolean),
            journal: 'Cleveland Museum of Art Open Access',
          };
        });
      res.json({ totalCount: Number(data.info?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Cleveland Museum of Art.' });
    }
  });

  app.post('/api/repos/usda_fdc', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'apple';
    const apiKey = process.env.USDA_FDC_API_KEY || 'DEMO_KEY';
    const targetUrl = new URL('https://api.nal.usda.gov/fdc/v1/foods/search');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('pageSize', String(perPage));
    targetUrl.searchParams.set('pageNumber', String(page));
    targetUrl.searchParams.set('api_key', apiKey);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `USDA FoodData Central HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        totalHits?: number;
        foods?: Array<{
          fdcId?: number;
          description?: string;
          dataType?: string;
          foodCategory?: string;
          brandOwner?: string;
          ingredients?: string;
          publishedDate?: string;
        }>;
      };
      const items = (data.foods || [])
        .filter((f) => Boolean(f?.fdcId && f?.description))
        .slice(0, perPage)
        .map((f) => {
          const id = String(f.fdcId);
          return {
            id,
            title: `${f.description} (FDC ${id})`,
            summary: [
              f.foodCategory ? `Categoria: ${f.foodCategory}.` : '',
              f.dataType ? `Tipo de registro: ${f.dataType}.` : '',
              f.ingredients ? `Ingredientes: ${f.ingredients}` : '',
            ].filter(Boolean).join(' ').slice(0, 800),
            authors: ['USDA FoodData Central (NAL)'],
            published: f.publishedDate || '',
            landingUrl: `https://fdc.nal.usda.gov/food-details/${encodeURIComponent(id)}/nutrients`,
            keywords: ['Nutrição', 'Ciência de Alimentos', 'USDA', f.foodCategory || ''].filter(Boolean),
            journal: 'USDA FoodData Central',
          };
        });
      res.json({ totalCount: Number(data.totalHits || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar USDA FoodData Central.' });
    }
  });

  app.post('/api/repos/ebi_omim', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/omim');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI OMIM HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = String(e.fields?.name?.[0] || id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const summary = String(e.fields?.description?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
          return {
            id,
            title: `${name} (OMIM ${id})`,
            summary,
            authors: ['OMIM / Johns Hopkins University (via EMBL-EBI)'],
            published: '',
            landingUrl: `https://omim.org/entry/${encodeURIComponent(id)}`,
            keywords: ['Genética Médica', 'OMIM', 'Herança Mendeliana', id].filter(Boolean),
            journal: 'OMIM (via EMBL-EBI)',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar OMIM via EMBL-EBI.' });
    }
  });

  app.post('/api/repos/ebi_chebi', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'glucose';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/chebi');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI ChEBI HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          acc?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const acc = String(e.acc || `CHEBI:${e.id || ''}`).trim();
          const name = String(e.fields?.name?.[0] || acc).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const summary = String(e.fields?.description?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
          return {
            id: acc,
            title: `${name} (${acc})`,
            summary: summary || 'Entidade química de interesse biológico registrada no EMBL-EBI ChEBI.',
            authors: ['EMBL-EBI ChEBI'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/chebi/searchId.do?chebiId=${encodeURIComponent(acc)}`,
            keywords: ['Bioquímica', 'ChEBI', 'EMBL-EBI', acc].filter(Boolean),
            journal: 'EMBL-EBI ChEBI',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI ChEBI.' });
    }
  });

  app.post('/api/repos/ebi_go', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'apoptosis';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/go');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI Gene Ontology HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = String(e.fields?.name?.[0] || id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const summary = String(e.fields?.description?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
          return {
            id,
            title: `${name} (${id})`,
            summary: summary || 'Termo da ontologia gênica (Gene Ontology) catalogado pelo EMBL-EBI.',
            authors: ['Gene Ontology Consortium (EMBL-EBI)'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/QuickGO/term/${encodeURIComponent(id)}`,
            keywords: ['Gene Ontology', 'Ontologia', 'EMBL-EBI', id].filter(Boolean),
            journal: 'EMBL-EBI Gene Ontology',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Gene Ontology.' });
    }
  });

  app.post('/api/repos/ebi_emdb', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'ribosome';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/emdb');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI EMDB HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = String(e.fields?.name?.[0] || id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const summary = String(e.fields?.description?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
          return {
            id,
            title: `${name} (${id})`,
            summary: summary || 'Mapa estrutural de criomicroscopia eletrônica (Cryo-EM) no EMBL-EBI EMDB.',
            authors: ['EMBL-EBI Electron Microscopy Data Bank'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/emdb/${encodeURIComponent(id)}`,
            keywords: ['Cryo-EM', 'EMDB', 'Biologia Estrutural', id].filter(Boolean),
            journal: 'EMBL-EBI EMDB',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI EMDB.' });
    }
  });

  app.post('/api/repos/ebi_efo', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'asthma';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/efo');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI EFO HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = String(e.fields?.name?.[0] || id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const summary = String(e.fields?.description?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
          return {
            id,
            title: `${name} (EFO:${id})`,
            summary: summary || 'Termo da Experimental Factor Ontology (EFO) do EMBL-EBI.',
            authors: ['EMBL-EBI EFO'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/ols4/ontologies/efo/classes/http%253A%252F%252Fwww.ebi.ac.uk%252Fefo%252FEFO_${encodeURIComponent(id)}`,
            keywords: ['Ontologia', 'EFO', 'EMBL-EBI', `EFO:${id}`].filter(Boolean),
            journal: 'EMBL-EBI Experimental Factor Ontology',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI EFO.' });
    }
  });

  app.post('/api/repos/ebi_pdbe', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 240) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 100 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'insulin';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/pdbe');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EBI PDBe HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          acc?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.acc || e.id || '').trim();
          const name = String(e.fields?.name?.[0] || id).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
          const summary = String(e.fields?.description?.[0] || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
          return {
            id,
            title: `${name} (PDBe: ${id.toUpperCase()})`,
            summary: summary || 'Estrutura macromolecular 3D depositada no Protein Data Bank in Europe (PDBe).',
            authors: ['EMBL-EBI PDBe'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/pdbe/entry/pdb/${encodeURIComponent(id)}`,
            keywords: ['Biologia Estrutural', 'PDBe', 'EMBL-EBI', id.toUpperCase()].filter(Boolean),
            journal: 'Protein Data Bank in Europe (PDBe)',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI PDBe.' });
    }
  });

  app.post('/api/repos/openfda_drug_recalls', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'tablet';
    const targetUrl = new URL('https://api.fda.gov/drug/enforcement.json');
    targetUrl.searchParams.set('search', `product_description:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Drug Enforcement HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          event_id?: string;
          recall_number?: string;
          recalling_firm?: string;
          product_description?: string;
          reason_for_recall?: string;
          classification?: string;
          report_date?: string;
          status?: string;
        }>;
      };
      const items = (data.results || [])
        .slice(0, perPage)
        .map((r, idx) => {
          const id = String(r.recall_number || r.event_id || `fda-drug-${skip + idx}`).trim();
          const rd = r.report_date && /^\d{8}$/.test(r.report_date)
            ? `${r.report_date.slice(0, 4)}-${r.report_date.slice(4, 6)}-${r.report_date.slice(6, 8)}`
            : '';
          return {
            id,
            title: `${r.recalling_firm || 'FDA Drug Recall'} (${id})`,
            summary: [
              r.reason_for_recall ? `Motivo: ${r.reason_for_recall}` : '',
              r.product_description ? `Produto: ${r.product_description}` : '',
              r.classification ? `Classificação: ${r.classification}.` : '',
            ].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 800),
            authors: ['U.S. Food and Drug Administration (openFDA)'],
            published: rd,
            landingUrl: `https://www.accessdata.fda.gov/scripts/ires/index.cfm?Event=${encodeURIComponent(String(r.event_id || ''))}`,
            keywords: ['Farmacovigilância', 'openFDA', r.classification || '', r.status || ''].filter(Boolean),
            journal: 'openFDA Drug Enforcement',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Drug Enforcement.' });
    }
  });

  app.post('/api/repos/openfda_device_510k', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'stent';
    const targetUrl = new URL('https://api.fda.gov/device/510k.json');
    targetUrl.searchParams.set('search', `device_name:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA 510(k) HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          k_number?: string;
          device_name?: string;
          applicant?: string;
          decision_date?: string;
          decision_description?: string;
          advisory_committee_description?: string;
          product_code?: string;
        }>;
      };
      const items = (data.results || [])
        .filter((d) => Boolean(d?.k_number || d?.device_name))
        .slice(0, perPage)
        .map((d) => {
          const id = String(d.k_number || d.product_code || '').trim();
          const name = String(d.device_name || id).trim();
          return {
            id: id || name,
            title: id ? `${name} (${id})` : name,
            summary: [
              d.applicant ? `Requerente: ${d.applicant}.` : '',
              d.decision_description ? `Decisão: ${d.decision_description}.` : '',
              d.advisory_committee_description ? `Comitê: ${d.advisory_committee_description}.` : '',
            ].filter(Boolean).join(' ').slice(0, 800),
            authors: d.applicant ? [d.applicant] : ['U.S. Food and Drug Administration (openFDA)'],
            published: d.decision_date || '',
            landingUrl: `https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpmn/pmn.cfm?ID=${encodeURIComponent(id)}`,
            keywords: ['Dispositivos Médicos', 'FDA 510(k)', d.advisory_committee_description || '', id].filter(Boolean),
            journal: 'openFDA 510(k) Clearances',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA 510(k).' });
    }
  });

  app.post('/api/repos/federal_register', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'science';
    const targetUrl = new URL('https://www.federalregister.gov/api/v1/documents.json');
    targetUrl.searchParams.set('conditions[term]', query);
    targetUrl.searchParams.set('per_page', String(perPage));
    targetUrl.searchParams.set('page', String(page));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Federal Register HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          title?: string;
          type?: string;
          abstract?: string | null;
          html_url?: string;
          publication_date?: string;
          document_number?: string;
          agencies?: Array<{ name?: string }>;
        }>;
      };
      const items = (data.results || [])
        .filter((d) => Boolean(d?.title || d?.document_number))
        .slice(0, perPage)
        .map((d, idx) => {
          const id = String(d.document_number || `fr-${page}-${idx}`).trim();
          const agencyNames = (d.agencies || [])
            .map((a) => String(a?.name || '').trim())
            .filter(Boolean)
            .slice(0, 5);
          const landingUrl =
            typeof d.html_url === 'string' && d.html_url.startsWith('https://')
              ? d.html_url
              : `https://www.federalregister.gov/d/${encodeURIComponent(id)}`;
          return {
            id,
            title: String(d.title || id).trim(),
            summary: [
              d.abstract ? String(d.abstract).replace(/\s+/g, ' ').trim() : '',
              d.type ? `Tipo: ${d.type}.` : '',
            ].filter(Boolean).join(' ').slice(0, 900),
            authors: agencyNames.length > 0 ? agencyNames : ['U.S. Federal Register'],
            published: d.publication_date || '',
            landingUrl,
            keywords: ['Federal Register', 'Regulação', d.type || '', id].filter(Boolean),
            journal: 'U.S. Federal Register',
          };
        });
      res.json({ totalCount: Number(data.count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar U.S. Federal Register.' });
    }
  });

  app.post('/api/repos/ebi_mesh', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'diabetes';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/mesh');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI MeSH HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.id))
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          return {
            id,
            title: name ? `${name} (${id})` : id,
            summary: desc.slice(0, 900) || `Descritor médico MeSH ${id}.`,
            authors: ['NLM / EMBL-EBI MeSH'],
            published: '',
            landingUrl: `https://meshb.nlm.nih.gov/record/ui?ui=${encodeURIComponent(id)}`,
            keywords: ['MeSH', 'Terminologia Médica', 'EMBL-EBI', id],
            journal: 'MeSH Medical Subject Headings',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar MeSH (via EMBL-EBI).' });
    }
  });

  app.post('/api/repos/ebi_pfam', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'kinase';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/pfam');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI Pfam HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          acc?: string;
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.acc || e?.id))
        .slice(0, perPage)
        .map((e) => {
          const acc = String(e.acc || e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          return {
            id: acc,
            title: name ? `${name} (${acc})` : acc,
            summary: desc.slice(0, 900) || `Família de proteínas Pfam ${acc}.`,
            authors: ['EMBL-EBI Pfam'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/interpro/entry/pfam/${encodeURIComponent(acc)}`,
            keywords: ['Pfam', 'Proteínas', 'EMBL-EBI', acc],
            journal: 'EMBL-EBI Pfam Protein Families',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI Pfam.' });
    }
  });

  app.post('/api/repos/ebi_rfam', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'riboswitch';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/rfam');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI Rfam HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.id))
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          return {
            id,
            title: name ? `${name} (${id})` : id,
            summary: desc.slice(0, 900) || `Família de RNA Rfam ${id}.`,
            authors: ['EMBL-EBI Rfam'],
            published: '',
            landingUrl: `https://rfam.org/family/${encodeURIComponent(id)}`,
            keywords: ['Rfam', 'RNA', 'EMBL-EBI', id],
            journal: 'EMBL-EBI Rfam RNA Families',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI Rfam.' });
    }
  });

  app.post('/api/repos/ebi_metabolomics_wb', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/metabolomics_workbench');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Metabolomics Workbench HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.id))
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          return {
            id,
            title: name ? `${name} (${id})` : id,
            summary: desc.slice(0, 900) || `Estudo Metabolomics Workbench ${id}.`,
            authors: ['Metabolomics Workbench (EMBL-EBI)'],
            published: '',
            landingUrl: `https://www.metabolomicsworkbench.org/data/DRCCMetadata.php?Mode=Study&StudyID=${encodeURIComponent(id)}`,
            keywords: ['Metabolômica', 'EMBL-EBI', 'NIH', id],
            journal: 'Metabolomics Workbench (via EMBL-EBI)',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Metabolomics Workbench.' });
    }
  });

  app.post('/api/repos/ebi_ensembl_genomes', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'BRCA1';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/ensemblGenomes');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Ensembl Genomes HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          source?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.id))
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          return {
            id,
            title: name ? `${name} (${id})` : id,
            summary: desc.slice(0, 900) || `Registro genômico Ensembl Genomes ${id}.`,
            authors: ['EMBL-EBI Ensembl Genomes'],
            published: '',
            landingUrl: `https://ensemblgenomes.org/id/${encodeURIComponent(id)}`,
            keywords: ['Genômica', 'Ensembl Genomes', 'EMBL-EBI', e.source || '', id].filter(Boolean),
            journal: 'Ensembl Genomes (EMBL-EBI)',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Ensembl Genomes.' });
    }
  });

  app.post('/api/repos/ebi_taxonomy', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'panthera';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/taxonomy');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI Taxonomy HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          acc?: string;
          id?: string;
          fields?: { name?: string[]; description?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.acc || e?.id))
        .slice(0, perPage)
        .map((e) => {
          const acc = String(e.acc || e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          return {
            id: acc,
            title: name ? `${name} (Taxon:${acc})` : `Taxon:${acc}`,
            summary: desc.slice(0, 900) || `Registro taxonômico EMBL-EBI Taxon:${acc}.`,
            authors: ['EMBL-EBI Taxonomy'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/ena/browser/view/Taxon:${encodeURIComponent(acc)}`,
            keywords: ['Taxonomia', 'EMBL-EBI', 'ENA', acc],
            journal: 'EMBL-EBI Taxonomy',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI Taxonomy.' });
    }
  });

  app.post('/api/repos/gbif_collections', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const offset = (page - 1) * perPage;
    const targetUrl = new URL('https://api.gbif.org/v1/grscicoll/collection');
    if (rawQuery) targetUrl.searchParams.set('q', rawQuery);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('offset', String(offset));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `GBIF Collections HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          key?: string;
          code?: string;
          name?: string;
          description?: string;
          country?: string;
          city?: string;
          numberSpecimens?: number;
          institutionName?: string;
        }>;
      };
      const items = (data.results || [])
        .filter((c) => Boolean(c?.key && (c?.name || c?.code)))
        .slice(0, perPage)
        .map((c) => {
          const key = String(c.key || '').trim();
          const location = [c.city, c.country].filter(Boolean).join(', ');
          const specimens =
            typeof c.numberSpecimens === 'number' && c.numberSpecimens > 0
              ? `Espécimes: ${c.numberSpecimens.toLocaleString('en-US')}.`
              : '';
          return {
            id: key,
            title: c.code ? `${c.name || c.code} (${c.code})` : String(c.name || key),
            summary: [
              c.description ? String(c.description).replace(/\s+/g, ' ').trim() : '',
              location ? `Local: ${location}.` : '',
              specimens,
            ].filter(Boolean).join(' ').slice(0, 900) || `Coleção científica registrada no GBIF GRSciColl (${key}).`,
            authors: c.institutionName ? [c.institutionName] : ['GBIF GRSciColl'],
            published: '',
            landingUrl: `https://scientific-collections.gbif.org/collection/${encodeURIComponent(key)}`,
            keywords: ['GBIF', 'GRSciColl', 'Coleções Científicas', c.country || '', c.code || ''].filter(Boolean),
            journal: 'GBIF GRSciColl Scientific Collections',
          };
        });
      res.json({ totalCount: Number(data.count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar GBIF GRSciColl Collections.' });
    }
  });

  app.post('/api/repos/gbif_institutions', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const offset = (page - 1) * perPage;
    const targetUrl = new URL('https://api.gbif.org/v1/grscicoll/institution');
    if (rawQuery) targetUrl.searchParams.set('q', rawQuery);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('offset', String(offset));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `GBIF Institutions HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          key?: string;
          code?: string;
          name?: string;
          description?: string;
          country?: string;
          city?: string;
        }>;
      };
      const items = (data.results || [])
        .filter((inst) => Boolean(inst?.key && (inst?.name || inst?.code)))
        .slice(0, perPage)
        .map((inst) => {
          const key = String(inst.key || '').trim();
          const location = [inst.city, inst.country].filter(Boolean).join(', ');
          return {
            id: key,
            title: inst.code ? `${inst.name || inst.code} (${inst.code})` : String(inst.name || key),
            summary: [
              inst.description ? String(inst.description).replace(/\s+/g, ' ').trim() : '',
              location ? `Local: ${location}.` : '',
            ].filter(Boolean).join(' ').slice(0, 900) || `Instituição científica registrada no GBIF GRSciColl (${key}).`,
            authors: ['GBIF GRSciColl'],
            published: '',
            landingUrl: `https://scientific-collections.gbif.org/institution/${encodeURIComponent(key)}`,
            keywords: ['GBIF', 'GRSciColl', 'Instituições Científicas', inst.country || '', inst.code || ''].filter(Boolean),
            journal: 'GBIF GRSciColl Institutions',
          };
        });
      res.json({ totalCount: Number(data.count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar GBIF GRSciColl Institutions.' });
    }
  });

  app.post('/api/repos/openlibrary_subjects', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 100) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const offset = (page - 1) * perPage;
    const slug =
      rawQuery
        .toLowerCase()
        .replace(/[^a-z0-9\s_-]/g, '')
        .replace(/[\s-]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'physics';
    const targetUrl = new URL(`https://openlibrary.org/subjects/${encodeURIComponent(slug)}.json`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('offset', String(offset));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Open Library Subjects HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        work_count?: number;
        name?: string;
        works?: Array<{
          key?: string;
          title?: string;
          authors?: Array<{ name?: string }>;
          first_publish_year?: number;
          subject?: string[];
          edition_count?: number;
        }>;
      };
      const items = (data.works || [])
        .filter((w) => Boolean(w?.key && w?.title))
        .slice(0, perPage)
        .map((w) => {
          const rawKey = String(w.key || '').trim();
          const safePath = rawKey.startsWith('/') ? rawKey : `/${rawKey}`;
          const authors = (w.authors || [])
            .map((a) => String(a?.name || '').trim())
            .filter(Boolean)
            .slice(0, 6);
          const subjects = Array.isArray(w.subject) ? w.subject.filter(Boolean).slice(0, 5) : [];
          return {
            id: rawKey,
            title: String(w.title || rawKey).trim(),
            summary: [
              data.name ? `Assunto: ${data.name}.` : '',
              typeof w.edition_count === 'number' ? `Edições: ${w.edition_count}.` : '',
              subjects.length > 0 ? `Temas: ${subjects.join(', ')}.` : '',
            ].filter(Boolean).join(' ').slice(0, 900),
            authors: authors.length > 0 ? authors : ['Open Library'],
            published: w.first_publish_year ? String(w.first_publish_year) : '',
            landingUrl: `https://openlibrary.org${safePath}`,
            keywords: ['Open Library', slug, ...subjects.slice(0, 3)].filter(Boolean),
            journal: 'Open Library Academic Subjects',
          };
        });
      res.json({ totalCount: Number(data.work_count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Open Library Subjects.' });
    }
  });

  app.post('/api/repos/openfda_drug_ndc', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'ibuprofen';
    const targetUrl = new URL('https://api.fda.gov/drug/ndc.json');
    targetUrl.searchParams.set('search', `generic_name:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Drug NDC HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          product_ndc?: string;
          generic_name?: string;
          brand_name?: string;
          labeler_name?: string;
          dosage_form?: string;
          route?: string[];
          pharm_class?: string[];
          marketing_start_date?: string;
        }>;
      };
      const items = (data.results || [])
        .filter((d) => Boolean(d?.product_ndc || d?.generic_name || d?.brand_name))
        .slice(0, perPage)
        .map((d, idx) => {
          const id = String(d.product_ndc || `ndc-${skip + idx}`).trim();
          const name = String(d.brand_name || d.generic_name || id).trim();
          const msd =
            d.marketing_start_date && /^\d{8}$/.test(d.marketing_start_date)
              ? `${d.marketing_start_date.slice(0, 4)}-${d.marketing_start_date.slice(4, 6)}-${d.marketing_start_date.slice(6, 8)}`
              : '';
          const routes = Array.isArray(d.route) ? d.route.filter(Boolean).join(', ') : '';
          const pharm = Array.isArray(d.pharm_class) ? d.pharm_class.filter(Boolean).slice(0, 3).join('; ') : '';
          return {
            id,
            title: `${name} (NDC ${id})`,
            summary: [
              d.generic_name ? `Princípio ativo: ${d.generic_name}.` : '',
              d.dosage_form ? `Forma: ${d.dosage_form}.` : '',
              routes ? `Via: ${routes}.` : '',
              pharm ? `Classe: ${pharm}.` : '',
            ].filter(Boolean).join(' ').slice(0, 900),
            authors: d.labeler_name ? [d.labeler_name] : ['U.S. Food and Drug Administration (openFDA)'],
            published: msd,
            landingUrl: `https://www.accessdata.fda.gov/scripts/cder/ndc/index.cfm?searchterm=${encodeURIComponent(id)}`,
            keywords: ['Farmacologia', 'openFDA NDC', d.dosage_form || '', id].filter(Boolean),
            journal: 'openFDA Drug NDC Directory',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Drug NDC Directory.' });
    }
  });

  app.post('/api/repos/openfda_device_recalls', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'pump';
    const targetUrl = new URL('https://api.fda.gov/device/enforcement.json');
    targetUrl.searchParams.set('search', `product_description:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Device Enforcement HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          event_id?: string;
          recall_number?: string;
          recalling_firm?: string;
          product_description?: string;
          reason_for_recall?: string;
          classification?: string;
          report_date?: string;
          status?: string;
        }>;
      };
      const items = (data.results || [])
        .slice(0, perPage)
        .map((r, idx) => {
          const id = String(r.recall_number || r.event_id || `fda-dev-${skip + idx}`).trim();
          const rd =
            r.report_date && /^\d{8}$/.test(r.report_date)
              ? `${r.report_date.slice(0, 4)}-${r.report_date.slice(4, 6)}-${r.report_date.slice(6, 8)}`
              : '';
          return {
            id,
            title: `${r.recalling_firm || 'FDA Device Recall'} (${id})`,
            summary: [
              r.reason_for_recall ? `Motivo: ${r.reason_for_recall}` : '',
              r.product_description ? `Produto: ${r.product_description}` : '',
              r.classification ? `Classificação: ${r.classification}.` : '',
            ].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim().slice(0, 900),
            authors: ['U.S. Food and Drug Administration (openFDA)'],
            published: rd,
            landingUrl: `https://www.accessdata.fda.gov/scripts/ires/index.cfm?Event=${encodeURIComponent(String(r.event_id || ''))}`,
            keywords: ['Dispositivos Médicos', 'openFDA Recall', r.classification || '', r.status || ''].filter(Boolean),
            journal: 'openFDA Device Enforcement',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Device Enforcement.' });
    }
  });

  app.post('/api/repos/openfda_drug_events', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'ibuprofen';
    const targetUrl = new URL('https://api.fda.gov/drug/event.json');
    targetUrl.searchParams.set('search', `patient.drug.medicinalproduct:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Drug Events HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          safetyreportid?: string;
          receivedate?: string;
          primarysourcecountry?: string;
          serious?: string;
          patient?: {
            reaction?: Array<{ reactionmeddrapt?: string }>;
            drug?: Array<{ medicinalproduct?: string }>;
          };
        }>;
      };
      const items = (data.results || [])
        .slice(0, perPage)
        .map((r, idx) => {
          const id = String(r.safetyreportid || `faers-${skip + idx}`).trim();
          const rd =
            r.receivedate && /^\d{8}$/.test(r.receivedate)
              ? `${r.receivedate.slice(0, 4)}-${r.receivedate.slice(4, 6)}-${r.receivedate.slice(6, 8)}`
              : '';
          const drugs = (r.patient?.drug || [])
            .map((d) => String(d?.medicinalproduct || '').trim())
            .filter(Boolean)
            .slice(0, 4);
          const reactions = (r.patient?.reaction || [])
            .map((x) => String(x?.reactionmeddrapt || '').trim())
            .filter(Boolean)
            .slice(0, 5);
          return {
            id,
            title: drugs.length > 0 ? `${drugs[0]} — FAERS #${id}` : `Relato FAERS #${id}`,
            summary: [
              drugs.length > 0 ? `Fármacos: ${drugs.join(', ')}.` : '',
              reactions.length > 0 ? `Reações: ${reactions.join(', ')}.` : '',
              r.primarysourcecountry ? `País: ${r.primarysourcecountry}.` : '',
              r.serious === '1' ? 'Classificado como grave.' : '',
            ].filter(Boolean).join(' ').slice(0, 900),
            authors: ['U.S. Food and Drug Administration (FAERS)'],
            published: rd,
            landingUrl: `https://open.fda.gov/apis/drug/event/`,
            keywords: ['Farmacovigilância', 'openFDA FAERS', r.primarysourcecountry || '', ...reactions.slice(0, 2)].filter(Boolean),
            journal: 'openFDA Drug Adverse Events (FAERS)',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Drug Adverse Events.' });
    }
  });

  app.post('/api/repos/openfda_animal_events', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'vomiting';
    const targetUrl = new URL('https://api.fda.gov/animalandveterinary/event.json');
    targetUrl.searchParams.set('search', `reaction.veddra_term_name:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Animal Events HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          unique_aer_id_number?: string;
          original_receive_date?: string;
          animal?: { species?: string; breed?: { breed_component?: string } };
          reaction?: Array<{ veddra_term_name?: string }>;
          drug?: Array<{ brand_name?: string }>;
        }>;
      };
      const items = (data.results || [])
        .slice(0, perPage)
        .map((r, idx) => {
          const id = String(r.unique_aer_id_number || `vet-${skip + idx}`).trim();
          const rd =
            r.original_receive_date && /^\d{8}$/.test(r.original_receive_date)
              ? `${r.original_receive_date.slice(0, 4)}-${r.original_receive_date.slice(4, 6)}-${r.original_receive_date.slice(6, 8)}`
              : '';
          const reactions = (r.reaction || [])
            .map((x) => String(x?.veddra_term_name || '').trim())
            .filter(Boolean)
            .slice(0, 5);
          const species = String(r.animal?.species || '').trim();
          const drugs = (r.drug || [])
            .map((d) => String(d?.brand_name || '').trim())
            .filter(Boolean)
            .slice(0, 3);
          return {
            id,
            title: species ? `${species}: ${reactions[0] || id}` : `Evento Veterinário ${id}`,
            summary: [
              reactions.length > 0 ? `Reações: ${reactions.join(', ')}.` : '',
              drugs.length > 0 ? `Produtos: ${drugs.join(', ')}.` : '',
              r.animal?.breed?.breed_component ? `Raça: ${r.animal.breed.breed_component}.` : '',
            ].filter(Boolean).join(' ').slice(0, 900),
            authors: ['U.S. Food and Drug Administration (CVM / openFDA)'],
            published: rd,
            landingUrl: 'https://open.fda.gov/apis/animalandveterinary/event/',
            keywords: ['Medicina Veterinária', 'openFDA', species, ...reactions.slice(0, 2)].filter(Boolean),
            journal: 'openFDA Animal & Veterinary Events',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Animal & Veterinary Events.' });
    }
  });

  app.post('/api/repos/openfda_device_pma', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'stent';
    const targetUrl = new URL('https://api.fda.gov/device/pma.json');
    targetUrl.searchParams.set('search', `trade_name:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Device PMA HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          pma_number?: string;
          supplement_number?: string;
          applicant?: string;
          generic_name?: string;
          trade_name?: string;
          advisory_committee_description?: string;
          decision_date?: string;
          decision_code?: string;
        }>;
      };
      const items = (data.results || [])
        .filter((d) => Boolean(d?.pma_number || d?.trade_name || d?.generic_name))
        .slice(0, perPage)
        .map((d, idx) => {
          const pma = String(d.pma_number || `pma-${skip + idx}`).trim();
          const id = d.supplement_number ? `${pma}-${d.supplement_number}` : pma;
          const name = String(d.trade_name || d.generic_name || pma).trim();
          return {
            id,
            title: `${name} (${id})`,
            summary: [
              d.generic_name ? `Nome genérico: ${d.generic_name}.` : '',
              d.applicant ? `Requerente: ${d.applicant}.` : '',
              d.advisory_committee_description ? `Comitê: ${d.advisory_committee_description}.` : '',
              d.decision_code ? `Decisão: ${d.decision_code}.` : '',
            ].filter(Boolean).join(' ').slice(0, 900),
            authors: d.applicant ? [d.applicant] : ['U.S. Food and Drug Administration (openFDA)'],
            published: d.decision_date || '',
            landingUrl: `https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfpma/pma.cfm?id=${encodeURIComponent(pma)}`,
            keywords: ['Dispositivos Médicos', 'FDA PMA', d.advisory_committee_description || '', pma].filter(Boolean),
            journal: 'openFDA Device PMA Approvals',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Device PMA Approvals.' });
    }
  });

  app.post('/api/repos/openfda_food_event', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'vitamin';
    const targetUrl = new URL('https://api.fda.gov/food/event.json');
    targetUrl.searchParams.set('search', `products.name_brand:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Food Events HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          report_number?: string;
          date_created?: string;
          outcomes?: string[];
          reactions?: string[];
          products?: Array<{ name_brand?: string; industry_name?: string }>;
        }>;
      };
      const items = (data.results || [])
        .slice(0, perPage)
        .map((r, idx) => {
          const id = String(r.report_number || `caers-${skip + idx}`).trim();
          const rd =
            r.date_created && /^\d{8}$/.test(r.date_created)
              ? `${r.date_created.slice(0, 4)}-${r.date_created.slice(4, 6)}-${r.date_created.slice(6, 8)}`
              : '';
          const products = (r.products || [])
            .map((p) => String(p?.name_brand || '').trim())
            .filter(Boolean)
            .slice(0, 3);
          const reactions = Array.isArray(r.reactions) ? r.reactions.filter(Boolean).slice(0, 5) : [];
          const outcomes = Array.isArray(r.outcomes) ? r.outcomes.filter(Boolean).slice(0, 3) : [];
          return {
            id,
            title: products.length > 0 ? `${products[0]} (CAERS ${id})` : `Evento CAERS ${id}`,
            summary: [
              reactions.length > 0 ? `Reações: ${reactions.join(', ')}.` : '',
              outcomes.length > 0 ? `Desfechos: ${outcomes.join(', ')}.` : '',
            ].filter(Boolean).join(' ').slice(0, 900),
            authors: ['U.S. Food and Drug Administration (CAERS / openFDA)'],
            published: rd,
            landingUrl: 'https://open.fda.gov/apis/food/event/',
            keywords: ['Segurança Alimentar', 'openFDA CAERS', ...reactions.slice(0, 2)].filter(Boolean),
            journal: 'openFDA Food Adverse Events (CAERS)',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Food Adverse Events.' });
    }
  });

  app.post('/api/repos/openfda_device_udi', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'stent';
    const targetUrl = new URL('https://api.fda.gov/device/udi.json');
    targetUrl.searchParams.set('search', `brand_name:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Device UDI HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          public_device_record_key?: string;
          brand_name?: string;
          company_name?: string;
          device_description?: string;
          mri_safety?: string;
          publish_date?: string;
          commercial_distribution_status?: string;
        }>;
      };
      const items = (data.results || [])
        .filter((d) => Boolean(d?.public_device_record_key || d?.brand_name))
        .slice(0, perPage)
        .map((d, idx) => {
          const id = String(d.public_device_record_key || `udi-${skip + idx}`).trim();
          const name = String(d.brand_name || id).trim();
          return {
            id,
            title: name,
            summary: [
              d.device_description ? String(d.device_description).replace(/\s+/g, ' ').trim() : '',
              d.mri_safety ? `Ressonância Magnética: ${d.mri_safety}.` : '',
              d.commercial_distribution_status ? `Status: ${d.commercial_distribution_status}.` : '',
            ].filter(Boolean).join(' ').slice(0, 900),
            authors: d.company_name ? [d.company_name] : ['U.S. Food and Drug Administration (GUDID)'],
            published: d.publish_date || '',
            landingUrl: `https://accessgudid.nlm.nih.gov/devices/${encodeURIComponent(id)}`,
            keywords: ['Dispositivos Médicos', 'FDA UDI', 'GUDID', d.mri_safety || ''].filter(Boolean),
            journal: 'openFDA Device UDI (GUDID)',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Device UDI (GUDID).' });
    }
  });

  app.post('/api/repos/openfda_cosmetic_event', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'shampoo';
    const targetUrl = new URL('https://api.fda.gov/cosmetic/event.json');
    targetUrl.searchParams.set('search', `products.product_name:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Cosmetic Events HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          report_number?: string;
          initial_received_date?: string;
          reactions?: string[];
          outcomes?: string[];
          products?: Array<{ product_name?: string; role?: string }>;
        }>;
      };
      const items = (data.results || [])
        .slice(0, perPage)
        .map((r, idx) => {
          const id = String(r.report_number || `cosm-${skip + idx}`).trim();
          const rd =
            r.initial_received_date && /^\d{8}$/.test(r.initial_received_date)
              ? `${r.initial_received_date.slice(0, 4)}-${r.initial_received_date.slice(4, 6)}-${r.initial_received_date.slice(6, 8)}`
              : '';
          const products = (r.products || [])
            .map((p) => String(p?.product_name || '').trim())
            .filter(Boolean)
            .slice(0, 3);
          const reactions = Array.isArray(r.reactions) ? r.reactions.filter(Boolean).slice(0, 5) : [];
          return {
            id,
            title: products.length > 0 ? `${products[0]} (FDA #${id})` : `Evento Cosmético #${id}`,
            summary: [
              reactions.length > 0 ? `Reações: ${reactions.join(', ')}.` : '',
              Array.isArray(r.outcomes) && r.outcomes.length > 0 ? `Desfechos: ${r.outcomes.slice(0, 3).join(', ')}.` : '',
            ].filter(Boolean).join(' ').slice(0, 900),
            authors: ['U.S. Food and Drug Administration (openFDA)'],
            published: rd,
            landingUrl: 'https://open.fda.gov/apis/cosmetic/event/',
            keywords: ['Cosmetovigilância', 'openFDA', ...reactions.slice(0, 2)].filter(Boolean),
            journal: 'openFDA Cosmetic Adverse Events',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Cosmetic Adverse Events.' });
    }
  });

  app.post('/api/repos/nasa_neo', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 20 ? rawPerPage : 10;
    const apiKey = process.env.NASA_API_KEY || 'DEMO_KEY';
    const targetUrl = new URL('https://api.nasa.gov/neo/rest/v1/neo/browse');
    targetUrl.searchParams.set('page', String(page - 1));
    targetUrl.searchParams.set('size', String(rawQuery ? 20 : perPage));
    targetUrl.searchParams.set('api_key', apiKey);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA NeoWs HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        page?: { total_elements?: number };
        near_earth_objects?: Array<{
          id?: string;
          name?: string;
          designation?: string;
          absolute_magnitude_h?: number;
          is_potentially_hazardous_asteroid?: boolean;
          estimated_diameter?: { kilometers?: { estimated_diameter_min?: number; estimated_diameter_max?: number } };
          nasa_jpl_url?: string;
          close_approach_data?: Array<{ close_approach_date?: string }>;
        }>;
      };
      const allNeos = data.near_earth_objects || [];
      const filtered = rawQuery
        ? allNeos.filter((n) => `${n.name || ''} ${n.designation || ''} ${n.id || ''}`.toLowerCase().includes(rawQuery))
        : allNeos;
      const chosen = filtered.length > 0 ? filtered : allNeos;
      const items = chosen.slice(0, perPage).map((n) => {
        const id = String(n.id || n.designation || '').trim();
        const diam = n.estimated_diameter?.kilometers;
        const diamTxt =
          typeof diam?.estimated_diameter_min === 'number' && typeof diam?.estimated_diameter_max === 'number'
            ? `Diâmetro estimado: ${diam.estimated_diameter_min.toFixed(2)}–${diam.estimated_diameter_max.toFixed(2)} km.`
            : '';
        const landingUrl =
          typeof n.nasa_jpl_url === 'string' && n.nasa_jpl_url.startsWith('https://')
            ? n.nasa_jpl_url
            : `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(id)}`;
        return {
          id,
          title: String(n.name || n.designation || id).trim(),
          summary: [
            n.designation ? `Designação: ${n.designation}.` : '',
            typeof n.absolute_magnitude_h === 'number' ? `Magnitude absoluta (H): ${n.absolute_magnitude_h}.` : '',
            diamTxt,
            n.is_potentially_hazardous_asteroid ? 'Potencialmente perigoso (PHA).' : 'Não classificado como PHA.',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NASA JPL Near-Earth Object Program (NeoWs)'],
          published: n.close_approach_data?.[0]?.close_approach_date || '',
          landingUrl,
          keywords: ['Astronomia', 'NASA NeoWs', 'Asteroides', n.is_potentially_hazardous_asteroid ? 'PHA' : 'NEO'],
          journal: 'NASA Near-Earth Objects (NeoWs)',
        };
      });
      res.json({ totalCount: Number(data.page?.total_elements || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA NeoWs.' });
    }
  });

  app.post('/api/repos/usgs_earthquakes', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const fetchLimit = rawQuery ? 200 : perPage;
    const offset = rawQuery ? 1 : (page - 1) * perPage + 1;
    const targetUrl = new URL('https://earthquake.usgs.gov/fdsnws/event/1/query');
    targetUrl.searchParams.set('format', 'geojson');
    targetUrl.searchParams.set('limit', String(fetchLimit));
    targetUrl.searchParams.set('offset', String(offset));
    targetUrl.searchParams.set('minmagnitude', '4.5');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `USGS Earthquakes HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        metadata?: { count?: number };
        features?: Array<{
          id?: string;
          properties?: {
            title?: string;
            mag?: number;
            place?: string;
            time?: number;
            url?: string;
            status?: string;
            type?: string;
          };
        }>;
      };
      const all = data.features || [];
      const filtered = rawQuery
        ? all.filter((f) => `${f.properties?.title || ''} ${f.properties?.place || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = rawQuery ? (page - 1) * perPage : 0;
      const items = filtered.slice(start, start + perPage).map((f) => {
        const p = f.properties || {};
        const id = String(f.id || '').trim();
        const published =
          typeof p.time === 'number' && Number.isFinite(p.time)
            ? new Date(p.time).toISOString().slice(0, 10)
            : '';
        const landingUrl =
          typeof p.url === 'string' && p.url.startsWith('https://')
            ? p.url
            : `https://earthquake.usgs.gov/earthquakes/eventpage/${encodeURIComponent(id)}`;
        return {
          id,
          title: String(p.title || p.place || id).trim(),
          summary: [
            typeof p.mag === 'number' ? `Magnitude: ${p.mag}.` : '',
            p.place ? `Região: ${p.place}.` : '',
            p.status ? `Status: ${p.status}.` : '',
            p.type ? `Tipo: ${p.type}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['U.S. Geological Survey (USGS Earthquake Hazards Program)'],
          published,
          landingUrl,
          keywords: ['Sismologia', 'USGS', 'Geofísica', p.type || ''].filter(Boolean),
          journal: 'USGS Earthquake Catalog',
        };
      });
      res.json({ totalCount: rawQuery ? filtered.length : Math.max(Number(data.metadata?.count || 0), items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar USGS Earthquake Catalog.' });
    }
  });

  app.post('/api/repos/worldbank_indicators', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://api.worldbank.org/v2/indicator');
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('per_page', String(rawQuery ? 250 : perPage));
    targetUrl.searchParams.set('page', String(rawQuery ? 1 : page));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `World Bank Indicators HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as [
        { total?: number },
        Array<{
          id?: string;
          name?: string;
          sourceNote?: string;
          sourceOrganization?: string;
          source?: { value?: string };
          topics?: Array<{ value?: string }>;
        }>,
      ];
      const meta = Array.isArray(payload) ? payload[0] : {};
      const list = Array.isArray(payload) && Array.isArray(payload[1]) ? payload[1] : [];
      const filtered = rawQuery
        ? list.filter((it) => `${it.id || ''} ${it.name || ''} ${it.sourceNote || ''}`.toLowerCase().includes(rawQuery))
        : list;
      const start = rawQuery ? (page - 1) * perPage : 0;
      const items = filtered.slice(start, start + perPage).map((it) => {
        const id = String(it.id || '').trim();
        const topics = (it.topics || []).map((t) => String(t?.value || '').trim()).filter(Boolean);
        return {
          id,
          title: it.name ? `${it.name} (${id})` : id,
          summary: String(it.sourceNote || it.sourceOrganization || `Indicador aberto do Banco Mundial (${id}).`).replace(/\s+/g, ' ').trim().slice(0, 900),
          authors: [it.sourceOrganization || it.source?.value || 'World Bank Open Data'],
          published: '',
          landingUrl: `https://data.worldbank.org/indicator/${encodeURIComponent(id)}`,
          keywords: ['Banco Mundial', 'Indicadores', ...topics.slice(0, 3)].filter(Boolean),
          journal: 'World Bank Open Data Indicators',
        };
      });
      res.json({ totalCount: rawQuery ? filtered.length : Number(meta?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar World Bank Open Data Indicators.' });
    }
  });

  app.post('/api/repos/ebi_merops', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'protease';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/merops');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI MEROPS HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{ id?: string; fields?: { name?: string[]; description?: string[] } }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.id))
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          return {
            id,
            title: name ? `${name} (${id})` : id,
            summary: desc.slice(0, 900) || `Peptidase catalogada no MEROPS (${id}).`,
            authors: ['EMBL-EBI MEROPS Peptidase Database'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/merops/cgi-bin/pepsum?id=${encodeURIComponent(id)}`,
            keywords: ['MEROPS', 'Peptidases', 'EMBL-EBI', id],
            journal: 'EMBL-EBI MEROPS Peptidases',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI MEROPS.' });
    }
  });

  app.post('/api/repos/ebi_uniref100', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'insulin';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/uniref100');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description,length');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI UniRef100 HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{ id?: string; fields?: { name?: string[]; description?: string[]; length?: string[] } }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.id))
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          const len = Array.isArray(e.fields?.length) && e.fields!.length[0] ? `Comprimento: ${e.fields!.length[0]} aa.` : '';
          return {
            id,
            title: name ? `${name} (${id})` : id,
            summary: [desc, len].filter(Boolean).join(' ').slice(0, 900) || `Agrupamento de sequências proteicas ${id}.`,
            authors: ['UniProt / EMBL-EBI UniRef100'],
            published: '',
            landingUrl: `https://www.uniprot.org/uniref/${encodeURIComponent(id)}`,
            keywords: ['UniRef100', 'Proteínas', 'EMBL-EBI', id],
            journal: 'EMBL-EBI UniRef100 Protein Clusters',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI UniRef100.' });
    }
  });

  app.post('/api/repos/ebi_chembl_assay', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'kinase';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/chembl-assay');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI ChEMBL Assay HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{ id?: string; fields?: { name?: string[]; description?: string[] } }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.id))
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          return {
            id,
            title: name ? `${name} (${id})` : desc ? `${desc.slice(0, 72)} (${id})` : id,
            summary: desc.slice(0, 900) || `Bioensaio farmacológico ChEMBL ${id}.`,
            authors: ['EMBL-EBI ChEMBL'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/chembl/assay_report_card/${encodeURIComponent(id)}/`,
            keywords: ['ChEMBL', 'Bioensaios', 'EMBL-EBI', id],
            journal: 'EMBL-EBI ChEMBL Bioassays',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI ChEMBL Bioassays.' });
    }
  });

  app.post('/api/repos/nobel_prizes', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 100).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const categoryMap: Record<string, string> = {
      physics: 'phy',
      fisica: 'phy',
      chemistry: 'che',
      quimica: 'che',
      medicine: 'med',
      medicina: 'med',
      physiology: 'med',
      literature: 'lit',
      literatura: 'lit',
      peace: 'pea',
      paz: 'pea',
      economics: 'eco',
      economia: 'eco',
    };
    const catCode = categoryMap[rawQuery] || '';
    const yearMatch = /^\d{4}$/.test(rawQuery) ? rawQuery : '';
    const targetUrl = new URL('https://api.nobelprize.org/2.1/nobelPrizes');
    targetUrl.searchParams.set('limit', String(rawQuery && !catCode && !yearMatch ? 200 : perPage));
    targetUrl.searchParams.set('offset', String(rawQuery && !catCode && !yearMatch ? 0 : (page - 1) * perPage));
    if (catCode) targetUrl.searchParams.set('nobelPrizeCategory', catCode);
    if (yearMatch) targetUrl.searchParams.set('nobelPrizeYear', yearMatch);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Nobel Prizes HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { count?: number };
        nobelPrizes?: Array<{
          awardYear?: string;
          category?: { en?: string };
          categoryFullName?: { en?: string };
          dateAwarded?: string;
          laureates?: Array<{
            id?: string;
            knownName?: { en?: string };
            orgName?: { en?: string };
            motivation?: { en?: string };
          }>;
        }>;
      };
      const all = data.nobelPrizes || [];
      const filtered =
        rawQuery && !catCode && !yearMatch
          ? all.filter((p) => {
              const hay = [
                p.awardYear || '',
                p.categoryFullName?.en || '',
                ...(p.laureates || []).map((l) => `${l.knownName?.en || ''} ${l.orgName?.en || ''} ${l.motivation?.en || ''}`),
              ].join(' ').toLowerCase();
              return hay.includes(rawQuery);
            })
          : all;
      const start = rawQuery && !catCode && !yearMatch ? (page - 1) * perPage : 0;
      const items = filtered.slice(start, start + perPage).map((p, idx) => {
        const year = String(p.awardYear || '').trim();
        const cat = String(p.category?.en || 'Nobel').trim();
        const fullCat = String(p.categoryFullName?.en || `Nobel Prize in ${cat}`).trim();
        const authors = (p.laureates || [])
          .map((l) => String(l.knownName?.en || l.orgName?.en || '').trim())
          .filter(Boolean)
          .slice(0, 6);
        const motivation = (p.laureates || [])
          .map((l) => String(l.motivation?.en || '').trim())
          .filter(Boolean)
          .slice(0, 3)
          .join(' | ');
        return {
          id: `${cat.toLowerCase()}-${year}-${idx}`,
          title: `${fullCat} (${year})`,
          summary: motivation.slice(0, 900) || `Prêmio Nobel concedido em ${year} (${fullCat}).`,
          authors: authors.length > 0 ? authors : ['Nobel Foundation'],
          published: p.dateAwarded || year,
          landingUrl: `https://www.nobelprize.org/prizes/${encodeURIComponent(cat.toLowerCase())}/${encodeURIComponent(year)}/summary/`,
          keywords: ['Prêmio Nobel', cat, year].filter(Boolean),
          journal: 'Nobel Prize Awards',
        };
      });
      res.json({
        totalCount: rawQuery && !catCode && !yearMatch ? filtered.length : Number(data.meta?.count || items.length),
        items,
      });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Nobel Prize Awards.' });
    }
  });

  app.post('/api/repos/worldbank_countries', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://api.worldbank.org/v2/country');
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('per_page', String(rawQuery ? 300 : perPage));
    targetUrl.searchParams.set('page', String(rawQuery ? 1 : page));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `World Bank Countries HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as [
        { total?: number },
        Array<{
          id?: string;
          iso2Code?: string;
          name?: string;
          region?: { value?: string };
          incomeLevel?: { value?: string };
          lendingType?: { value?: string };
          capitalCity?: string;
        }>,
      ];
      const meta = Array.isArray(payload) ? payload[0] : {};
      const list = Array.isArray(payload) && Array.isArray(payload[1]) ? payload[1] : [];
      const filtered = rawQuery
        ? list.filter((c) => `${c.id || ''} ${c.name || ''} ${c.capitalCity || ''} ${c.region?.value || ''}`.toLowerCase().includes(rawQuery))
        : list;
      const start = rawQuery ? (page - 1) * perPage : 0;
      const items = filtered.slice(start, start + perPage).map((c) => {
        const id = String(c.id || c.iso2Code || '').trim();
        return {
          id,
          title: c.name ? `${c.name} (${id})` : id,
          summary: [
            c.region?.value ? `Região: ${c.region.value}.` : '',
            c.capitalCity ? `Capital: ${c.capitalCity}.` : '',
            c.incomeLevel?.value ? `Nível de renda: ${c.incomeLevel.value}.` : '',
            c.lendingType?.value ? `Categoria: ${c.lendingType.value}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['World Bank Open Data'],
          published: '',
          landingUrl: `https://data.worldbank.org/country/${encodeURIComponent(id.toLowerCase())}`,
          keywords: ['Banco Mundial', 'Países', 'Economia', c.region?.value || '', id].filter(Boolean),
          journal: 'World Bank Countries & Economies',
        };
      });
      res.json({ totalCount: rawQuery ? filtered.length : Number(meta?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar World Bank Countries.' });
    }
  });

  app.post('/api/repos/gbif_occurrences', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const offset = (page - 1) * perPage;
    const targetUrl = new URL('https://api.gbif.org/v1/occurrence/search');
    if (rawQuery) targetUrl.searchParams.set('q', rawQuery);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('offset', String(offset));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `GBIF Occurrences HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          key?: number;
          scientificName?: string;
          vernacularName?: string;
          kingdom?: string;
          family?: string;
          country?: string;
          locality?: string;
          eventDate?: string;
          basisOfRecord?: string;
          institutionCode?: string;
        }>;
      };
      const items = (data.results || [])
        .filter((o) => Boolean(o?.key))
        .slice(0, perPage)
        .map((o) => {
          const key = String(o.key || '').trim();
          const name = String(o.scientificName || o.vernacularName || `GBIF Occurrence ${key}`).trim();
          return {
            id: key,
            title: name,
            summary: [
              o.family ? `Família: ${o.family}.` : '',
              o.country ? `País: ${o.country}.` : '',
              o.locality ? `Localidade: ${o.locality}.` : '',
              o.basisOfRecord ? `Tipo: ${o.basisOfRecord}.` : '',
            ].filter(Boolean).join(' ').slice(0, 900) || `Registro de ocorrência GBIF ${key}.`,
            authors: o.institutionCode ? [o.institutionCode] : ['GBIF'],
            published: o.eventDate ? String(o.eventDate).slice(0, 10) : '',
            landingUrl: `https://www.gbif.org/occurrence/${encodeURIComponent(key)}`,
            keywords: ['GBIF', 'Biodiversidade', o.kingdom || '', o.country || ''].filter(Boolean),
            journal: 'GBIF Biodiversity Occurrences',
          };
        });
      res.json({ totalCount: Number(data.count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar GBIF Occurrences.' });
    }
  });

  app.post('/api/repos/nasa_donki_cme', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://ccmc.gsfc.nasa.gov/DONKI/WS/get/CME');
    targetUrl.searchParams.set('startDate', '2024-04-01');
    targetUrl.searchParams.set('endDate', '2024-05-30');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA DONKI CME HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        activityID?: string;
        startTime?: string;
        note?: string;
        sourceLocation?: string;
        link?: string;
        instruments?: Array<{ displayName?: string }>;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((e) => `${e.activityID || ''} ${e.note || ''} ${e.sourceLocation || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e) => {
        const id = String(e.activityID || '').trim();
        const inst = (e.instruments || []).map((i) => String(i?.displayName || '').trim()).filter(Boolean).slice(0, 3);
        const landingUrl =
          typeof e.link === 'string' && e.link.startsWith('https://')
            ? e.link
            : 'https://ccmc.gsfc.nasa.gov/tools/DONKI/';
        return {
          id,
          title: `CME ${id}`,
          summary: [
            e.note ? String(e.note).replace(/\s+/g, ' ').trim() : '',
            e.sourceLocation ? `Região solar: ${e.sourceLocation}.` : '',
            inst.length > 0 ? `Instrumentos: ${inst.join(', ')}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900) || `Ejeção de massa coronal registrada pelo NASA DONKI (${id}).`,
          authors: ['NASA CCMC DONKI'],
          published: e.startTime ? String(e.startTime).slice(0, 10) : '',
          landingUrl,
          keywords: ['Clima Espacial', 'NASA DONKI', 'CME', e.sourceLocation || ''].filter(Boolean),
          journal: 'NASA DONKI Coronal Mass Ejections',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA DONKI CME.' });
    }
  });

  app.post('/api/repos/nasa_donki_gst', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://ccmc.gsfc.nasa.gov/DONKI/WS/get/GST');
    targetUrl.searchParams.set('startDate', '2024-04-01');
    targetUrl.searchParams.set('endDate', '2024-05-30');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA DONKI GST HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        gstID?: string;
        startTime?: string;
        link?: string;
        allKpIndex?: Array<{ kpIndex?: number; source?: string }>;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((e) => `${e.gstID || ''} ${e.startTime || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e) => {
        const id = String(e.gstID || '').trim();
        const kps = (e.allKpIndex || [])
          .map((k) => (typeof k?.kpIndex === 'number' ? k.kpIndex : null))
          .filter((v): v is number => v !== null);
        const maxKp = kps.length > 0 ? Math.max(...kps) : null;
        const landingUrl =
          typeof e.link === 'string' && e.link.startsWith('https://')
            ? e.link
            : 'https://ccmc.gsfc.nasa.gov/tools/DONKI/';
        return {
          id,
          title: `Tempestade Geomagnética ${id}`,
          summary: [
            maxKp !== null ? `Índice Kp máximo: ${maxKp}.` : '',
            kps.length > 0 ? `Medições Kp registradas: ${kps.length}.` : '',
            e.startTime ? `Início (UTC): ${e.startTime}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NASA CCMC DONKI / NOAA'],
          published: e.startTime ? String(e.startTime).slice(0, 10) : '',
          landingUrl,
          keywords: ['Geomagnética', 'NASA DONKI', 'Clima Espacial'],
          journal: 'NASA DONKI Geomagnetic Storms',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA DONKI GST.' });
    }
  });

  app.post('/api/repos/openfda_drugsfda', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'ibuprofen';
    const targetUrl = new URL('https://api.fda.gov/drug/drugsfda.json');
    targetUrl.searchParams.set('search', `openfda.generic_name:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Drugs@FDA HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          application_number?: string;
          sponsor_name?: string;
          products?: Array<{ brand_name?: string; dosage_form?: string; route?: string; marketing_status?: string }>;
          submissions?: Array<{ submission_status_date?: string }>;
        }>;
      };
      const items = (data.results || [])
        .filter((d) => Boolean(d?.application_number))
        .slice(0, perPage)
        .map((d) => {
          const id = String(d.application_number || '').trim();
          const firstProd = d.products?.[0];
          const rawDate = d.submissions?.[0]?.submission_status_date || '';
          const published = /^\d{8}$/.test(rawDate)
            ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}`
            : '';
          return {
            id,
            title: firstProd?.brand_name ? `${firstProd.brand_name} (${id})` : `Drugs@FDA ${id}`,
            summary: [
              d.sponsor_name ? `Patrocinador: ${d.sponsor_name}.` : '',
              firstProd?.dosage_form ? `Forma: ${firstProd.dosage_form}.` : '',
              firstProd?.route ? `Via: ${firstProd.route}.` : '',
              firstProd?.marketing_status ? `Status: ${firstProd.marketing_status}.` : '',
            ].filter(Boolean).join(' ').slice(0, 900),
            authors: d.sponsor_name ? [d.sponsor_name] : ['U.S. Food and Drug Administration (Drugs@FDA)'],
            published,
            landingUrl: `https://www.accessdata.fda.gov/scripts/cder/daf/index.cfm?event=overview.process&ApplNo=${encodeURIComponent(id.replace(/\D+/g, ''))}`,
            keywords: ['Drugs@FDA', 'openFDA', 'Aprovação', id].filter(Boolean),
            journal: 'openFDA Drugs@FDA Approvals',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Drugs@FDA.' });
    }
  });

  app.post('/api/repos/openfda_device_reg', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const cleaned = rawQuery.replace(/[^a-zA-Z0-9\s-]/g, ' ').trim() || 'stent';
    const targetUrl = new URL('https://api.fda.gov/device/registrationlisting.json');
    targetUrl.searchParams.set('search', `products.openfda.device_name:${cleaned}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Device Registration HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          proprietary_name?: string[];
          establishment_type?: string[];
          registration?: {
            registration_number?: string;
            name?: string;
            reg_expiry_date_year?: string;
          };
          products?: Array<{ openfda?: { device_name?: string } }>;
        }>;
      };
      const items = (data.results || [])
        .slice(0, perPage)
        .map((r, idx) => {
          const id = String(r.registration?.registration_number || `reg-${skip + idx}`).trim();
          const prop = Array.isArray(r.proprietary_name) && r.proprietary_name[0] ? r.proprietary_name[0] : '';
          const devName = r.products?.[0]?.openfda?.device_name || '';
          const estType = Array.isArray(r.establishment_type) ? r.establishment_type.slice(0, 2).join('; ') : '';
          return {
            id,
            title: prop || devName || r.registration?.name || `Registro FDA ${id}`,
            summary: [
              r.registration?.name ? `Estabelecimento: ${r.registration.name}.` : '',
              devName ? `Dispositivo: ${devName}.` : '',
              estType ? `Tipo: ${estType}.` : '',
              r.registration?.reg_expiry_date_year ? `Validade: ${r.registration.reg_expiry_date_year}.` : '',
            ].filter(Boolean).join(' ').slice(0, 900),
            authors: r.registration?.name ? [r.registration.name] : ['U.S. Food and Drug Administration (openFDA)'],
            published: '',
            landingUrl: `https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfRL/rl.cfm?rid=${encodeURIComponent(id)}`,
            keywords: ['Dispositivos Médicos', 'openFDA', 'Registro', id].filter(Boolean),
            journal: 'openFDA Device Registrations & Listings',
          };
        });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Device Registrations.' });
    }
  });

  app.post('/api/repos/ebi_sra_study', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'covid';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/sra-study');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI SRA Study HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{ acc?: string; id?: string; fields?: { name?: string[]; description?: string[] } }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.acc || e?.id))
        .slice(0, perPage)
        .map((e) => {
          const acc = String(e.acc || e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          return {
            id: acc,
            title: name ? `${name} (${acc})` : desc ? `${desc.slice(0, 72)} (${acc})` : acc,
            summary: desc.slice(0, 900) || `Estudo de sequenciamento SRA ${acc}.`,
            authors: ['EMBL-EBI / ENA SRA'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/ena/browser/view/${encodeURIComponent(acc)}`,
            keywords: ['SRA', 'Sequenciamento', 'EMBL-EBI', acc],
            journal: 'EMBL-EBI SRA Sequencing Studies',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI SRA Study.' });
    }
  });

  app.post('/api/repos/ebi_rhea', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'glucose';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/rhea');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI Rhea HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{ acc?: string; id?: string; fields?: { name?: string[]; description?: string[] } }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.id || e?.acc))
        .slice(0, perPage)
        .map((e) => {
          const numId = String(e.id || '').trim();
          const acc = String(e.acc || `RHEA:${numId}`).trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          return {
            id: acc,
            title: name ? `${name} (${acc})` : acc,
            summary: desc.slice(0, 900) || `Reação bioquímica curada no banco Rhea (${acc}).`,
            authors: ['SIB / EMBL-EBI Rhea'],
            published: '',
            landingUrl: `https://www.rhea-db.org/rhea/${encodeURIComponent(numId || acc.replace(/\D+/g, ''))}`,
            keywords: ['Rhea', 'Bioquímica', 'EMBL-EBI', acc],
            journal: 'EMBL-EBI Rhea Biochemical Reactions',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI Rhea.' });
    }
  });

  app.post('/api/repos/ebi_uniref90', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'insulin';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/uniref90');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description,length');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI UniRef90 HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{ id?: string; fields?: { name?: string[]; description?: string[]; length?: string[] } }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.id))
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          const len = Array.isArray(e.fields?.length) && e.fields!.length[0] ? `Comprimento: ${e.fields!.length[0]} aa.` : '';
          return {
            id,
            title: name ? `${name} (${id})` : id,
            summary: [desc, len].filter(Boolean).join(' ').slice(0, 900) || `Agrupamento de sequências proteicas (90%) ${id}.`,
            authors: ['UniProt / EMBL-EBI UniRef90'],
            published: '',
            landingUrl: `https://www.uniprot.org/uniref/${encodeURIComponent(id)}`,
            keywords: ['UniRef90', 'Proteínas', 'EMBL-EBI', id],
            journal: 'EMBL-EBI UniRef90 Protein Clusters',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI UniRef90.' });
    }
  });

  app.post('/api/repos/ebi_uniref50', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'insulin';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/uniref50');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description,length');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI UniRef50 HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{ id?: string; fields?: { name?: string[]; description?: string[]; length?: string[] } }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.id))
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          const len = Array.isArray(e.fields?.length) && e.fields!.length[0] ? `Comprimento: ${e.fields!.length[0]} aa.` : '';
          return {
            id,
            title: name ? `${name} (${id})` : id,
            summary: [desc, len].filter(Boolean).join(' ').slice(0, 900) || `Agrupamento de sequências proteicas (50%) ${id}.`,
            authors: ['UniProt / EMBL-EBI UniRef50'],
            published: '',
            landingUrl: `https://www.uniprot.org/uniref/${encodeURIComponent(id)}`,
            keywords: ['UniRef50', 'Proteínas', 'EMBL-EBI', id],
            journal: 'EMBL-EBI UniRef50 Protein Clusters',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI UniRef50.' });
    }
  });

  app.post('/api/repos/ebi_chembl_target', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'kinase';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/chembl-target');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description,organism');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI ChEMBL Target HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{ id?: string; fields?: { name?: string[]; description?: string[]; organism?: string[] } }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.id))
        .slice(0, perPage)
        .map((e) => {
          const id = String(e.id || '').trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          const org = Array.isArray(e.fields?.organism) ? e.fields!.organism.filter(Boolean).join(', ') : '';
          return {
            id,
            title: name ? `${name} (${id})` : org ? `ChEMBL Target ${id} (${org})` : `ChEMBL Target ${id}`,
            summary: [desc, org ? `Organismo: ${org}.` : ''].filter(Boolean).join(' ').slice(0, 900) || `Alvo farmacológico ChEMBL ${id}.`,
            authors: ['EMBL-EBI ChEMBL'],
            published: '',
            landingUrl: `https://www.ebi.ac.uk/chembl/target_report_card/${encodeURIComponent(id)}/`,
            keywords: ['ChEMBL', 'Alvos Terapêuticos', 'EMBL-EBI', org, id].filter(Boolean),
            journal: 'EMBL-EBI ChEMBL Drug Targets',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI ChEMBL Targets.' });
    }
  });

  app.post('/api/repos/nlm_icd10', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'diabetes';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/icd10cm/v3/search');
    targetUrl.searchParams.set('sf', 'code,name');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM ICD-10-CM HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row) => {
        const code = String(row?.[0] || '').trim();
        const name = String(row?.[1] || '').trim();
        return {
          id: code,
          title: code && name ? `${name} (ICD-10-CM ${code})` : code || name,
          summary: `Classificação diagnóstica ICD-10-CM ${code}: ${name}. Base mantida pela National Library of Medicine (NIH/NLM).`.slice(0, 900),
          authors: ['NIH / NLM Clinical Tables'],
          published: '',
          landingUrl: `https://icd10cmtool.cdc.gov/?fy=FY2025&query=${encodeURIComponent(code || name)}`,
          keywords: ['ICD-10-CM', 'Diagnósticos', 'NLM', 'NIH', code].filter(Boolean),
          journal: 'NLM ICD-10-CM Diagnoses',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM ICD-10-CM.' });
    }
  });

  app.post('/api/repos/nlm_conditions', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'asthma';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/conditions/v3/search');
    targetUrl.searchParams.set('sf', 'primary_name,consumer_name,word_synonyms');
    targetUrl.searchParams.set('df', 'primary_name,consumer_name,icd10cm_codes');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM Conditions HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const ids = Array.isArray(data?.[1]) ? data[1] : [];
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row, idx) => {
        const id = String(ids[start + idx] || idx).trim();
        const primary = String(row?.[0] || '').trim();
        const consumer = String(row?.[1] || '').trim();
        const icd = String(row?.[2] || '').trim();
        return {
          id,
          title: primary || consumer || `Condição médica ${id}`,
          summary: [
            consumer && consumer !== primary ? `Nome usual: ${consumer}.` : '',
            icd ? `Código(s) ICD-10-CM: ${icd}.` : '',
            'Registro clínico mantido pela National Library of Medicine (NIH/NLM).',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NIH / NLM Clinical Tables'],
          published: '',
          landingUrl: `https://medlineplus.gov/search/?query=${encodeURIComponent(primary || query)}`,
          keywords: ['Condições Médicas', 'NLM', 'NIH', icd].filter(Boolean),
          journal: 'NLM Medical Conditions',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM Medical Conditions.' });
    }
  });

  app.post('/api/repos/nlm_rxterms', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'ibuprofen';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/rxterms/v3/search');
    targetUrl.searchParams.set('ef', 'STRENGTHS_AND_FORMS,RXCUIS');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM RxTerms HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [
        number,
        string[],
        { STRENGTHS_AND_FORMS?: string[][]; RXCUIS?: string[][] },
      ];
      const totalCount = Number(data?.[0] || 0);
      const names = Array.isArray(data?.[1]) ? data[1] : [];
      const strengths = Array.isArray(data?.[2]?.STRENGTHS_AND_FORMS) ? data[2].STRENGTHS_AND_FORMS : [];
      const rxcuis = Array.isArray(data?.[2]?.RXCUIS) ? data[2].RXCUIS : [];
      const start = (page - 1) * perPage;
      const items = names.slice(start, start + perPage).map((name, idx) => {
        const absIdx = start + idx;
        const formList = Array.isArray(strengths[absIdx]) ? strengths[absIdx].slice(0, 8).join(', ') : '';
        const cuiList = Array.isArray(rxcuis[absIdx]) ? rxcuis[absIdx].filter(Boolean) : [];
        const firstCui = cuiList[0] || '';
        return {
          id: firstCui || `rx_${absIdx}`,
          title: String(name || '').trim(),
          summary: [
            formList ? `Concentrações e formas: ${formList}.` : '',
            cuiList.length > 0 ? `RxCUI(s): ${cuiList.slice(0, 6).join(', ')}.` : '',
            'Vocabulário farmacológico RxTerms (NIH/NLM).',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NIH / NLM RxTerms'],
          published: '',
          landingUrl: firstCui
            ? `https://rxnav.nlm.nih.gov/REST/rxcui/${encodeURIComponent(firstCui)}/allrelated.json`
            : `https://clinicaltables.nlm.nih.gov/apidoc/rxterms/v3/doc.html`,
          keywords: ['RxTerms', 'Medicamentos', 'Farmacologia', 'NLM', 'NIH'],
          journal: 'NLM RxTerms Medications',
        };
      });
      res.json({ totalCount: totalCount || names.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM RxTerms.' });
    }
  });

  app.post('/api/repos/nlm_genes', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'BRCA1';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/ncbi_genes/v3/search');
    targetUrl.searchParams.set('df', 'Symbol,description,chromosome,type_of_gene');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM NCBI Genes HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const ids = Array.isArray(data?.[1]) ? data[1] : [];
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row, idx) => {
        const id = String(ids[start + idx] || idx).trim();
        const symbol = String(row?.[0] || '').trim();
        const desc = String(row?.[1] || '').trim();
        const chr = String(row?.[2] || '').trim();
        const geneType = String(row?.[3] || '').trim();
        return {
          id,
          title: symbol && desc ? `${symbol} — ${desc}` : symbol || desc || `Gene ${id}`,
          summary: [
            chr ? `Cromossomo: ${chr}.` : '',
            geneType ? `Tipo de gene: ${geneType}.` : '',
            id ? `Identificador: ${id}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900) || `Registro gênico NCBI (${symbol || id}).`,
          authors: ['NCBI / NLM Genes'],
          published: '',
          landingUrl: `https://www.ncbi.nlm.nih.gov/gene/?term=${encodeURIComponent(symbol || id)}`,
          keywords: ['Genes', 'NCBI', 'Genética', 'NLM', chr, geneType].filter(Boolean),
          journal: 'NLM NCBI Genes',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM NCBI Genes.' });
    }
  });

  app.post('/api/repos/nlm_hpo', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'fever';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/hpo/v3/search');
    targetUrl.searchParams.set('sf', 'id,name');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM HPO HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row) => {
        const id = String(row?.[0] || '').trim();
        const name = String(row?.[1] || '').trim();
        return {
          id,
          title: id && name ? `${name} (${id})` : name || id,
          summary: `Termo fenotípico padronizado da Human Phenotype Ontology (HPO): ${name} (${id}).`.slice(0, 900),
          authors: ['Monarch Initiative / NLM'],
          published: '',
          landingUrl: `https://hpo.jax.org/browse/term/${encodeURIComponent(id)}`,
          keywords: ['HPO', 'Fenótipos', 'Ontologia', 'NLM', id].filter(Boolean),
          journal: 'NLM Human Phenotype Ontology (HPO)',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM HPO.' });
    }
  });

  app.post('/api/repos/nlm_loinc', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'glucose';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/loinc_items/v3/search');
    targetUrl.searchParams.set('df', 'LOINC_NUM,COMPONENT,SYSTEM,CLASS');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM LOINC HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row) => {
        const code = String(row?.[0] || '').trim();
        const component = String(row?.[1] || '').trim();
        const system = String(row?.[2] || '').trim();
        const cls = String(row?.[3] || '').trim();
        return {
          id: code,
          title: code && component ? `${component} (LOINC ${code})` : code || component,
          summary: [
            `Exame/observação clínica padronizada LOINC ${code}.`,
            system ? `Sistema: ${system}.` : '',
            cls ? `Classe: ${cls}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['Regenstrief / NLM LOINC'],
          published: '',
          landingUrl: `https://loinc.org/${encodeURIComponent(code)}/`,
          keywords: ['LOINC', 'Exames Clínicos', 'Laboratório', 'NLM', code].filter(Boolean),
          journal: 'NLM LOINC Clinical Tests',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM LOINC.' });
    }
  });

  app.post('/api/repos/nasa_donki_flr', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://ccmc.gsfc.nasa.gov/DONKI/WS/get/FLR');
    targetUrl.searchParams.set('startDate', '2024-04-01');
    targetUrl.searchParams.set('endDate', '2024-05-30');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA DONKI FLR HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        flrID?: string;
        classType?: string;
        beginTime?: string;
        peakTime?: string;
        sourceLocation?: string;
        activeRegionNum?: number;
        note?: string;
        link?: string;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((e) =>
            `${e.flrID || ''} ${e.classType || ''} ${e.sourceLocation || ''} ${e.activeRegionNum || ''} ${e.note || ''}`
              .toLowerCase()
              .includes(rawQuery),
          )
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e) => {
        const id = String(e.flrID || '').trim();
        const cls = String(e.classType || '').trim();
        const landingUrl =
          typeof e.link === 'string' && e.link.startsWith('https://')
            ? e.link
            : 'https://ccmc.gsfc.nasa.gov/tools/DONKI/';
        return {
          id,
          title: cls ? `Erupção Solar ${cls} (${id})` : `Erupção Solar ${id}`,
          summary: [
            e.sourceLocation ? `Região solar: ${e.sourceLocation}.` : '',
            e.activeRegionNum ? `Região ativa NOAA: ${e.activeRegionNum}.` : '',
            e.peakTime ? `Pico (UTC): ${e.peakTime}.` : '',
            e.note ? String(e.note).replace(/\s+/g, ' ').trim() : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NASA CCMC DONKI'],
          published: e.beginTime ? String(e.beginTime).slice(0, 10) : '',
          landingUrl,
          keywords: ['Erupção Solar', 'Solar Flare', 'NASA DONKI', cls].filter(Boolean),
          journal: 'NASA DONKI Solar Flares',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA DONKI FLR.' });
    }
  });

  app.post('/api/repos/nasa_donki_sep', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://ccmc.gsfc.nasa.gov/DONKI/WS/get/SEP');
    targetUrl.searchParams.set('startDate', '2024-04-01');
    targetUrl.searchParams.set('endDate', '2024-05-30');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA DONKI SEP HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        sepID?: string;
        eventTime?: string;
        link?: string;
        instruments?: Array<{ displayName?: string }>;
        linkedEvents?: Array<{ activityID?: string }>;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((e) => {
            const inst = (e.instruments || []).map((i) => i?.displayName || '').join(' ');
            const linked = (e.linkedEvents || []).map((l) => l?.activityID || '').join(' ');
            return `${e.sepID || ''} ${e.eventTime || ''} ${inst} ${linked}`.toLowerCase().includes(rawQuery);
          })
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e) => {
        const id = String(e.sepID || '').trim();
        const inst = (e.instruments || []).map((i) => String(i?.displayName || '').trim()).filter(Boolean).slice(0, 3);
        const linked = (e.linkedEvents || []).map((l) => String(l?.activityID || '').trim()).filter(Boolean).slice(0, 3);
        const landingUrl =
          typeof e.link === 'string' && e.link.startsWith('https://')
            ? e.link
            : 'https://ccmc.gsfc.nasa.gov/tools/DONKI/';
        return {
          id,
          title: `Partículas Energéticas Solares ${id}`,
          summary: [
            e.eventTime ? `Evento (UTC): ${e.eventTime}.` : '',
            inst.length > 0 ? `Instrumentos: ${inst.join(', ')}.` : '',
            linked.length > 0 ? `Eventos associados: ${linked.join(', ')}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NASA CCMC DONKI'],
          published: e.eventTime ? String(e.eventTime).slice(0, 10) : '',
          landingUrl,
          keywords: ['SEP', 'Partículas Solares', 'NASA DONKI', 'Clima Espacial'],
          journal: 'NASA DONKI Solar Energetic Particles',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA DONKI SEP.' });
    }
  });

  app.post('/api/repos/nasa_donki_ips', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://ccmc.gsfc.nasa.gov/DONKI/WS/get/IPS');
    targetUrl.searchParams.set('startDate', '2024-04-01');
    targetUrl.searchParams.set('endDate', '2024-05-30');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA DONKI IPS HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        activityID?: string;
        location?: string;
        eventTime?: string;
        link?: string;
        instruments?: Array<{ displayName?: string }>;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((e) => {
            const inst = (e.instruments || []).map((i) => i?.displayName || '').join(' ');
            return `${e.activityID || ''} ${e.location || ''} ${e.eventTime || ''} ${inst}`.toLowerCase().includes(rawQuery);
          })
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e) => {
        const id = String(e.activityID || '').trim();
        const inst = (e.instruments || []).map((i) => String(i?.displayName || '').trim()).filter(Boolean).slice(0, 4);
        const landingUrl =
          typeof e.link === 'string' && e.link.startsWith('https://')
            ? e.link
            : 'https://ccmc.gsfc.nasa.gov/tools/DONKI/';
        return {
          id,
          title: e.location ? `Choque Interplanetário (${e.location}) — ${id}` : `Choque Interplanetário ${id}`,
          summary: [
            e.eventTime ? `Evento (UTC): ${e.eventTime}.` : '',
            e.location ? `Localização: ${e.location}.` : '',
            inst.length > 0 ? `Instrumentos: ${inst.join(', ')}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NASA CCMC DONKI'],
          published: e.eventTime ? String(e.eventTime).slice(0, 10) : '',
          landingUrl,
          keywords: ['IPS', 'Choque Interplanetário', 'NASA DONKI', e.location || ''].filter(Boolean),
          journal: 'NASA DONKI Interplanetary Shocks',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA DONKI IPS.' });
    }
  });

  app.post('/api/repos/noaa_swpc_alerts', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/products/alerts.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA SWPC Alerts HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        product_id?: string;
        issue_datetime?: string;
        message?: string;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((e) => `${e.product_id || ''} ${e.issue_datetime || ''} ${e.message || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e, idx) => {
        const pid = String(e.product_id || '').trim();
        const dt = String(e.issue_datetime || '').trim();
        const cleanMsg = String(e.message || '')
          .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[contato omitido]')
          .replace(/\s+/g, ' ')
          .trim();
        return {
          id: `${pid}_${start + idx}`,
          title: pid ? `Alerta SWPC ${pid} (${dt.slice(0, 10)})` : `Alerta de Clima Espacial NOAA (${dt.slice(0, 10)})`,
          summary: cleanMsg.slice(0, 900) || `Boletim oficial NOAA SWPC ${pid}.`,
          authors: ['NOAA Space Weather Prediction Center'],
          published: dt ? dt.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/alerts-watches-and-warnings',
          keywords: ['NOAA', 'SWPC', 'Clima Espacial', 'Alerta', pid].filter(Boolean),
          journal: 'NOAA SWPC Space Weather Alerts',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA SWPC Alerts.' });
    }
  });

  app.post('/api/repos/noaa_solar_cycle', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 60).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/json/solar-cycle/observed-solar-cycle-indices.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA Solar Cycle HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<Record<string, unknown>>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((e) => String(e['time-tag'] || '').toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e) => {
        const tag = String(e['time-tag'] || '').trim();
        const ssn = typeof e.ssn === 'number' && e.ssn >= 0 ? e.ssn : null;
        const swpcSsn = typeof e.observed_swpc_ssn === 'number' && e.observed_swpc_ssn >= 0 ? e.observed_swpc_ssn : null;
        const f107 = typeof e['f10.7'] === 'number' && e['f10.7'] >= 0 ? e['f10.7'] : null;
        return {
          id: tag,
          title: `Índice do Ciclo Solar — ${tag}`,
          summary: [
            ssn !== null ? `Manchas solares (SSN): ${ssn}.` : '',
            swpcSsn !== null ? `SSN observado SWPC: ${swpcSsn}.` : '',
            f107 !== null ? `Fluxo solar F10.7: ${f107} sfu.` : '',
          ].filter(Boolean).join(' ').slice(0, 900) || `Registro histórico mensal do ciclo solar (${tag}).`,
          authors: ['NOAA SWPC / SILSO'],
          published: tag.length >= 7 ? `${tag}-01` : tag,
          landingUrl: 'https://www.swpc.noaa.gov/products/solar-cycle-progression',
          keywords: ['Ciclo Solar', 'NOAA', 'Manchas Solares', 'F10.7', tag.slice(0, 4)].filter(Boolean),
          journal: 'NOAA Solar Cycle Indices',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA Solar Cycle Indices.' });
    }
  });

  app.post('/api/repos/ebi_alphafold', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const start = (page - 1) * perPage;
    const query = rawQuery || 'insulin';
    const targetUrl = new URL('https://www.ebi.ac.uk/ebisearch/ws/rest/alphafold');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('start', String(start));
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('fields', 'name,description,organism');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI AlphaFold HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        hitCount?: number;
        entries?: Array<{
          id?: string;
          acc?: string;
          fields?: { name?: string[]; description?: string[]; organism?: string[] };
        }>;
      };
      const items = (data.entries || [])
        .filter((e) => Boolean(e?.id || e?.acc))
        .slice(0, perPage)
        .map((e) => {
          const acc = String(e.acc || '').trim();
          const id = String(e.id || acc).trim();
          const name = Array.isArray(e.fields?.name) ? e.fields!.name.filter(Boolean).join(' ') : '';
          const desc = Array.isArray(e.fields?.description)
            ? e.fields!.description.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim()
            : '';
          const org = Array.isArray(e.fields?.organism) ? e.fields!.organism.filter(Boolean).join(', ') : '';
          return {
            id,
            title: desc ? `${desc} (${id})` : `AlphaFold ${id}`,
            summary: [
              name ? `Acesso UniProt: ${name}.` : '',
              org ? `Organismo: ${org}.` : '',
              'Modelo estrutural 3D de proteína previsto pelo AlphaFold Protein Structure Database (EMBL-EBI).',
            ].filter(Boolean).join(' ').slice(0, 900),
            authors: ['EMBL-EBI AlphaFold DB'],
            published: '',
            landingUrl: `https://alphafold.ebi.ac.uk/entry/${encodeURIComponent(acc || name || id)}`,
            keywords: ['AlphaFold', 'Proteínas', 'Estrutura 3D', 'EMBL-EBI', org].filter(Boolean),
            journal: 'AlphaFold Protein Structures (EMBL-EBI)',
          };
        });
      res.json({ totalCount: Number(data.hitCount || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar AlphaFold DB (EMBL-EBI).' });
    }
  });

  app.post('/api/repos/openlibrary_books', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 200) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'quantum physics';
    const targetUrl = new URL('https://openlibrary.org/search.json');
    targetUrl.searchParams.set('q', query);
    targetUrl.searchParams.set('page', String(page));
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('fields', 'key,title,author_name,first_publish_year,edition_count,subject,publisher');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Open Library Books HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        numFound?: number;
        docs?: Array<{
          key?: string;
          title?: string;
          author_name?: string[];
          first_publish_year?: number;
          edition_count?: number;
          subject?: string[];
          publisher?: string[];
        }>;
      };
      const items = (data.docs || []).slice(0, perPage).map((doc, idx) => {
        const key = String(doc.key || '').trim();
        const safeKey = key.startsWith('/works/') || key.startsWith('/books/') ? key : '';
        const authors = Array.isArray(doc.author_name) && doc.author_name.length > 0
          ? doc.author_name.slice(0, 5).map((a) => String(a).trim()).filter(Boolean)
          : ['Open Library'];
        const pubs = Array.isArray(doc.publisher) ? doc.publisher.slice(0, 2).join(', ') : '';
        const subjects = Array.isArray(doc.subject) ? doc.subject.slice(0, 4).map((s) => String(s).trim()).filter(Boolean) : [];
        return {
          id: safeKey || `ol_${page}_${idx}`,
          title: String(doc.title || 'Sem título').trim(),
          summary: [
            doc.first_publish_year ? `Primeira publicação: ${doc.first_publish_year}.` : '',
            doc.edition_count ? `Edições catalogadas: ${doc.edition_count}.` : '',
            pubs ? `Editora(s): ${pubs}.` : '',
            subjects.length > 0 ? `Assuntos: ${subjects.join(', ')}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900) || 'Obra catalogada no Open Library.',
          authors,
          published: doc.first_publish_year ? `${doc.first_publish_year}-01-01` : '',
          landingUrl: safeKey ? `https://openlibrary.org${safeKey}` : `https://openlibrary.org/search?q=${encodeURIComponent(query)}`,
          keywords: ['Livros', 'Open Library', ...subjects.slice(0, 3)],
          journal: 'Open Library Books',
        };
      });
      res.json({ totalCount: Number(data.numFound || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Open Library Books.' });
    }
  });

  app.post('/api/repos/nasa_exoplanets', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 80) : '';
    const safeQuery = rawQuery.replace(/[^A-Za-z0-9 -]/g, '').trim();
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const fetchLimit = Math.min(page * perPage, 200);
    const whereClause = safeQuery
      ? `where upper(pl_name) like upper('%${safeQuery}%') or upper(hostname) like upper('%${safeQuery}%') or upper(discoverymethod) like upper('%${safeQuery}%')`
      : 'where disc_year is not null';
    const adql = `select top ${fetchLimit} pl_name,hostname,discoverymethod,disc_year,sy_dist,pl_orbper,pl_rade from ps ${whereClause} order by disc_year desc`;
    const targetUrl = new URL('https://exoplanetarchive.ipac.caltech.edu/TAP/sync');
    targetUrl.searchParams.set('query', adql);
    targetUrl.searchParams.set('format', 'json');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 14000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA Exoplanet Archive HTTP ${upstream.status}` });
        return;
      }
      const rows = (await upstream.json()) as Array<{
        pl_name?: string;
        hostname?: string;
        discoverymethod?: string;
        disc_year?: number;
        sy_dist?: number | null;
        pl_orbper?: number | null;
        pl_rade?: number | null;
      }>;
      const all = Array.isArray(rows) ? rows : [];
      const start = (page - 1) * perPage;
      const items = all.slice(start, start + perPage).map((p) => {
        const name = String(p.pl_name || '').trim();
        const host = String(p.hostname || '').trim();
        const method = String(p.discoverymethod || '').trim();
        return {
          id: name,
          title: host ? `${name} (Estrela: ${host})` : name,
          summary: [
            method ? `Método de descoberta: ${method}.` : '',
            p.disc_year ? `Ano: ${p.disc_year}.` : '',
            typeof p.sy_dist === 'number' ? `Distância: ${p.sy_dist.toFixed(1)} pc.` : '',
            typeof p.pl_orbper === 'number' ? `Período orbital: ${p.pl_orbper.toFixed(2)} dias.` : '',
            typeof p.pl_rade === 'number' ? `Raio: ${p.pl_rade.toFixed(2)} R⊕.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NASA Exoplanet Archive / Caltech IPAC'],
          published: p.disc_year ? `${p.disc_year}-01-01` : '',
          landingUrl: `https://exoplanetarchive.ipac.caltech.edu/overview/${encodeURIComponent(name)}`,
          keywords: ['Exoplanetas', 'Astrofísica', 'NASA', method].filter(Boolean),
          journal: 'NASA Exoplanet Archive',
        };
      });
      res.json({ totalCount: all.length === fetchLimit ? fetchLimit + perPage : all.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA Exoplanet Archive.' });
    }
  });

  app.post('/api/repos/nasa_eonet', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://eonet.gsfc.nasa.gov/api/v3/events');
    targetUrl.searchParams.set('limit', '150');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA EONET HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        events?: Array<{
          id?: string;
          title?: string;
          description?: string | null;
          categories?: Array<{ id?: string; title?: string }>;
          sources?: Array<{ id?: string; url?: string }>;
          geometry?: Array<{ date?: string; magnitudeValue?: number; magnitudeUnit?: string }>;
        }>;
      };
      const all = Array.isArray(data.events) ? data.events : [];
      const filtered = rawQuery
        ? all.filter((e) => {
            const cats = (e.categories || []).map((c) => c?.title || '').join(' ');
            return `${e.id || ''} ${e.title || ''} ${e.description || ''} ${cats}`.toLowerCase().includes(rawQuery);
          })
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e) => {
        const id = String(e.id || '').trim();
        const cats = (e.categories || []).map((c) => String(c?.title || '').trim()).filter(Boolean);
        const latestGeo = Array.isArray(e.geometry) && e.geometry.length > 0 ? e.geometry[e.geometry.length - 1] : null;
        const firstSourceUrl = e.sources?.find((s) => typeof s?.url === 'string' && s.url.startsWith('https://'))?.url;
        return {
          id,
          title: String(e.title || id).trim(),
          summary: [
            cats.length > 0 ? `Categoria: ${cats.join(', ')}.` : '',
            e.description ? String(e.description).replace(/\s+/g, ' ').trim() : '',
            latestGeo?.date ? `Última observação: ${latestGeo.date.slice(0, 10)}.` : '',
            typeof latestGeo?.magnitudeValue === 'number'
              ? `Magnitude: ${latestGeo.magnitudeValue} ${latestGeo.magnitudeUnit || ''}.`
              : '',
          ].filter(Boolean).join(' ').slice(0, 900) || `Evento natural monitorado pelo NASA EONET (${id}).`,
          authors: ['NASA Earth Observatory (EONET)'],
          published: latestGeo?.date ? String(latestGeo.date).slice(0, 10) : '',
          landingUrl: firstSourceUrl || 'https://eonet.gsfc.nasa.gov/',
          keywords: ['NASA EONET', 'Eventos Naturais', 'Ciências da Terra', ...cats].filter(Boolean),
          journal: 'NASA EONET Natural Events',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA EONET.' });
    }
  });

  app.post('/api/repos/openfda_drug_shortages', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const targetUrl = new URL('https://api.fda.gov/drug/shortages.json');
    if (rawQuery) {
      targetUrl.searchParams.set('search', rawQuery);
    }
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Drug Shortages HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          package_ndc?: string;
          generic_name?: string;
          availability?: string;
          status?: string;
          initial_posting_date?: string;
          update_type?: string;
          therapeutic_category?: string[];
          openfda?: { brand_name?: string[]; manufacturer_name?: string[]; application_number?: string[] };
        }>;
      };
      const items = (data.results || []).slice(0, perPage).map((r, idx) => {
        const ndc = String(r.package_ndc || `sh_${skip + idx}`).trim();
        const name = String(r.generic_name || r.openfda?.brand_name?.[0] || ndc).trim();
        const mfg = r.openfda?.manufacturer_name?.[0] || '';
        const cats = Array.isArray(r.therapeutic_category) ? r.therapeutic_category.join(', ') : '';
        return {
          id: ndc,
          title: `${name} (NDC ${ndc})`,
          summary: [
            r.availability ? `Disponibilidade: ${r.availability}.` : '',
            r.status ? `Status: ${r.status}.` : '',
            r.update_type ? `Atualização: ${r.update_type}.` : '',
            mfg ? `Fabricante: ${mfg}.` : '',
            cats ? `Categoria: ${cats}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[contato omitido]')
            .slice(0, 900),
          authors: mfg ? [mfg] : ['U.S. FDA'],
          published: r.initial_posting_date ? String(r.initial_posting_date).slice(0, 10) : '',
          landingUrl: 'https://dps.fda.gov/drugshortages',
          keywords: ['openFDA', 'Desabastecimento', 'Medicamentos', r.status || ''].filter(Boolean),
          journal: 'openFDA Drug Shortages',
        };
      });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Drug Shortages.' });
    }
  });

  app.post('/api/repos/noaa_kp_index', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 60).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA Planetary K-index HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        time_tag?: string;
        Kp?: number;
        a_running?: number;
        station_count?: number;
      }>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((e) => `${e.time_tag || ''} ${e.Kp ?? ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e) => {
        const tag = String(e.time_tag || '').trim();
        return {
          id: tag,
          title: `Índice Planetário Kp ${typeof e.Kp === 'number' ? e.Kp.toFixed(2) : 'N/D'} — ${tag.slice(0, 16).replace('T', ' ')} UTC`,
          summary: [
            typeof e.Kp === 'number' ? `Índice geomagnético Kp: ${e.Kp}.` : '',
            typeof e.a_running === 'number' ? `Índice A móvel: ${e.a_running}.` : '',
            typeof e.station_count === 'number' ? `Estações observadoras: ${e.station_count}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NOAA SWPC'],
          published: tag ? tag.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/planetary-k-index',
          keywords: ['Kp Index', 'Geomagnético', 'NOAA', 'Clima Espacial'],
          journal: 'NOAA Planetary K-index (Kp)',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA Planetary K-index.' });
    }
  });

  app.post('/api/repos/rxnav_drugs', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'aspirin';
    const targetUrl = new URL('https://rxnav.nlm.nih.gov/REST/drugs.json');
    targetUrl.searchParams.set('name', query);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NIH RxNav HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        drugGroup?: {
          conceptGroup?: Array<{
            tty?: string;
            conceptProperties?: Array<{ rxcui?: string; name?: string; synonym?: string; tty?: string }>;
          }>;
        };
      };
      const all = (data.drugGroup?.conceptGroup || []).flatMap((g) =>
        (g.conceptProperties || []).map((cp) => ({
          rxcui: String(cp.rxcui || '').trim(),
          name: String(cp.name || '').trim(),
          synonym: String(cp.synonym || '').trim(),
          tty: String(cp.tty || g.tty || '').trim(),
        })),
      );
      const start = (page - 1) * perPage;
      const items = all.slice(start, start + perPage).map((cp) => ({
        id: cp.rxcui,
        title: cp.name ? `${cp.name} (RxCUI ${cp.rxcui})` : `RxCUI ${cp.rxcui}`,
        summary: [
          cp.synonym && cp.synonym !== cp.name ? `Sinônimo: ${cp.synonym}.` : '',
          cp.tty ? `Tipo de conceito RxNorm (TTY): ${cp.tty}.` : '',
          'Nomenclatura farmacológica normalizada mantida pela NIH/NLM.',
        ].filter(Boolean).join(' ').slice(0, 900),
        authors: ['NIH / NLM RxNorm (RxNav)'],
        published: '',
        landingUrl: `https://mor.nlm.nih.gov/RxNav/search?searchBy=RXCUI&searchTerm=${encodeURIComponent(cp.rxcui)}`,
        keywords: ['RxNorm', 'RxNav', 'Medicamentos', 'NIH', 'NLM', cp.tty].filter(Boolean),
        journal: 'NIH RxNav / RxNorm Drugs',
      }));
      res.json({ totalCount: all.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NIH RxNav.' });
    }
  });

  app.post('/api/repos/nlm_icd11', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'diabetes';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/icd11_codes/v3/search');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM ICD-11 HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row) => {
        const code = String(row?.[0] || '').trim();
        const title = String(row?.[1] || '').trim();
        const kind = String(row?.[2] || '').trim();
        return {
          id: code,
          title: code && title ? `${title} (ICD-11 ${code})` : code || title,
          summary: [
            `Classificação Internacional de Doenças ICD-11 (OMS): ${title} (${code}).`,
            kind ? `Tipo: ${kind}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['OMS / NIH NLM Clinical Tables'],
          published: '',
          landingUrl: `https://icd.who.int/browse/2024-01/mms/en#search=${encodeURIComponent(code || title)}`,
          keywords: ['ICD-11', 'CID-11', 'OMS', 'NLM', code].filter(Boolean),
          journal: 'WHO ICD-11 Codes (NLM)',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM ICD-11.' });
    }
  });

  app.post('/api/repos/nlm_snps', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'rs1234';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/snps/v3/search');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM dbSNP HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row) => {
        const rsId = String(row?.[0] || '').trim();
        const chr = String(row?.[1] || '').trim();
        const pos = String(row?.[2] || '').trim();
        const alleles = String(row?.[3] || '').trim();
        const gene = String(row?.[4] || '').trim();
        return {
          id: rsId,
          title: gene ? `${rsId} — Gene ${gene}` : rsId,
          summary: [
            chr ? `Cromossomo: ${chr}.` : '',
            pos ? `Posição: ${pos}.` : '',
            alleles ? `Alelos: ${alleles}.` : '',
            gene ? `Gene associado: ${gene}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900) || `Variante genética ${rsId} (NCBI dbSNP).`,
          authors: ['NCBI dbSNP / NLM'],
          published: '',
          landingUrl: `https://www.ncbi.nlm.nih.gov/snp/${encodeURIComponent(rsId)}`,
          keywords: ['dbSNP', 'Genética', 'Variantes', 'SNP', gene, chr].filter(Boolean),
          journal: 'NCBI dbSNP Variants (NLM)',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM dbSNP.' });
    }
  });

  app.post('/api/repos/nlm_diseases', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'cancer';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/disease_names/v3/search');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM Disease Names HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const ids = Array.isArray(data?.[1]) ? data[1] : [];
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row, idx) => {
        const id = String(ids[start + idx] || idx).trim();
        const name = String(row?.[0] || '').trim();
        return {
          id,
          title: name ? `${name} (${id})` : id,
          summary: `Condição/doença genética indexada no MedGen/NCBI (${id}): ${name}.`.slice(0, 900),
          authors: ['NIH / NLM MedGen'],
          published: '',
          landingUrl: `https://www.ncbi.nlm.nih.gov/medgen/${encodeURIComponent(id)}`,
          keywords: ['Doenças Genéticas', 'MedGen', 'NLM', 'NIH', id].filter(Boolean),
          journal: 'NLM Genetic Disease Names',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM Genetic Disease Names.' });
    }
  });

  app.post('/api/repos/nlm_icd9dx', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'diabetes';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/icd9cm_dx/v3/search');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM ICD-9-CM Dx HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row) => {
        const code = String(row?.[0] || '').trim();
        const name = String(row?.[1] || '').trim();
        return {
          id: code,
          title: code && name ? `${name} (ICD-9-CM ${code})` : code || name,
          summary: `Classificação diagnóstica histórica ICD-9-CM ${code}: ${name}.`.slice(0, 900),
          authors: ['NIH / NLM Clinical Tables'],
          published: '',
          landingUrl: `https://clinicaltables.nlm.nih.gov/apidoc/icd9cm_dx/v3/doc.html`,
          keywords: ['ICD-9-CM', 'Diagnósticos', 'NLM', code].filter(Boolean),
          journal: 'NLM ICD-9-CM Diagnoses',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM ICD-9-CM Diagnoses.' });
    }
  });

  app.post('/api/repos/nlm_icd9sg', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'heart';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/icd9cm_sg/v3/search');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM ICD-9-CM Procedures HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row) => {
        const code = String(row?.[0] || '').trim();
        const name = String(row?.[1] || '').trim();
        return {
          id: code,
          title: code && name ? `${name} (ICD-9-CM ${code})` : code || name,
          summary: `Procedimento cirúrgico/clínico codificado em ICD-9-CM ${code}: ${name}.`.slice(0, 900),
          authors: ['NIH / NLM Clinical Tables'],
          published: '',
          landingUrl: `https://clinicaltables.nlm.nih.gov/apidoc/icd9cm_sg/v3/doc.html`,
          keywords: ['ICD-9-CM', 'Procedimentos', 'NLM', code].filter(Boolean),
          journal: 'NLM ICD-9-CM Procedures',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM ICD-9-CM Procedures.' });
    }
  });

  app.post('/api/repos/nlm_ucum', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'meter';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/ucum/v3/search');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM UCUM HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row) => {
        const code = String(row?.[0] || '').trim();
        const name = String(row?.[1] || '').trim();
        return {
          id: code,
          title: name ? `${name} (${code})` : code,
          summary: `Unidade científica padronizada no sistema UCUM (Unified Code for Units of Measure): ${code} — ${name}.`.slice(0, 900),
          authors: ['Regenstrief / NLM UCUM'],
          published: '',
          landingUrl: 'https://ucum.org/ucum',
          keywords: ['UCUM', 'Unidades Científicas', 'Metrologia', 'NLM', code].filter(Boolean),
          journal: 'NLM UCUM Scientific Units',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM UCUM.' });
    }
  });

  app.post('/api/repos/datacite_clients', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 160) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'university';
    const targetUrl = new URL('https://api.datacite.org/clients');
    targetUrl.searchParams.set('query', query);
    targetUrl.searchParams.set('page[number]', String(page));
    targetUrl.searchParams.set('page[size]', String(perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `DataCite Clients HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { total?: number };
        data?: Array<{
          id?: string;
          attributes?: {
            name?: string;
            symbol?: string;
            url?: string | null;
            description?: string | null;
            clientType?: string | null;
            created?: string | null;
          };
        }>;
      };
      const items = (data.data || []).slice(0, perPage).map((c) => {
        const id = String(c.id || '').trim();
        const attr = c.attributes || {};
        const name = String(attr.name || attr.symbol || id).trim();
        const rawUrl = typeof attr.url === 'string' && attr.url.startsWith('https://') ? attr.url : '';
        const desc = attr.description
          ? String(attr.description)
              .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[contato omitido]')
              .replace(/\s+/g, ' ')
              .trim()
          : '';
        return {
          id,
          title: attr.symbol ? `${name} (${attr.symbol})` : name,
          summary: [
            desc,
            attr.clientType ? `Tipo: ${attr.clientType}.` : '',
            'Repositório/cliente registrado no DataCite.',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['DataCite Repository Registry'],
          published: attr.created ? String(attr.created).slice(0, 10) : '',
          landingUrl: rawUrl || `https://commons.datacite.org/repositories/${encodeURIComponent(id)}`,
          keywords: ['DataCite', 'Repositórios', 'DOI', attr.clientType || ''].filter(Boolean),
          journal: 'DataCite Repositories & Clients',
        };
      });
      res.json({ totalCount: Number(data.meta?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar DataCite Repositories.' });
    }
  });

  app.post('/api/repos/wb_sources', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://api.worldbank.org/v2/source');
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('per_page', '150');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `World Bank Sources HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [
        unknown,
        Array<{ id?: string; name?: string; code?: string; description?: string; lastupdated?: string; url?: string }>,
      ];
      const all = Array.isArray(data?.[1]) ? data[1] : [];
      const filtered = rawQuery
        ? all.filter((s) => `${s.name || ''} ${s.code || ''} ${s.description || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((s) => {
        const id = String(s.id || '').trim();
        const code = String(s.code || '').trim();
        const name = String(s.name || id).trim();
        const landing = typeof s.url === 'string' && s.url.startsWith('https://')
          ? s.url
          : 'https://datacatalog.worldbank.org/';
        return {
          id,
          title: code ? `${name} (${code})` : name,
          summary: [
            s.description ? String(s.description).replace(/\s+/g, ' ').trim() : '',
            s.lastupdated ? `Última atualização: ${s.lastupdated}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900) || `Base estatística oficial do Banco Mundial (${name}).`,
          authors: ['World Bank Open Data'],
          published: s.lastupdated ? String(s.lastupdated).slice(0, 10) : '',
          landingUrl: landing,
          keywords: ['Banco Mundial', 'World Bank', 'Estatísticas', code].filter(Boolean),
          journal: 'World Bank Data Sources',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar World Bank Data Sources.' });
    }
  });

  app.post('/api/repos/wb_topics', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://api.worldbank.org/v2/topic');
    targetUrl.searchParams.set('format', 'json');
    targetUrl.searchParams.set('per_page', '50');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `World Bank Topics HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [
        unknown,
        Array<{ id?: string; value?: string; sourceNote?: string }>,
      ];
      const all = Array.isArray(data?.[1]) ? data[1] : [];
      const filtered = rawQuery
        ? all.filter((t) => `${t.value || ''} ${t.sourceNote || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((t) => {
        const id = String(t.id || '').trim();
        const title = String(t.value || id).trim();
        return {
          id,
          title,
          summary: String(t.sourceNote || `Tema de pesquisa econômica e desenvolvimento do Banco Mundial: ${title}.`)
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 900),
          authors: ['World Bank Open Data'],
          published: '',
          landingUrl: `https://data.worldbank.org/topic/${encodeURIComponent(id)}`,
          keywords: ['Banco Mundial', 'Temas de Pesquisa', 'Economia', title].filter(Boolean),
          journal: 'World Bank Research Topics',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar World Bank Topics.' });
    }
  });

  app.post('/api/repos/nih_rxclass', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'aspirin';
    const targetUrl = new URL('https://rxnav.nlm.nih.gov/REST/rxclass/class/byDrugName.json');
    targetUrl.searchParams.set('drugName', query);
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NIH RxClass HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        rxclassDrugInfoList?: {
          rxclassDrugInfo?: Array<{
            minConcept?: { rxcui?: string; name?: string };
            rxclassMinConceptItem?: { classId?: string; className?: string; classType?: string };
            rela?: string;
            relaSource?: string;
          }>;
        };
      };
      const rawList = data.rxclassDrugInfoList?.rxclassDrugInfo || [];
      const seen = new Set<string>();
      const deduped = rawList.filter((entry) => {
        const cid = entry.rxclassMinConceptItem?.classId || '';
        const key = `${cid}:${entry.rxclassMinConceptItem?.className || ''}`;
        if (!key || seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const start = (page - 1) * perPage;
      const items = deduped.slice(start, start + perPage).map((entry) => {
        const cid = String(entry.rxclassMinConceptItem?.classId || '').trim();
        const cname = String(entry.rxclassMinConceptItem?.className || cid).trim();
        const ctype = String(entry.rxclassMinConceptItem?.classType || '').trim();
        const drug = String(entry.minConcept?.name || query).trim();
        return {
          id: cid || cname,
          title: cid ? `${cname} (${cid})` : cname,
          summary: [
            `Classe farmacológica relacionada a "${drug}".`,
            ctype ? `Tipo de classe: ${ctype}.` : '',
            entry.rela ? `Relação: ${entry.rela}.` : '',
            entry.relaSource ? `Fonte: ${entry.relaSource}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NIH / NLM RxClass'],
          published: '',
          landingUrl: `https://mor.nlm.nih.gov/RxNav/search?searchBy=RXCLASS&searchTerm=${encodeURIComponent(cid || cname)}`,
          keywords: ['RxClass', 'Farmacologia', 'NIH', 'NLM', ctype].filter(Boolean),
          journal: 'NIH RxClass Drug Classifications',
        };
      });
      res.json({ totalCount: deduped.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NIH RxClass.' });
    }
  });

  app.post('/api/repos/nlm_cosmic', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'BRAF';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/cosmic/v3/search');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM COSMIC HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row) => {
        const id = String(row?.[0] || '').trim();
        const gene = String(row?.[1] || '').trim();
        const cds = String(row?.[2] || '').trim();
        const aa = String(row?.[3] || '').trim();
        return {
          id,
          title: gene ? `${gene} — ${id}` : id,
          summary: [
            `Mutação somática catalogada no COSMIC (${id}).`,
            gene ? `Gene: ${gene}.` : '',
            cds && cds !== 'c.?' ? `Alteração CDS: ${cds}.` : '',
            aa && aa !== 'p.?' ? `Alteração proteica: ${aa}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['Wellcome Sanger COSMIC / NLM'],
          published: '',
          landingUrl: `https://cancer.sanger.ac.uk/cosmic/search?q=${encodeURIComponent(id || gene)}`,
          keywords: ['COSMIC', 'Oncologia', 'Mutações', 'Genômica', gene].filter(Boolean),
          journal: 'COSMIC Cancer Mutations (NLM)',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar COSMIC (NLM).' });
    }
  });

  app.post('/api/repos/nlm_refseqs', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'NM_000';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/refseqs/v3/search');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM RefSeqs HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row) => {
        const mrna = String(row?.[0] || '').trim();
        const gene = String(row?.[1] || '').trim();
        const prot = String(row?.[2] || '').trim();
        const chr = String(row?.[3] || '').trim();
        return {
          id: mrna,
          title: gene ? `${mrna} — Gene ${gene}` : mrna,
          summary: [
            `Sequência de referência NCBI RefSeq: ${mrna}.`,
            gene ? `Gene: ${gene}.` : '',
            prot ? `Proteína correspondente: ${prot}.` : '',
            chr ? `Cromossomo (RefSeq): ${chr}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NCBI RefSeq / NLM'],
          published: '',
          landingUrl: `https://www.ncbi.nlm.nih.gov/nuccore/${encodeURIComponent(mrna)}`,
          keywords: ['RefSeq', 'Transcritos', 'NCBI', 'NLM', gene].filter(Boolean),
          journal: 'NCBI RefSeq Transcripts (NLM)',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NCBI RefSeqs (NLM).' });
    }
  });

  app.post('/api/repos/nlm_hcpcs', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'wheelchair';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/hcpcs/v3/search');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM HCPCS HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row) => {
        const code = String(row?.[0] || '').trim();
        const desc = String(row?.[1] || '').trim();
        return {
          id: code,
          title: desc ? `${desc} (HCPCS ${code})` : `HCPCS ${code}`,
          summary: `Código padronizado de procedimentos e insumos médicos HCPCS ${code}: ${desc}.`.slice(0, 900),
          authors: ['CMS / NIH NLM Clinical Tables'],
          published: '',
          landingUrl: 'https://clinicaltables.nlm.nih.gov/apidoc/hcpcs/v3/doc.html',
          keywords: ['HCPCS', 'Códigos Médicos', 'NLM', code].filter(Boolean),
          journal: 'NLM HCPCS Medical Codes',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM HCPCS.' });
    }
  });

  app.post('/api/repos/nlm_procedures', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || 'biopsy';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/procedures/v3/search');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM Procedures HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const ids = Array.isArray(data?.[1]) ? data[1] : [];
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row, idx) => {
        const id = String(ids[start + idx] || idx).trim();
        const name = String(row?.[0] || '').trim();
        return {
          id,
          title: name ? `${name} (${id})` : id,
          summary: `Procedimento médico catalogado pela National Library of Medicine (NIH/NLM): ${name}.`.slice(0, 900),
          authors: ['NIH / NLM Clinical Tables'],
          published: '',
          landingUrl: `https://medlineplus.gov/search/?query=${encodeURIComponent(name || query)}`,
          keywords: ['Procedimentos Médicos', 'NLM', 'NIH', id].filter(Boolean),
          journal: 'NLM Clinical Procedures',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM Clinical Procedures.' });
    }
  });

  app.post('/api/repos/nlm_cyto', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const query = rawQuery || '17q21';
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/cytogenetic_locs/v3/search');
    targetUrl.searchParams.set('terms', query);
    targetUrl.searchParams.set('maxList', '200');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NLM Cytogenetic HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const totalCount = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const start = (page - 1) * perPage;
      const items = rows.slice(start, start + perPage).map((row) => {
        const loc = String(row?.[0] || '').trim();
        return {
          id: loc,
          title: `Lócus Citogenético ${loc}`,
          summary: `Banda/localização cromossômica humana padronizada (${loc}) catalogada na base NIH/NLM Cytogenetic Locations.`.slice(0, 900),
          authors: ['NIH / NLM Clinical Tables'],
          published: '',
          landingUrl: `https://www.ncbi.nlm.nih.gov/gene/?term=${encodeURIComponent(`${loc}[map]`)}`,
          keywords: ['Citogenética', 'Cromossomos', 'Genética', 'NLM', loc].filter(Boolean),
          journal: 'NLM Cytogenetic Locations',
        };
      });
      res.json({ totalCount: totalCount || rows.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM Cytogenetic Locations.' });
    }
  });

  app.post('/api/repos/openfda_tobacco_problem', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const skip = (page - 1) * perPage;
    const targetUrl = new URL('https://api.fda.gov/tobacco/problem.json');
    if (rawQuery) {
      targetUrl.searchParams.set('search', rawQuery);
    }
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String(skip));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Tobacco Problem HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          report_id?: number | string;
          date_submitted?: string;
          reported_health_problems?: string[];
          reported_product_problems?: string[];
          tobacco_products?: string[];
        }>;
      };
      const items = (data.results || []).slice(0, perPage).map((r, idx) => {
        const id = String(r.report_id ?? `tob_${skip + idx}`).trim();
        const products = Array.isArray(r.tobacco_products) ? r.tobacco_products.slice(0, 2).join('; ') : '';
        const health = Array.isArray(r.reported_health_problems) ? r.reported_health_problems.slice(0, 4).join(', ') : '';
        const prodProb = Array.isArray(r.reported_product_problems) ? r.reported_product_problems.slice(0, 4).join(', ') : '';
        return {
          id,
          title: `Relatório de Tabaco openFDA #${id}`,
          summary: [
            products ? `Produto(s): ${products.slice(0, 240)}.` : '',
            health ? `Problemas de saúde relatados: ${health}.` : '',
            prodProb ? `Problemas no produto: ${prodProb}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[contato omitido]')
            .slice(0, 900),
          authors: ['U.S. FDA Center for Tobacco Products'],
          published: r.date_submitted ? String(r.date_submitted).slice(0, 10) : '',
          landingUrl: 'https://open.fda.gov/apis/tobacco/problem/',
          keywords: ['openFDA', 'Tabaco', 'Saúde Pública', 'FDA'],
          journal: 'openFDA Tobacco Problem Reports',
        };
      });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Tobacco Problem Reports.' });
    }
  });

  app.post('/api/repos/noaa_goes_xray', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 60).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/json/goes/primary/xrays-6-hour.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA GOES X-ray HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        time_tag?: string;
        satellite?: number;
        flux?: number;
        observed_flux?: number;
        energy?: string;
      }>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((e) => `${e.time_tag || ''} ${e.energy || ''} GOES-${e.satellite ?? ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e, idx) => {
        const tag = String(e.time_tag || '').trim();
        const energy = String(e.energy || '').trim();
        const sat = e.satellite ? `GOES-${e.satellite}` : 'GOES';
        return {
          id: `${sat}_${tag}_${energy}_${start + idx}`,
          title: `Fluxo de Raios X Solares (${sat}) — ${tag.slice(0, 16).replace('T', ' ')} UTC`,
          summary: [
            energy ? `Faixa de energia: ${energy}.` : '',
            typeof e.flux === 'number' ? `Fluxo corrigido: ${e.flux.toExponential(2)} W/m².` : '',
            typeof e.observed_flux === 'number' ? `Fluxo observado: ${e.observed_flux.toExponential(2)} W/m².` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: [`NOAA SWPC (${sat})`],
          published: tag ? tag.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/goes-x-ray-flux',
          keywords: ['GOES', 'Raios X Solares', 'NOAA', 'Clima Espacial', sat],
          journal: 'NOAA GOES Solar X-ray Flux',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA GOES X-ray Flux.' });
    }
  });

  app.post('/api/repos/nasa_donki_hss', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://ccmc.gsfc.nasa.gov/DONKI/WS/get/HSS');
    targetUrl.searchParams.set('startDate', '2024-04-01');
    targetUrl.searchParams.set('endDate', '2024-05-30');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA DONKI HSS HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        hssID?: string;
        eventTime?: string;
        link?: string;
        instruments?: Array<{ displayName?: string }>;
        linkedEvents?: Array<{ activityID?: string }>;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((e) => {
            const inst = (e.instruments || []).map((i) => i?.displayName || '').join(' ');
            return `${e.hssID || ''} ${e.eventTime || ''} ${inst}`.toLowerCase().includes(rawQuery);
          })
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e) => {
        const id = String(e.hssID || '').trim();
        const inst = (e.instruments || []).map((i) => String(i?.displayName || '').trim()).filter(Boolean).slice(0, 3);
        const linked = (e.linkedEvents || []).map((l) => String(l?.activityID || '').trim()).filter(Boolean).slice(0, 3);
        const landingUrl =
          typeof e.link === 'string' && e.link.startsWith('https://')
            ? e.link
            : 'https://ccmc.gsfc.nasa.gov/tools/DONKI/';
        return {
          id,
          title: `Corrente Solar de Alta Velocidade ${id}`,
          summary: [
            e.eventTime ? `Evento (UTC): ${e.eventTime}.` : '',
            inst.length > 0 ? `Instrumentos: ${inst.join(', ')}.` : '',
            linked.length > 0 ? `Eventos associados: ${linked.join(', ')}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NASA CCMC DONKI'],
          published: e.eventTime ? String(e.eventTime).slice(0, 10) : '',
          landingUrl,
          keywords: ['HSS', 'Vento Solar', 'NASA DONKI', 'Clima Espacial'],
          journal: 'NASA DONKI High-Speed Streams',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA DONKI HSS.' });
    }
  });

  app.post('/api/repos/noaa_goes_protons', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/json/goes/primary/integral-protons-6-hour.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA GOES Protons HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        time_tag?: string;
        satellite?: number;
        flux?: number;
        energy?: string;
      }>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((p) => `${p.energy || ''} ${p.time_tag || ''} goes-${p.satellite || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((p) => {
        const ts = String(p.time_tag || '').trim();
        const energy = String(p.energy || '').trim();
        return {
          id: `${p.satellite || 'goes'}_${energy.replace(/[^0-9A-Za-z]/g, '')}_${ts.replace(/[^0-9]/g, '')}`,
          title: `Fluxo de Prótons Solares GOES-${p.satellite || '?'} (${energy || 'N/A'}) — ${ts.slice(0, 16).replace('T', ' ')}`,
          summary: [
            ts ? `Medição (UTC): ${ts}.` : '',
            energy ? `Faixa de energia: ${energy}.` : '',
            typeof p.flux === 'number' ? `Fluxo integral: ${p.flux.toExponential(3)} p/cm²·s·sr.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NOAA SWPC'],
          published: ts ? ts.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/goes-proton-flux',
          keywords: ['Prótons Solares', 'GOES', 'Radiação Espacial', 'NOAA SWPC'],
          journal: 'NOAA GOES Integral Protons Flux',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA GOES Protons.' });
    }
  });

  app.post('/api/repos/gdc_projects', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://api.gdc.cancer.gov/projects');
    targetUrl.searchParams.set('size', '200');
    targetUrl.searchParams.set('format', 'json');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NCI GDC HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        data?: {
          hits?: Array<{
            id?: string;
            project_id?: string;
            name?: string;
            primary_site?: string[];
            disease_type?: string[];
            state?: string;
          }>;
        };
      };
      const all = Array.isArray(data.data?.hits) ? data.data.hits : [];
      const filtered = rawQuery
        ? all.filter((p) => {
            const sites = (p.primary_site || []).join(' ');
            const diseases = (p.disease_type || []).join(' ');
            return `${p.project_id || ''} ${p.name || ''} ${sites} ${diseases}`.toLowerCase().includes(rawQuery);
          })
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((p) => {
        const id = String(p.project_id || p.id || '').trim();
        const sites = (Array.isArray(p.primary_site) ? p.primary_site : []).filter(Boolean).slice(0, 4);
        const diseases = (Array.isArray(p.disease_type) ? p.disease_type : []).filter(Boolean).slice(0, 4);
        return {
          id,
          title: `${id} — ${String(p.name || 'Projeto Oncológico GDC').trim()}`,
          summary: [
            sites.length > 0 ? `Sítio primário: ${sites.join(', ')}.` : '',
            diseases.length > 0 ? `Tipos de doença: ${diseases.join(', ')}.` : '',
            p.state ? `Status: ${p.state}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900) || 'Projeto de genômica do câncer no NCI Genomic Data Commons.',
          authors: ['NCI Genomic Data Commons'],
          published: '',
          landingUrl: `https://portal.gdc.cancer.gov/projects/${encodeURIComponent(id)}`,
          keywords: ['Genômica do Câncer', 'NCI GDC', 'Oncologia', ...sites.slice(0, 2)],
          journal: 'NCI Genomic Data Commons',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NCI GDC Projects.' });
    }
  });

  app.post('/api/repos/cbioportal_studies', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://www.cbioportal.org/api/studies');
    targetUrl.searchParams.set('projection', 'SUMMARY');
    targetUrl.searchParams.set('pageSize', '600');
    if (rawQuery) targetUrl.searchParams.set('keyword', rawQuery);
    const stripHtml = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `cBioPortal HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        studyId?: string;
        name?: string;
        description?: string;
        cancerTypeId?: string;
        allSampleCount?: number;
        referenceGenome?: string;
        importDate?: string;
      }>;
      const all = Array.isArray(list) ? list : [];
      const start = (page - 1) * perPage;
      const items = all.slice(start, start + perPage).map((s) => {
        const id = String(s.studyId || '').trim();
        const desc = s.description ? stripHtml(String(s.description)) : '';
        return {
          id,
          title: stripHtml(String(s.name || id || 'Estudo cBioPortal')),
          summary: [
            desc,
            s.cancerTypeId ? `Tipo de câncer: ${s.cancerTypeId}.` : '',
            typeof s.allSampleCount === 'number' ? `Amostras: ${s.allSampleCount}.` : '',
            s.referenceGenome ? `Genoma de referência: ${s.referenceGenome}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['cBioPortal for Cancer Genomics'],
          published: s.importDate ? String(s.importDate).slice(0, 10) : '',
          landingUrl: `https://www.cbioportal.org/study/summary?id=${encodeURIComponent(id)}`,
          keywords: ['cBioPortal', 'Genômica', 'Oncologia', ...(s.cancerTypeId ? [String(s.cancerTypeId)] : [])],
          journal: 'cBioPortal Cancer Genomics',
        };
      });
      res.json({ totalCount: all.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar cBioPortal Studies.' });
    }
  });

  app.post('/api/repos/jpl_cad', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://ssd-api.jpl.nasa.gov/cad.api');
    targetUrl.searchParams.set('limit', '150');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA JPL CAD HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as { fields?: string[]; data?: string[][] };
      const fields = Array.isArray(data.fields) ? data.fields : [];
      const rows = Array.isArray(data.data) ? data.data : [];
      const idx = (name: string) => fields.indexOf(name);
      const filtered = rawQuery
        ? rows.filter((r) => `${r[idx('des')] || ''} ${r[idx('cd')] || ''}`.toLowerCase().includes(rawQuery))
        : rows;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((r) => {
        const des = String(r[idx('des')] || '').trim();
        const cd = String(r[idx('cd')] || '').trim();
        const dist = String(r[idx('dist')] || '').trim();
        const vRel = String(r[idx('v_rel')] || '').trim();
        const h = String(r[idx('h')] || '').trim();
        const distNum = Number(dist);
        const distLabel = Number.isFinite(distNum) ? `${distNum.toFixed(5)} UA` : dist;
        const vNum = Number(vRel);
        const vLabel = Number.isFinite(vNum) ? `${vNum.toFixed(2)} km/s` : vRel;
        return {
          id: `${des}_${cd}`.replace(/\s+/g, '_'),
          title: `Aproximação de Asteroide/Cometa: ${des}`,
          summary: [
            cd ? `Data (UTC): ${cd}.` : '',
            distLabel ? `Distância nominal: ${distLabel}.` : '',
            vLabel ? `Velocidade relativa: ${vLabel}.` : '',
            h ? `Magnitude absoluta (H): ${h}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NASA JPL CNEOS'],
          published: cd ? cd.slice(0, 11) : '',
          landingUrl: `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(des)}`,
          keywords: ['Asteroide', 'Close Approach', 'NASA JPL', 'Astronomia'],
          journal: 'NASA JPL Close-Approach Data',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA JPL CAD.' });
    }
  });

  app.post('/api/repos/jpl_fireball', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://ssd-api.jpl.nasa.gov/fireball.api');
    targetUrl.searchParams.set('limit', '150');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA JPL Fireball HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as { fields?: string[]; data?: Array<Array<string | null>> };
      const fields = Array.isArray(data.fields) ? data.fields : [];
      const rows = Array.isArray(data.data) ? data.data : [];
      const idx = (name: string) => fields.indexOf(name);
      const filtered = rawQuery
        ? rows.filter((r) => r.map((v) => v || '').join(' ').toLowerCase().includes(rawQuery))
        : rows;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((r) => {
        const dt = String(r[idx('date')] || '').trim();
        const energy = String(r[idx('energy')] || '').trim();
        const impE = String(r[idx('impact-e')] || '').trim();
        const lat = r[idx('lat')] ? `${r[idx('lat')]}° ${r[idx('lat-dir')] || ''}`.trim() : '';
        const lon = r[idx('lon')] ? `${r[idx('lon')]}° ${r[idx('lon-dir')] || ''}`.trim() : '';
        const alt = String(r[idx('alt')] || '').trim();
        const vel = String(r[idx('vel')] || '').trim();
        return {
          id: dt.replace(/[^0-9]/g, '') || 'fireball',
          title: `Bólido / Meteoro Registrado — ${dt}`,
          summary: [
            lat && lon ? `Localização: ${lat}, ${lon}.` : '',
            alt ? `Altitude: ${alt} km.` : '',
            vel ? `Velocidade: ${vel} km/s.` : '',
            energy ? `Energia irradiada: ${energy} ×10¹⁰ J.` : '',
            impE ? `Energia de impacto: ${impE} kt TNT.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NASA JPL CNEOS'],
          published: dt ? dt.slice(0, 10) : '',
          landingUrl: 'https://cneos.jpl.nasa.gov/fireballs/',
          keywords: ['Bólido', 'Meteoro', 'NASA JPL', 'Ciências Planetárias'],
          journal: 'NASA JPL Fireball Data',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA JPL Fireball.' });
    }
  });

  app.post('/api/repos/jpl_sentry', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://ssd-api.jpl.nasa.gov/sentry.api', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA JPL Sentry HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        data?: Array<{
          id?: string;
          des?: string;
          fullname?: string;
          range?: string;
          diameter?: string;
          ip?: string;
          ps_max?: string;
          ts_max?: string;
          n_imp?: number;
          last_obs?: string;
          v_inf?: string;
        }>;
      };
      const all = Array.isArray(data.data) ? data.data : [];
      const filtered = rawQuery
        ? all.filter((o) => `${o.des || ''} ${o.fullname || ''} ${o.range || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((o) => {
        const des = String(o.des || o.id || '').trim();
        return {
          id: String(o.id || des).trim(),
          title: `Objeto Monitorado Sentry: ${String(o.fullname || des).trim()}`,
          summary: [
            o.range ? `Janela de impacto potencial: ${o.range}.` : '',
            o.diameter ? `Diâmetro estimado: ${o.diameter} km.` : '',
            o.ip ? `Probabilidade acumulada (IP): ${o.ip}.` : '',
            o.ps_max ? `Escala Palermo máx.: ${o.ps_max}.` : '',
            o.ts_max ? `Escala Torino máx.: ${o.ts_max}.` : '',
            typeof o.n_imp === 'number' ? `Cenários analisados: ${o.n_imp}.` : '',
            o.v_inf ? `Velocidade infinita: ${o.v_inf} km/s.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NASA JPL CNEOS Sentry'],
          published: o.last_obs ? String(o.last_obs).slice(0, 10) : '',
          landingUrl: `https://cneos.jpl.nasa.gov/sentry/details.html#?des=${encodeURIComponent(des)}`,
          keywords: ['Sentry', 'Defesa Planetária', 'NEO', 'NASA JPL'],
          journal: 'NASA JPL Sentry Impact Risk',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA JPL Sentry.' });
    }
  });

  app.post('/api/repos/ll2_launches', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://ll.thespacedevs.com/2.2.0/launch/');
    if (rawQuery) targetUrl.searchParams.set('search', rawQuery);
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
        res.status(502).json({ totalCount: 0, items: [], error: `Launch Library 2 HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          id?: string;
          name?: string;
          net?: string;
          slug?: string;
          status?: { name?: string };
          launch_service_provider?: { name?: string };
          mission?: { name?: string; description?: string; type?: string };
          pad?: { name?: string; location?: { name?: string } };
        }>;
      };
      const items = (Array.isArray(data.results) ? data.results : []).map((l) => {
        const id = String(l.id || '').trim();
        const agency = l.launch_service_provider?.name ? String(l.launch_service_provider.name).trim() : '';
        const padLoc = [l.pad?.name, l.pad?.location?.name].filter(Boolean).join(', ');
        return {
          id,
          title: String(l.name || 'Lançamento Espacial').trim(),
          summary: [
            l.mission?.description ? String(l.mission.description).trim() : '',
            l.status?.name ? `Status: ${l.status.name}.` : '',
            padLoc ? `Base: ${padLoc}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900) || 'Registro de missão e lançamento espacial.',
          authors: [agency || 'The Space Devs'],
          published: l.net ? String(l.net).slice(0, 10) : '',
          landingUrl: l.slug ? `https://thespacedevs.com/launch/${encodeURIComponent(l.slug)}` : 'https://thespacedevs.com/llapi',
          keywords: ['Lançamento Espacial', 'Aeroespacial', ...(l.mission?.type ? [String(l.mission.type)] : [])],
          journal: 'Spaceflight Launch Library 2',
        };
      });
      res.json({ totalCount: Number(data.count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Launch Library 2.' });
    }
  });

  app.post('/api/repos/vam_objects', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://api.vam.ac.uk/v2/objects/search');
    targetUrl.searchParams.set('q', rawQuery || 'science');
    targetUrl.searchParams.set('page', String(page));
    targetUrl.searchParams.set('page_size', String(perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `V&A Museum HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        info?: { record_count?: number };
        records?: Array<{
          systemNumber?: string;
          objectType?: string;
          _primaryTitle?: string;
          _primaryMaker?: { name?: string };
          _primaryDate?: string;
          _primaryPlace?: string;
        }>;
      };
      const items = (Array.isArray(data.records) ? data.records : []).map((r) => {
        const id = String(r.systemNumber || '').trim();
        const title = String(r._primaryTitle || r.objectType || id || 'Objeto V&A').trim();
        const maker = String(r._primaryMaker?.name || '').trim();
        return {
          id,
          title,
          summary: [
            r.objectType ? `Tipo: ${r.objectType}.` : '',
            r._primaryDate ? `Data: ${r._primaryDate}.` : '',
            r._primaryPlace ? `Origem: ${r._primaryPlace}.` : '',
            id ? `Registro: ${id}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900) || 'Item do acervo histórico do Victoria and Albert Museum.',
          authors: [maker || 'Victoria and Albert Museum'],
          published: r._primaryDate ? String(r._primaryDate).slice(0, 20) : '',
          landingUrl: id ? `https://collections.vam.ac.uk/item/${encodeURIComponent(id)}/` : 'https://collections.vam.ac.uk/',
          keywords: ['Acervo Museológico', 'História', 'V&A Museum', ...(r.objectType ? [String(r.objectType)] : [])],
          journal: 'Victoria and Albert Museum',
        };
      });
      res.json({ totalCount: Number(data.info?.record_count || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar V&A Museum.' });
    }
  });

  app.post('/api/repos/openfda_dev_recall', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://api.fda.gov/device/recall.json');
    if (rawQuery) targetUrl.searchParams.set('search', rawQuery);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String((page - 1) * perPage));
    const stripEmail = (s: string) => s.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[redacted]');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Device Recall HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          cfres_id?: string;
          product_res_number?: string;
          event_date_initiated?: string;
          recall_status?: string;
          recalling_firm?: string;
          product_description?: string;
          reason_for_recall?: string;
          product_code?: string;
        }>;
      };
      const items = (Array.isArray(data.results) ? data.results : []).map((r, idx) => {
        const id = String(r.cfres_id || r.product_res_number || `dev_recall_${page}_${idx}`).trim();
        const desc = stripEmail(String(r.product_description || '').trim());
        const reason = stripEmail(String(r.reason_for_recall || '').trim());
        return {
          id,
          title: stripEmail(`${r.product_res_number ? `[${r.product_res_number}] ` : ''}${desc.slice(0, 120) || 'Recall de Dispositivo Médico'}`),
          summary: [
            reason ? `Motivo: ${reason}` : '',
            r.recalling_firm ? `Empresa: ${stripEmail(String(r.recalling_firm))}.` : '',
            r.recall_status ? `Status: ${r.recall_status}.` : '',
            r.product_code ? `Código do produto: ${r.product_code}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: [stripEmail(String(r.recalling_firm || 'U.S. FDA'))],
          published: r.event_date_initiated ? String(r.event_date_initiated).slice(0, 10) : '',
          landingUrl: r.cfres_id
            ? `https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfres/res.cfm?id=${encodeURIComponent(String(r.cfres_id))}`
            : 'https://www.accessdata.fda.gov/scripts/cdrh/cfdocs/cfres/res.cfm',
          keywords: ['Recall', 'Dispositivos Médicos', 'openFDA', 'Segurança Sanitária'],
          journal: 'openFDA Device Recall Database',
        };
      });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Device Recalls.' });
    }
  });

  app.post('/api/repos/openfda_nsde', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://api.fda.gov/other/nsde.json');
    if (rawQuery) targetUrl.searchParams.set('search', `proprietary_name:${rawQuery}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String((page - 1) * perPage));
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA NSDE HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          package_ndc?: string;
          package_ndc11?: string;
          proprietary_name?: string;
          application_number_or_citation?: string;
          product_type?: string;
          marketing_category?: string;
          dosage_form?: string;
          marketing_start_date?: string;
        }>;
      };
      const items = (Array.isArray(data.results) ? data.results : []).map((r, idx) => {
        const ndc = String(r.package_ndc || r.package_ndc11 || `nsde_${page}_${idx}`).trim();
        const rawDate = String(r.marketing_start_date || '').trim();
        const pub = /^\d{8}$/.test(rawDate) ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}` : '';
        return {
          id: ndc,
          title: `${String(r.proprietary_name || 'Medicamento FDA').trim()} (${ndc})`,
          summary: [
            r.product_type ? `Tipo de produto: ${r.product_type}.` : '',
            r.dosage_form ? `Forma farmacêutica: ${r.dosage_form}.` : '',
            r.marketing_category ? `Categoria: ${r.marketing_category}.` : '',
            r.application_number_or_citation ? `Aplicação/Citação: ${r.application_number_or_citation}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['U.S. FDA NSDE'],
          published: pub,
          landingUrl: `https://open.fda.gov/apis/other/nsde/`,
          keywords: ['NSDE', 'NDC', 'Farmacologia', 'openFDA'],
          journal: 'openFDA NDC SPL Data Elements',
        };
      });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA NSDE.' });
    }
  });

  app.post('/api/repos/openfda_historical', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://api.fda.gov/other/historicaldocument.json');
    if (rawQuery) targetUrl.searchParams.set('search', `text:${rawQuery}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String((page - 1) * perPage));
    const stripEmail = (s: string) => s.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[redacted]');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Historical HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{ doc_type?: string; year?: number; num_of_pages?: number; text?: string }>;
      };
      const items = (Array.isArray(data.results) ? data.results : []).map((r, idx) => {
        const cleanText = stripEmail(String(r.text || '').replace(/\s+/g, ' ').trim());
        const headline = cleanText.slice(0, 110) || `Documento Histórico FDA (${r.year || 's/d'})`;
        return {
          id: `hist_${r.year || '0'}_${r.doc_type || 'doc'}_${(page - 1) * perPage + idx}`,
          title: headline,
          summary: [
            r.year ? `Ano: ${r.year}.` : '',
            r.doc_type ? `Tipo: ${r.doc_type}.` : '',
            typeof r.num_of_pages === 'number' ? `Páginas: ${r.num_of_pages}.` : '',
            cleanText,
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['U.S. Food and Drug Administration'],
          published: r.year ? String(r.year) : '',
          landingUrl: 'https://open.fda.gov/apis/other/historicaldocument/',
          keywords: ['FDA', 'História Regulatória', 'Saúde Pública', 'openFDA'],
          journal: 'openFDA Historical Documents',
        };
      });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Historical Documents.' });
    }
  });

  app.post('/api/repos/noaa_goes_flares', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/json/goes/primary/xray-flares-7-day.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA GOES Flares HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        time_tag?: string;
        begin_time?: string;
        begin_class?: string;
        max_time?: string;
        max_class?: string;
        max_xrlong?: number;
        end_time?: string;
        end_class?: string;
        satellite?: number;
      }>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((f) => `${f.begin_class || ''} ${f.max_class || ''} ${f.begin_time || ''} goes-${f.satellite || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((f) => {
        const ts = String(f.begin_time || f.time_tag || '').trim();
        const maxCls = String(f.max_class || f.begin_class || 'N/A').trim();
        return {
          id: `${f.satellite || 'goes'}_${ts.replace(/[^0-9]/g, '')}`,
          title: `Erupção Solar GOES-${f.satellite || '?'} Classe ${maxCls} (${ts.slice(0, 16).replace('T', ' ')})`,
          summary: [
            f.begin_time ? `Início (UTC): ${f.begin_time} (${f.begin_class || ''}).` : '',
            f.max_time ? `Pico: ${f.max_time} (${maxCls}).` : '',
            typeof f.max_xrlong === 'number' ? `Pico de raios X: ${f.max_xrlong.toExponential(2)} W/m².` : '',
            f.end_time ? `Fim: ${f.end_time} (${f.end_class || ''}).` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NOAA SWPC'],
          published: ts ? ts.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/goes-x-ray-flux',
          keywords: ['Erupção Solar', 'GOES', 'Raios X', 'NOAA SWPC'],
          journal: 'NOAA GOES Solar X-ray Flares',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA GOES Flares.' });
    }
  });

  app.post('/api/repos/nasa_donki_wsa', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://ccmc.gsfc.nasa.gov/DONKI/WS/get/WSAEnlilSimulations');
    targetUrl.searchParams.set('startDate', '2024-04-01');
    targetUrl.searchParams.set('endDate', '2024-05-30');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA DONKI WSA HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        simulationID?: string;
        modelCompletionTime?: string;
        au?: number;
        estimatedShockArrivalTime?: string | null;
        isEarthGB?: boolean;
        link?: string;
        impactList?: Array<{ location?: string; arrivalTime?: string }>;
        cmeInputs?: Array<{ CMEID?: string; speed?: number }>;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((s) => {
            const impacts = (s.impactList || []).map((i) => i?.location || '').join(' ');
            const cmes = (s.cmeInputs || []).map((c) => c?.CMEID || '').join(' ');
            return `${s.simulationID || ''} ${s.modelCompletionTime || ''} ${impacts} ${cmes}`.toLowerCase().includes(rawQuery);
          })
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((s) => {
        const id = String(s.simulationID || '').trim();
        const impacts = (s.impactList || []).map((i) => i?.location).filter(Boolean).slice(0, 4);
        const speed = s.cmeInputs?.[0]?.speed;
        const landingUrl = typeof s.link === 'string' && s.link.startsWith('https://') ? s.link : 'https://ccmc.gsfc.nasa.gov/tools/DONKI/';
        return {
          id,
          title: `Simulação WSA-Enlil ${id}`,
          summary: [
            s.modelCompletionTime ? `Conclusão do modelo (UTC): ${s.modelCompletionTime}.` : '',
            typeof speed === 'number' ? `Velocidade da CME: ${speed} km/s.` : '',
            s.estimatedShockArrivalTime ? `Chegada estimada na Terra: ${s.estimatedShockArrivalTime}.` : '',
            impacts.length > 0 ? `Alvos impactados: ${impacts.join(', ')}.` : '',
            s.isEarthGB ? 'Inclui impacto rasante (glancing blow) na Terra.' : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NASA CCMC DONKI'],
          published: s.modelCompletionTime ? String(s.modelCompletionTime).slice(0, 10) : '',
          landingUrl,
          keywords: ['WSA-Enlil', 'Vento Solar', 'Simulação', 'NASA DONKI'],
          journal: 'NASA DONKI WSA-Enlil Simulations',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA DONKI WSA-Enlil.' });
    }
  });

  app.post('/api/repos/nasa_donki_notif', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://ccmc.gsfc.nasa.gov/DONKI/WS/get/notifications');
    targetUrl.searchParams.set('startDate', '2024-05-01');
    targetUrl.searchParams.set('endDate', '2024-05-30');
    targetUrl.searchParams.set('type', 'all');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA DONKI Notifications HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        messageType?: string;
        messageID?: string;
        messageURL?: string;
        messageIssueTime?: string;
        messageBody?: string;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((n) => `${n.messageType || ''} ${n.messageID || ''} ${n.messageBody || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((n) => {
        const id = String(n.messageID || '').trim();
        const bodyClean = String(n.messageBody || '').replace(/\s+/g, ' ').replace(/##/g, '').trim();
        const landingUrl = typeof n.messageURL === 'string' && n.messageURL.startsWith('https://') ? n.messageURL : 'https://ccmc.gsfc.nasa.gov/tools/DONKI/';
        return {
          id,
          title: `Alerta de Clima Espacial [${String(n.messageType || 'INFO')}] ${id}`,
          summary: [n.messageIssueTime ? `Emitido em (UTC): ${n.messageIssueTime}.` : '', bodyClean].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NASA CCMC DONKI'],
          published: n.messageIssueTime ? String(n.messageIssueTime).slice(0, 10) : '',
          landingUrl,
          keywords: ['Clima Espacial', String(n.messageType || 'Alerta'), 'NASA DONKI'],
          journal: 'NASA DONKI Space Weather Notifications',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA DONKI Notifications.' });
    }
  });

  app.post('/api/repos/openfda_device_event', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://api.fda.gov/device/event.json');
    if (rawQuery) targetUrl.searchParams.set('search', `device.generic_name:${rawQuery}`);
    targetUrl.searchParams.set('limit', String(perPage));
    targetUrl.searchParams.set('skip', String((page - 1) * perPage));
    const stripEmail = (s: string) => s.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[redacted]');
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (upstream.status === 404) {
        res.json({ totalCount: 0, items: [] });
        return;
      }
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `openFDA Device Event HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        meta?: { results?: { total?: number } };
        results?: Array<{
          report_number?: string;
          event_type?: string;
          date_received?: string;
          event_location?: string;
          device?: Array<{ generic_name?: string; brand_name?: string; manufacturer_d_name?: string }>;
          mdr_text?: Array<{ text?: string }>;
        }>;
      };
      const items = (Array.isArray(data.results) ? data.results : []).map((r, idx) => {
        const rep = String(r.report_number || `maude_${page}_${idx}`).trim();
        const dev = r.device?.[0];
        const devName = stripEmail(String(dev?.generic_name || dev?.brand_name || 'Dispositivo Médico').trim());
        const mdr = stripEmail(String(r.mdr_text?.[0]?.text || '').trim());
        const rawDate = String(r.date_received || '').trim();
        const pub = /^\d{8}$/.test(rawDate) ? `${rawDate.slice(0, 4)}-${rawDate.slice(4, 6)}-${rawDate.slice(6, 8)}` : '';
        return {
          id: rep,
          title: `[MAUDE #${rep}] ${devName}${r.event_type ? ` — ${r.event_type}` : ''}`,
          summary: [
            dev?.manufacturer_d_name ? `Fabricante: ${stripEmail(String(dev.manufacturer_d_name))}.` : '',
            r.event_location ? `Local: ${r.event_location}.` : '',
            mdr,
          ].filter(Boolean).join(' ').slice(0, 900) || 'Relatório de evento adverso com dispositivo médico (FDA MAUDE).',
          authors: [stripEmail(String(dev?.manufacturer_d_name || 'U.S. FDA MAUDE'))],
          published: pub,
          landingUrl: 'https://open.fda.gov/apis/device/event/',
          keywords: ['MAUDE', 'Dispositivos Médicos', 'Eventos Adversos', 'openFDA'],
          journal: 'openFDA Device Adverse Events (MAUDE)',
        };
      });
      res.json({ totalCount: Number(data.meta?.results?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar openFDA Device Events.' });
    }
  });

  app.post('/api/repos/gdc_genes', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://api.gdc.cancer.gov/genes');
    targetUrl.searchParams.set('size', String(perPage));
    targetUrl.searchParams.set('from', String((page - 1) * perPage));
    targetUrl.searchParams.set('format', 'json');
    if (rawQuery) {
      targetUrl.searchParams.set(
        'filters',
        JSON.stringify({
          op: '=',
          content: { field: 'symbol', value: rawQuery.toUpperCase() },
        }),
      );
    }
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(targetUrl.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NCI GDC Genes HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        data?: {
          pagination?: { total?: number };
          hits?: Array<{
            id?: string;
            symbol?: string;
            name?: string;
            description?: string;
            biotype?: string;
            cytoband?: string[];
            gene_chromosome?: string;
          }>;
        };
      };
      const items = (Array.isArray(data.data?.hits) ? data.data.hits : []).map((g) => {
        const id = String(g.id || '').trim();
        const sym = String(g.symbol || id).trim();
        return {
          id,
          title: `${sym} — ${String(g.name || 'Gene Oncológico GDC').trim()}`,
          summary: [
            g.description ? String(g.description).trim() : '',
            g.biotype ? `Biótipo: ${g.biotype}.` : '',
            g.gene_chromosome ? `Cromossomo: ${g.gene_chromosome}.` : '',
            Array.isArray(g.cytoband) && g.cytoband.length > 0 ? `Banda citogenética: ${g.cytoband.join(', ')}.` : '',
            id ? `Ensembl ID: ${id}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NCI Genomic Data Commons'],
          published: '',
          landingUrl: `https://portal.gdc.cancer.gov/genes/${encodeURIComponent(id)}`,
          keywords: ['Gene', 'Oncologia', 'NCI GDC', ...(g.biotype ? [String(g.biotype)] : [])],
          journal: 'NCI GDC Cancer Genes',
        };
      });
      res.json({ totalCount: Number(data.data?.pagination?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NCI GDC Genes.' });
    }
  });

  app.post('/api/repos/cbioportal_cancertypes', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://www.cbioportal.org/api/cancer-types?pageSize=1000', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `cBioPortal Cancer Types HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        cancerTypeId?: string;
        name?: string;
        shortName?: string;
        parent?: string;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((c) => `${c.cancerTypeId || ''} ${c.name || ''} ${c.shortName || ''} ${c.parent || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((c) => {
        const id = String(c.cancerTypeId || '').trim();
        return {
          id,
          title: `${String(c.name || id).trim()}${c.shortName ? ` (${c.shortName})` : ''}`,
          summary: [
            `Identificador OncoTree / cBioPortal: ${id}.`,
            c.parent ? `Categoria pai: ${c.parent}.` : '',
          ].filter(Boolean).join(' '),
          authors: ['cBioPortal / OncoTree'],
          published: '',
          landingUrl: 'https://www.cbioportal.org/',
          keywords: ['Oncologia', 'OncoTree', 'cBioPortal', ...(c.parent ? [String(c.parent)] : [])],
          journal: 'cBioPortal Cancer Types',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar cBioPortal Cancer Types.' });
    }
  });

  app.post('/api/repos/nlm_npi_org', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/npi_org/v3/search');
    targetUrl.searchParams.set('terms', rawQuery || 'hospital');
    targetUrl.searchParams.set('maxList', String(perPage));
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
        res.status(502).json({ totalCount: 0, items: [], error: `NLM NPI Org HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const total = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const items = rows.map((row, idx) => {
        const name = String(row?.[0] || 'Organização de Saúde').trim();
        const npi = String(row?.[1] || `npi_org_${idx}`).trim();
        const type = String(row?.[2] || '').trim();
        const addr = String(row?.[3] || '').trim();
        return {
          id: npi,
          title: `${name} (NPI ${npi})`,
          summary: [type ? `Categoria: ${type}.` : '', addr ? `Endereço: ${addr}.` : ''].filter(Boolean).join(' '),
          authors: ['U.S. NLM / CMS NPI Registry'],
          published: '',
          landingUrl: `https://npiregistry.cms.hhs.gov/provider-view/${encodeURIComponent(npi)}`,
          keywords: ['NPI', 'Organizações de Saúde', 'NLM', ...(type ? [type] : [])],
          journal: 'NLM NPI Healthcare Organizations',
        };
      });
      res.json({ totalCount: total, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM NPI Organizations.' });
    }
  });

  app.post('/api/repos/nlm_npi_idv', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    const targetUrl = new URL('https://clinicaltables.nlm.nih.gov/api/npi_idv/v3/search');
    targetUrl.searchParams.set('terms', rawQuery || 'cardiology');
    targetUrl.searchParams.set('maxList', String(perPage));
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
        res.status(502).json({ totalCount: 0, items: [], error: `NLM NPI Providers HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [number, string[], unknown, string[][]];
      const total = Number(data?.[0] || 0);
      const rows = Array.isArray(data?.[3]) ? data[3] : [];
      const items = rows.map((row, idx) => {
        const name = String(row?.[0] || 'Profissional de Saúde').trim();
        const npi = String(row?.[1] || `npi_idv_${idx}`).trim();
        const spec = String(row?.[2] || '').trim();
        const addr = String(row?.[3] || '').trim();
        return {
          id: npi,
          title: `${name} (NPI ${npi})`,
          summary: [spec ? `Especialidade: ${spec}.` : '', addr ? `Localidade: ${addr}.` : ''].filter(Boolean).join(' '),
          authors: ['U.S. NLM / CMS NPI Registry'],
          published: '',
          landingUrl: `https://npiregistry.cms.hhs.gov/provider-view/${encodeURIComponent(npi)}`,
          keywords: ['NPI', 'Profissionais de Saúde', 'NLM', ...(spec ? [spec] : [])],
          journal: 'NLM NPI Healthcare Providers',
        };
      });
      res.json({ totalCount: total, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NLM NPI Providers.' });
    }
  });

  app.post('/api/repos/wb_regions', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://api.worldbank.org/v2/region?format=json&per_page=100', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `World Bank Regions HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [unknown, Array<{ code?: string; iso2code?: string; name?: string }>];
      const all = Array.isArray(data?.[1]) ? data[1] : [];
      const filtered = rawQuery
        ? all.filter((r) => `${r.code || ''} ${r.iso2code || ''} ${r.name || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((r) => {
        const code = String(r.code || r.iso2code || '').trim();
        const name = String(r.name || code || 'Região Banco Mundial').trim();
        return {
          id: code,
          title: `${name} (${code})`,
          summary: `Agrupamento regional oficial do Banco Mundial. Código: ${code}${r.iso2code ? `, ISO2: ${r.iso2code}` : ''}.`,
          authors: ['World Bank Open Data'],
          published: '',
          landingUrl: 'https://data.worldbank.org/',
          keywords: ['Banco Mundial', 'Regiões', 'Desenvolvimento Econômico'],
          journal: 'World Bank Regions',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar World Bank Regions.' });
    }
  });

  app.post('/api/repos/wb_income', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://api.worldbank.org/v2/incomelevel?format=json&per_page=100', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `World Bank Income Levels HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as [unknown, Array<{ id?: string; iso2code?: string; value?: string }>];
      const all = Array.isArray(data?.[1]) ? data[1] : [];
      const filtered = rawQuery
        ? all.filter((r) => `${r.id || ''} ${r.iso2code || ''} ${r.value || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((r) => {
        const id = String(r.id || r.iso2code || '').trim();
        const name = String(r.value || id || 'Faixa de Renda').trim();
        return {
          id,
          title: `${name} (${id})`,
          summary: `Classificação econômica de faixa de renda adotada pelo Banco Mundial. Código: ${id}${r.iso2code ? `, ISO2: ${r.iso2code}` : ''}.`,
          authors: ['World Bank Open Data'],
          published: '',
          landingUrl: 'https://datahelpdesk.worldbank.org/knowledgebase/articles/906519-world-bank-country-and-lending-groups',
          keywords: ['Banco Mundial', 'Classificação Econômica', 'Renda'],
          journal: 'World Bank Income Levels',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar World Bank Income Levels.' });
    }
  });

  app.post('/api/repos/noaa_goes_mag', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/json/goes/primary/magnetometers-6-hour.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA GOES Magnetometers HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        time_tag?: string;
        satellite?: number;
        He?: number;
        Hp?: number;
        Hn?: number;
        total?: number;
      }>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((m) => `${m.time_tag || ''} goes-${m.satellite || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((m) => {
        const ts = String(m.time_tag || '').trim();
        return {
          id: `mag_${m.satellite || 'goes'}_${ts.replace(/[^0-9]/g, '')}`,
          title: `Magnetômetro GOES-${m.satellite || '?'} — ${ts.slice(0, 16).replace('T', ' ')}`,
          summary: [
            ts ? `Medição (UTC): ${ts}.` : '',
            typeof m.total === 'number' ? `Campo total: ${m.total.toFixed(2)} nT.` : '',
            typeof m.Hp === 'number' ? `Hp: ${m.Hp.toFixed(2)} nT.` : '',
            typeof m.He === 'number' ? `He: ${m.He.toFixed(2)} nT.` : '',
            typeof m.Hn === 'number' ? `Hn: ${m.Hn.toFixed(2)} nT.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NOAA SWPC'],
          published: ts ? ts.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/goes-magnetometer',
          keywords: ['Magnetômetro', 'GOES', 'Magnetosfera', 'NOAA SWPC'],
          journal: 'NOAA GOES Magnetometers',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA GOES Magnetometers.' });
    }
  });

  app.post('/api/repos/noaa_goes_electrons', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/json/goes/primary/integral-electrons-6-hour.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA GOES Electrons HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        time_tag?: string;
        satellite?: number;
        flux?: number;
        energy?: string;
      }>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((e) => `${e.energy || ''} ${e.time_tag || ''} goes-${e.satellite || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e) => {
        const ts = String(e.time_tag || '').trim();
        const energy = String(e.energy || '').trim();
        return {
          id: `elec_${e.satellite || 'goes'}_${energy.replace(/[^0-9A-Za-z]/g, '')}_${ts.replace(/[^0-9]/g, '')}`,
          title: `Fluxo de Elétrons GOES-${e.satellite || '?'} (${energy || 'N/A'}) — ${ts.slice(0, 16).replace('T', ' ')}`,
          summary: [
            ts ? `Medição (UTC): ${ts}.` : '',
            energy ? `Faixa de energia: ${energy}.` : '',
            typeof e.flux === 'number' ? `Fluxo integral: ${e.flux.toFixed(2)} p/cm²·s·sr.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NOAA SWPC'],
          published: ts ? ts.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/goes-electron-flux',
          keywords: ['Elétrons', 'GOES', 'Radiação Espacial', 'NOAA SWPC'],
          journal: 'NOAA GOES Integral Electrons Flux',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA GOES Electrons.' });
    }
  });

  app.post('/api/repos/noaa_swpc_kp1m', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/json/planetary_k_index_1m.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA SWPC Kp 1m HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        time_tag?: string;
        kp_index?: number;
        estimated_kp?: number;
        kp?: string;
      }>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((k) => `${k.time_tag || ''} ${k.kp || ''} kp ${k.kp_index ?? ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((k) => {
        const ts = String(k.time_tag || '').trim();
        return {
          id: `kp1m_${ts.replace(/[^0-9]/g, '')}`,
          title: `Índice Geomagnético Kp (1 min): ${String(k.kp || k.kp_index || 'N/A')} — ${ts.slice(0, 16).replace('T', ' ')}`,
          summary: [
            ts ? `Medição (UTC): ${ts}.` : '',
            typeof k.kp_index === 'number' ? `Índice Kp: ${k.kp_index}.` : '',
            typeof k.estimated_kp === 'number' ? `Kp estimado: ${k.estimated_kp}.` : '',
            k.kp ? `Notação NOAA: ${k.kp}.` : '',
          ].filter(Boolean).join(' ').slice(0, 900),
          authors: ['NOAA SWPC'],
          published: ts ? ts.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/planetary-k-index',
          keywords: ['Índice Kp', 'Geomagnetismo', 'Aurora', 'NOAA SWPC'],
          journal: 'NOAA SWPC Planetary K-index (1-Min)',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA SWPC Kp (1-Min).' });
    }
  });

  const stripEmailsW69 = (value: unknown): string =>
    typeof value === 'string'
      ? value.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '').replace(/\s+/g, ' ').trim()
      : '';

  app.post('/api/repos/gdc_cases', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const size = rawQuery ? 200 : perPage;
      const from = rawQuery ? 0 : (page - 1) * perPage;
      const url = `https://api.gdc.cancer.gov/cases?size=${size}&from=${from}&format=json&fields=case_id,submitter_id,primary_site,disease_type,project.project_id,project.name`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NCI GDC Cases HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        data?: {
          hits?: Array<{
            case_id?: string;
            submitter_id?: string;
            primary_site?: string;
            disease_type?: string;
            project?: { project_id?: string; name?: string };
          }>;
          pagination?: { total?: number };
        };
      };
      const hits = Array.isArray(payload?.data?.hits) ? payload.data.hits : [];
      const filtered = rawQuery
        ? hits.filter((h) =>
            `${h.case_id || ''} ${h.submitter_id || ''} ${h.primary_site || ''} ${h.disease_type || ''} ${h.project?.project_id || ''} ${h.project?.name || ''}`
              .toLowerCase()
              .includes(rawQuery),
          )
        : hits;
      const sliced = rawQuery ? filtered.slice((page - 1) * perPage, page * perPage) : filtered;
      const totalCount = rawQuery ? filtered.length : Number(payload?.data?.pagination?.total ?? filtered.length);
      const items = sliced.map((h, idx) => {
        const caseId = String(h.case_id || `case_${idx}`);
        const submitter = String(h.submitter_id || caseId);
        const site = String(h.primary_site || '').trim();
        const disease = String(h.disease_type || '').trim();
        const projId = String(h.project?.project_id || '').trim();
        const projName = String(h.project?.name || '').trim();
        return {
          id: `gdc_case_${caseId}`,
          title: `${submitter}${site ? ` — ${site}` : ''}`,
          summary: [
            disease ? `Tipo de doença: ${disease}.` : '',
            site ? `Sítio primário: ${site}.` : '',
            projId || projName ? `Projeto: ${[projId, projName].filter(Boolean).join(' — ')}.` : '',
            `ID do caso: ${caseId}.`,
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: [projId || 'NCI GDC'],
          published: '',
          landingUrl: `https://portal.gdc.cancer.gov/cases/${encodeURIComponent(caseId)}`,
          keywords: ['Oncologia', 'Genômica', 'NCI GDC', site].filter(Boolean),
          journal: 'NCI Genomic Data Commons — Cases',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NCI GDC Cancer Cases.' });
    }
  });

  app.post('/api/repos/gdc_files', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const size = rawQuery ? 200 : perPage;
      const from = rawQuery ? 0 : (page - 1) * perPage;
      const url = `https://api.gdc.cancer.gov/files?size=${size}&from=${from}&format=json&fields=file_id,file_name,data_category,data_type,data_format,experimental_strategy,access,file_size`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NCI GDC Files HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        data?: {
          hits?: Array<{
            file_id?: string;
            file_name?: string;
            data_category?: string;
            data_type?: string;
            data_format?: string;
            experimental_strategy?: string;
            access?: string;
            file_size?: number;
          }>;
          pagination?: { total?: number };
        };
      };
      const hits = Array.isArray(payload?.data?.hits) ? payload.data.hits : [];
      const filtered = rawQuery
        ? hits.filter((h) =>
            `${h.file_id || ''} ${h.file_name || ''} ${h.data_category || ''} ${h.data_type || ''} ${h.data_format || ''} ${h.experimental_strategy || ''} ${h.access || ''}`
              .toLowerCase()
              .includes(rawQuery),
          )
        : hits;
      const sliced = rawQuery ? filtered.slice((page - 1) * perPage, page * perPage) : filtered;
      const totalCount = rawQuery ? filtered.length : Number(payload?.data?.pagination?.total ?? filtered.length);
      const items = sliced.map((h, idx) => {
        const fileId = String(h.file_id || `file_${idx}`);
        const fileName = String(h.file_name || fileId);
        const category = String(h.data_category || '').trim();
        const dataType = String(h.data_type || '').trim();
        const format = String(h.data_format || '').trim();
        const strategy = String(h.experimental_strategy || '').trim();
        const access = String(h.access || '').trim();
        const sizeMb = typeof h.file_size === 'number' ? `${(h.file_size / (1024 * 1024)).toFixed(2)} MB` : '';
        return {
          id: `gdc_file_${fileId}`,
          title: fileName,
          summary: [
            category ? `Categoria: ${category}.` : '',
            dataType ? `Tipo: ${dataType}.` : '',
            format ? `Formato: ${format}.` : '',
            strategy ? `Estratégia experimental: ${strategy}.` : '',
            access ? `Acesso: ${access}.` : '',
            sizeMb ? `Tamanho: ${sizeMb}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['NCI GDC'],
          published: '',
          landingUrl: `https://portal.gdc.cancer.gov/files/${encodeURIComponent(fileId)}`,
          keywords: ['Genômica', 'Arquivos', 'NCI GDC', category, format].filter(Boolean),
          journal: 'NCI Genomic Data Commons — Files',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NCI GDC Genomic Files.' });
    }
  });

  app.post('/api/repos/cbioportal_gene_panels', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://www.cbioportal.org/api/gene-panels?pageSize=200', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `cBioPortal Gene Panels HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{ genePanelId?: string; description?: string }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((p) => `${p.genePanelId || ''} ${p.description || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((p, idx) => {
        const panelId = String(p.genePanelId || `panel_${idx}`).trim();
        const desc = String(p.description || '').trim();
        return {
          id: `cbio_panel_${panelId.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: `Painel Gênico: ${panelId}`,
          summary: (desc || `Painel de genes oncológicos ${panelId} catalogado no cBioPortal.`).slice(0, 900),
          authors: ['cBioPortal / MSKCC'],
          published: '',
          landingUrl: 'https://www.cbioportal.org/',
          keywords: ['Painéis Gênicos', 'Oncologia', 'cBioPortal'],
          journal: 'cBioPortal Gene Panels',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar cBioPortal Gene Panels.' });
    }
  });

  app.post('/api/repos/datacite_prefixes', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const pageSize = rawQuery ? 100 : perPage;
      const pageNumber = rawQuery ? 1 : page;
      const url = `https://api.datacite.org/prefixes?page[size]=${pageSize}&page[number]=${pageNumber}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `DataCite Prefixes HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        meta?: { total?: number };
        data?: Array<{
          id?: string;
          attributes?: { prefix?: string; createdAt?: string };
          relationships?: {
            clients?: { data?: Array<{ id?: string }> };
            providers?: { data?: Array<{ id?: string }> };
          };
        }>;
      };
      const rows = Array.isArray(payload?.data) ? payload.data : [];
      const filtered = rawQuery
        ? rows.filter((r) => {
            const clientIds = (r.relationships?.clients?.data || []).map((c) => c.id || '').join(' ');
            const providerIds = (r.relationships?.providers?.data || []).map((p) => p.id || '').join(' ');
            return `${r.id || ''} ${r.attributes?.prefix || ''} ${clientIds} ${providerIds}`.toLowerCase().includes(rawQuery);
          })
        : rows;
      const sliced = rawQuery ? filtered.slice((page - 1) * perPage, page * perPage) : filtered;
      const totalCount = rawQuery ? filtered.length : Number(payload?.meta?.total ?? filtered.length);
      const items = sliced.map((r, idx) => {
        const prefix = String(r.attributes?.prefix || r.id || `prefix_${idx}`).trim();
        const created = String(r.attributes?.createdAt || '').trim();
        const clients = (r.relationships?.clients?.data || []).map((c) => c.id).filter(Boolean).slice(0, 6);
        const providers = (r.relationships?.providers?.data || []).map((p) => p.id).filter(Boolean).slice(0, 6);
        return {
          id: `dc_prefix_${prefix.replace(/[^a-zA-Z0-9._-]/g, '_')}`,
          title: `Prefixo DOI DataCite: ${prefix}`,
          summary: [
            `Prefixo registrado na infraestrutura DataCite: ${prefix}.`,
            providers.length ? `Provedores: ${providers.join(', ')}.` : '',
            clients.length ? `Clientes/repositórios: ${clients.join(', ')}.` : '',
            created ? `Criado em: ${created.slice(0, 10)}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: providers.length ? (providers as string[]) : ['DataCite'],
          published: created ? created.slice(0, 10) : '',
          landingUrl: `https://commons.datacite.org/doi.org?query=prefix:${encodeURIComponent(prefix)}`,
          keywords: ['DOI', 'Prefixo', 'Publicação Científica', 'DataCite'],
          journal: 'DataCite DOI Prefixes',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar DataCite DOI Prefixes.' });
    }
  });

  app.post('/api/repos/crossref_types', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://api.crossref.org/types?rows=100', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Crossref Types HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        message?: {
          items?: Array<{ id?: string; label?: string }>;
        };
      };
      const all = Array.isArray(payload?.message?.items) ? payload.message.items : [];
      const filtered = rawQuery
        ? all.filter((t) => `${t.id || ''} ${t.label || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((t, idx) => {
        const typeId = String(t.id || `type_${idx}`).trim();
        const label = String(t.label || typeId).trim();
        return {
          id: `crossref_type_${typeId.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: `${label} (${typeId})`,
          summary: `Tipo oficial de publicação catalogado pela Crossref: ${label} (identificador: ${typeId}).`,
          authors: ['Crossref'],
          published: '',
          landingUrl: `https://api.crossref.org/types/${encodeURIComponent(typeId)}`,
          keywords: ['Crossref', 'Tipos de Publicação', 'DOI', 'Metadados'],
          journal: 'Crossref Publication Types',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Crossref Publication Types.' });
    }
  });

  app.post('/api/repos/gbif_networks', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const limit = rawQuery ? 100 : perPage;
      const offset = rawQuery ? 0 : (page - 1) * perPage;
      const url = `https://api.gbif.org/v1/network?limit=${limit}&offset=${offset}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `GBIF Networks HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          key?: string;
          title?: string;
          description?: string;
          homepage?: string[];
          numConstituents?: number;
        }>;
      };
      const rows = Array.isArray(payload?.results) ? payload.results : [];
      const filtered = rawQuery
        ? rows.filter((n) => `${n.title || ''} ${n.description || ''} ${n.key || ''}`.toLowerCase().includes(rawQuery))
        : rows;
      const sliced = rawQuery ? filtered.slice((page - 1) * perPage, page * perPage) : filtered;
      const totalCount = rawQuery ? filtered.length : Number(payload?.count ?? filtered.length);
      const items = sliced.map((n, idx) => {
        const key = String(n.key || `net_${idx}`).trim();
        const title = stripEmailsW69(n.title || key);
        const desc = stripEmailsW69(n.description || '');
        const homepage = Array.isArray(n.homepage) && typeof n.homepage[0] === 'string' && /^https?:\/\//i.test(n.homepage[0])
          ? n.homepage[0]
          : `https://www.gbif.org/network/${encodeURIComponent(key)}`;
        return {
          id: `gbif_net_${key}`,
          title: title || `Rede GBIF ${key}`,
          summary: [
            desc,
            typeof n.numConstituents === 'number' ? `Constituintes: ${n.numConstituents}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900) || `Rede de biodiversidade registrada no GBIF (${key}).`,
          authors: ['GBIF'],
          published: '',
          landingUrl: homepage,
          keywords: ['Biodiversidade', 'Redes', 'GBIF'],
          journal: 'GBIF Biodiversity Networks',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar GBIF Biodiversity Networks.' });
    }
  });

  app.post('/api/repos/gbif_nodes', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const limit = rawQuery ? 100 : perPage;
      const offset = rawQuery ? 0 : (page - 1) * perPage;
      const url = `https://api.gbif.org/v1/node?limit=${limit}&offset=${offset}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `GBIF Nodes HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          key?: string;
          title?: string;
          type?: string;
          country?: string;
          participationStatus?: string;
          gbifRegion?: string;
          homepage?: string[];
        }>;
      };
      const rows = Array.isArray(payload?.results) ? payload.results : [];
      const filtered = rawQuery
        ? rows.filter((n) =>
            `${n.title || ''} ${n.country || ''} ${n.type || ''} ${n.gbifRegion || ''} ${n.participationStatus || ''}`
              .toLowerCase()
              .includes(rawQuery),
          )
        : rows;
      const sliced = rawQuery ? filtered.slice((page - 1) * perPage, page * perPage) : filtered;
      const totalCount = rawQuery ? filtered.length : Number(payload?.count ?? filtered.length);
      const items = sliced.map((n, idx) => {
        const key = String(n.key || `node_${idx}`).trim();
        const title = stripEmailsW69(n.title || key);
        const type = stripEmailsW69(n.type || '');
        const country = stripEmailsW69(n.country || '');
        const status = stripEmailsW69(n.participationStatus || '');
        const region = stripEmailsW69(n.gbifRegion || '');
        const homepage = Array.isArray(n.homepage) && typeof n.homepage[0] === 'string' && /^https?:\/\//i.test(n.homepage[0])
          ? n.homepage[0]
          : `https://www.gbif.org/node/${encodeURIComponent(key)}`;
        return {
          id: `gbif_node_${key}`,
          title: title || `Nó GBIF ${key}`,
          summary: [
            type ? `Tipo: ${type}.` : '',
            country ? `País: ${country}.` : '',
            region ? `Região GBIF: ${region}.` : '',
            status ? `Participação: ${status}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900) || `Nó nacional ou regional do GBIF (${key}).`,
          authors: ['GBIF'],
          published: '',
          landingUrl: homepage,
          keywords: ['Biodiversidade', 'Nós Nacionais', 'GBIF', country].filter(Boolean),
          journal: 'GBIF Country & Regional Nodes',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar GBIF Country & Regional Nodes.' });
    }
  });

  app.post('/api/repos/obis_institutes', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://api.obis.org/v3/institute?size=500', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `OBIS Institutes HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        total?: number;
        results?: Array<{
          id?: string | number | null;
          name?: string;
          country?: string | null;
          records?: number;
        }>;
      };
      const all = Array.isArray(payload?.results) ? payload.results : [];
      const filtered = rawQuery
        ? all.filter((inst) => `${inst.name || ''} ${inst.country || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((inst, idx) => {
        const name = stripEmailsW69(inst.name || `Instituto OBIS ${start + idx + 1}`);
        const country = stripEmailsW69(inst.country || '');
        const safeId = inst.id !== null && inst.id !== undefined && String(inst.id).trim()
          ? String(inst.id).replace(/[^a-zA-Z0-9_-]/g, '_')
          : `${start + idx}_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 32)}`;
        return {
          id: `obis_inst_${safeId}`,
          title: name,
          summary: [
            country ? `País: ${country}.` : '',
            typeof inst.records === 'number' ? `Registros de biodiversidade marinha: ${inst.records.toLocaleString('pt-BR')}.` : '',
            'Instituto contribuinte do Ocean Biodiversity Information System (UNESCO/IOC).',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['OBIS / UNESCO-IOC'],
          published: '',
          landingUrl: `https://obis.org/institutes`,
          keywords: ['Oceanografia', 'Biodiversidade Marinha', 'OBIS', country].filter(Boolean),
          journal: 'OBIS Marine Research Institutes',
        };
      });
      res.json({ totalCount: rawQuery ? filtered.length : Number(payload?.total ?? filtered.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar OBIS Marine Research Institutes.' });
    }
  });

  app.post('/api/repos/obis_nodes', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://api.obis.org/v3/node?size=100', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `OBIS Nodes HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        total?: number;
        results?: Array<{
          id?: string;
          name?: string;
          description?: string;
          theme?: string;
          url?: string[];
          type?: string;
          lat?: number;
          lon?: number;
        }>;
      };
      const all = Array.isArray(payload?.results) ? payload.results : [];
      const filtered = rawQuery
        ? all.filter((n) => `${n.name || ''} ${n.description || ''} ${n.theme || ''} ${n.type || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((n, idx) => {
        const nodeId = String(n.id || `node_${idx}`).trim();
        const name = stripEmailsW69(n.name || nodeId);
        const desc = stripEmailsW69(n.description || '');
        const theme = stripEmailsW69(n.theme || '');
        const type = stripEmailsW69(n.type || '');
        const landing = Array.isArray(n.url) && typeof n.url[0] === 'string' && /^https?:\/\//i.test(n.url[0])
          ? n.url[0]
          : `https://obis.org/node/${encodeURIComponent(nodeId)}`;
        return {
          id: `obis_node_${nodeId.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: name,
          summary: [
            desc,
            theme ? `Tema: ${theme}.` : '',
            type ? `Tipo: ${type}.` : '',
            typeof n.lat === 'number' && typeof n.lon === 'number'
              ? `Coordenadas: ${n.lat.toFixed(2)}, ${n.lon.toFixed(2)}.`
              : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900) || `Nó regional OBIS (UNESCO/IOC).`,
          authors: ['OBIS / UNESCO-IOC'],
          published: '',
          landingUrl: landing,
          keywords: ['Oceanografia', 'Nós Regionais', 'UNESCO/IOC', 'OBIS'],
          journal: 'OBIS Regional Nodes (UNESCO/IOC)',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar OBIS Regional Nodes.' });
    }
  });

  app.post('/api/repos/noaa_swpc_dst', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/products/kyoto-dst.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA SWPC Dst HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{ time_tag?: string; dst?: string | number }>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((d) => `${d.time_tag || ''} ${d.dst ?? ''} dst`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((d, idx) => {
        const ts = String(d.time_tag || '').trim();
        const dstVal = d.dst !== undefined && d.dst !== null ? String(d.dst) : 'N/A';
        return {
          id: `swpc_dst_${ts.replace(/[^0-9]/g, '') || idx}`,
          title: `Índice Kyoto Dst: ${dstVal} nT — ${ts.slice(0, 16).replace('T', ' ')}`,
          summary: [
            ts ? `Horário (UTC): ${ts}.` : '',
            `Perturbação geomagnética Dst: ${dstVal} nT.`,
            'Medição do índice Disturbance Storm Time (Kyoto / NOAA SWPC).',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['NOAA SWPC / WDC Kyoto'],
          published: ts ? ts.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/geospace-magnetosphere-movies',
          keywords: ['Índice Dst', 'Tempestade Geomagnética', 'NOAA SWPC'],
          journal: 'NOAA SWPC Kyoto Dst Index',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA SWPC Kyoto Dst Index.' });
    }
  });

  app.post('/api/repos/noaa_swpc_f107', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/json/f107_cm_flux.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA SWPC F10.7 HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        time_tag?: string;
        frequency?: number;
        flux?: number;
        reporting_schedule?: string;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((f) =>
            `${f.time_tag || ''} ${f.flux ?? ''} ${f.frequency ?? ''} ${f.reporting_schedule || ''} f10.7 solar`
              .toLowerCase()
              .includes(rawQuery),
          )
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((f, idx) => {
        const ts = String(f.time_tag || '').trim();
        return {
          id: `swpc_f107_${ts.replace(/[^0-9]/g, '') || idx}_${String(f.reporting_schedule || idx).replace(/[^a-zA-Z0-9]/g, '')}`,
          title: `Fluxo Solar F10.7 cm: ${typeof f.flux === 'number' ? f.flux : 'N/A'} sfu — ${ts.slice(0, 16).replace('T', ' ')}`,
          summary: [
            ts ? `Medição (UTC): ${ts}.` : '',
            typeof f.flux === 'number' ? `Fluxo observado: ${f.flux} sfu.` : '',
            typeof f.frequency === 'number' ? `Frequência: ${f.frequency} MHz.` : '',
            f.reporting_schedule ? `Janela de reporte: ${f.reporting_schedule}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['NOAA SWPC'],
          published: ts ? ts.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/phenomena/f107-cm-radio-emissions',
          keywords: ['F10.7', 'Fluxo Solar', 'Clima Espacial', 'NOAA SWPC'],
          journal: 'NOAA SWPC Solar F10.7 cm Flux',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA SWPC Solar F10.7 cm Flux.' });
    }
  });

  app.post('/api/repos/noaa_swpc_sunspots', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/json/solar-cycle/sunspots.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA SWPC Sunspots HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{ 'time-tag'?: string; ssn?: number }>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((s) => `${s['time-tag'] || ''} ${s.ssn ?? ''} sunspot manchas`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((s, idx) => {
        const tag = String(s['time-tag'] || '').trim();
        return {
          id: `swpc_ssn_${tag.replace(/[^0-9]/g, '') || idx}`,
          title: `Manchas Solares (SSN): ${typeof s.ssn === 'number' ? s.ssn : 'N/A'} — ${tag || 'Mês'}`,
          summary: [
            tag ? `Referência mensal: ${tag}.` : '',
            typeof s.ssn === 'number' ? `Número de manchas solares (SSN): ${s.ssn}.` : '',
            'Série histórica mensal do ciclo solar desde 1749 (NOAA SWPC / SILSO).',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['NOAA SWPC / SILSO'],
          published: tag ? `${tag}-01`.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/solar-cycle-progression',
          keywords: ['Manchas Solares', 'Ciclo Solar', 'NOAA SWPC', 'Astrofísica'],
          journal: 'NOAA SWPC Sunspot Cycle History',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA SWPC Sunspot Cycle History.' });
    }
  });

  app.post('/api/repos/spaceflight_news_articles', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const offset = (page - 1) * perPage;
      const qs = new URLSearchParams({ limit: String(perPage), offset: String(offset) });
      if (rawQuery) qs.set('search', rawQuery);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(`https://api.spaceflightnewsapi.net/v4/articles/?${qs.toString()}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Spaceflight News Articles HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          id?: number;
          title?: string;
          url?: string;
          news_site?: string;
          summary?: string;
          published_at?: string;
          authors?: Array<{ name?: string }>;
        }>;
      };
      const rows = Array.isArray(payload?.results) ? payload.results : [];
      const items = rows.map((a, idx) => ({
        id: `snapi_art_${a.id ?? idx}`,
        title: stripEmailsW69(a.title || `Artigo espacial #${a.id ?? idx}`),
        summary: stripEmailsW69(a.summary || '').slice(0, 900),
        authors: (Array.isArray(a.authors) && a.authors.length > 0
          ? a.authors.map((au) => stripEmailsW69(au.name || '')).filter(Boolean)
          : [stripEmailsW69(a.news_site || 'Spaceflight News')]),
        published: typeof a.published_at === 'string' ? a.published_at.slice(0, 10) : '',
        landingUrl: typeof a.url === 'string' && /^https?:\/\//i.test(a.url) ? a.url : 'https://spaceflightnewsapi.net/',
        keywords: ['Astronáutica', 'Ciência Espacial', stripEmailsW69(a.news_site || '')].filter(Boolean),
        journal: stripEmailsW69(a.news_site || 'Spaceflight News API'),
      }));
      res.json({ totalCount: Number(payload?.count ?? items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Spaceflight News Science Articles.' });
    }
  });

  app.post('/api/repos/spaceflight_news_reports', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const offset = (page - 1) * perPage;
      const qs = new URLSearchParams({ limit: String(perPage), offset: String(offset) });
      if (rawQuery) qs.set('search', rawQuery);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(`https://api.spaceflightnewsapi.net/v4/reports/?${qs.toString()}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Spaceflight News Reports HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          id?: number;
          title?: string;
          url?: string;
          news_site?: string;
          summary?: string;
          published_at?: string;
          authors?: Array<{ name?: string }>;
        }>;
      };
      const rows = Array.isArray(payload?.results) ? payload.results : [];
      const items = rows.map((r, idx) => ({
        id: `snapi_rep_${r.id ?? idx}`,
        title: stripEmailsW69(r.title || `Relatório espacial #${r.id ?? idx}`),
        summary: stripEmailsW69(r.summary || '').slice(0, 900),
        authors: (Array.isArray(r.authors) && r.authors.length > 0
          ? r.authors.map((au) => stripEmailsW69(au.name || '')).filter(Boolean)
          : [stripEmailsW69(r.news_site || 'Spaceflight Mission Reports')]),
        published: typeof r.published_at === 'string' ? r.published_at.slice(0, 10) : '',
        landingUrl: typeof r.url === 'string' && /^https?:\/\//i.test(r.url) ? r.url : 'https://spaceflightnewsapi.net/',
        keywords: ['Relatórios de Missão', 'Astronáutica', stripEmailsW69(r.news_site || '')].filter(Boolean),
        journal: stripEmailsW69(r.news_site || 'Spaceflight Mission Reports'),
      }));
      res.json({ totalCount: Number(payload?.count ?? items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Spaceflight News Mission Reports.' });
    }
  });

  app.post('/api/repos/spaceflight_news_blogs', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const offset = (page - 1) * perPage;
      const qs = new URLSearchParams({ limit: String(perPage), offset: String(offset) });
      if (rawQuery) qs.set('search', rawQuery);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(`https://api.spaceflightnewsapi.net/v4/blogs/?${qs.toString()}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Spaceflight News Blogs HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          id?: number;
          title?: string;
          url?: string;
          news_site?: string;
          summary?: string;
          published_at?: string;
          authors?: Array<{ name?: string }>;
        }>;
      };
      const rows = Array.isArray(payload?.results) ? payload.results : [];
      const items = rows.map((b, idx) => ({
        id: `snapi_blog_${b.id ?? idx}`,
        title: stripEmailsW69(b.title || `Nota científica #${b.id ?? idx}`),
        summary: stripEmailsW69(b.summary || '').slice(0, 900),
        authors: (Array.isArray(b.authors) && b.authors.length > 0
          ? b.authors.map((au) => stripEmailsW69(au.name || '')).filter(Boolean)
          : [stripEmailsW69(b.news_site || 'Spaceflight Research Blogs')]),
        published: typeof b.published_at === 'string' ? b.published_at.slice(0, 10) : '',
        landingUrl: typeof b.url === 'string' && /^https?:\/\//i.test(b.url) ? b.url : 'https://spaceflightnewsapi.net/',
        keywords: ['Blogs Científicos', 'Exploração Espacial', stripEmailsW69(b.news_site || '')].filter(Boolean),
        journal: stripEmailsW69(b.news_site || 'Spaceflight Research Blogs'),
      }));
      res.json({ totalCount: Number(payload?.count ?? items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Spaceflight News Research Blogs.' });
    }
  });

  app.post('/api/repos/reactome_top_pathways', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://reactome.org/ContentService/data/pathways/top/9606', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Reactome Top Pathways HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        dbId?: number;
        displayName?: string;
        stId?: string;
        releaseDate?: string;
        speciesName?: string;
        isInDisease?: boolean;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((p) => `${p.displayName || ''} ${p.stId || ''} ${p.speciesName || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((p, idx) => {
        const stId = String(p.stId || p.dbId || idx).trim();
        const name = String(p.displayName || stId).trim();
        return {
          id: `reactome_top_${stId.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: `${name} (${stId})`,
          summary: [
            `Via biológica principal de ${p.speciesName || 'Homo sapiens'} curada no Reactome.`,
            typeof p.isInDisease === 'boolean' ? (p.isInDisease ? 'Associada a processos patológicos.' : 'Via fisiológica de referência.') : '',
            p.releaseDate ? `Data de publicação: ${p.releaseDate}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['Reactome Consortium'],
          published: typeof p.releaseDate === 'string' ? p.releaseDate.slice(0, 10) : '',
          landingUrl: `https://reactome.org/PathwayBrowser/#/${encodeURIComponent(stId)}`,
          keywords: ['Biologia Molecular', 'Vias Metabólicas', 'Homo sapiens', 'Reactome'],
          journal: 'Reactome Human Top Pathways',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Reactome Human Top Pathways.' });
    }
  });

  app.post('/api/repos/reactome_species', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://reactome.org/ContentService/data/species/all', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Reactome Species HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        dbId?: number;
        displayName?: string;
        taxId?: string;
        abbreviation?: string;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((s) => `${s.displayName || ''} ${s.taxId || ''} ${s.abbreviation || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((s, idx) => {
        const name = String(s.displayName || `Espécie ${idx}`).trim();
        const taxId = String(s.taxId || '').trim();
        return {
          id: `reactome_sp_${s.dbId ?? idx}`,
          title: `${name}${s.abbreviation ? ` (${s.abbreviation})` : ''}`,
          summary: [
            `Organismo catalogado no banco de vias biológicas Reactome.`,
            taxId ? `NCBI Taxonomy ID: ${taxId}.` : '',
            s.abbreviation ? `Sigla: ${s.abbreviation}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['Reactome Consortium'],
          published: '',
          landingUrl: taxId
            ? `https://www.ncbi.nlm.nih.gov/Taxonomy/Browser/wwwtax.cgi?id=${encodeURIComponent(taxId)}`
            : 'https://reactome.org/',
          keywords: ['Taxonomia', 'Espécies Modelo', 'Reactome'],
          journal: 'Reactome Model Species',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Reactome Model Species.' });
    }
  });

  app.post('/api/repos/ensembl_species', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://rest.ensembl.org/info/species?content-type=application/json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Ensembl Species HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        species?: Array<{
          name?: string;
          display_name?: string;
          common_name?: string;
          taxon_id?: string | number;
          assembly?: string;
          accession?: string;
          division?: string;
          release?: number;
        }>;
      };
      const all = Array.isArray(payload?.species) ? payload.species : [];
      const filtered = rawQuery
        ? all.filter((s) =>
            `${s.name || ''} ${s.display_name || ''} ${s.common_name || ''} ${s.taxon_id || ''} ${s.assembly || ''} ${s.division || ''}`
              .toLowerCase()
              .includes(rawQuery),
          )
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((s, idx) => {
        const spName = String(s.name || `species_${idx}`).trim();
        const display = String(s.display_name || s.common_name || spName).trim();
        return {
          id: `ensembl_sp_${spName.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: `${display} (${spName})`,
          summary: [
            s.assembly ? `Montagem genômica: ${s.assembly}.` : '',
            s.accession ? `Acesso: ${s.accession}.` : '',
            s.taxon_id ? `Taxon ID: ${s.taxon_id}.` : '',
            s.division ? `Divisão: ${s.division}.` : '',
            typeof s.release === 'number' ? `Release Ensembl: ${s.release}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['EMBL-EBI Ensembl'],
          published: '',
          landingUrl: `https://www.ensembl.org/${encodeURIComponent(spName)}/Info/Index`,
          keywords: ['Genômica', 'Montagem', 'Ensembl', 'EMBL-EBI'],
          journal: 'Ensembl Genome Species',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Ensembl Genome Species.' });
    }
  });

  app.post('/api/repos/gdc_annotations', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const size = rawQuery ? 200 : perPage;
      const from = rawQuery ? 0 : (page - 1) * perPage;
      const url = `https://api.gdc.cancer.gov/annotations?size=${size}&from=${from}&format=json`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NCI GDC Annotations HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        data?: {
          hits?: Array<{
            id?: string;
            annotation_id?: string;
            entity_submitter_id?: string;
            classification?: string;
            category?: string;
            notes?: string;
            created_datetime?: string;
          }>;
          pagination?: { total?: number };
        };
      };
      const hits = Array.isArray(payload?.data?.hits) ? payload.data.hits : [];
      const filtered = rawQuery
        ? hits.filter((h) =>
            `${h.annotation_id || ''} ${h.entity_submitter_id || ''} ${h.classification || ''} ${h.category || ''} ${h.notes || ''}`
              .toLowerCase()
              .includes(rawQuery),
          )
        : hits;
      const sliced = rawQuery ? filtered.slice((page - 1) * perPage, page * perPage) : filtered;
      const totalCount = rawQuery ? filtered.length : Number(payload?.data?.pagination?.total ?? filtered.length);
      const items = sliced.map((h, idx) => {
        const annId = String(h.annotation_id || h.id || `ann_${idx}`);
        const submitter = String(h.entity_submitter_id || annId);
        const created = String(h.created_datetime || '').trim();
        return {
          id: `gdc_ann_${annId}`,
          title: `${h.classification ? `[${h.classification}] ` : ''}${submitter}`,
          summary: [
            stripEmailsW69(h.notes || ''),
            h.category ? `Categoria: ${h.category}.` : '',
            created ? `Criado em: ${created.slice(0, 10)}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900) || `Anotação técnica NCI GDC ${annId}.`,
          authors: ['NCI GDC'],
          published: created ? created.slice(0, 10) : '',
          landingUrl: `https://portal.gdc.cancer.gov/annotations/${encodeURIComponent(annId)}`,
          keywords: ['Oncologia', 'Anotações Clínicas', 'NCI GDC', h.classification || ''].filter(Boolean),
          journal: 'NCI GDC Genomic Annotations',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NCI GDC Genomic Annotations.' });
    }
  });

  app.post('/api/repos/cbioportal_genes', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const pageSize = rawQuery ? 500 : perPage;
      const pageNumber = rawQuery ? 0 : page - 1;
      const url = `https://www.cbioportal.org/api/genes?pageSize=${pageSize}&pageNumber=${pageNumber}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `cBioPortal Genes HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        entrezGeneId?: number;
        hugoGeneSymbol?: string;
        type?: string;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((g) => `${g.hugoGeneSymbol || ''} ${g.type || ''} ${g.entrezGeneId ?? ''}`.toLowerCase().includes(rawQuery))
        : all;
      const sliced = rawQuery ? filtered.slice((page - 1) * perPage, page * perPage) : filtered;
      const items = sliced.map((g, idx) => {
        const symbol = String(g.hugoGeneSymbol || `gene_${idx}`).trim();
        const type = String(g.type || '').trim();
        return {
          id: `cbio_gene_${g.entrezGeneId ?? idx}_${symbol.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: `Gene ${symbol}${type ? ` (${type})` : ''}`,
          summary: [
            `Símbolo HUGO: ${symbol}.`,
            typeof g.entrezGeneId === 'number' ? `Entrez Gene ID: ${g.entrezGeneId}.` : '',
            type ? `Classificação: ${type}.` : '',
            'Registro genômico catalogado no cBioPortal (MSKCC).',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['cBioPortal / MSKCC'],
          published: '',
          landingUrl: typeof g.entrezGeneId === 'number' && g.entrezGeneId > 0
            ? `https://www.ncbi.nlm.nih.gov/gene/${g.entrezGeneId}`
            : 'https://www.cbioportal.org/',
          keywords: ['Genes', 'Oncologia', 'cBioPortal', type].filter(Boolean),
          journal: 'cBioPortal Oncology Genes',
        };
      });
      res.json({ totalCount: rawQuery ? filtered.length : Math.max(filtered.length, 20000), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar cBioPortal Oncology Genes.' });
    }
  });

  app.post('/api/repos/obis_countries', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://api.obis.org/v3/country?size=500', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `OBIS Countries HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        total?: number;
        results?: Array<{ id?: number | string; country?: string; code?: string }>;
      };
      const all = Array.isArray(payload?.results) ? payload.results : [];
      const filtered = rawQuery
        ? all.filter((c) => `${c.country || ''} ${c.code || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((c, idx) => {
        const name = String(c.country || `País ${idx}`).trim();
        const code = String(c.code || '').trim();
        return {
          id: `obis_country_${c.id ?? code ?? idx}`,
          title: `${name}${code ? ` (${code})` : ''}`,
          summary: `Jurisdição costeira/país catalogado no Ocean Biodiversity Information System (OBIS / UNESCO-IOC). Código ISO: ${code || 'N/D'}.`,
          authors: ['OBIS / UNESCO-IOC'],
          published: '',
          landingUrl: c.id ? `https://obis.org/country/${encodeURIComponent(String(c.id))}` : 'https://obis.org/countries',
          keywords: ['Biodiversidade Marinha', 'Oceanografia', 'OBIS', code].filter(Boolean),
          journal: 'OBIS Marine Biodiversity Countries',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar OBIS Marine Biodiversity Countries.' });
    }
  });

  app.post('/api/repos/obis_areas', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://api.obis.org/v3/area?size=500', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `OBIS Areas HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        total?: number;
        results?: Array<{ id?: string | number; name?: string; type?: string }>;
      };
      const all = Array.isArray(payload?.results) ? payload.results : [];
      const filtered = rawQuery
        ? all.filter((a) => `${a.name || ''} ${a.type || ''} ${a.id || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((a, idx) => {
        const areaId = String(a.id ?? idx).trim();
        const name = stripEmailsW69(a.name || `Área marinha ${areaId}`);
        const type = String(a.type || '').trim();
        return {
          id: `obis_area_${areaId.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: name,
          summary: [
            `Área marinha catalogada no OBIS (UNESCO/IOC).`,
            type ? `Categoria: ${type}.` : '',
            `ID da área: ${areaId}.`,
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['OBIS / UNESCO-IOC'],
          published: '',
          landingUrl: `https://obis.org/area/${encodeURIComponent(areaId)}`,
          keywords: ['Áreas Marinhas', 'Oceanografia', 'OBIS', type].filter(Boolean),
          journal: 'OBIS Marine Biodiversity Areas',
        };
      });
      res.json({ totalCount: rawQuery ? filtered.length : Number(payload?.total ?? filtered.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar OBIS Marine Biodiversity Areas.' });
    }
  });

  app.post('/api/repos/noaa_swpc_regions', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/json/solar_regions.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA SWPC Regions HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        observed_date?: string;
        region?: number;
        location?: string;
        area?: number;
        spot_class?: string;
        number_spots?: number;
        mag_class?: string;
        c_xray_events?: number;
        m_xray_events?: number;
        x_xray_events?: number;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((r) =>
            `${r.observed_date || ''} ${r.region ?? ''} ${r.location || ''} ${r.spot_class || ''} ${r.mag_class || ''}`
              .toLowerCase()
              .includes(rawQuery),
          )
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((r, idx) => {
        const reg = r.region !== undefined ? String(r.region) : String(idx);
        const dt = String(r.observed_date || '').trim();
        return {
          id: `swpc_reg_${reg}_${dt.replace(/[^0-9]/g, '')}`,
          title: `Região Solar Ativa AR ${reg}${r.location ? ` (${r.location})` : ''} — ${dt}`,
          summary: [
            dt ? `Data observada: ${dt}.` : '',
            typeof r.area === 'number' ? `Área: ${r.area} MH.` : '',
            typeof r.number_spots === 'number' ? `Manchas: ${r.number_spots}.` : '',
            r.spot_class ? `Classe McIntosh: ${r.spot_class}.` : '',
            r.mag_class ? `Classe magnética: ${r.mag_class}.` : '',
            `Explosões (C/M/X): ${r.c_xray_events ?? 0}/${r.m_xray_events ?? 0}/${r.x_xray_events ?? 0}.`,
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['NOAA SWPC'],
          published: dt ? dt.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/solar-region-summary',
          keywords: ['Regiões Solares', 'Clima Espacial', 'Astrofísica', 'NOAA SWPC'],
          journal: 'NOAA SWPC Active Solar Regions',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA SWPC Active Solar Regions.' });
    }
  });

  app.post('/api/repos/noaa_swpc_kp_forecast', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA SWPC Kp Forecast HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        time_tag?: string;
        kp?: number | string;
        observed?: string;
        noaa_scale?: string | null;
      }>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((k) => `${k.time_tag || ''} ${k.kp ?? ''} ${k.observed || ''} ${k.noaa_scale || ''} kp`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((k, idx) => {
        const ts = String(k.time_tag || '').trim();
        return {
          id: `swpc_kpfc_${ts.replace(/[^0-9]/g, '') || idx}`,
          title: `Previsão Kp: ${k.kp ?? 'N/A'} (${k.observed || 'N/A'}) — ${ts.slice(0, 16).replace('T', ' ')}`,
          summary: [
            ts ? `Janela (UTC): ${ts}.` : '',
            `Índice Kp: ${k.kp ?? 'N/A'}.`,
            k.observed ? `Status: ${k.observed}.` : '',
            k.noaa_scale ? `Escala NOAA G: ${k.noaa_scale}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['NOAA SWPC'],
          published: ts ? ts.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/3-day-forecast',
          keywords: ['Previsão Kp', 'Geomagnetismo', 'NOAA SWPC'],
          journal: 'NOAA SWPC Planetary K-index Forecast',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA SWPC Planetary K-index Forecast.' });
    }
  });

  app.post('/api/repos/nasa_osd', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const from = (page - 1) * perPage;
      const qs = new URLSearchParams({
        term: rawQuery || 'space',
        from: String(from),
        size: String(perPage),
      });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(`https://osdr.nasa.gov/osdr/data/search?${qs.toString()}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA OSDR HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        hits?: {
          total?: number | { value?: number };
          hits?: Array<{ _id?: string; _source?: Record<string, unknown> }>;
        };
      };
      const hits = Array.isArray(payload?.hits?.hits) ? payload.hits.hits : [];
      const totalRaw = payload?.hits?.total;
      const totalCount = typeof totalRaw === 'number' ? totalRaw : Number(totalRaw?.value ?? hits.length);
      const items = hits.map((h, idx) => {
        const s = (h._source || {}) as Record<string, unknown>;
        const acc = stripEmailsW69(s['Accession'] || s['Study Identifier'] || h._id || `osd_${idx}`);
        const title = stripEmailsW69(s['Study Title'] || s['Project Title'] || acc);
        const desc = stripEmailsW69(s['Study Description'] || s['Study Protocol Description'] || '');
        const org = stripEmailsW69(s['organism'] || '');
        const prog = stripEmailsW69(s['Flight Program'] || s['Space Program'] || '');
        const rel = s['Study Public Release Date'];
        const pub = typeof rel === 'string'
          ? rel.slice(0, 10)
          : typeof rel === 'number'
            ? new Date(rel * 1000).toISOString().slice(0, 10)
            : '';
        const rawUrl = String(s['Project Link'] || s['Authoritative Source URL'] || '').trim();
        const landingUrl = /^https?:\/\//i.test(rawUrl)
          ? rawUrl
          : `https://osdr.nasa.gov/bio/repo/data/studies/${encodeURIComponent(acc)}`;
        const authorList = typeof s['Study Publication Author List'] === 'string'
          ? s['Study Publication Author List'].split(/[,;]/).map((a) => stripEmailsW69(a)).filter(Boolean).slice(0, 5)
          : [];
        return {
          id: `nasa_osd_${acc.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: `${acc}: ${title}`.slice(0, 240),
          summary: [desc, org ? `Organismo: ${org}.` : '', prog ? `Programa: ${prog}.` : '']
            .filter(Boolean)
            .join(' ')
            .slice(0, 900) || `Estudo científico ${acc} no NASA Open Science Data Repository (OSDR).`,
          authors: authorList.length ? authorList : ['NASA OSDR'],
          published: /^\d{4}-\d{2}-\d{2}$/.test(pub) ? pub : '',
          landingUrl,
          keywords: ['Biologia Espacial', 'NASA OSDR', 'Microgravidade', org].filter(Boolean).slice(0, 5),
          journal: 'NASA Open Science Data Repository',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA Open Science Data Repository.' });
    }
  });

  app.post('/api/repos/ibge_pesquisas', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://servicodados.ibge.gov.br/api/v1/pesquisas', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `IBGE Pesquisas HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        id?: number;
        nome?: string;
        descricao?: string;
        observacao?: string;
        periodos?: Array<{ periodo?: string }>;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((p) => `${p.nome || ''} ${p.descricao || ''} ${p.observacao || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((p, idx) => {
        const id = p.id ?? idx;
        const nome = stripEmailsW69(p.nome || `Pesquisa IBGE ${id}`);
        const desc = stripEmailsW69(p.descricao || p.observacao || '');
        const periodos = Array.isArray(p.periodos) ? p.periodos.map((pe) => pe.periodo).filter(Boolean) : [];
        return {
          id: `ibge_pesq_${id}`,
          title: nome,
          summary: [
            desc,
            periodos.length ? `Períodos disponíveis (${periodos.length}): ${periodos.slice(-5).join(', ')}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900) || 'Pesquisa estatística oficial do IBGE.',
          authors: ['IBGE'],
          published: '',
          landingUrl: `https://cidades.ibge.gov.br/brasil/pesquisa/${encodeURIComponent(String(id))}`,
          keywords: ['Brasil', 'Estatística Oficial', 'IBGE', 'Pesquisas'],
          journal: 'IBGE Pesquisas Oficiais',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar IBGE Pesquisas Oficiais.' });
    }
  });

  app.post('/api/repos/ibge_noticias', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const qs = new URLSearchParams({ qtd: String(perPage), page: String(page) });
      if (rawQuery) qs.set('busca', rawQuery);
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(`https://servicodados.ibge.gov.br/api/v3/noticias/?${qs.toString()}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `IBGE Notícias HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        count?: number;
        items?: Array<{
          id?: number;
          tipo?: string;
          titulo?: string;
          introducao?: string;
          data_publicacao?: string;
          link?: string;
        }>;
      };
      const rows = Array.isArray(payload?.items) ? payload.items : [];
      const items = rows.map((n, idx) => {
        const dp = String(n.data_publicacao || '').trim();
        const m = dp.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
        const isoDate = m ? `${m[3]}-${m[2]}-${m[1]}` : '';
        return {
          id: `ibge_not_${n.id ?? idx}`,
          title: stripEmailsW69(n.titulo || `Publicação IBGE #${n.id ?? idx}`),
          summary: stripEmailsW69(n.introducao || '').slice(0, 900),
          authors: ['Agência IBGE Notícias'],
          published: isoDate,
          landingUrl: typeof n.link === 'string' && /^https?:\/\//i.test(n.link) ? n.link : 'https://agenciadenoticias.ibge.gov.br/',
          keywords: ['Brasil', 'IBGE', stripEmailsW69(n.tipo || 'Estudo')].filter(Boolean),
          journal: 'Agência IBGE de Notícias & Estudos',
        };
      });
      res.json({ totalCount: Number(payload?.count ?? items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Agência IBGE de Notícias.' });
    }
  });

  app.post('/api/repos/bdmep_stations', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://apitempo.inmet.gov.br/estacoes/T', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `INMET Estações HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        CD_ESTACAO?: string;
        DC_NOME?: string;
        SG_ESTADO?: string;
        TP_ESTACAO?: string;
        CD_SITUACAO?: string;
        VL_LATITUDE?: string;
        VL_LONGITUDE?: string;
        VL_ALTITUDE?: string;
        DT_INICIO_OPERACAO?: string;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((s) => `${s.CD_ESTACAO || ''} ${s.DC_NOME || ''} ${s.SG_ESTADO || ''} ${s.TP_ESTACAO || ''}`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((s, idx) => {
        const code = String(s.CD_ESTACAO || `est_${idx}`).trim();
        const name = String(s.DC_NOME || code).trim();
        const uf = String(s.SG_ESTADO || '').trim();
        return {
          id: `inmet_est_${code.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: `Estação INMET ${code}: ${name}${uf ? ` (${uf})` : ''}`,
          summary: [
            s.TP_ESTACAO ? `Tipo: ${s.TP_ESTACAO}.` : '',
            s.CD_SITUACAO ? `Situação: ${s.CD_SITUACAO}.` : '',
            s.VL_LATITUDE && s.VL_LONGITUDE ? `Coordenadas: ${s.VL_LATITUDE}, ${s.VL_LONGITUDE}.` : '',
            s.VL_ALTITUDE ? `Altitude: ${s.VL_ALTITUDE} m.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['INMET / MAPA'],
          published: typeof s.DT_INICIO_OPERACAO === 'string' ? s.DT_INICIO_OPERACAO.slice(0, 10) : '',
          landingUrl: 'https://mapas.inmet.gov.br/',
          keywords: ['Meteorologia', 'Climatologia', 'Brasil', 'INMET', uf].filter(Boolean),
          journal: 'INMET Estações Meteorológicas (Brasil)',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar INMET Estações Meteorológicas.' });
    }
  });

  app.post('/api/repos/noaa_swpc_scales', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/products/noaa-scales.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA SWPC Scales HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as Record<string, {
        DateStamp?: string;
        TimeStamp?: string;
        R?: { Scale?: string | null; Text?: string | null; MinorProb?: string | null; MajorProb?: string | null };
        S?: { Scale?: string | null; Text?: string | null; Prob?: string | null };
        G?: { Scale?: string | null; Text?: string | null };
      }>;
      const labels: Record<string, string> = {
        '-1': 'Últimas 24h (Observado)',
        '0': 'Atual (Observado)',
        '1': 'Previsão Dia 1',
        '2': 'Previsão Dia 2',
        '3': 'Previsão Dia 3',
      };
      const entries = Object.entries(payload || {}).map(([key, val]) => {
        const dt = String(val?.DateStamp || '').trim();
        const tm = String(val?.TimeStamp || '').trim();
        const summary = [
          dt ? `Data: ${dt} ${tm} UTC.` : '',
          `R (Radio Blackout): escala ${val?.R?.Scale ?? 'N/A'} (${val?.R?.Text ?? `prob. menor ${val?.R?.MinorProb ?? '0'}%, maior ${val?.R?.MajorProb ?? '0'}%`}).`,
          `S (Radiação Solar): escala ${val?.S?.Scale ?? 'N/A'} (${val?.S?.Text ?? `prob. ${val?.S?.Prob ?? '0'}%`}).`,
          `G (Tempestade Geomagnética): escala ${val?.G?.Scale ?? 'N/A'} (${val?.G?.Text ?? 'none'}).`,
        ]
          .filter(Boolean)
          .join(' ')
          .slice(0, 900);
        return {
          id: `swpc_scale_${key}_${dt.replace(/[^0-9]/g, '')}`,
          title: `Escalas NOAA SWPC — ${labels[key] || `Janela ${key}`} (${dt})`,
          summary,
          authors: ['NOAA SWPC'],
          published: dt,
          landingUrl: 'https://www.swpc.noaa.gov/noaa-scales-explanation',
          keywords: ['Escalas NOAA', 'Clima Espacial', 'R/S/G', 'NOAA SWPC'],
          journal: 'NOAA SWPC Space Weather Scales',
        };
      });
      const filtered = rawQuery
        ? entries.filter((e) => `${e.title} ${e.summary}`.toLowerCase().includes(rawQuery))
        : entries;
      res.json({ totalCount: filtered.length, items: filtered });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA SWPC Space Weather Scales.' });
    }
  });

  app.post('/api/repos/nasa_donki_rbe', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const end = new Date();
      const start = new Date(end.getTime() - 55 * 24 * 60 * 60 * 1000);
      const url = `https://ccmc.gsfc.nasa.gov/DONKI/WS/get/RBE?startDate=${start.toISOString().slice(0, 10)}&endDate=${end.toISOString().slice(0, 10)}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA DONKI RBE HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        rbeID?: string;
        eventTime?: string;
        instruments?: Array<{ displayName?: string }>;
        link?: string;
        linkedEvents?: Array<{ activityID?: string }>;
      }>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((e) => {
            const inst = (e.instruments || []).map((i) => i.displayName || '').join(' ');
            return `${e.rbeID || ''} ${e.eventTime || ''} ${inst} radiation belt rbe`.toLowerCase().includes(rawQuery);
          })
        : all;
      const idxStart = (page - 1) * perPage;
      const items = filtered.slice(idxStart, idxStart + perPage).map((e, idx) => {
        const id = String(e.rbeID || `rbe_${idx}`).trim();
        const ts = String(e.eventTime || '').trim();
        const inst = (e.instruments || []).map((i) => i.displayName).filter(Boolean);
        const linked = (e.linkedEvents || []).map((l) => l.activityID).filter(Boolean);
        return {
          id: `donki_rbe_${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: `Ampliação do Cinturão de Radiação (RBE): ${id}`,
          summary: [
            ts ? `Horário do evento (UTC): ${ts}.` : '',
            inst.length ? `Instrumentos: ${inst.join(', ')}.` : '',
            linked.length ? `Eventos relacionados: ${linked.join(', ')}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['NASA CCMC / DONKI'],
          published: ts ? ts.slice(0, 10) : '',
          landingUrl: typeof e.link === 'string' && /^https?:\/\//i.test(e.link) ? e.link : 'https://ccmc.gsfc.nasa.gov/DONKI/',
          keywords: ['Cinturão de Radiação', 'Clima Espacial', 'NASA DONKI'],
          journal: 'NASA DONKI Radiation Belt Enhancements',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA DONKI RBE.' });
    }
  });

  app.post('/api/repos/nasa_donki_mpc', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const end = new Date();
      const start = new Date(end.getTime() - 55 * 24 * 60 * 60 * 1000);
      const url = `https://ccmc.gsfc.nasa.gov/DONKI/WS/get/MPC?startDate=${start.toISOString().slice(0, 10)}&endDate=${end.toISOString().slice(0, 10)}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NASA DONKI MPC HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        mpcID?: string;
        eventTime?: string;
        instruments?: Array<{ displayName?: string }>;
        link?: string;
        linkedEvents?: Array<{ activityID?: string }>;
      }>;
      const all = Array.isArray(list) ? [...list].reverse() : [];
      const filtered = rawQuery
        ? all.filter((e) => {
            const inst = (e.instruments || []).map((i) => i.displayName || '').join(' ');
            return `${e.mpcID || ''} ${e.eventTime || ''} ${inst} magnetopause mpc`.toLowerCase().includes(rawQuery);
          })
        : all;
      const idxStart = (page - 1) * perPage;
      const items = filtered.slice(idxStart, idxStart + perPage).map((e, idx) => {
        const id = String(e.mpcID || `mpc_${idx}`).trim();
        const ts = String(e.eventTime || '').trim();
        const inst = (e.instruments || []).map((i) => i.displayName).filter(Boolean);
        const linked = (e.linkedEvents || []).map((l) => l.activityID).filter(Boolean);
        return {
          id: `donki_mpc_${id.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          title: `Cruzamento da Magnetopausa (MPC): ${id}`,
          summary: [
            ts ? `Horário do evento (UTC): ${ts}.` : '',
            inst.length ? `Instrumentos: ${inst.join(', ')}.` : '',
            linked.length ? `Eventos relacionados: ${linked.join(', ')}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['NASA CCMC / DONKI'],
          published: ts ? ts.slice(0, 10) : '',
          landingUrl: typeof e.link === 'string' && /^https?:\/\//i.test(e.link) ? e.link : 'https://ccmc.gsfc.nasa.gov/DONKI/',
          keywords: ['Magnetopausa', 'Clima Espacial', 'NASA DONKI'],
          journal: 'NASA DONKI Magnetopause Crossings',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NASA DONKI MPC.' });
    }
  });

  app.post('/api/repos/noaa_swpc_predicted_sc', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/json/solar-cycle/predicted-solar-cycle.json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `NOAA SWPC Predicted SC HTTP ${upstream.status}` });
        return;
      }
      const list = (await upstream.json()) as Array<{
        'time-tag'?: string;
        predicted_ssn?: number;
        'predicted_f10.7'?: number;
        high_ssn?: number;
        low_ssn?: number;
      }>;
      const all = Array.isArray(list) ? list : [];
      const filtered = rawQuery
        ? all.filter((s) => `${s['time-tag'] || ''} ${s.predicted_ssn ?? ''} ${s['predicted_f10.7'] ?? ''} solar`.toLowerCase().includes(rawQuery))
        : all;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((s, idx) => {
        const tag = String(s['time-tag'] || '').trim();
        return {
          id: `swpc_psc_${tag.replace(/[^0-9]/g, '') || idx}`,
          title: `Projeção do Ciclo Solar: ${tag || 'Mês'} — SSN ${s.predicted_ssn ?? 'N/A'}`,
          summary: [
            tag ? `Mês previsto: ${tag}.` : '',
            typeof s.predicted_ssn === 'number' ? `Manchas solares previstas (SSN): ${s.predicted_ssn} (faixa ${s.low_ssn ?? '?'}–${s.high_ssn ?? '?'}).` : '',
            typeof s['predicted_f10.7'] === 'number' ? `Fluxo F10.7 previsto: ${s['predicted_f10.7']} sfu.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['NOAA SWPC'],
          published: tag ? `${tag}-01`.slice(0, 10) : '',
          landingUrl: 'https://www.swpc.noaa.gov/products/solar-cycle-progression',
          keywords: ['Ciclo Solar', 'Projeção', 'NOAA SWPC', 'Astrofísica'],
          journal: 'NOAA SWPC Predicted Solar Cycle',
        };
      });
      res.json({ totalCount: filtered.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA SWPC Predicted Solar Cycle.' });
    }
  });

  app.post('/api/repos/ensembl_compara', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://rest.ensembl.org/info/comparas?content-type=application/json', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Ensembl Compara HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as { comparas?: Array<{ name?: string; release?: number }> };
      const all = Array.isArray(payload?.comparas) ? payload.comparas : [];
      const filtered = rawQuery
        ? all.filter((c) => `${c.name || ''} ${c.release ?? ''} ensembl compara`.toLowerCase().includes(rawQuery))
        : all;
      const items = filtered.map((c, idx) => {
        const name = String(c.name || `compara_${idx}`).trim();
        return {
          id: `ensembl_compara_${name.replace(/[^a-zA-Z0-9_-]/g, '_')}_${c.release ?? idx}`,
          title: `Ensembl Compara: ${name} (Release ${c.release ?? 'N/A'})`,
          summary: `Banco comparativo de árvores filogenéticas e alinhamentos de genomas (${name}), release ${c.release ?? 'atual'} do Ensembl (EMBL-EBI).`,
          authors: ['EMBL-EBI Ensembl'],
          published: '',
          landingUrl: 'https://www.ensembl.org/info/genome/compara/index.html',
          keywords: ['Genômica Comparativa', 'Filogenia', 'Ensembl', 'EMBL-EBI'],
          journal: 'Ensembl Compara Species Trees',
        };
      });
      res.json({ totalCount: items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Ensembl Compara.' });
    }
  });

  app.post('/api/repos/wb_lending', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://api.worldbank.org/v2/lendingtype?format=json&per_page=10', {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `World Bank Lending HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as unknown[];
      const rows = (Array.isArray(payload) && Array.isArray(payload[1]) ? payload[1] : []) as Array<{
        id?: string;
        iso2code?: string;
        value?: string;
      }>;
      const filtered = rawQuery
        ? rows.filter((r) => `${r.id || ''} ${r.iso2code || ''} ${r.value || ''}`.toLowerCase().includes(rawQuery))
        : rows;
      const items = filtered.map((r, idx) => {
        const id = String(r.id || `lend_${idx}`).trim();
        const val = String(r.value || id).trim();
        return {
          id: `wb_lending_${id}`,
          title: `Classificação de Financiamento Banco Mundial: ${val} (${id})`,
          summary: `Categoria oficial de elegibilidade de crédito do Banco Mundial: ${val} (código: ${id}, ISO2: ${r.iso2code || 'N/D'}).`,
          authors: ['World Bank'],
          published: '',
          landingUrl: 'https://datahelpdesk.worldbank.org/knowledgebase/articles/906519',
          keywords: ['Economia', 'Desenvolvimento', 'Banco Mundial'],
          journal: 'World Bank Lending Types',
        };
      });
      res.json({ totalCount: items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar World Bank Lending Types.' });
    }
  });

  app.post('/api/repos/open_meteo_geo', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120) : '';
    const rawPerPage = Number(req.body?.perPage);
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const term = rawQuery || 'São Paulo';
      const qs = new URLSearchParams({ name: term, count: String(perPage), language: 'pt', format: 'json' });
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(`https://geocoding-api.open-meteo.com/v1/search?${qs.toString()}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `Open-Meteo Geocoding HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        results?: Array<{
          id?: number;
          name?: string;
          country?: string;
          country_code?: string;
          admin1?: string;
          latitude?: number;
          longitude?: number;
          elevation?: number;
          population?: number;
          timezone?: string;
        }>;
      };
      const rows = Array.isArray(payload?.results) ? payload.results : [];
      const items = rows.map((r, idx) => {
        const name = String(r.name || `Local ${idx}`).trim();
        const region = [r.admin1, r.country].filter(Boolean).join(', ');
        return {
          id: `openmeteo_geo_${r.id ?? idx}`,
          title: `${name}${region ? ` — ${region}` : ''}`,
          summary: [
            typeof r.latitude === 'number' && typeof r.longitude === 'number'
              ? `Coordenadas: ${r.latitude.toFixed(4)}, ${r.longitude.toFixed(4)}.`
              : '',
            typeof r.elevation === 'number' ? `Altitude: ${r.elevation} m.` : '',
            typeof r.population === 'number' ? `População estimada: ${r.population.toLocaleString('pt-BR')}.` : '',
            r.timezone ? `Fuso horário: ${r.timezone}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
            .slice(0, 900),
          authors: ['Open-Meteo'],
          published: '',
          landingUrl: 'https://open-meteo.com/en/docs/geocoding-api',
          keywords: ['Geociências', 'Geocodificação', 'Open-Meteo', r.country_code || ''].filter(Boolean),
          journal: 'Open-Meteo Scientific Geocoding',
        };
      });
      res.json({ totalCount: items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Open-Meteo Geocoding.' });
    }
  });

  app.post('/api/repos/gbif_installations', async (req: Request, res: Response) => {
    const rawQuery = typeof req.body?.queryText === 'string' ? req.body.queryText.trim().slice(0, 120).toLowerCase() : '';
    const rawPage = Number(req.body?.page);
    const rawPerPage = Number(req.body?.perPage);
    const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 50 ? rawPage : 1;
    const perPage = Number.isInteger(rawPerPage) && rawPerPage >= 1 && rawPerPage <= 25 ? rawPerPage : 10;
    try {
      const limit = rawQuery ? 100 : perPage;
      const offset = rawQuery ? 0 : (page - 1) * perPage;
      const url = `https://api.gbif.org/v1/installation?limit=${limit}&offset=${offset}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'WazzimaGiyggAcademico/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        res.status(502).json({ totalCount: 0, items: [], error: `GBIF Installations HTTP ${upstream.status}` });
        return;
      }
      const payload = (await upstream.json()) as {
        count?: number;
        results?: Array<{
          key?: string;
          title?: string;
          type?: string;
          description?: string;
          homepage?: string[];
        }>;
      };
      const rows = Array.isArray(payload?.results) ? payload.results : [];
      const filtered = rawQuery
        ? rows.filter((r) => `${r.title || ''} ${r.description || ''} ${r.type || ''}`.toLowerCase().includes(rawQuery))
        : rows;
      const sliced = rawQuery ? filtered.slice((page - 1) * perPage, page * perPage) : filtered;
      const totalCount = rawQuery ? filtered.length : Number(payload?.count ?? filtered.length);
      const items = sliced.map((r, idx) => {
        const key = String(r.key || `inst_${idx}`).trim();
        const title = stripEmailsW69(r.title || key);
        const desc = stripEmailsW69(r.description || '');
        const type = stripEmailsW69(r.type || '');
        const homepage = Array.isArray(r.homepage) && typeof r.homepage[0] === 'string' && /^https?:\/\//i.test(r.homepage[0])
          ? r.homepage[0]
          : `https://www.gbif.org/installation/${encodeURIComponent(key)}`;
        return {
          id: `gbif_inst_${key}`,
          title: title || `Instalação GBIF ${key}`,
          summary: [desc, type ? `Tipo: ${type}.` : ''].filter(Boolean).join(' ').slice(0, 900) || `Instalação hospedeira de dados no GBIF (${key}).`,
          authors: ['GBIF'],
          published: '',
          landingUrl: homepage,
          keywords: ['Biodiversidade', 'Infraestrutura', 'GBIF', type].filter(Boolean),
          journal: 'GBIF Hosting Installations',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar GBIF Hosting Installations.' });
    }
  });

  // =========================================================================
  // WAVE 72: +12 free, keyless Brazilian/biomedical/earth-science open APIs
  // =========================================================================
  app.post('/api/repos/ibge_metadados', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(100, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://servicodados.ibge.gov.br/api/v3/agregados', {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `IBGE Agregados retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const rawList: any[] = Array.isArray(data) ? data : [];
      const flattened: any[] = [];
      for (const group of rawList) {
        const groupId = String(group?.id || '').trim();
        const groupName = stripEmailsW69(group?.nome || groupId);
        const aggs = Array.isArray(group?.agregados) ? group.agregados : [];
        if (aggs.length === 0) {
          flattened.push({ id: groupId, name: groupName, groupId, groupName, count: 0 });
        } else {
          for (const agg of aggs) {
            flattened.push({
              id: String(agg?.id || '').trim(),
              name: stripEmailsW69(agg?.nome || ''),
              groupId,
              groupName,
              count: aggs.length,
            });
          }
        }
      }
      const filtered = q
        ? flattened.filter((r) => `${r.id} ${r.name} ${r.groupName}`.toLowerCase().includes(q))
        : flattened;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((r, idx) => {
        const id = r.id || `ibge_agg_${start + idx}`;
        return {
          id: `ibge_metadados_${id}`,
          title: r.name || `Agregado IBGE ${id}`,
          summary: stripEmailsW69(`Série/tabela estatística do IBGE (Pesquisa: ${r.groupName || r.groupId}, código ${id}).`),
          authors: ['IBGE'],
          published: '',
          landingUrl: `https://sidra.ibge.gov.br/tabela/${encodeURIComponent(id)}`,
          keywords: ['IBGE', 'Estatísticas', 'Brasil', r.groupName].filter(Boolean).slice(0, 6),
          journal: 'IBGE Agregados & Séries Estatísticas',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar IBGE Agregados.' });
    }
  });

  app.post('/api/repos/ibge_paises', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(100, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://servicodados.ibge.gov.br/api/v1/paises/all', {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `IBGE Países retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data) ? data : [];
      const filtered = q
        ? list.filter((p) => {
            const hay = [
              p?.nome?.abreviado,
              p?.nome?.['abreviado-EN'],
              p?.nome?.['abreviado-ES'],
              p?.id?.['ISO-3166-1-ALPHA-2'],
              p?.id?.['ISO-3166-1-ALPHA-3'],
              p?.localizacao?.regiao?.nome,
              p?.localizacao?.['sub-regiao']?.nome,
            ]
              .filter(Boolean)
              .join(' ')
              .toLowerCase();
            return hay.includes(q);
          })
        : list;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((p, idx) => {
        const iso2 = String(p?.id?.['ISO-3166-1-ALPHA-2'] || p?.id?.M49 || idx).trim();
        const name = stripEmailsW69(p?.nome?.abreviado || p?.nome?.['abreviado-EN'] || iso2);
        const regiao = stripEmailsW69(p?.localizacao?.regiao?.nome || '');
        const subRegiao = stripEmailsW69(p?.localizacao?.['sub-regiao']?.nome || '');
        const area = stripEmailsW69(p?.area?.total ? `${p.area.total} ${p?.area?.unidade?.['símbolo'] || 'km²'}` : '');
        const linguas = Array.isArray(p?.linguas)
          ? p.linguas.map((l: any) => stripEmailsW69(l?.nome || '')).filter(Boolean).slice(0, 4).join(', ')
          : '';
        const summary = [
          regiao ? `Região: ${regiao}${subRegiao ? ` (${subRegiao})` : ''}.` : '',
          area ? `Área territorial: ${area}.` : '',
          linguas ? `Idiomas: ${linguas}.` : '',
          `Código ISO: ${iso2}.`,
        ].filter(Boolean).join(' ');
        return {
          id: `ibge_paises_${iso2}`,
          title: name,
          summary: summary || `Perfil geográfico e indicadores oficiais de ${name} no IBGE.`,
          authors: ['IBGE'],
          published: '',
          landingUrl: `https://paises.ibge.gov.br/#/dados/${encodeURIComponent(iso2.toLowerCase())}`,
          keywords: ['IBGE', 'Países', 'Geografia', regiao].filter(Boolean),
          journal: 'IBGE Países & Indicadores',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar IBGE Países.' });
    }
  });

  app.post('/api/repos/ibge_estados', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(27, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/estados', {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `IBGE Estados retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data) ? data : [];
      const filtered = q
        ? list.filter((e) => `${e?.nome || ''} ${e?.sigla || ''} ${e?.regiao?.nome || ''} ${e?.id || ''}`.toLowerCase().includes(q))
        : list;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e) => {
        const sigla = String(e?.sigla || e?.id || '').trim();
        const nome = stripEmailsW69(e?.nome || sigla);
        const regiao = stripEmailsW69(e?.regiao?.nome || '');
        return {
          id: `ibge_estados_${String(e?.id || sigla)}`,
          title: `${nome} (${sigla})`,
          summary: stripEmailsW69(`Unidade Federativa do Brasil. Código IBGE: ${e?.id}. Região: ${regiao || 'Brasil'}.`),
          authors: ['IBGE'],
          published: '',
          landingUrl: `https://cidades.ibge.gov.br/brasil/${encodeURIComponent(sigla.toLowerCase())}/panorama`,
          keywords: ['IBGE', 'Brasil', 'UF', sigla, regiao].filter(Boolean),
          journal: 'IBGE Estados do Brasil',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar IBGE Estados.' });
    }
  });

  app.post('/api/repos/camara_proposicoes', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().slice(0, 120);
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const url = new URL('https://dadosabertos.camara.leg.br/api/v2/proposicoes');
      url.searchParams.set('itens', String(perPage));
      url.searchParams.set('pagina', String(page));
      url.searchParams.set('ordem', 'DESC');
      url.searchParams.set('ordenarPor', 'id');
      if (q) {
        url.searchParams.set('keywords', q);
      } else {
        url.searchParams.set('siglaTipo', 'PL');
        url.searchParams.set('ano', String(new Date().getFullYear()));
      }
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url.toString(), {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `Câmara Proposições retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data?.dados) ? data.dados : [];
      const items = list.map((p, idx) => {
        const id = String(p?.id || `prop_${idx}`).trim();
        const sigla = stripEmailsW69(p?.siglaTipo || 'PROP');
        const numero = p?.numero ?? '';
        const ano = p?.ano ?? '';
        const ementa = stripEmailsW69(p?.ementa || '');
        return {
          id: `camara_prop_${id}`,
          title: `${sigla} ${numero}/${ano}`.trim() || `Proposição ${id}`,
          summary: ementa.slice(0, 900) || `Proposição legislativa registrada na Câmara dos Deputados (${id}).`,
          authors: ['Câmara dos Deputados'],
          published: String(p?.dataApresentacao || '').slice(0, 10),
          landingUrl: `https://www.camara.leg.br/proposicoesWeb/fichadetramitacao?idProposicao=${encodeURIComponent(id)}`,
          keywords: ['Legislação', 'Câmara dos Deputados', 'Brasil', sigla].filter(Boolean),
          journal: 'Câmara dos Deputados — Proposições',
        };
      });
      res.json({ totalCount: items.length === perPage ? page * perPage + perPage : (page - 1) * perPage + items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Câmara dos Deputados — Proposições.' });
    }
  });

  app.post('/api/repos/camara_eventos', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const now = new Date();
      const startDate = new Date(now.getTime() - 90 * 24 * 3600 * 1000);
      const fmt = (d: Date) => d.toISOString().slice(0, 10);
      const url = new URL('https://dadosabertos.camara.leg.br/api/v2/eventos');
      url.searchParams.set('dataInicio', fmt(startDate));
      url.searchParams.set('dataFim', fmt(now));
      url.searchParams.set('itens', '50');
      url.searchParams.set('ordem', 'DESC');
      url.searchParams.set('ordenarPor', 'dataHoraInicio');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url.toString(), {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `Câmara Eventos retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data?.dados) ? data.dados : [];
      const filtered = q
        ? list.filter((e) => `${e?.descricaoTipo || ''} ${e?.descricao || ''} ${e?.situacao || ''} ${e?.localExterno || ''}`.toLowerCase().includes(q))
        : list;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((e, idx) => {
        const id = String(e?.id || `evt_${idx}`).trim();
        const tipo = stripEmailsW69(e?.descricaoTipo || 'Evento Legislativo');
        const desc = stripEmailsW69(e?.descricao || '');
        const situacao = stripEmailsW69(e?.situacao || '');
        const dt = String(e?.dataHoraInicio || '').slice(0, 10);
        return {
          id: `camara_evt_${id}`,
          title: dt ? `${tipo} (${dt})` : tipo,
          summary: [desc, situacao ? `Situação: ${situacao}.` : ''].filter(Boolean).join(' ').slice(0, 900) || `Evento ou audiência pública da Câmara dos Deputados (${id}).`,
          authors: ['Câmara dos Deputados'],
          published: dt,
          landingUrl: `https://www.camara.leg.br/evento-legislativo/${encodeURIComponent(id)}`,
          keywords: ['Audiências', 'Câmara dos Deputados', 'Brasil', tipo].filter(Boolean).slice(0, 6),
          journal: 'Câmara dos Deputados — Eventos & Audiências',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Câmara dos Deputados — Eventos.' });
    }
  });

  const makeBcbSgsHandler = (serieId: number, routeId: string, label: string, unitLabel: string, topicTag: string) =>
    async (req: express.Request, res: express.Response) => {
      try {
        const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
        const page = Math.max(1, Math.min(20, Number(req.body?.page) || 1));
        const perPage = Math.max(1, Math.min(20, Number(req.body?.perPage) || 12));
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        const upstream = await fetch(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serieId}/dados/ultimos/20?formato=json`, {
          signal: controller.signal,
          headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
        });
        clearTimeout(timeout);
        if (!upstream.ok) {
          return res.status(502).json({ totalCount: 0, items: [], error: `${label} retornou HTTP ${upstream.status}` });
        }
        const data = await upstream.json();
        const list: any[] = (Array.isArray(data) ? data : []).slice().reverse();
        const filtered = q
          ? list.filter((r) => `${r?.data || ''} ${r?.valor || ''} ${label} ${topicTag}`.toLowerCase().includes(q))
          : list;
        const totalCount = filtered.length;
        const start = (page - 1) * perPage;
        const items = filtered.slice(start, start + perPage).map((r, idx) => {
          const dtRaw = stripEmailsW69(r?.data || '');
          const parts = dtRaw.split('/');
          const iso = parts.length === 3 ? `${parts[2]}-${parts[1]}-${parts[0]}` : dtRaw;
          const val = stripEmailsW69(r?.valor ?? '');
          return {
            id: `${routeId}_${iso || start + idx}`,
            title: `${label} — ${dtRaw || iso}: ${val} ${unitLabel}`.trim(),
            summary: `Observação oficial da série SGS ${serieId} do Banco Central do Brasil em ${dtRaw}: ${val} ${unitLabel}.`,
            authors: ['Banco Central do Brasil'],
            published: iso,
            landingUrl: `https://www3.bcb.gov.br/sgspub/consultarvalores/consultarValoresSeries.do?method=consultarValores&series=${serieId}`,
            keywords: ['Banco Central', 'SGS', 'Economia', 'Brasil', topicTag].filter(Boolean),
            journal: label,
          };
        });
        res.json({ totalCount, items });
      } catch {
        res.status(502).json({ totalCount: 0, items: [], error: `Falha ao consultar ${label}.` });
      }
    };

  app.post('/api/repos/bcb_sgs_selic', makeBcbSgsHandler(11, 'bcb_sgs_selic', 'Banco Central (SGS) — Taxa Selic Diária', '% a.d.', 'Selic'));
  app.post('/api/repos/bcb_sgs_ipca', makeBcbSgsHandler(433, 'bcb_sgs_ipca', 'Banco Central (SGS) — Inflação IPCA Mensal', '% a.m.', 'IPCA'));
  app.post('/api/repos/bcb_sgs_pib', makeBcbSgsHandler(4380, 'bcb_sgs_pib', 'Banco Central (SGS) — PIB Mensal Estimado', 'R$ milhões', 'PIB'));
  app.post('/api/repos/bcb_sgs_cambio', makeBcbSgsHandler(1, 'bcb_sgs_cambio', 'Banco Central (SGS) — Câmbio USD/BRL (PTAX)', 'BRL/USD', 'Câmbio'));

  app.post('/api/repos/fiocruz_dengue', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(20, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const cityMap: Array<[string, string, string]> = [
        ['rio de janeiro', '3304557', 'Rio de Janeiro (RJ)'],
        ['são paulo', '3550308', 'São Paulo (SP)'],
        ['sao paulo', '3550308', 'São Paulo (SP)'],
        ['belo horizonte', '3106200', 'Belo Horizonte (MG)'],
        ['brasília', '5300108', 'Brasília (DF)'],
        ['brasilia', '5300108', 'Brasília (DF)'],
        ['salvador', '2927408', 'Salvador (BA)'],
        ['recife', '2611606', 'Recife (PE)'],
        ['manaus', '1302603', 'Manaus (AM)'],
        ['curitiba', '4106902', 'Curitiba (PR)'],
        ['porto alegre', '4314902', 'Porto Alegre (RS)'],
        ['fortaleza', '2304400', 'Fortaleza (CE)'],
      ];
      let geocode = '3304557';
      let cityLabel = 'Rio de Janeiro (RJ)';
      for (const [needle, code, label] of cityMap) {
        if (q.includes(needle)) {
          geocode = code;
          cityLabel = label;
          break;
        }
      }
      const year = new Date().getFullYear();
      const url = `https://info.dengue.mat.br/api/alertcity?geocode=${geocode}&disease=dengue&format=json&ew_start=1&ew_end=20&ey_start=${year}&ey_end=${year}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `Fiocruz InfoDengue retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = (Array.isArray(data) ? data : []).slice().reverse();
      const totalCount = list.length;
      const start = (page - 1) * perPage;
      const items = list.slice(start, start + perPage).map((r, idx) => {
        const se = String(r?.SE || `${year}_${idx}`).trim();
        const dt = r?.data_iniSE ? new Date(Number(r.data_iniSE)).toISOString().slice(0, 10) : '';
        const est = r?.casos_est ?? '—';
        const inc = typeof r?.p_inc100k === 'number' ? r.p_inc100k.toFixed(1) : '—';
        const nivel = r?.nivel ?? '—';
        const mun = stripEmailsW69(r?.municipio_nome || cityLabel);
        return {
          id: `fiocruz_dengue_${geocode}_${se}`,
          title: `Alerta Dengue ${mun} — SE ${se} (Nível ${nivel})`,
          summary: stripEmailsW69(`Monitoramento epidemiológico Fiocruz InfoDengue para ${mun}. Casos estimados: ${est} (incidência ${inc}/100 mil hab.). Nível de alerta: ${nivel}.`),
          authors: ['Fiocruz / InfoDengue'],
          published: dt,
          landingUrl: `https://info.dengue.mat.br/alerta/${encodeURIComponent(geocode)}/dengue`,
          keywords: ['Epidemiologia', 'Dengue', 'Fiocruz', 'Saúde Pública', mun].filter(Boolean),
          journal: 'Fiocruz InfoDengue — Alertas Epidemiológicos',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Fiocruz InfoDengue.' });
    }
  });

  app.post('/api/repos/ebi_ols_ontologies', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const fetchUrl = q
        ? 'https://www.ebi.ac.uk/ols4/api/ontologies?size=200&page=0'
        : `https://www.ebi.ac.uk/ols4/api/ontologies?size=${perPage}&page=${page - 1}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(fetchUrl, {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `EMBL-EBI OLS4 Ontologies retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const raw: any[] = Array.isArray(data?._embedded?.ontologies) ? data._embedded.ontologies : [];
      const filtered = q
        ? raw.filter((o) => `${o?.ontologyId || ''} ${o?.config?.title || ''} ${o?.config?.description || ''} ${o?.config?.preferredPrefix || ''}`.toLowerCase().includes(q))
        : raw;
      const totalCount = q ? filtered.length : Number(data?.page?.totalElements || filtered.length);
      const start = q ? (page - 1) * perPage : 0;
      const items = filtered.slice(start, start + perPage).map((o, idx) => {
        const ontId = String(o?.ontologyId || `ont_${idx}`).trim();
        const title = stripEmailsW69(o?.config?.title || ontId);
        const desc = stripEmailsW69(o?.config?.description || '');
        const prefix = stripEmailsW69(o?.config?.preferredPrefix || ontId.toUpperCase());
        const homepage = typeof o?.config?.homepage === 'string' && /^https?:\/\//i.test(o.config.homepage)
          ? o.config.homepage
          : `https://www.ebi.ac.uk/ols4/ontologies/${encodeURIComponent(ontId)}`;
        return {
          id: `ebi_ols_ont_${ontId}`,
          title: `${title} (${prefix})`,
          summary: desc.slice(0, 900) || `Ontologia biomédica catalogada no EMBL-EBI Ontology Lookup Service (${ontId}).`,
          authors: ['EMBL-EBI OLS4'],
          published: String(o?.updated || '').slice(0, 10),
          landingUrl: homepage,
          keywords: ['Ontologias', 'Biomedicina', 'EMBL-EBI', 'OLS4', prefix].filter(Boolean),
          journal: 'EMBL-EBI OLS4 Ontologies Directory',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar EMBL-EBI OLS4 Ontologies Directory.' });
    }
  });

  app.post('/api/repos/usgs_m45_week', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson', {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `USGS M4.5+ Week retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const features: any[] = Array.isArray(data?.features) ? data.features : [];
      const filtered = q
        ? features.filter((f) => `${f?.properties?.title || ''} ${f?.properties?.place || ''} ${f?.properties?.net || ''}`.toLowerCase().includes(q))
        : features;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((f, idx) => {
        const id = String(f?.id || `eq_${start + idx}`).trim();
        const props = f?.properties || {};
        const coords = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates : [];
        const depthKm = typeof coords[2] === 'number' ? `${coords[2].toFixed(1)} km` : '—';
        const mag = typeof props.mag === 'number' ? props.mag.toFixed(1) : '—';
        const place = stripEmailsW69(props.place || props.title || id);
        const dt = props.time ? new Date(Number(props.time)).toISOString().slice(0, 10) : '';
        const url = typeof props.url === 'string' && /^https?:\/\//i.test(props.url)
          ? props.url
          : `https://earthquake.usgs.gov/earthquakes/eventpage/${encodeURIComponent(id)}`;
        return {
          id: `usgs_m45_${id}`,
          title: stripEmailsW69(props.title || `M ${mag} — ${place}`),
          summary: stripEmailsW69(`Evento sísmico M${mag} registrado pelo USGS nos últimos 7 dias. Local: ${place}. Profundidade: ${depthKm}. Tsunami: ${props.tsunami ? 'alerta emitido' : 'não'}.`),
          authors: ['USGS Earthquake Hazards Program'],
          published: dt,
          landingUrl: url,
          keywords: ['Sismologia', 'Geociências', 'USGS', 'Terremotos', `M${mag}`],
          journal: 'USGS Earthquakes M4.5+ (7 Dias)',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar USGS Earthquakes M4.5+ (Últimos 7 dias).' });
    }
  });

  // =========================================================================
  // WAVE 73: +12 free, keyless Brazilian/earth-science/biomedical open APIs
  // =========================================================================
  app.post('/api/repos/usgs_significant_month', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(20, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/significant_month.geojson', {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `USGS Significant Month retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const features: any[] = Array.isArray(data?.features) ? data.features : [];
      const filtered = q
        ? features.filter((f) => `${f?.properties?.title || ''} ${f?.properties?.place || ''}`.toLowerCase().includes(q))
        : features;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((f, idx) => {
        const id = String(f?.id || `sig_${start + idx}`).trim();
        const props = f?.properties || {};
        const coords = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates : [];
        const depthKm = typeof coords[2] === 'number' ? `${coords[2].toFixed(1)} km` : '—';
        const mag = typeof props.mag === 'number' ? props.mag.toFixed(1) : '—';
        const place = stripEmailsW69(props.place || props.title || id);
        const dt = props.time ? new Date(Number(props.time)).toISOString().slice(0, 10) : '';
        const url = typeof props.url === 'string' && /^https?:\/\//i.test(props.url)
          ? props.url
          : `https://earthquake.usgs.gov/earthquakes/eventpage/${encodeURIComponent(id)}`;
        return {
          id: `usgs_sig_${id}`,
          title: stripEmailsW69(props.title || `M ${mag} — ${place}`),
          summary: stripEmailsW69(`Terremoto significativo (M${mag}) registrado pelo USGS nos últimos 30 dias. Local: ${place}. Profundidade: ${depthKm}. Tsunami: ${props.tsunami ? 'alerta emitido' : 'não'}.`),
          authors: ['USGS Earthquake Hazards Program'],
          published: dt,
          landingUrl: url,
          keywords: ['Sismologia', 'Geociências', 'USGS', 'Significativos', `M${mag}`],
          journal: 'USGS Significant Earthquakes (30 Dias)',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar USGS Significant Earthquakes (30 dias).' });
    }
  });

  app.post('/api/repos/usgs_all_day', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson', {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `USGS All Day retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const features: any[] = Array.isArray(data?.features) ? data.features : [];
      const filtered = q
        ? features.filter((f) => `${f?.properties?.title || ''} ${f?.properties?.place || ''}`.toLowerCase().includes(q))
        : features;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((f, idx) => {
        const id = String(f?.id || `all_${start + idx}`).trim();
        const props = f?.properties || {};
        const coords = Array.isArray(f?.geometry?.coordinates) ? f.geometry.coordinates : [];
        const depthKm = typeof coords[2] === 'number' ? `${coords[2].toFixed(1)} km` : '—';
        const mag = typeof props.mag === 'number' ? props.mag.toFixed(1) : '—';
        const place = stripEmailsW69(props.place || props.title || id);
        const dt = props.time ? new Date(Number(props.time)).toISOString().slice(0, 10) : '';
        const url = typeof props.url === 'string' && /^https?:\/\//i.test(props.url)
          ? props.url
          : `https://earthquake.usgs.gov/earthquakes/eventpage/${encodeURIComponent(id)}`;
        return {
          id: `usgs_all_${id}`,
          title: stripEmailsW69(props.title || `M ${mag} — ${place}`),
          summary: stripEmailsW69(`Evento sísmico M${mag} registrado pelo USGS nas últimas 24 horas. Local: ${place}. Profundidade: ${depthKm}.`),
          authors: ['USGS Earthquake Hazards Program'],
          published: dt,
          landingUrl: url,
          keywords: ['Sismologia', 'Geociências', 'USGS', '24h'],
          journal: 'USGS Earthquakes All Magnitudes (24h)',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar USGS Earthquakes (24h).' });
    }
  });

  app.post('/api/repos/noaa_swpc_solar_prob', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(20, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://services.swpc.noaa.gov/json/solar_probabilities.json', {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `NOAA SWPC Solar Probabilities retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data) ? data : [];
      const filtered = q
        ? list.filter((r) => `${r?.date || ''} c_class m_class x_class proton`.toLowerCase().includes(q))
        : list;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((r, idx) => {
        const dt = String(r?.date || '').slice(0, 10);
        return {
          id: `noaa_prob_${dt || start + idx}`,
          title: `Probabilidades Solares NOAA — ${dt || idx}`,
          summary: `Previsão NOAA SWPC de explosões solares (1 dia): Classe C ${r?.c_class_1_day ?? '—'}%, Classe M ${r?.m_class_1_day ?? '—'}%, Classe X ${r?.x_class_1_day ?? '—'}%. Prótons >10 MeV: ${r?.['10mev_protons_1_day'] ?? '—'}%.`,
          authors: ['NOAA SWPC'],
          published: dt,
          landingUrl: 'https://www.swpc.noaa.gov/products/solar-and-geophysical-event-reports',
          keywords: ['Clima Espacial', 'Sol', 'NOAA', 'SWPC', 'Flares'],
          journal: 'NOAA SWPC Solar Flare Probabilities',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar NOAA SWPC Solar Probabilities.' });
    }
  });

  app.post('/api/repos/inmet_estacoes_m', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(20, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://apitempo.inmet.gov.br/estacoes/M', {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `INMET Estações Convencionais retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data) ? data : [];
      const filtered = q
        ? list.filter((s) => `${s?.DC_NOME || ''} ${s?.SG_ESTADO || ''} ${s?.CD_ESTACAO || ''} ${s?.CD_SITUACAO || ''}`.toLowerCase().includes(q))
        : list;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((s, idx) => {
        const code = String(s?.CD_ESTACAO || s?.CD_OSCAR || `m_${start + idx}`).trim();
        const nome = stripEmailsW69(s?.DC_NOME || code);
        const uf = stripEmailsW69(s?.SG_ESTADO || '');
        const sit = stripEmailsW69(s?.CD_SITUACAO || '');
        const alt = s?.VL_ALTITUDE ?? '—';
        return {
          id: `inmet_m_${code}`,
          title: uf ? `${nome} (${uf}) — Estação Convencional` : `${nome} — Estação Convencional`,
          summary: stripEmailsW69(`Estação meteorológica convencional do INMET. Situação: ${sit || '—'}. Altitude: ${alt} m. Coordenadas: ${s?.VL_LATITUDE ?? '—'}, ${s?.VL_LONGITUDE ?? '—'}.`),
          authors: ['INMET'],
          published: String(s?.DT_INICIO_OPERACAO || '').slice(0, 10),
          landingUrl: 'https://mapas.inmet.gov.br/',
          keywords: ['Meteorologia', 'INMET', 'Brasil', uf, 'Convencional'].filter(Boolean),
          journal: 'INMET Estações Convencionais (Brasil)',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar INMET Estações Convencionais.' });
    }
  });

  app.post('/api/repos/clinicaltrials_fields', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://clinicaltrials.gov/api/v2/studies/metadata', {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `ClinicalTrials.gov Metadata retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const flattened: any[] = [];
      const walk = (nodes: any[], pathPrefix: string) => {
        if (!Array.isArray(nodes)) return;
        for (const n of nodes) {
          const name = String(n?.name || '').trim();
          const fullPath = pathPrefix ? `${pathPrefix}.${name}` : name;
          flattened.push({
            path: fullPath,
            title: stripEmailsW69(n?.title || name),
            type: stripEmailsW69(n?.type || ''),
            sourceType: stripEmailsW69(n?.sourceType || ''),
            description: stripEmailsW69(n?.description || ''),
            url: typeof n?.dedLink?.url === 'string' && /^https?:\/\//i.test(n.dedLink.url) ? n.dedLink.url : 'https://clinicaltrials.gov/data-api/about-api/study-data-structure',
          });
          if (Array.isArray(n?.children) && flattened.length < 1500) {
            walk(n.children, fullPath);
          }
        }
      };
      walk(Array.isArray(data) ? data : [], '');
      const filtered = q
        ? flattened.filter((f) => `${f.path} ${f.title} ${f.description} ${f.type}`.toLowerCase().includes(q))
        : flattened;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((f, idx) => ({
        id: `ct_field_${f.path || start + idx}`,
        title: `${f.title} (${f.path})`,
        summary: (f.description || `Campo estruturado do esquema ClinicalTrials.gov v2 (tipo: ${f.type || 'campo'}, origem: ${f.sourceType || 'API'}).`).slice(0, 900),
        authors: ['ClinicalTrials.gov / NLM'],
        published: '',
        landingUrl: f.url,
        keywords: ['Ensaios Clínicos', 'Metadados', 'ClinicalTrials.gov', f.type].filter(Boolean),
        journal: 'ClinicalTrials.gov Schema & Fields',
      }));
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar ClinicalTrials.gov Schema & Fields.' });
    }
  });

  app.post('/api/repos/ibge_mesorregioes', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/mesorregioes', {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `IBGE Mesorregiões retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data) ? data : [];
      const filtered = q
        ? list.filter((m) => `${m?.nome || ''} ${m?.UF?.sigla || ''} ${m?.UF?.nome || ''} ${m?.UF?.regiao?.nome || ''}`.toLowerCase().includes(q))
        : list;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((m) => {
        const id = String(m?.id || '').trim();
        const nome = stripEmailsW69(m?.nome || id);
        const uf = stripEmailsW69(m?.UF?.sigla || '');
        const ufNome = stripEmailsW69(m?.UF?.nome || '');
        const regiao = stripEmailsW69(m?.UF?.regiao?.nome || '');
        return {
          id: `ibge_meso_${id}`,
          title: uf ? `${nome} (${uf})` : nome,
          summary: stripEmailsW69(`Mesorregião geográfica oficial do IBGE. Estado: ${ufNome || uf}. Região: ${regiao || 'Brasil'}. Código IBGE: ${id}.`),
          authors: ['IBGE'],
          published: '',
          landingUrl: uf ? `https://cidades.ibge.gov.br/brasil/${encodeURIComponent(uf.toLowerCase())}/panorama` : 'https://cidades.ibge.gov.br/',
          keywords: ['IBGE', 'Mesorregiões', 'Brasil', uf, regiao].filter(Boolean),
          journal: 'IBGE Mesorregiões do Brasil',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar IBGE Mesorregiões.' });
    }
  });

  app.post('/api/repos/ibge_municipios', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(200, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://servicodados.ibge.gov.br/api/v1/localidades/municipios', {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `IBGE Municípios retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data) ? data : [];
      const filtered = q
        ? list.filter((m) => {
            const uf = m?.microrregiao?.mesorregiao?.UF?.sigla || m?.['regiao-imediata']?.['regiao-intermediaria']?.UF?.sigla || '';
            const ufNome = m?.microrregiao?.mesorregiao?.UF?.nome || m?.['regiao-imediata']?.['regiao-intermediaria']?.UF?.nome || '';
            return `${m?.nome || ''} ${uf} ${ufNome} ${m?.id || ''}`.toLowerCase().includes(q);
          })
        : list;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((m) => {
        const id = String(m?.id || '').trim();
        const nome = stripEmailsW69(m?.nome || id);
        const uf = stripEmailsW69(m?.microrregiao?.mesorregiao?.UF?.sigla || m?.['regiao-imediata']?.['regiao-intermediaria']?.UF?.sigla || '');
        const micro = stripEmailsW69(m?.microrregiao?.nome || '');
        const meso = stripEmailsW69(m?.microrregiao?.mesorregiao?.nome || '');
        const regiao = stripEmailsW69(m?.microrregiao?.mesorregiao?.UF?.regiao?.nome || m?.['regiao-imediata']?.['regiao-intermediaria']?.UF?.regiao?.nome || '');
        return {
          id: `ibge_mun_${id}`,
          title: uf ? `${nome} (${uf})` : nome,
          summary: stripEmailsW69(`Município brasileiro registrado no IBGE (código ${id}). Microrregião: ${micro || '—'}. Mesorregião: ${meso || '—'}. Região: ${regiao || 'Brasil'}.`),
          authors: ['IBGE'],
          published: '',
          landingUrl: `https://cidades.ibge.gov.br/brasil/${encodeURIComponent(id.slice(0, 6))}/panorama`,
          keywords: ['IBGE', 'Municípios', 'Brasil', uf, regiao].filter(Boolean),
          journal: 'IBGE Municípios do Brasil',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar IBGE Municípios.' });
    }
  });

  app.post('/api/repos/camara_orgaos', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const url = new URL('https://dadosabertos.camara.leg.br/api/v2/orgaos');
      url.searchParams.set('itens', q ? '100' : String(perPage));
      url.searchParams.set('pagina', q ? '1' : String(page));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url.toString(), {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `Câmara Órgãos retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data?.dados) ? data.dados : [];
      const filtered = q
        ? list.filter((o) => `${o?.sigla || ''} ${o?.nome || ''} ${o?.apelido || ''} ${o?.tipoOrgao || ''}`.toLowerCase().includes(q))
        : list;
      const totalCount = q ? filtered.length : (filtered.length === perPage ? page * perPage + perPage : (page - 1) * perPage + filtered.length);
      const start = q ? (page - 1) * perPage : 0;
      const items = filtered.slice(start, start + perPage).map((o, idx) => {
        const id = String(o?.id || `org_${idx}`).trim();
        const sigla = stripEmailsW69(o?.sigla || '');
        const nome = stripEmailsW69(o?.nome || o?.apelido || id);
        const tipo = stripEmailsW69(o?.tipoOrgao || 'Órgão Legislativo');
        return {
          id: `camara_org_${id}`,
          title: sigla ? `${sigla} — ${nome}` : nome,
          summary: stripEmailsW69(`Comissão ou órgão da Câmara dos Deputados. Tipo: ${tipo}. Código: ${id}.`),
          authors: ['Câmara dos Deputados'],
          published: '',
          landingUrl: `https://www.camara.leg.br/orgaos/${encodeURIComponent(id)}`,
          keywords: ['Câmara dos Deputados', 'Comissões', 'Brasil', tipo].filter(Boolean),
          journal: 'Câmara dos Deputados — Comissões & Órgãos',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Câmara dos Deputados — Órgãos.' });
    }
  });

  app.post('/api/repos/camara_frentes', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const url = new URL('https://dadosabertos.camara.leg.br/api/v2/frentes');
      url.searchParams.set('itens', q ? '100' : String(perPage));
      url.searchParams.set('pagina', q ? '1' : String(page));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url.toString(), {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `Câmara Frentes retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data?.dados) ? data.dados : [];
      const filtered = q
        ? list.filter((f) => `${f?.titulo || ''} ${f?.id || ''}`.toLowerCase().includes(q))
        : list;
      const totalCount = q ? filtered.length : (filtered.length === perPage ? page * perPage + perPage : (page - 1) * perPage + filtered.length);
      const start = q ? (page - 1) * perPage : 0;
      const items = filtered.slice(start, start + perPage).map((f, idx) => {
        const id = String(f?.id || `fr_${idx}`).trim();
        const titulo = stripEmailsW69(f?.titulo || `Frente Parlamentar ${id}`);
        const leg = f?.idLegislatura ?? '—';
        return {
          id: `camara_frente_${id}`,
          title: titulo,
          summary: stripEmailsW69(`Frente parlamentar registrada na Câmara dos Deputados. Legislatura: ${leg}. Código: ${id}.`),
          authors: ['Câmara dos Deputados'],
          published: '',
          landingUrl: `https://www.camara.leg.br/internet/deputado/frenteDetalhe.asp?id=${encodeURIComponent(id)}`,
          keywords: ['Câmara dos Deputados', 'Frentes Parlamentares', 'Brasil', 'Política Pública'],
          journal: 'Câmara dos Deputados — Frentes Parlamentares',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Câmara dos Deputados — Frentes.' });
    }
  });

  app.post('/api/repos/bcb_sgs_cdi', makeBcbSgsHandler(12, 'bcb_sgs_cdi', 'Banco Central (SGS) — Taxa CDI Diária', '% a.d.', 'CDI'));
  app.post('/api/repos/bcb_sgs_igpm', makeBcbSgsHandler(189, 'bcb_sgs_igpm', 'Banco Central (SGS) — Índice IGP-M Mensal', '% a.m.', 'IGP-M'));

  app.post('/api/repos/fiocruz_chikungunya', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 120);
      const page = Math.max(1, Math.min(20, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const cityMap: Array<[string, string, string]> = [
        ['rio de janeiro', '3304557', 'Rio de Janeiro (RJ)'],
        ['são paulo', '3550308', 'São Paulo (SP)'],
        ['sao paulo', '3550308', 'São Paulo (SP)'],
        ['belo horizonte', '3106200', 'Belo Horizonte (MG)'],
        ['brasília', '5300108', 'Brasília (DF)'],
        ['brasilia', '5300108', 'Brasília (DF)'],
        ['salvador', '2927408', 'Salvador (BA)'],
        ['recife', '2611606', 'Recife (PE)'],
        ['manaus', '1302603', 'Manaus (AM)'],
        ['curitiba', '4106902', 'Curitiba (PR)'],
        ['porto alegre', '4314902', 'Porto Alegre (RS)'],
        ['fortaleza', '2304400', 'Fortaleza (CE)'],
      ];
      let geocode = '3304557';
      let cityLabel = 'Rio de Janeiro (RJ)';
      for (const [needle, code, label] of cityMap) {
        if (q.includes(needle)) {
          geocode = code;
          cityLabel = label;
          break;
        }
      }
      const year = new Date().getFullYear();
      const url = `https://info.dengue.mat.br/api/alertcity?geocode=${geocode}&disease=chikungunya&format=json&ew_start=1&ew_end=20&ey_start=${year}&ey_end=${year}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `Fiocruz Chikungunya retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = (Array.isArray(data) ? data : []).slice().reverse();
      const totalCount = list.length;
      const start = (page - 1) * perPage;
      const items = list.slice(start, start + perPage).map((r, idx) => {
        const se = String(r?.SE || `${year}_${idx}`).trim();
        const dt = r?.data_iniSE ? new Date(Number(r.data_iniSE)).toISOString().slice(0, 10) : '';
        const est = r?.casos_est ?? '—';
        const inc = typeof r?.p_inc100k === 'number' ? r.p_inc100k.toFixed(1) : '—';
        const nivel = r?.nivel ?? '—';
        const mun = stripEmailsW69(r?.municipio_nome || cityLabel);
        return {
          id: `fiocruz_chik_${geocode}_${se}`,
          title: `Alerta Chikungunya ${mun} — SE ${se} (Nível ${nivel})`,
          summary: stripEmailsW69(`Monitoramento epidemiológico Fiocruz InfoDengue (chikungunya) para ${mun}. Casos estimados: ${est} (incidência ${inc}/100 mil hab.). Nível de alerta: ${nivel}.`),
          authors: ['Fiocruz / InfoDengue'],
          published: dt,
          landingUrl: `https://info.dengue.mat.br/alerta/${encodeURIComponent(geocode)}/chikungunya`,
          keywords: ['Epidemiologia', 'Chikungunya', 'Fiocruz', 'Saúde Pública', mun].filter(Boolean),
          journal: 'Fiocruz InfoDengue — Alertas Chikungunya',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Fiocruz InfoDengue (Chikungunya).' });
    }
  });

  // =========================================================================
  // WAVE 74: Portuguese Dictionary (4) + CID & Disease Repositories (8)
  // =========================================================================
  const stripTagsW74 = (value: unknown): string =>
    typeof value === 'string'
      ? value
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/gi, ' ')
          .replace(/&amp;/gi, '&')
          .replace(/&lt;/gi, '<')
          .replace(/&gt;/gi, '>')
          .replace(/&quot;/gi, '"')
          .replace(/&#39;/gi, "'")
          .replace(/_/g, '')
          .replace(/\s+/g, ' ')
          .trim()
      : '';

  const parseDicioAbertoXmlW74 = (xml: string): { orth: string; gram: string; def: string; etym: string } => {
    const pick = (tag: string) => {
      const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i'));
      return m ? stripTagsW74(m[1]) : '';
    };
    const defs = [...xml.matchAll(/<def[^>]*>([\s\S]*?)<\/def>/gi)]
      .map((m) => stripTagsW74(m[1]))
      .filter(Boolean)
      .slice(0, 6);
    return {
      orth: pick('orth'),
      gram: pick('gramGrp'),
      def: defs.join(' | '),
      etym: pick('etym'),
    };
  };

  app.post('/api/repos/dicionario_aberto', async (req, res) => {
    try {
      const rawQ = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 80);
      const wordQ = rawQ.split(/\s+/)[0] || '';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      let entries: any[] = [];
      let matchedWord = wordQ;
      if (!wordQ) {
        const wotdRes = await fetch('https://api.dicionario-aberto.net/wotd', {
          signal: controller.signal,
          headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
        });
        if (wotdRes.ok) {
          const wotd = await wotdRes.json();
          if (wotd?.xml) entries = [wotd];
        }
      } else {
        const wRes = await fetch(`https://api.dicionario-aberto.net/word/${encodeURIComponent(wordQ)}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
        });
        if (wRes.ok) {
          const data = await wRes.json();
          entries = Array.isArray(data) ? data : [];
        }
        if (entries.length === 0) {
          const nearRes = await fetch(`https://api.dicionario-aberto.net/near/${encodeURIComponent(wordQ)}`, {
            signal: controller.signal,
            headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
          });
          if (nearRes.ok) {
            const nearData = await nearRes.json();
            const nearList: string[] = Array.isArray(nearData) ? nearData.filter((x) => typeof x === 'string').slice(0, 3) : [];
            for (const cand of nearList) {
              const cRes = await fetch(`https://api.dicionario-aberto.net/word/${encodeURIComponent(cand)}`, {
                signal: controller.signal,
                headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
              });
              if (cRes.ok) {
                const cData = await cRes.json();
                if (Array.isArray(cData) && cData.length > 0) {
                  matchedWord = cand;
                  entries = entries.concat(cData);
                }
              }
            }
          }
        }
      }
      clearTimeout(timeout);
      const items = entries.slice(0, 12).map((e, idx) => {
        const parsed = parseDicioAbertoXmlW74(String(e?.xml || ''));
        const id = String(e?.word_id || `${matchedWord || 'wotd'}_${idx}`).trim();
        const titleWord = parsed.orth || matchedWord || 'Palavra do Dia';
        const title = parsed.gram ? `${titleWord} (${parsed.gram})` : titleWord;
        const summary = [
          parsed.def || 'Verbete sem definição expandida.',
          parsed.etym ? `Etimologia: ${parsed.etym}` : '',
        ].filter(Boolean).join(' ').slice(0, 950);
        return {
          id: `dicio_aberto_${id}_${idx}`,
          title: stripEmailsW69(title),
          summary: stripEmailsW69(summary),
          authors: ['Dicionário Aberto'],
          published: String(e?.timestamp || '').slice(0, 10),
          landingUrl: `https://dicionario-aberto.net/dict.html?word=${encodeURIComponent(titleWord.toLowerCase())}`,
          keywords: ['Dicionário', 'Português', 'Definição', 'Língua Portuguesa', parsed.gram].filter(Boolean),
          journal: 'Dicionário Aberto (Português)',
        };
      });
      res.json({ totalCount: items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Dicionário Aberto.' });
    }
  });

  const makeDicioAbertoAffixHandler = (mode: 'prefix' | 'infix', routeId: string, label: string, defaultTerm: string) =>
    async (req: express.Request, res: express.Response) => {
      try {
        const rawQ = String(req.body?.queryText || '').trim().toLowerCase().replace(/[^a-zà-ÿ]/gi, '').slice(0, 32);
        const term = rawQ.length >= 2 ? rawQ : defaultTerm;
        const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
        const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        const upstream = await fetch(`https://api.dicionario-aberto.net/${mode}/${encodeURIComponent(term)}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
        });
        clearTimeout(timeout);
        if (!upstream.ok) {
          return res.status(502).json({ totalCount: 0, items: [], error: `${label} retornou HTTP ${upstream.status}` });
        }
        const data = await upstream.json();
        const list: any[] = Array.isArray(data) ? data : [];
        const totalCount = list.length;
        const start = (page - 1) * perPage;
        const items = list.slice(start, start + perPage).map((r, idx) => {
          const word = stripEmailsW69(r?.word || `${term}_${start + idx}`);
          const preview = stripEmailsW69(stripTagsW74(r?.preview || ''));
          return {
            id: `${routeId}_${encodeURIComponent(word)}_${start + idx}`,
            title: word,
            summary: preview || `Verbete encontrado no Dicionário Aberto contendo "${term}".`,
            authors: ['Dicionário Aberto'],
            published: '',
            landingUrl: `https://dicionario-aberto.net/dict.html?word=${encodeURIComponent(word.toLowerCase())}`,
            keywords: ['Dicionário', 'Português', 'Língua Portuguesa', term],
            journal: label,
          };
        });
        res.json({ totalCount, items });
      } catch {
        res.status(502).json({ totalCount: 0, items: [], error: `Falha ao consultar ${label}.` });
      }
    };

  app.post('/api/repos/dicionario_aberto_prefix', makeDicioAbertoAffixHandler('prefix', 'dicio_prefix', 'Dicionário Aberto (PT) — Busca por Prefixo', 'saud'));
  app.post('/api/repos/dicionario_aberto_infix', makeDicioAbertoAffixHandler('infix', 'dicio_infix', 'Dicionário Aberto (PT) — Termo Interno', 'med'));

  app.post('/api/repos/dicionario_pt_free', async (req, res) => {
    try {
      const rawQ = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 60);
      const word = (rawQ.split(/\s+/)[0] || 'casa').replace(/[^a-zà-ÿ-]/gi, '') || 'casa';
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(`https://freedictionaryapi.com/api/v1/entries/pt/${encodeURIComponent(word)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.json({ totalCount: 0, items: [] });
      }
      const data = await upstream.json();
      const entries: any[] = Array.isArray(data?.entries) ? data.entries : [];
      const items = entries.slice(0, 12).map((e, idx) => {
        const pos = stripEmailsW69(e?.partOfSpeech || '');
        const ipas = Array.isArray(e?.pronunciations)
          ? e.pronunciations.map((p: any) => p?.text).filter(Boolean).slice(0, 2).join(' / ')
          : '';
        const defs: string[] = [];
        const examples: string[] = [];
        if (Array.isArray(e?.senses)) {
          for (const s of e.senses.slice(0, 4)) {
            if (s?.definition) defs.push(stripEmailsW69(s.definition));
            if (Array.isArray(s?.examples)) {
              for (const ex of s.examples.slice(0, 1)) if (typeof ex === 'string') examples.push(stripEmailsW69(ex));
            }
            if (Array.isArray(s?.subsenses)) {
              for (const ss of s.subsenses.slice(0, 2)) {
                if (ss?.definition) defs.push(stripEmailsW69(ss.definition));
                if (Array.isArray(ss?.examples)) {
                  for (const ex of ss.examples.slice(0, 1)) if (typeof ex === 'string') examples.push(stripEmailsW69(ex));
                }
              }
            }
          }
        }
        const syns = Array.isArray(e?.synonyms) ? e.synonyms.filter((x: any) => typeof x === 'string').slice(0, 5).join(', ') : '';
        const summary = [
          ipas ? `Pronúncia (IPA): ${ipas}.` : '',
          defs.length ? `Sentidos: ${defs.slice(0, 5).join('; ')}.` : '',
          examples.length ? `Exemplo em português: "${examples[0]}"` : '',
          syns ? `Sinônimos: ${syns}.` : '',
        ].filter(Boolean).join(' ').slice(0, 950);
        return {
          id: `freedict_pt_${encodeURIComponent(word)}_${idx}`,
          title: pos ? `${data?.word || word} (${pos})` : String(data?.word || word),
          summary: summary || `Entrada lexical em português para "${word}".`,
          authors: ['Free Dictionary API (PT)'],
          published: '',
          landingUrl: `https://dicionario-aberto.net/dict.html?word=${encodeURIComponent(word)}`,
          keywords: ['Dicionário', 'Português', 'Fonética', 'IPA', pos].filter(Boolean),
          journal: 'Free Dictionary API (Português)',
        };
      });
      res.json({ totalCount: items.length, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Free Dictionary API (PT).' });
    }
  });

  const ptDiseaseToCid10W74: Array<[string, string]> = [
    ['dengue', 'A90'],
    ['diabetes', 'E11'],
    ['hipertensao', 'I10'],
    ['hipertensão', 'I10'],
    ['asma', 'J45'],
    ['depressao', 'F32'],
    ['depressão', 'F32'],
    ['ansiedade', 'F41'],
    ['gripe', 'J11'],
    ['pneumonia', 'J18'],
    ['enxaqueca', 'G43'],
    ['anemia', 'D64'],
    ['tuberculose', 'A15'],
    ['hanseniase', 'A30'],
    ['hanseníase', 'A30'],
    ['malaria', 'B50'],
    ['malária', 'B50'],
    ['hepatite', 'B19'],
    ['hiv', 'B20'],
    ['obesidade', 'E66'],
    ['epilepsia', 'G40'],
    ['alzheimer', 'G30'],
    ['parkinson', 'G20'],
    ['infarto', 'I21'],
    ['avc', 'I64'],
    ['artrite', 'M06'],
    ['osteoporose', 'M81'],
    ['catarata', 'H25'],
    ['glaucoma', 'H40'],
    ['covid', 'U07.1'],
    ['chikungunya', 'A92.0'],
    ['zika', 'A92.8'],
    ['febre amarela', 'A95'],
    ['cancer', 'C80'],
    ['câncer', 'C80'],
  ];

  const makeMedlinePlusCid10Handler = (lang: 'en' | 'es', routeId: string, label: string) =>
    async (req: express.Request, res: express.Response) => {
      try {
        const rawQ = String(req.body?.queryText || '').trim().slice(0, 100);
        const lowerQ = rawQ.toLowerCase();
        let cidCode = 'A90';
        const cidMatch = rawQ.match(/\b([A-TV-Z][0-9]{2}(?:\.[0-9A-Z]{1,4})?)\b/i);
        if (cidMatch) {
          cidCode = cidMatch[1].toUpperCase();
        } else if (rawQ) {
          const hit = ptDiseaseToCid10W74.find(([k]) => lowerQ.includes(k));
          if (hit) {
            cidCode = hit[1];
          } else {
            try {
              const ctRes = await fetch(
                `https://clinicaltables.nlm.nih.gov/api/icd10cm/v3/search?sf=code,name&terms=${encodeURIComponent(rawQ)}&maxList=1`,
                { headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' } },
              );
              if (ctRes.ok) {
                const ctData = await ctRes.json();
                const firstCode = ctData?.[3]?.[0]?.[0];
                if (typeof firstCode === 'string' && firstCode.trim()) cidCode = firstCode.trim();
              }
            } catch {
              // keep default fallback
            }
          }
        }
        const url = new URL('https://connect.medlineplus.gov/service');
        url.searchParams.set('mainSearchCriteria.v.cs', '2.16.840.1.113883.6.90');
        url.searchParams.set('mainSearchCriteria.v.c', cidCode);
        url.searchParams.set('knowledgeResponseType', 'application/json');
        if (lang === 'es') url.searchParams.set('informationRecipient.languageCode.c', 'es');
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        const upstream = await fetch(url.toString(), {
          signal: controller.signal,
          headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
        });
        clearTimeout(timeout);
        if (!upstream.ok) {
          return res.status(502).json({ totalCount: 0, items: [], error: `${label} retornou HTTP ${upstream.status}` });
        }
        const data = await upstream.json();
        const entries: any[] = Array.isArray(data?.feed?.entry) ? data.feed.entry : [];
        const items = entries.slice(0, 12).map((e, idx) => {
          const title = stripEmailsW69(e?.title?._value || `CID-10 ${cidCode}`);
          const summary = stripEmailsW69(stripTagsW74(e?.summary?._value || '')).slice(0, 950);
          const link = typeof e?.link?.[0]?.href === 'string' && /^https?:\/\//i.test(e.link[0].href)
            ? e.link[0].href
            : `https://medlineplus.gov/search/?query=${encodeURIComponent(cidCode)}`;
          return {
            id: `${routeId}_${cidCode}_${idx}`,
            title: `CID-10 ${cidCode} — ${title}`,
            summary: summary || `Resumo clínico MedlinePlus Connect para o código CID-10 ${cidCode}.`,
            authors: ['NLM / MedlinePlus Connect'],
            published: String(e?.updated?._value || '').slice(0, 10),
            landingUrl: link,
            keywords: ['CID-10', 'ICD-10', 'Doenças', 'MedlinePlus', cidCode],
            journal: label,
          };
        });
        res.json({ totalCount: items.length, items });
      } catch {
        res.status(502).json({ totalCount: 0, items: [], error: `Falha ao consultar ${label}.` });
      }
    };

  app.post('/api/repos/medlineplus_cid10', makeMedlinePlusCid10Handler('en', 'medlineplus_cid10', 'MedlinePlus Connect (NLM) — Doenças por CID-10'));
  app.post('/api/repos/medlineplus_cid10_es', makeMedlinePlusCid10Handler('es', 'medlineplus_cid10_es', 'MedlinePlus Connect (ES) — Doenças por CID-10'));

  app.post('/api/repos/mydisease_info', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().slice(0, 100) || 'dengue';
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const from = (page - 1) * perPage;
      const url = new URL('https://mydisease.info/v1/query');
      url.searchParams.set('q', q);
      url.searchParams.set('size', String(perPage));
      url.searchParams.set('from', String(from));
      url.searchParams.set('fields', 'mondo,disease_ontology,icdo,disgenet');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url.toString(), {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `MyDisease.info retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const hits: any[] = Array.isArray(data?.hits) ? data.hits : [];
      const items = hits.map((h, idx) => {
        const id = String(h?._id || `md_${from + idx}`).trim();
        const doObj = h?.disease_ontology || {};
        const mondoObj = h?.mondo || {};
        const name = stripEmailsW69(doObj?.name || mondoObj?.label || id);
        const def = stripEmailsW69(String(doObj?.def || mondoObj?.definition || '').replace(/\s*\[url:.*$/i, '').replace(/^"|"$/g, ''));
        const xrefs = doObj?.xrefs || mondoObj?.xrefs || {};
        const icd10 = Array.isArray(xrefs?.icd10cm) ? xrefs.icd10cm.join(', ') : (typeof xrefs?.icd10cm === 'string' ? xrefs.icd10cm : '');
        const icd10Raw = Array.isArray(xrefs?.icd10) ? xrefs.icd10.join(', ') : (typeof xrefs?.icd10 === 'string' ? xrefs.icd10 : '');
        const doid = typeof doObj?.doid === 'string' ? doObj.doid : '';
        const summary = [
          def,
          icd10 || icd10Raw ? `CID-10 / ICD-10: ${[icd10, icd10Raw].filter(Boolean).join(', ')}.` : '',
          doid ? `DOID: ${doid}.` : '',
        ].filter(Boolean).join(' ').slice(0, 950);
        return {
          id: `mydisease_${id}`,
          title: `${name} (${id})`,
          summary: summary || `Registro integrado de doença no MyDisease.info (${id}).`,
          authors: ['MyDisease.info / BioThings'],
          published: '',
          landingUrl: doid
            ? `https://disease-ontology.org/?id=${encodeURIComponent(doid)}`
            : `https://monarchinitiative.org/disease/${encodeURIComponent(id)}`,
          keywords: ['Doenças', 'CID-10', 'MONDO', 'DOID', 'Biomedicina', icd10 || icd10Raw].filter(Boolean).slice(0, 6),
          journal: 'MyDisease.info — Enciclopédia de Doenças & CID',
        };
      });
      res.json({ totalCount: Number(data?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar MyDisease.info.' });
    }
  });

  app.post('/api/repos/open_targets_diseases', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().slice(0, 100) || 'dengue';
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const gql = {
        query: 'query SearchDiseases($q: String!, $index: Int!, $size: Int!) { search(queryString: $q, entityNames: ["disease"], page: { index: $index, size: $size }) { total hits { id name description } } }',
        variables: { q, index: page - 1, size: perPage },
      };
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://api.platform.opentargets.org/api/v4/graphql', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
        body: JSON.stringify(gql),
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `Open Targets retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const hits: any[] = Array.isArray(data?.data?.search?.hits) ? data.data.search.hits : [];
      const items = hits.map((h, idx) => {
        const id = String(h?.id || `ot_${idx}`).trim();
        const name = stripEmailsW69(h?.name || id);
        const desc = stripEmailsW69(h?.description || '');
        return {
          id: `opentargets_${id}`,
          title: `${name} (${id})`,
          summary: desc.slice(0, 950) || `Doença e associação terapêutica catalogada no Open Targets Platform (${id}).`,
          authors: ['EMBL-EBI / Open Targets Platform'],
          published: '',
          landingUrl: `https://platform.opentargets.org/disease/${encodeURIComponent(id)}`,
          keywords: ['Doenças', 'Genômica', 'Alvos Terapêuticos', 'Open Targets', id],
          journal: 'Open Targets Platform — Doenças & Alvos',
        };
      });
      res.json({ totalCount: Number(data?.data?.search?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Open Targets Platform.' });
    }
  });

  const makeOls4DiseaseHandler = (ontology: string, routeId: string, label: string, defaultQuery: string, topicTag: string) =>
    async (req: express.Request, res: express.Response) => {
      try {
        const q = String(req.body?.queryText || '').trim().slice(0, 100) || defaultQuery;
        const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
        const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
        const url = new URL('https://www.ebi.ac.uk/ols4/api/search');
        url.searchParams.set('q', q);
        url.searchParams.set('ontology', ontology);
        url.searchParams.set('rows', String(perPage));
        url.searchParams.set('start', String((page - 1) * perPage));
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        const upstream = await fetch(url.toString(), {
          signal: controller.signal,
          headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
        });
        clearTimeout(timeout);
        if (!upstream.ok) {
          return res.status(502).json({ totalCount: 0, items: [], error: `${label} retornou HTTP ${upstream.status}` });
        }
        const data = await upstream.json();
        const docs: any[] = Array.isArray(data?.response?.docs) ? data.response.docs : [];
        const items = docs.map((d, idx) => {
          const shortForm = String(d?.short_form || `${ontology}_${idx}`).trim();
          const title = stripEmailsW69(d?.label || shortForm);
          const desc = Array.isArray(d?.description) ? stripEmailsW69(d.description.join(' ')) : stripEmailsW69(d?.description || '');
          const syn = Array.isArray(d?.related_synonyms) ? d.related_synonyms.filter(Boolean).slice(0, 4).join(', ') : '';
          const iri = typeof d?.iri === 'string' ? d.iri : '';
          return {
            id: `${routeId}_${shortForm}`,
            title: `${title} (${shortForm})`,
            summary: [desc, syn ? `Sinônimos: ${syn}.` : ''].filter(Boolean).join(' ').slice(0, 950) || `Termo de doença registrado na ontologia ${ontology.toUpperCase()} (${shortForm}).`,
            authors: ['EMBL-EBI OLS4'],
            published: '',
            landingUrl: iri
              ? `https://www.ebi.ac.uk/ols4/ontologies/${encodeURIComponent(ontology)}/classes?iri=${encodeURIComponent(iri)}`
              : `https://www.ebi.ac.uk/ols4/ontologies/${encodeURIComponent(ontology)}`,
            keywords: ['Doenças', 'Ontologia', topicTag, 'EMBL-EBI', shortForm].filter(Boolean),
            journal: label,
          };
        });
        res.json({ totalCount: Number(data?.response?.numFound || items.length), items });
      } catch {
        res.status(502).json({ totalCount: 0, items: [], error: `Falha ao consultar ${label}.` });
      }
    };

  app.post('/api/repos/ols4_doid', makeOls4DiseaseHandler('doid', 'ols4_doid', 'Human Disease Ontology (DOID / EMBL-EBI)', 'dengue', 'DOID'));
  app.post('/api/repos/ols4_mondo', makeOls4DiseaseHandler('mondo', 'ols4_mondo', 'Mondo Disease Ontology (Monarch / EMBL-EBI)', 'diabetes', 'MONDO'));
  app.post('/api/repos/ols4_ordo', makeOls4DiseaseHandler('ordo', 'ols4_ordo', 'Orphanet Rare Disease Ontology (ORDO / EMBL-EBI)', 'anemia', 'ORDO'));

  let orphadataCacheW74: { ts: number; list: Array<{ code: string; term: string }> } | null = null;
  app.post('/api/repos/orphadata_cid', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 100);
      const page = Math.max(1, Math.min(100, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      if (!orphadataCacheW74 || Date.now() - orphadataCacheW74.ts > 3600_000) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        const upstream = await fetch('https://api.orphadata.com/rd-cross-referencing/orphacodes', {
          signal: controller.signal,
          headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
        });
        clearTimeout(timeout);
        if (!upstream.ok) {
          return res.status(502).json({ totalCount: 0, items: [], error: `Orphadata retornou HTTP ${upstream.status}` });
        }
        const data = await upstream.json();
        const raw: any[] = Array.isArray(data?.data?.results) ? data.data.results : [];
        orphadataCacheW74 = {
          ts: Date.now(),
          list: raw.map((r) => ({
            code: String(r?.ORPHAcode || '').trim(),
            term: stripEmailsW69(r?.['Preferred term'] || ''),
          })).filter((x) => x.code && x.term),
        };
      }
      const list = orphadataCacheW74.list;
      const filtered = q
        ? list.filter((x) => `${x.code} ${x.term}`.toLowerCase().includes(q))
        : list;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((x) => ({
        id: `orphadata_${x.code}`,
        title: `${x.term} (ORPHA:${x.code})`,
        summary: `Doença rara catalogada no Orphadata / Orphanet com referências cruzadas para CID-10, CID-11 e OMIM (código ORPHA:${x.code}).`,
        authors: ['Orphadata / Orphanet'],
        published: '',
        landingUrl: `https://www.orpha.net/en/disease/detail/${encodeURIComponent(x.code)}`,
        keywords: ['Doenças Raras', 'Orphanet', 'CID-10', 'CID-11', `ORPHA:${x.code}`],
        journal: 'Orphadata — Doenças Raras & Referências CID',
      }));
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Orphadata.' });
    }
  });

  // =========================================================================
  // WAVE 75: +12 free, keyless scholarly/biomedical/lexical open APIs
  // =========================================================================
  app.post('/api/repos/opencitations_index', async (req, res) => {
    try {
      const rawQ = String(req.body?.queryText || '').trim().slice(0, 120);
      const doiMatch = rawQ.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i);
      const doi = doiMatch ? doiMatch[0] : '10.1186/1756-8722-6-59';
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(`https://api.opencitations.net/index/v2/citations/doi:${encodeURIComponent(doi)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `OpenCitations Index v2 retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data) ? data : [];
      const totalCount = list.length;
      const start = (page - 1) * perPage;
      const items = list.slice(start, start + perPage).map((r, idx) => {
        const citingStr = String(r?.citing || '').trim();
        const cDoiMatch = citingStr.match(/doi:(\S+)/i);
        const cDoi = cDoiMatch ? cDoiMatch[1] : '';
        const oci = String(r?.oci || `oci_${start + idx}`).trim();
        const creation = String(r?.creation || '').slice(0, 10);
        return {
          id: `opencit_${oci}`,
          title: cDoi ? `Citação: doi:${cDoi}` : `Registro de citação OCI ${oci}`,
          summary: stripEmailsW69(`Artigo que cita o DOI ${doi}. Identificadores citantes: ${citingStr || oci}. Data de publicação: ${creation || '—'}. Intervalo (timespan): ${r?.timespan || '—'}.`),
          authors: ['OpenCitations Index v2'],
          published: creation,
          doi: cDoi || undefined,
          landingUrl: cDoi ? `https://doi.org/${cDoi}` : `https://opencitations.net/index/api/v2/citations/doi:${encodeURIComponent(doi)}`,
          keywords: ['Citações', 'Bibliometria', 'OpenCitations', 'DOI'],
          journal: 'OpenCitations Index v2',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar OpenCitations Index v2.' });
    }
  });

  app.post('/api/repos/dicionario_aberto_suffix', async (req, res) => {
    try {
      const rawQ = String(req.body?.queryText || '').trim().toLowerCase().replace(/[^a-zà-ÿ]/gi, '').slice(0, 32);
      const term = rawQ.length >= 2 ? rawQ : 'logia';
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(`https://api.dicionario-aberto.net/suffix/${encodeURIComponent(term)}`, {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `Dicionário Aberto (Sufixo) retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data) ? data : [];
      const totalCount = list.length;
      const start = (page - 1) * perPage;
      const items = list.slice(start, start + perPage).map((r, idx) => {
        const word = stripEmailsW69(r?.word || `${term}_${start + idx}`);
        const preview = stripEmailsW69(stripTagsW74(r?.preview || ''));
        return {
          id: `dicio_suffix_${encodeURIComponent(word)}_${start + idx}`,
          title: word,
          summary: preview || `Verbete terminado em "-${term}" no Dicionário Aberto.`,
          authors: ['Dicionário Aberto'],
          published: '',
          landingUrl: `https://dicionario-aberto.net/dict.html?word=${encodeURIComponent(word.toLowerCase())}`,
          keywords: ['Dicionário', 'Português', 'Sufixo', term],
          journal: 'Dicionário Aberto (PT) — Busca por Sufixo',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Dicionário Aberto (Sufixo).' });
    }
  });

  const makeFreeDictLangHandler = (lang: 'en' | 'es', routeId: string, label: string, defaultWord: string) =>
    async (req: express.Request, res: express.Response) => {
      try {
        const rawQ = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 60);
        const word = (rawQ.split(/\s+/)[0] || defaultWord).replace(/[^a-zà-ÿ-]/gi, '') || defaultWord;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        const upstream = await fetch(`https://freedictionaryapi.com/api/v1/entries/${lang}/${encodeURIComponent(word)}`, {
          signal: controller.signal,
          headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
        });
        clearTimeout(timeout);
        if (!upstream.ok) return res.json({ totalCount: 0, items: [] });
        const data = await upstream.json();
        const entries: any[] = Array.isArray(data?.entries) ? data.entries : [];
        const items = entries.slice(0, 12).map((e, idx) => {
          const pos = stripEmailsW69(e?.partOfSpeech || '');
          const ipas = Array.isArray(e?.pronunciations)
            ? e.pronunciations.map((p: any) => p?.text).filter(Boolean).slice(0, 2).join(' / ')
            : '';
          const defs: string[] = [];
          if (Array.isArray(e?.senses)) {
            for (const s of e.senses.slice(0, 5)) {
              if (s?.definition) defs.push(stripEmailsW69(s.definition));
            }
          }
          const syns = Array.isArray(e?.synonyms) ? e.synonyms.filter((x: any) => typeof x === 'string').slice(0, 5).join(', ') : '';
          const summary = [
            ipas ? `Pronúncia (IPA): ${ipas}.` : '',
            defs.length ? `Definições: ${defs.join('; ')}.` : '',
            syns ? `Sinônimos: ${syns}.` : '',
          ].filter(Boolean).join(' ').slice(0, 950);
          return {
            id: `${routeId}_${encodeURIComponent(word)}_${idx}`,
            title: pos ? `${data?.word || word} (${pos})` : String(data?.word || word),
            summary: summary || `Entrada lexical para "${word}".`,
            authors: [label],
            published: '',
            landingUrl: `https://freedictionaryapi.com/`,
            keywords: ['Dicionário', lang.toUpperCase(), 'Lexicografia', pos].filter(Boolean),
            journal: label,
          };
        });
        res.json({ totalCount: items.length, items });
      } catch {
        res.status(502).json({ totalCount: 0, items: [], error: `Falha ao consultar ${label}.` });
      }
    };

  app.post('/api/repos/freedict_en', makeFreeDictLangHandler('en', 'freedict_en', 'Free Dictionary API (Inglês Acadêmico)', 'science'));
  app.post('/api/repos/freedict_es', makeFreeDictLangHandler('es', 'freedict_es', 'Free Dictionary API (Espanhol Acadêmico)', 'ciencia'));

  app.post('/api/repos/datamuse_lexicon', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().slice(0, 80) || 'science';
      const page = Math.max(1, Math.min(20, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(`https://api.datamuse.com/words?ml=${encodeURIComponent(q)}&max=60`, {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `Datamuse retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data) ? data : [];
      const totalCount = list.length;
      const start = (page - 1) * perPage;
      const items = list.slice(start, start + perPage).map((r, idx) => {
        const word = stripEmailsW69(r?.word || `term_${start + idx}`);
        const tags = Array.isArray(r?.tags) ? r.tags.slice(0, 4).join(', ') : '';
        return {
          id: `datamuse_${encodeURIComponent(word)}_${start + idx}`,
          title: word,
          summary: `Termo semanticamente relacionado a "${q}" no Datamuse. Pontuação de relevância: ${r?.score ?? '—'}.${tags ? ` Etiquetas: ${tags}.` : ''}`,
          authors: ['Datamuse API'],
          published: '',
          landingUrl: `https://www.onelook.com/?w=${encodeURIComponent(word)}`,
          keywords: ['Léxico', 'Sinônimos', 'Datamuse', q],
          journal: 'Datamuse — Léxico & Termos Relacionados',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Datamuse.' });
    }
  });

  app.post('/api/repos/mygene_info', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().slice(0, 100) || 'BRCA1';
      const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const from = (page - 1) * perPage;
      const url = new URL('https://mygene.info/v3/query');
      url.searchParams.set('q', q);
      url.searchParams.set('size', String(perPage));
      url.searchParams.set('from', String(from));
      url.searchParams.set('fields', 'symbol,name,entrezgene,summary,type_of_gene,taxid');
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch(url.toString(), {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `MyGene.info retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const hits: any[] = Array.isArray(data?.hits) ? data.hits : [];
      const items = hits.map((h, idx) => {
        const id = String(h?.entrezgene || h?._id || `g_${from + idx}`).trim();
        const symbol = stripEmailsW69(h?.symbol || id);
        const name = stripEmailsW69(h?.name || symbol);
        const summary = stripEmailsW69(h?.summary || `Gene catalogado no MyGene.info (Entrez: ${id}, TaxID: ${h?.taxid ?? '—'}, tipo: ${h?.type_of_gene || '—'}).`).slice(0, 950);
        return {
          id: `mygene_${id}_${idx}`,
          title: `${symbol} — ${name}`,
          summary,
          authors: ['MyGene.info / BioThings'],
          published: '',
          landingUrl: `https://www.ncbi.nlm.nih.gov/gene/${encodeURIComponent(id)}`,
          keywords: ['Genética', 'Biologia Molecular', 'MyGene.info', symbol, h?.type_of_gene].filter(Boolean),
          journal: 'MyGene.info — Anotação Integrada de Genes',
        };
      });
      res.json({ totalCount: Number(data?.total || items.length), items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar MyGene.info.' });
    }
  });

  const makeOpenTargetsEntityHandler = (entity: 'target' | 'drug', routeId: string, label: string, defaultQuery: string, pathSeg: string) =>
    async (req: express.Request, res: express.Response) => {
      try {
        const q = String(req.body?.queryText || '').trim().slice(0, 100) || defaultQuery;
        const page = Math.max(1, Math.min(50, Number(req.body?.page) || 1));
        const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
        const gql = {
          query: `query SearchOT($q: String!, $index: Int!, $size: Int!) { search(queryString: $q, entityNames: ["${entity}"], page: { index: $index, size: $size }) { total hits { id name description } } }`,
          variables: { q, index: page - 1, size: perPage },
        };
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 12000);
        const upstream = await fetch('https://api.platform.opentargets.org/api/v4/graphql', {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
          body: JSON.stringify(gql),
        });
        clearTimeout(timeout);
        if (!upstream.ok) {
          return res.status(502).json({ totalCount: 0, items: [], error: `${label} retornou HTTP ${upstream.status}` });
        }
        const data = await upstream.json();
        const hits: any[] = Array.isArray(data?.data?.search?.hits) ? data.data.search.hits : [];
        const items = hits.map((h, idx) => {
          const id = String(h?.id || `${routeId}_${idx}`).trim();
          const name = stripEmailsW69(h?.name || id);
          const desc = stripEmailsW69(h?.description || '');
          return {
            id: `${routeId}_${id}`,
            title: `${name} (${id})`,
            summary: desc.slice(0, 950) || `Entidade registrada no Open Targets Platform (${id}).`,
            authors: ['EMBL-EBI / Open Targets Platform'],
            published: '',
            landingUrl: `https://platform.opentargets.org/${pathSeg}/${encodeURIComponent(id)}`,
            keywords: ['Open Targets', 'Biomedicina', entity === 'target' ? 'Genes' : 'Fármacos', id],
            journal: label,
          };
        });
        res.json({ totalCount: Number(data?.data?.search?.total || items.length), items });
      } catch {
        res.status(502).json({ totalCount: 0, items: [], error: `Falha ao consultar ${label}.` });
      }
    };

  app.post('/api/repos/open_targets_targets', makeOpenTargetsEntityHandler('target', 'ot_target', 'Open Targets Platform — Genes & Alvos Biológicos', 'BRCA1', 'target'));
  app.post('/api/repos/open_targets_drugs', makeOpenTargetsEntityHandler('drug', 'ot_drug', 'Open Targets Platform — Fármacos & Moléculas', 'aspirin', 'drug'));

  app.post('/api/repos/ols4_ncit', makeOls4DiseaseHandler('ncit', 'ols4_ncit', 'NCI Thesaurus Oncology Ontology (NCIT / EMBL-EBI)', 'melanoma', 'NCIT'));
  app.post('/api/repos/ols4_hp', makeOls4DiseaseHandler('hp', 'ols4_hp', 'Human Phenotype Ontology (HPO / EMBL-EBI)', 'fever', 'HPO'));
  app.post('/api/repos/ols4_so', makeOls4DiseaseHandler('so', 'ols4_so', 'Sequence Ontology (SO / EMBL-EBI)', 'mutation', 'SO'));

  app.post('/api/repos/disease_sh_countries', async (req, res) => {
    try {
      const q = String(req.body?.queryText || '').trim().toLowerCase().slice(0, 80);
      const page = Math.max(1, Math.min(30, Number(req.body?.page) || 1));
      const perPage = Math.max(1, Math.min(25, Number(req.body?.perPage) || 12));
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);
      const upstream = await fetch('https://disease.sh/v3/covid-19/countries?sort=cases', {
        signal: controller.signal,
        headers: { Accept: 'application/json', 'User-Agent': 'AcademicoApp/1.0' },
      });
      clearTimeout(timeout);
      if (!upstream.ok) {
        return res.status(502).json({ totalCount: 0, items: [], error: `Disease.sh retornou HTTP ${upstream.status}` });
      }
      const data = await upstream.json();
      const list: any[] = Array.isArray(data) ? data : [];
      const filtered = q
        ? list.filter((c) => `${c?.country || ''} ${c?.continent || ''} ${c?.countryInfo?.iso2 || ''} ${c?.countryInfo?.iso3 || ''}`.toLowerCase().includes(q))
        : list;
      const totalCount = filtered.length;
      const start = (page - 1) * perPage;
      const items = filtered.slice(start, start + perPage).map((c, idx) => {
        const name = stripEmailsW69(c?.country || `country_${start + idx}`);
        const continent = stripEmailsW69(c?.continent || '');
        const iso = String(c?.countryInfo?.iso3 || name).trim();
        const cases = Number(c?.cases || 0).toLocaleString('pt-BR');
        const deaths = Number(c?.deaths || 0).toLocaleString('pt-BR');
        const rec = Number(c?.recovered || 0).toLocaleString('pt-BR');
        const dt = c?.updated ? new Date(Number(c.updated)).toISOString().slice(0, 10) : '';
        return {
          id: `diseasesh_${iso}`,
          title: `${name} — Vigilância COVID-19`,
          summary: `Dados epidemiológicos acumulados (Disease.sh) para ${name}${continent ? ` (${continent})` : ''}. Casos: ${cases}. Óbitos: ${deaths}. Recuperados: ${rec}.`,
          authors: ['Disease.sh'],
          published: dt,
          landingUrl: 'https://disease.sh/docs/',
          keywords: ['Epidemiologia', 'COVID-19', 'Saúde Pública', 'Disease.sh', continent].filter(Boolean),
          journal: 'Disease.sh — Vigilância Global COVID-19',
        };
      });
      res.json({ totalCount, items });
    } catch {
      res.status(502).json({ totalCount: 0, items: [], error: 'Falha ao consultar Disease.sh.' });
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
