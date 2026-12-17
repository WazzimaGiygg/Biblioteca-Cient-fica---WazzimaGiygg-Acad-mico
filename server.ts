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

    // Permitir leitura de /robots.txt, /sitemap.xml e endpoints administrativos de configuração
    if (
      reqPath === '/robots.txt' ||
      reqPath === '/sitemap.xml' ||
      reqPath === '/api/system/settings'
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
