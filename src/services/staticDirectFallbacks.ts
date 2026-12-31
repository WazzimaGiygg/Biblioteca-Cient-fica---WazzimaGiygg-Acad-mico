import type { Article } from '../types/academico';
import { stripHtml } from '../utils/formatters';
import { fetchWithTimeout } from './backendAvailability';
import { isWikimediaUrl } from '../utils/contentProtection';
import { matchesAuthorName } from '../utils/scholarQuery';

export interface StaticFallbackItem {
  id: string;
  doi?: string;
  title: string;
  summary: string;
  authors: string[];
  published: string;
  landingUrl: string;
  keywords?: string[];
  journal?: string;
}

export interface StaticFallbackResponse {
  totalCount: number;
  items: StaticFallbackItem[];
}

const STATIC_FALLBACK_ENDPOINT_SET = new Set<string>([
  '/api/repos/medlineplus_cid10',
  '/api/repos/medlineplus_cid10_es',
  '/api/repos/mydisease_info',
  '/api/repos/orphadata_cid',
  '/api/repos/opencitations_index',
  '/api/repos/brasilapi_isbn',
  '/api/repos/openlibrary_isbn',
  '/api/repos/hathitrust_isbn',
  '/api/repos/hathitrust_issn',
  '/api/repos/nlm_catalog_issn',
  '/api/repos/europepmc_issn',
  '/api/repos/ols4_doid',
  '/api/repos/ols4_mondo',
  '/api/repos/ols4_ordo',
  '/api/repos/unifunec_sfs_crossref',
  '/api/repos/unifunec_rfc_oai',
  '/api/repos/unifunec_rfce_oai',
  '/api/repos/unifunec_forum_oai',
  '/api/repos/unifunec_sempex_oai',
  '/api/repos/unifunec_educ_oai',
  '/api/repos/unifunec_rfco_oai',
  '/api/repos/unifunec_rfcn_oai',
  '/api/repos/unifunec_asae_oai',
  '/api/repos/unifunec_ajof_oai',
  '/api/repos/unifunec_asp_oai',
  '/api/repos/unifunec_openalex',
  '/api/repos/unifunec_saude_openalex',
  '/api/repos/unifunec_sociais_openalex',
  '/api/repos/unifunec_vida_openalex',
  '/api/repos/unifunec_fisicas_openalex',
  '/api/repos/unifunec_oasisbr',
  '/api/repos/unifunec_epmc',
]);

export const STATIC_FALLBACK_MODE_IDS = new Set<string>([
  'medlineplus_cid10',
  'medlineplus_cid10_es',
  'mydisease_info',
  'orphadata_cid',
  'opencitations_index',
  'brasilapi_isbn',
  'openlibrary_isbn',
  'hathitrust_isbn',
  'hathitrust_issn',
  'nlm_catalog_issn',
  'europepmc_issn',
  'ols4_doid',
  'ols4_mondo',
  'ols4_ordo',
  'unifunec_sfs_crossref',
  'unifunec_rfc_oai',
  'unifunec_rfce_oai',
  'unifunec_forum_oai',
  'unifunec_sempex_oai',
  'unifunec_educ_oai',
  'unifunec_rfco_oai',
  'unifunec_rfcn_oai',
  'unifunec_asae_oai',
  'unifunec_ajof_oai',
  'unifunec_asp_oai',
  'unifunec_openalex',
  'unifunec_saude_openalex',
  'unifunec_sociais_openalex',
  'unifunec_vida_openalex',
  'unifunec_fisicas_openalex',
  'unifunec_oasisbr',
  'unifunec_epmc',
]);

export function hasStaticDirectFallback(endpoint: string): boolean {
  return STATIC_FALLBACK_ENDPOINT_SET.has(endpoint);
}

function stripCidPrefix(raw: string): string {
  return raw.replace(/^(?:cid|icd)(?:-?1[01](?:-cm)?)?[:\s-]*/i, '').trim();
}

function extractIsbn(raw: string): string | null {
  const cleaned = raw.replace(/^(?:isbn(?:-?1[03])?[:\s]*)/i, '').replace(/[-\s]/g, '').toUpperCase();
  if (/^\d{13}$/.test(cleaned) || /^\d{9}[\dX]$/.test(cleaned)) return cleaned;
  const match = raw.match(/\b(97[89][-\s]?(?:\d[-\s]?){9}\d|(?:\d[-\s]?){9}[\dX])\b/i);
  return match ? match[1].replace(/[-\s]/g, '').toUpperCase() : null;
}

function extractIssn(raw: string): string | null {
  const cleaned = raw.replace(/^(?:[ep]?issn[:\s]*)/i, '').trim().toUpperCase();
  const m = cleaned.match(/\b(\d{4})-?(\d{3}[\dX])\b/);
  return m ? `${m[1]}-${m[2]}` : null;
}

function safeStr(val: unknown): string {
  return typeof val === 'string' ? val.trim() : '';
}

function sanitizeText(val: string): string {
  return stripHtml(val).replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '').trim();
}

function isSafeHttpUrl(url: string): boolean {
  return /^https?:\/\//i.test(url) && !isWikimediaUrl(url) && !/archive\.org/i.test(url);
}

const PT_DISEASE_TO_CID10: Array<[string, string]> = [
  ['diabetes', 'E11'],
  ['dengue', 'A90'],
  ['hipertens', 'I10'],
  ['asma', 'J45'],
  ['pneumonia', 'J18'],
  ['depress', 'F32'],
  ['ansiedad', 'F41'],
  ['anemia', 'D64'],
  ['tuberculos', 'A15'],
  ['chikungunya', 'A92.0'],
  ['zika', 'A92.5'],
  ['malaria', 'B54'],
  ['gripe', 'J11'],
  ['influenza', 'J11'],
  ['covid', 'U07.1'],
  ['cancer', 'C80'],
  ['neoplasia', 'C80'],
  ['avc', 'I64'],
  ['derrame', 'I64'],
  ['infarto', 'I21'],
  ['alzheimer', 'G30'],
  ['parkinson', 'G20'],
  ['obesidad', 'E66'],
  ['hepatit', 'B19'],
  ['renal', 'N18'],
];

async function fetchMedlinePlusCid10(
  rawQ: string,
  lang: 'en' | 'es',
  routeId: string,
  label: string,
): Promise<StaticFallbackResponse> {
  const stripped = stripCidPrefix(rawQ);
  if (!stripped) return { totalCount: 0, items: [] };
  const icdMatch = stripped.match(/\b([A-TV-Z][0-9][0-9A-Z](?:\.[0-9A-Z]{1,4})?)\b/i);
  let cidCode = icdMatch ? icdMatch[1].toUpperCase() : '';
  if (!cidCode) {
    const low = stripped.toLowerCase();
    const hit = PT_DISEASE_TO_CID10.find(([k]) => low.includes(k));
    if (hit) {
      cidCode = hit[1];
    } else {
      try {
        const ctRes = await fetchWithTimeout(
          `https://clinicaltables.nlm.nih.gov/api/icd10cm/v3/search?sf=code,name&terms=${encodeURIComponent(stripped)}&maxList=1`,
          { headers: { Accept: 'application/json' } },
          6000,
        );
        if (ctRes.ok) {
          const ctData = (await ctRes.json()) as unknown[];
          const rows = Array.isArray(ctData?.[3]) ? (ctData[3] as unknown[][]) : [];
          if (typeof rows?.[0]?.[0] === 'string') cidCode = rows[0][0].trim();
        }
      } catch {
        // ignore fallback lookup error
      }
    }
  }
  if (!cidCode) return { totalCount: 0, items: [] };

  const url = new URL('https://connect.medlineplus.gov/service');
  url.searchParams.set('mainSearchCriteria.v.cs', '2.16.840.1.113883.6.90');
  url.searchParams.set('mainSearchCriteria.v.c', cidCode);
  url.searchParams.set('knowledgeResponseType', 'application/json');
  if (lang === 'es') url.searchParams.set('informationRecipient.languageCode.c', 'es');

  const res = await fetchWithTimeout(url.toString(), { headers: { Accept: 'application/json' } }, 8000);
  if (!res.ok) return { totalCount: 0, items: [] };
  const data = (await res.json()) as {
    feed?: {
      entry?: Array<{
        title?: { _value?: string };
        summary?: { _value?: string };
        updated?: { _value?: string };
        link?: Array<{ href?: string }>;
      }>;
    };
  };
  const entries = Array.isArray(data?.feed?.entry) ? data.feed.entry : [];
  const items: StaticFallbackItem[] = entries.slice(0, 12).map((e, idx) => {
    const title = sanitizeText(e?.title?._value || `CID-10 ${cidCode}`);
    const summary = sanitizeText(e?.summary?._value || '').slice(0, 950);
    const rawLink = safeStr(e?.link?.[0]?.href);
    const landingUrl = isSafeHttpUrl(rawLink)
      ? rawLink
      : `https://medlineplus.gov/search/?query=${encodeURIComponent(cidCode)}`;
    return {
      id: `${routeId}_${cidCode}_${idx}`,
      title: `CID-10 ${cidCode} — ${title}`,
      summary: summary || `Resumo clínico MedlinePlus Connect para o código CID-10 ${cidCode}.`,
      authors: ['NLM / MedlinePlus Connect'],
      published: safeStr(e?.updated?._value).slice(0, 10),
      landingUrl,
      keywords: ['CID-10', 'ICD-10', 'Doenças', 'MedlinePlus', cidCode],
      journal: label,
    };
  });
  return { totalCount: items.length, items };
}

async function fetchMyDiseaseInfo(rawQ: string, page: number, perPage: number): Promise<StaticFallbackResponse> {
  const q = stripCidPrefix(rawQ);
  if (!q) return { totalCount: 0, items: [] };
  const from = (page - 1) * perPage;
  const url = new URL('https://mydisease.info/v1/query');
  url.searchParams.set('q', q);
  url.searchParams.set('size', String(perPage));
  url.searchParams.set('from', String(from));
  url.searchParams.set('fields', 'mondo,disease_ontology,icdo,disgenet');
  const res = await fetchWithTimeout(url.toString(), { headers: { Accept: 'application/json' } }, 8000);
  if (!res.ok) return { totalCount: 0, items: [] };
  const data = (await res.json()) as {
    total?: number;
    hits?: Array<{
      _id?: string;
      disease_ontology?: {
        name?: string;
        def?: string;
        doid?: string;
        xrefs?: { icd10cm?: string[] | string; icd10?: string[] | string };
      };
      mondo?: {
        label?: string;
        definition?: string;
        xrefs?: { icd10cm?: string[] | string; icd10?: string[] | string };
      };
    }>;
  };
  const hits = Array.isArray(data?.hits) ? data.hits : [];
  const items: StaticFallbackItem[] = hits.map((h, idx) => {
    const id = safeStr(h?._id) || `md_${from + idx}`;
    const doObj = h?.disease_ontology || {};
    const mondoObj = h?.mondo || {};
    const name = sanitizeText(doObj.name || mondoObj.label || id);
    const def = sanitizeText(String(doObj.def || mondoObj.definition || '').replace(/\s*\[url:.*$/i, '').replace(/^"|"$/g, ''));
    const xrefs = doObj.xrefs || mondoObj.xrefs || {};
    const icd10 = Array.isArray(xrefs.icd10cm) ? xrefs.icd10cm.join(', ') : safeStr(xrefs.icd10cm);
    const icd10Raw = Array.isArray(xrefs.icd10) ? xrefs.icd10.join(', ') : safeStr(xrefs.icd10);
    const doid = safeStr(doObj.doid);
    const summary = [
      def,
      icd10 || icd10Raw ? `CID-10 / ICD-10: ${[icd10, icd10Raw].filter(Boolean).join(', ')}.` : '',
      doid ? `DOID: ${doid}.` : '',
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 950);
    return {
      id: `mydisease_${id}`,
      title: `${name} (${id})`,
      summary: summary || `Registro integrado de doença no MyDisease.info (${id}).`,
      authors: ['MyDisease.info / BioThings'],
      published: '',
      landingUrl: doid
        ? `https://disease-ontology.org/?id=${encodeURIComponent(doid)}`
        : `https://monarchinitiative.org/disease/${encodeURIComponent(id)}`,
      keywords: ['Doenças', 'CID-10', 'MONDO', 'DOID', icd10 || icd10Raw].filter(Boolean).slice(0, 6),
      journal: 'MyDisease.info — Enciclopédia de Doenças & CID',
    };
  });
  return { totalCount: Number(data?.total || items.length), items };
}

let orphadataBrowserCache: Array<{ code: string; term: string }> | null = null;
async function fetchOrphadataCid(rawQ: string, page: number, perPage: number): Promise<StaticFallbackResponse> {
  const q = stripCidPrefix(rawQ).toLowerCase();
  if (!q) return { totalCount: 0, items: [] };
  if (!orphadataBrowserCache) {
    const res = await fetchWithTimeout(
      'https://api.orphadata.com/rd-cross-referencing/orphacodes',
      { headers: { Accept: 'application/json' } },
      8000,
    );
    if (!res.ok) return { totalCount: 0, items: [] };
    const data = (await res.json()) as {
      data?: { results?: Array<{ ORPHAcode?: string | number; 'Preferred term'?: string }> };
    };
    const raw = Array.isArray(data?.data?.results) ? data.data.results : [];
    orphadataBrowserCache = raw
      .map((r) => ({ code: String(r?.ORPHAcode || '').trim(), term: sanitizeText(r?.['Preferred term'] || '') }))
      .filter((x) => x.code && x.term);
  }
  const filtered = orphadataBrowserCache.filter((x) => `${x.code} ${x.term}`.toLowerCase().includes(q));
  const start = (page - 1) * perPage;
  const items: StaticFallbackItem[] = filtered.slice(start, start + perPage).map((x) => ({
    id: `orphadata_${x.code}`,
    title: `${x.term} (ORPHA:${x.code})`,
    summary: `Doença rara catalogada no Orphadata / Orphanet com referências cruzadas para CID-10 e CID-11 (ORPHA:${x.code}).`,
    authors: ['Orphadata / Orphanet'],
    published: '',
    landingUrl: `https://www.orpha.net/en/disease/detail/${encodeURIComponent(x.code)}`,
    keywords: ['Doenças Raras', 'Orphanet', 'CID-10', 'CID-11', `ORPHA:${x.code}`],
    journal: 'Orphadata — Doenças Raras & Referências CID',
  }));
  return { totalCount: filtered.length, items };
}

async function fetchOpenCitationsIndex(rawQ: string, page: number, perPage: number): Promise<StaticFallbackResponse> {
  const doiMatch = rawQ.match(/10\.\d{4,9}\/[-._;()/:A-Z0-9]+/i);
  if (!doiMatch) return { totalCount: 0, items: [] };
  const doi = doiMatch[0].replace(/[.,;)\]]+$/, '');
  const res = await fetchWithTimeout(
    `https://api.opencitations.net/index/v2/citations/doi:${encodeURIComponent(doi)}`,
    { headers: { Accept: 'application/json' } },
    8000,
  );
  if (!res.ok) return { totalCount: 0, items: [] };
  const list = (await res.json()) as Array<{ citing?: string; oci?: string; creation?: string; timespan?: string }>;
  if (!Array.isArray(list)) return { totalCount: 0, items: [] };
  const start = (page - 1) * perPage;
  const items: StaticFallbackItem[] = list.slice(start, start + perPage).map((r, idx) => {
    const citingStr = safeStr(r?.citing);
    const cDoi = citingStr.match(/doi:(\S+)/i)?.[1] || '';
    const oci = safeStr(r?.oci) || `oci_${start + idx}`;
    return {
      id: `opencit_${oci}`,
      title: cDoi ? `Citação: doi:${cDoi}` : `Registro de citação OCI ${oci}`,
      summary: sanitizeText(`Artigo que cita o DOI ${doi}. Identificadores citantes: ${citingStr || oci}.`),
      authors: ['OpenCitations Index v2'],
      published: safeStr(r?.creation).slice(0, 10),
      doi: cDoi || undefined,
      landingUrl: cDoi ? `https://doi.org/${cDoi}` : `https://opencitations.net/index/api/v2/citations/doi:${encodeURIComponent(doi)}`,
      keywords: ['Citações', 'Bibliometria', 'OpenCitations', 'DOI'],
      journal: 'OpenCitations Index v2',
    };
  });
  return { totalCount: list.length, items };
}

async function fetchBrasilApiIsbn(rawQ: string): Promise<StaticFallbackResponse> {
  const isbn = extractIsbn(rawQ);
  if (!isbn) return { totalCount: 0, items: [] };
  const res = await fetchWithTimeout(
    `https://brasilapi.com.br/api/isbn/v1/${encodeURIComponent(isbn)}`,
    { headers: { Accept: 'application/json' } },
    8000,
  );
  if (!res.ok) return { totalCount: 0, items: [] };
  const b = (await res.json()) as {
    isbn?: string;
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    synopsis?: string;
    year?: number | string;
    subjects?: string[];
  };
  if (!b?.title) return { totalCount: 0, items: [] };
  return {
    totalCount: 1,
    items: [
      {
        id: `brasilapi_${isbn}`,
        title: sanitizeText([b.title, b.subtitle].filter(Boolean).join(': ')),
        summary: sanitizeText(b.synopsis || `Livro catalogado por ISBN ${isbn} (${b.publisher || 'BrasilAPI'}).`).slice(0, 950),
        authors: Array.isArray(b.authors) ? b.authors.filter(Boolean) : [],
        published: b.year ? String(b.year).slice(0, 4) : '',
        landingUrl: `https://brasilapi.com.br/api/isbn/v1/${encodeURIComponent(isbn)}`,
        keywords: ['ISBN', isbn, ...(Array.isArray(b.subjects) ? b.subjects.slice(0, 4) : [])],
        journal: b.publisher || 'BrasilAPI ISBN (CBL)',
      },
    ],
  };
}

async function fetchOpenLibraryIsbn(rawQ: string): Promise<StaticFallbackResponse> {
  const isbn = extractIsbn(rawQ);
  if (!isbn) return { totalCount: 0, items: [] };
  const res = await fetchWithTimeout(
    `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&format=json&jscmd=data`,
    { headers: { Accept: 'application/json' } },
    8000,
  );
  if (!res.ok) return { totalCount: 0, items: [] };
  const data = (await res.json()) as Record<
    string,
    {
      title?: string;
      subtitle?: string;
      url?: string;
      publish_date?: string;
      authors?: Array<{ name?: string }>;
      publishers?: Array<{ name?: string }>;
      subjects?: Array<{ name?: string }>;
    }
  >;
  const entry = data?.[`ISBN:${isbn}`];
  if (!entry?.title) return { totalCount: 0, items: [] };
  const landingUrl = isSafeHttpUrl(safeStr(entry.url)) ? safeStr(entry.url) : `https://openlibrary.org/isbn/${isbn}`;
  return {
    totalCount: 1,
    items: [
      {
        id: `ol_isbn_${isbn}`,
        title: sanitizeText([entry.title, entry.subtitle].filter(Boolean).join(': ')),
        summary: `Registro bibliográfico Open Library para ISBN ${isbn}. Editora: ${entry.publishers?.[0]?.name || '—'}.`,
        authors: (entry.authors || []).map((a) => safeStr(a?.name)).filter(Boolean),
        published: safeStr(entry.publish_date).match(/\d{4}/)?.[0] || '',
        landingUrl,
        keywords: ['ISBN', isbn, ...(entry.subjects || []).map((s) => safeStr(s?.name)).filter(Boolean).slice(0, 4)],
        journal: 'Open Library (ISBN)',
      },
    ],
  };
}

async function fetchHathiTrustById(rawQ: string, kind: 'isbn' | 'issn'): Promise<StaticFallbackResponse> {
  const id = kind === 'isbn' ? extractIsbn(rawQ) : extractIssn(rawQ);
  if (!id) return { totalCount: 0, items: [] };
  const res = await fetchWithTimeout(
    `https://catalog.hathitrust.org/api/volumes/brief/${kind}/${encodeURIComponent(id)}.json`,
    { headers: { Accept: 'application/json' } },
    8000,
  );
  if (!res.ok) return { totalCount: 0, items: [] };
  const data = (await res.json()) as {
    records?: Record<
      string,
      { titles?: string[]; publishDates?: string[]; recordURL?: string }
    >;
  };
  const records = Object.entries(data?.records || {});
  const items: StaticFallbackItem[] = records.slice(0, 10).map(([recId, rec]) => {
    const rawUrl = safeStr(rec?.recordURL);
    return {
      id: `ht_${kind}_${recId}`,
      title: sanitizeText(rec?.titles?.[0] || `${kind.toUpperCase()} ${id}`),
      summary: `Registro catalográfico no HathiTrust Digital Library para ${kind.toUpperCase()} ${id}.`,
      authors: ['HathiTrust Digital Library'],
      published: safeStr(rec?.publishDates?.[0]).slice(0, 4),
      landingUrl: isSafeHttpUrl(rawUrl) ? rawUrl : `https://catalog.hathitrust.org/Record/${encodeURIComponent(recId)}`,
      keywords: [kind.toUpperCase(), id, 'HathiTrust'],
      journal: `HathiTrust (${kind.toUpperCase()})`,
    };
  });
  return { totalCount: items.length, items };
}

async function fetchNlmCatalogIssn(rawQ: string): Promise<StaticFallbackResponse> {
  const issn = extractIssn(rawQ);
  if (!issn) return { totalCount: 0, items: [] };
  const sRes = await fetchWithTimeout(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?db=nlmcatalog&term=${encodeURIComponent(`${issn}[ISSN]`)}&retmode=json&retmax=5`,
    { headers: { Accept: 'application/json' } },
    8000,
  );
  if (!sRes.ok) return { totalCount: 0, items: [] };
  const sData = (await sRes.json()) as { esearchresult?: { idlist?: string[] } };
  const ids = (sData?.esearchresult?.idlist || []).slice(0, 5);
  if (ids.length === 0) return { totalCount: 0, items: [] };
  const sumRes = await fetchWithTimeout(
    `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=nlmcatalog&id=${ids.join(',')}&retmode=json`,
    { headers: { Accept: 'application/json' } },
    8000,
  );
  if (!sumRes.ok) return { totalCount: 0, items: [] };
  const sumData = (await sumRes.json()) as {
    result?: Record<string, { title?: string; medlineta?: string; publicationyear?: string; publisher?: string }>;
  };
  const items: StaticFallbackItem[] = ids.map((id) => {
    const rec = sumData?.result?.[id] || {};
    return {
      id: `nlm_issn_${id}`,
      title: sanitizeText(rec.title || rec.medlineta || `ISSN ${issn}`),
      summary: `Periódico indexado no NLM Catalog (NCBI) com ISSN ${issn}. Editora: ${rec.publisher || '—'}.`,
      authors: ['NLM Catalog / NCBI'],
      published: safeStr(rec.publicationyear).slice(0, 4),
      landingUrl: `https://www.ncbi.nlm.nih.gov/nlmcatalog/${encodeURIComponent(id)}`,
      keywords: ['ISSN', issn, 'NLM', 'NCBI'],
      journal: 'NLM Catalog (ISSN)',
    };
  });
  return { totalCount: items.length, items };
}

async function fetchEuropePmcIssn(rawQ: string, perPage: number): Promise<StaticFallbackResponse> {
  const issn = extractIssn(rawQ);
  if (!issn) return { totalCount: 0, items: [] };
  const res = await fetchWithTimeout(
    `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=ISSN:${encodeURIComponent(issn)}&format=json&pageSize=${Math.min(10, perPage)}`,
    { headers: { Accept: 'application/json' } },
    8000,
  );
  if (!res.ok) return { totalCount: 0, items: [] };
  const data = (await res.json()) as {
    hitCount?: number;
    resultList?: {
      result?: Array<{
        id?: string;
        doi?: string;
        title?: string;
        authorString?: string;
        journalTitle?: string;
        pubYear?: string;
        abstractText?: string;
      }>;
    };
  };
  const list = data?.resultList?.result || [];
  const items: StaticFallbackItem[] = list.map((r, idx) => {
    const doi = safeStr(r.doi);
    const id = safeStr(r.id) || `${issn}_${idx}`;
    return {
      id: `epmc_issn_${id}`,
      doi: doi || undefined,
      title: sanitizeText(r.title || `Artigo ISSN ${issn}`),
      summary: sanitizeText(r.abstractText || `Artigo indexado no Europe PMC no periódico ISSN ${issn}.`).slice(0, 950),
      authors: safeStr(r.authorString).split(',').map((s) => s.trim()).filter(Boolean).slice(0, 6),
      published: safeStr(r.pubYear).slice(0, 4),
      landingUrl: doi ? `https://doi.org/${doi}` : `https://europepmc.org/search?query=ISSN:${encodeURIComponent(issn)}`,
      keywords: ['ISSN', issn, 'Europe PMC'],
      journal: safeStr(r.journalTitle) || `Europe PMC (${issn})`,
    };
  });
  return { totalCount: Number(data?.hitCount || items.length), items };
}

async function fetchOls4Ontology(
  ontology: 'doid' | 'mondo' | 'ordo',
  label: string,
  rawQ: string,
  page: number,
  perPage: number,
): Promise<StaticFallbackResponse> {
  const q = stripCidPrefix(rawQ);
  if (!q) return { totalCount: 0, items: [] };
  const url = new URL('https://www.ebi.ac.uk/ols4/api/search');
  url.searchParams.set('q', q);
  url.searchParams.set('ontology', ontology);
  url.searchParams.set('rows', String(perPage));
  url.searchParams.set('start', String((page - 1) * perPage));
  const res = await fetchWithTimeout(url.toString(), { headers: { Accept: 'application/json' } }, 8000);
  if (!res.ok) return { totalCount: 0, items: [] };
  const data = (await res.json()) as {
    response?: {
      numFound?: number;
      docs?: Array<{ short_form?: string; label?: string; description?: string[] | string; iri?: string }>;
    };
  };
  const docs = data?.response?.docs || [];
  const items: StaticFallbackItem[] = docs.map((d, idx) => {
    const sf = safeStr(d.short_form) || `${ontology}_${idx}`;
    const desc = Array.isArray(d.description) ? sanitizeText(d.description.join(' ')) : sanitizeText(safeStr(d.description));
    const iri = safeStr(d.iri);
    return {
      id: `ols4_${ontology}_${sf}`,
      title: `${sanitizeText(d.label || sf)} (${sf})`,
      summary: desc.slice(0, 950) || `Termo registrado na ontologia ${ontology.toUpperCase()} (${sf}).`,
      authors: ['EMBL-EBI OLS4'],
      published: '',
      landingUrl: iri
        ? `https://www.ebi.ac.uk/ols4/ontologies/${encodeURIComponent(ontology)}/classes?iri=${encodeURIComponent(iri)}`
        : `https://www.ebi.ac.uk/ols4/ontologies/${encodeURIComponent(ontology)}`,
      keywords: ['Doenças', 'Ontologia', ontology.toUpperCase(), sf],
      journal: label,
    };
  });
  return { totalCount: Number(data?.response?.numFound || items.length), items };
}

function reconstructOpenAlexAbstractDirect(inv: unknown): string {
  if (!inv || typeof inv !== 'object') return '';
  const words: string[] = [];
  for (const [token, positions] of Object.entries(inv as Record<string, unknown>)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (typeof pos === 'number' && pos >= 0 && pos < 1200) {
        words[pos] = token;
      }
    }
  }
  return words.filter(Boolean).join(' ').trim();
}

async function fetchOpenAlexDirectFallback(
  oaFilter: string,
  routeId: string,
  label: string,
  kw: string,
  rawQ: string,
  page: number,
  perPage: number,
  scope: 'all' | 'author' | 'title' | 'abstract',
  exactAuthor: boolean,
): Promise<StaticFallbackResponse> {
  const cleanQ = rawQ.replace(/^author:\s*/i, '').replace(/"/g, '').trim();
  const isAuthorMode = scope === 'author' && Boolean(cleanQ);
  const useExact = exactAuthor && isAuthorMode;
  const url = new URL('https://api.openalex.org/works');
  let effectiveFilter = oaFilter;
  if (scope === 'title' && cleanQ) {
    effectiveFilter = `${oaFilter},title.search:${cleanQ}`;
  } else if (scope === 'abstract' && cleanQ) {
    effectiveFilter = `${oaFilter},abstract.search:${cleanQ}`;
  }
  url.searchParams.set('filter', effectiveFilter);
  if (cleanQ && scope !== 'title' && scope !== 'abstract') {
    url.searchParams.set('search', cleanQ);
  }
  url.searchParams.set('sort', 'publication_year:desc');
  url.searchParams.set('per-page', String(useExact ? Math.max(perPage, 25) : perPage));
  url.searchParams.set('page', String(page));

  const res = await fetchWithTimeout(url.toString(), { headers: { Accept: 'application/json' } }, 12_000);
  if (!res.ok) return { totalCount: 0, items: [] };
  const data = (await res.json()) as {
    meta?: { count?: number };
    results?: Array<{
      id?: string;
      doi?: string;
      title?: string;
      publication_date?: string;
      publication_year?: number;
      abstract_inverted_index?: unknown;
      authorships?: Array<{ author?: { display_name?: string } }>;
      primary_location?: { landing_page_url?: string; source?: { display_name?: string } };
      concepts?: Array<{ display_name?: string }>;
    }>;
  };
  const docs = Array.isArray(data?.results) ? data.results : [];
  const mapped: StaticFallbackItem[] = docs.map((d, idx) => {
    const oaId = safeStr(d?.id || `${routeId}_${idx}`).replace('https://openalex.org/', '');
    const authors = Array.isArray(d?.authorships)
      ? d.authorships.map((a) => sanitizeText(safeStr(a?.author?.display_name))).filter(Boolean).slice(0, 10)
      : [];
    const rawLanding = safeStr(d?.primary_location?.landing_page_url || d?.doi || d?.id);
    const landingUrl = isSafeHttpUrl(rawLanding)
      ? rawLanding
      : `https://openalex.org/${encodeURIComponent(oaId)}`;
    const sourceName = sanitizeText(safeStr(d?.primary_location?.source?.display_name)) || label;
    const abs = sanitizeText(reconstructOpenAlexAbstractDirect(d?.abstract_inverted_index)).slice(0, 800);
    const topics = Array.isArray(d?.concepts)
      ? d.concepts.slice(0, 3).map((c) => sanitizeText(safeStr(c?.display_name))).filter(Boolean)
      : [];
    return {
      id: `${routeId}_${oaId.replace(/[^a-zA-Z0-9_-]/g, '_')}`,
      doi: typeof d?.doi === 'string' ? d.doi.replace(/^https?:\/\/doi\.org\//i, '') : undefined,
      title: sanitizeText(safeStr(d?.title) || label).slice(0, 260),
      summary: abs || [sourceName, d?.publication_year ? `(${d.publication_year})` : ''].filter(Boolean).join(' '),
      authors: authors.length ? authors : ['UNIFUNEC'],
      published: safeStr(d?.publication_date || (d?.publication_year ? String(d.publication_year) : '')).slice(0, 10),
      landingUrl,
      keywords: ['Santa Fé do Sul', 'UNIFUNEC', kw, ...topics].filter(Boolean).slice(0, 6),
      journal: sourceName,
    };
  });
  const items = useExact
    ? mapped.filter((it) => matchesAuthorName(it.authors, cleanQ, { exact: true })).slice(0, perPage)
    : isAuthorMode
      ? mapped.filter((it) => matchesAuthorName(it.authors, cleanQ, { exact: false })).slice(0, perPage)
      : mapped;
  return {
    totalCount: useExact ? items.length : Number(data?.meta?.count || items.length),
    items,
  };
}

async function fetchUnifunecCrossrefDirect(
  rawQ: string,
  page: number,
  perPage: number,
  scope: 'all' | 'author' | 'title' | 'abstract',
  exactAuthor: boolean,
): Promise<StaticFallbackResponse> {
  const cleanQ = rawQ.replace(/^author:\s*/i, '').replace(/"/g, '').trim();
  const isAuthorMode = scope === 'author' && Boolean(cleanQ);
  const useExact = exactAuthor && isAuthorMode;
  try {
    const url = new URL('https://api.crossref.org/works');
    url.searchParams.set('query.affiliation', 'Unifunec');
    if (isAuthorMode) {
      url.searchParams.set('query.author', cleanQ);
    } else if (scope === 'title' && cleanQ) {
      url.searchParams.set('query.title', cleanQ);
    } else if (cleanQ) {
      url.searchParams.set('query.bibliographic', cleanQ);
    }
    url.searchParams.set('rows', String(useExact ? Math.max(perPage, 25) : perPage));
    url.searchParams.set('offset', String((page - 1) * perPage));
    const res = await fetchWithTimeout(url.toString(), { headers: { Accept: 'application/json' } }, 10_000);
    if (res.ok) {
      const data = (await res.json()) as {
        message?: {
          'total-results'?: number;
          items?: Array<{
            DOI?: string;
            URL?: string;
            title?: string[];
            abstract?: string;
            author?: Array<{ given?: string; family?: string; name?: string }>;
            'container-title'?: string[];
            published?: { 'date-parts'?: number[][] };
          }>;
        };
      };
      const docs = Array.isArray(data?.message?.items) ? data.message.items : [];
      const mapped: StaticFallbackItem[] = docs.map((d, idx) => {
        const doi = safeStr(d?.DOI);
        const authors = Array.isArray(d?.author)
          ? d.author
              .map((a) => sanitizeText([a?.given, a?.family].filter(Boolean).join(' ') || safeStr(a?.name)))
              .filter(Boolean)
              .slice(0, 10)
          : [];
        const rawUrl = doi ? `https://doi.org/${doi}` : safeStr(d?.URL);
        const landingUrl = isSafeHttpUrl(rawUrl)
          ? rawUrl
          : `https://search.crossref.org/?q=${encodeURIComponent(cleanQ || 'Unifunec')}`;
        const parts = d?.published?.['date-parts']?.[0] || [];
        const published = parts.length
          ? `${parts[0]}${parts[1] ? `-${String(parts[1]).padStart(2, '0')}` : ''}${parts[2] ? `-${String(parts[2]).padStart(2, '0')}` : ''}`
          : '';
        const journal = sanitizeText(d?.['container-title']?.[0] || 'UNIFUNEC — Santa Fé do Sul');
        return {
          id: `unifunec_sfs_crossref_${(doi || `${page}_${idx}`).replace(/[^a-zA-Z0-9_-]/g, '_')}`,
          doi: doi || undefined,
          title: sanitizeText(d?.title?.[0] || 'UNIFUNEC — Santa Fé do Sul').slice(0, 260),
          summary: sanitizeText(d?.abstract || `${journal} · Afiliação UNIFUNEC / Santa Fé do Sul.`).slice(0, 800),
          authors: authors.length ? authors : ['UNIFUNEC'],
          published,
          landingUrl,
          keywords: ['Santa Fé do Sul', 'UNIFUNEC', 'Crossref'],
          journal,
        };
      });
      const items = useExact
        ? mapped.filter((it) => matchesAuthorName(it.authors, cleanQ, { exact: true })).slice(0, perPage)
        : mapped;
      if (items.length > 0 || cleanQ) {
        return {
          totalCount: useExact ? items.length : Number(data?.message?.['total-results'] || items.length),
          items,
        };
      }
    }
  } catch {
    // Fall back to OpenAlex institutional index if Crossref rate-limits (429) in browser
  }
  return fetchOpenAlexDirectFallback(
    'institutions.id:I4210156447',
    'unifunec_sfs_crossref',
    'UNIFUNEC — Santa Fé do Sul',
    'UNIFUNEC',
    rawQ,
    page,
    perPage,
    scope,
    exactAuthor,
  );
}

async function fetchUnifunecOasisbrDirect(
  rawQ: string,
  page: number,
  perPage: number,
  scope: 'all' | 'author' | 'title' | 'abstract',
  exactAuthor: boolean,
): Promise<StaticFallbackResponse> {
  const cleanQ = rawQ.replace(/^author:\s*/i, '').replace(/"/g, '').trim();
  const isAuthorMode = scope === 'author' && Boolean(cleanQ);
  const useExact = exactAuthor && isAuthorMode;
  const q = cleanQ || 'UNIFUNEC';
  const url = new URL('https://oasisbr.ibict.br/vufind/api/v1/search');
  url.searchParams.set('lookfor', q);
  if (isAuthorMode) {
    url.searchParams.set('type', 'Author');
  } else if (scope === 'title' && cleanQ) {
    url.searchParams.set('type', 'Title');
  }
  url.searchParams.set('limit', String(useExact ? Math.max(perPage, 20) : perPage));
  url.searchParams.set('page', String(page));

  const res = await fetchWithTimeout(url.toString(), { headers: { Accept: 'application/json' } }, 12_000);
  if (!res.ok) {
    return fetchOpenAlexDirectFallback(
      'institutions.id:I4210156447',
      'unifunec_oasisbr',
      'UNIFUNEC / FUNEC — OASISBR',
      'OASISBR',
      rawQ,
      page,
      perPage,
      scope,
      exactAuthor,
    );
  }
  const data = (await res.json()) as {
    resultCount?: number;
    records?: Array<{
      id?: string;
      title?: string;
      authors?: { primary?: Record<string, unknown>; secondary?: Record<string, unknown> };
      urls?: Array<{ url?: string }>;
      publicationDates?: string[];
      formats?: string[];
      subjects?: Array<string[] | string>;
      summary?: string[];
    }>;
  };
  const records = Array.isArray(data?.records) ? data.records : [];
  const mapped: StaticFallbackItem[] = records.map((rec, idx) => {
    const recId = safeStr(rec?.id) || `unifunec_oasisbr_${idx}`;
    const primary = rec?.authors?.primary && typeof rec.authors.primary === 'object' ? Object.keys(rec.authors.primary) : [];
    const secondary = rec?.authors?.secondary && typeof rec.authors.secondary === 'object' ? Object.keys(rec.authors.secondary) : [];
    const authors = [...primary, ...secondary].map((a) => sanitizeText(a)).filter(Boolean).slice(0, 8);
    const candidate = (rec?.urls || []).map((u) => safeStr(u?.url)).find((u) => isSafeHttpUrl(u));
    const landingUrl = candidate || `https://oasisbr.ibict.br/vufind/Record/${encodeURIComponent(recId)}`;
    const subjects = Array.isArray(rec?.subjects)
      ? rec.subjects.flat().map((s) => sanitizeText(String(s))).filter(Boolean).slice(0, 4)
      : [];
    const rawSummary = Array.isArray(rec?.summary) && rec.summary[0] ? sanitizeText(String(rec.summary[0])).slice(0, 800) : '';
    return {
      id: `unifunec_oasisbr_${recId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`,
      title: sanitizeText(safeStr(rec?.title) || 'UNIFUNEC / FUNEC — OASISBR').slice(0, 260),
      summary: rawSummary || ['UNIFUNEC / FUNEC — OASISBR', subjects.slice(0, 3).join('; ')].filter(Boolean).join(' · '),
      authors: authors.length ? authors : ['UNIFUNEC'],
      published: safeStr(rec?.publicationDates?.[0]).slice(0, 10),
      landingUrl,
      keywords: ['Santa Fé do Sul', 'UNIFUNEC', 'OASISBR', ...subjects.slice(0, 3)].slice(0, 6),
      journal: 'UNIFUNEC / FUNEC — OASISBR',
    };
  });
  const items = useExact
    ? mapped.filter((it) => matchesAuthorName(it.authors, cleanQ, { exact: true })).slice(0, perPage)
    : mapped;
  return {
    totalCount: useExact ? items.length : Number(data?.resultCount || items.length),
    items,
  };
}

async function fetchUnifunecEpmcDirect(
  rawQ: string,
  page: number,
  perPage: number,
  scope: 'all' | 'author' | 'title' | 'abstract',
  exactAuthor: boolean,
): Promise<StaticFallbackResponse> {
  const cleanQ = rawQ.replace(/^author:\s*/i, '').replace(/"/g, '').trim();
  const isAuthorMode = scope === 'author' && Boolean(cleanQ);
  const useExact = exactAuthor && isAuthorMode;
  const baseFilter = '(AFF:"UNIFUNEC" OR (AFF:"FUNEC" AND AFF:"Santa Fe do Sul"))';
  const query = !cleanQ
    ? baseFilter
    : isAuthorMode
      ? `(${baseFilter}) AND AUTH:"${cleanQ}"`
      : scope === 'title'
        ? `(${baseFilter}) AND TITLE:"${cleanQ}"`
        : scope === 'abstract'
          ? `(${baseFilter}) AND ABSTRACT:"${cleanQ}"`
          : `(${baseFilter}) AND (${cleanQ})`;
  const url = new URL('https://www.ebi.ac.uk/europepmc/webservices/rest/search');
  url.searchParams.set('query', query);
  url.searchParams.set('format', 'json');
  url.searchParams.set('pageSize', String(useExact ? Math.max(perPage, 25) : perPage));
  url.searchParams.set('page', String(page));

  const res = await fetchWithTimeout(url.toString(), { headers: { Accept: 'application/json' } }, 12_000);
  if (!res.ok) return { totalCount: 0, items: [] };
  const data = (await res.json()) as {
    hitCount?: number;
    resultList?: {
      result?: Array<{
        id?: string;
        source?: string;
        doi?: string;
        title?: string;
        authorString?: string;
        journalTitle?: string;
        pubYear?: string;
        abstractText?: string;
      }>;
    };
  };
  const docs = Array.isArray(data?.resultList?.result) ? data.resultList.result : [];
  const mapped: StaticFallbackItem[] = docs.map((r, idx) => {
    const id = safeStr(r?.id) || `epmc_${idx}`;
    const doi = safeStr(r?.doi);
    const authors = safeStr(r?.authorString).split(',').map((s) => sanitizeText(s)).filter(Boolean).slice(0, 10);
    return {
      id: `unifunec_epmc_${id}`,
      doi: doi || undefined,
      title: sanitizeText(safeStr(r?.title) || 'UNIFUNEC — Europe PMC').slice(0, 260),
      summary: sanitizeText(safeStr(r?.abstractText) || 'Publicação afiliada ao UNIFUNEC / FUNEC de Santa Fé do Sul via Europe PMC.').slice(0, 800),
      authors: authors.length ? authors : ['UNIFUNEC'],
      published: safeStr(r?.pubYear).slice(0, 4),
      landingUrl: doi
        ? `https://doi.org/${doi}`
        : `https://europepmc.org/article/${encodeURIComponent(safeStr(r?.source) || 'MED')}/${encodeURIComponent(id)}`,
      keywords: ['Santa Fé do Sul', 'UNIFUNEC', 'Europe PMC'],
      journal: sanitizeText(safeStr(r?.journalTitle)) || 'UNIFUNEC / FUNEC — Europe PMC',
    };
  });
  const items = useExact
    ? mapped.filter((it) => matchesAuthorName(it.authors, cleanQ, { exact: true })).slice(0, perPage)
    : mapped;
  return {
    totalCount: useExact ? items.length : Number(data?.hitCount || items.length),
    items,
  };
}

export async function runStaticDirectFallback(
  endpoint: string,
  queryText: string,
  page = 1,
  perPage = 10,
  scope: 'all' | 'author' | 'title' | 'abstract' = 'all',
  exactAuthor = false,
): Promise<StaticFallbackResponse | null> {
  try {
    switch (endpoint) {
      case '/api/repos/medlineplus_cid10':
        return await fetchMedlinePlusCid10(queryText, 'en', 'medlineplus_cid10', 'MedlinePlus Connect (NLM) — Doenças por CID-10');
      case '/api/repos/medlineplus_cid10_es':
        return await fetchMedlinePlusCid10(queryText, 'es', 'medlineplus_cid10_es', 'MedlinePlus Connect (ES) — Doenças por CID-10');
      case '/api/repos/mydisease_info':
        return await fetchMyDiseaseInfo(queryText, page, perPage);
      case '/api/repos/orphadata_cid':
        return await fetchOrphadataCid(queryText, page, perPage);
      case '/api/repos/opencitations_index':
        return await fetchOpenCitationsIndex(queryText, page, perPage);
      case '/api/repos/brasilapi_isbn':
        return await fetchBrasilApiIsbn(queryText);
      case '/api/repos/openlibrary_isbn':
        return await fetchOpenLibraryIsbn(queryText);
      case '/api/repos/hathitrust_isbn':
        return await fetchHathiTrustById(queryText, 'isbn');
      case '/api/repos/hathitrust_issn':
        return await fetchHathiTrustById(queryText, 'issn');
      case '/api/repos/nlm_catalog_issn':
        return await fetchNlmCatalogIssn(queryText);
      case '/api/repos/europepmc_issn':
        return await fetchEuropePmcIssn(queryText, perPage);
      case '/api/repos/ols4_doid':
        return await fetchOls4Ontology('doid', 'Human Disease Ontology (DOID / EMBL-EBI)', queryText, page, perPage);
      case '/api/repos/ols4_mondo':
        return await fetchOls4Ontology('mondo', 'Mondo Disease Ontology (Monarch / EMBL-EBI)', queryText, page, perPage);
      case '/api/repos/ols4_ordo':
        return await fetchOls4Ontology('ordo', 'Orphanet Rare Disease Ontology (ORDO / EMBL-EBI)', queryText, page, perPage);
      case '/api/repos/unifunec_sfs_crossref':
        return await fetchUnifunecCrossrefDirect(queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_rfc_oai':
        return await fetchOpenAlexDirectFallback('primary_location.source.id:S4210207605', 'unifunec_rfc_oai', 'UNIFUNEC Científica Multidisciplinar', 'Multidisciplinar', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_rfce_oai':
        return await fetchOpenAlexDirectFallback('primary_location.source.id:S4210184349', 'unifunec_rfce_oai', 'UNIFUNEC Ciências da Saúde e Biológicas', 'Saúde e Biológicas', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_forum_oai':
        return await fetchOpenAlexDirectFallback('primary_location.source.id:S4387286222', 'unifunec_forum_oai', 'Anais do Fórum de Iniciação Científica — UNIFUNEC', 'Iniciação Científica', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_sempex_oai':
        return await fetchOpenAlexDirectFallback('institutions.id:I4210156447,default.search:direito', 'unifunec_sempex_oai', 'Anais do SEMPEX — Direito (UNIFUNEC)', 'Direito', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_educ_oai':
        return await fetchOpenAlexDirectFallback('primary_location.source.id:S4210188426', 'unifunec_educ_oai', 'Revista FUNEC Científica — Educação', 'Educação', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_rfco_oai':
        return await fetchOpenAlexDirectFallback('primary_location.source.id:S4210204811', 'unifunec_rfco_oai', 'Revista FUNEC Científica — Odontologia', 'Odontologia', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_rfcn_oai':
        return await fetchOpenAlexDirectFallback('institutions.id:I4210156447,default.search:nutrição', 'unifunec_rfcn_oai', 'Revista FUNEC Científica — Nutrição', 'Nutrição', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_asae_oai':
        return await fetchOpenAlexDirectFallback('institutions.id:I4210156447,default.search:enfermagem', 'unifunec_asae_oai', 'Anais de Enfermagem — UNIFUNEC', 'Enfermagem', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_ajof_oai':
        return await fetchOpenAlexDirectFallback('institutions.id:I4210156447,default.search:odontologia', 'unifunec_ajof_oai', 'Anais de Odontologia — UNIFUNEC', 'Odontologia', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_asp_oai':
        return await fetchOpenAlexDirectFallback('institutions.id:I4210156447,default.search:psicologia', 'unifunec_asp_oai', 'Anais de Psicologia — UNIFUNEC', 'Psicologia', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_openalex':
        return await fetchOpenAlexDirectFallback('institutions.id:I4210156447', 'unifunec_openalex', 'UNIFUNEC — Produção Institucional (OpenAlex)', 'Institucional', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_saude_openalex':
        return await fetchOpenAlexDirectFallback('institutions.id:I4210156447,primary_topic.domain.id:4', 'unifunec_saude_openalex', 'UNIFUNEC — Ciências da Saúde (OpenAlex)', 'Ciências da Saúde', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_sociais_openalex':
        return await fetchOpenAlexDirectFallback('institutions.id:I4210156447,primary_topic.domain.id:2', 'unifunec_sociais_openalex', 'UNIFUNEC — Ciências Sociais e Humanas (OpenAlex)', 'Sociais e Humanas', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_vida_openalex':
        return await fetchOpenAlexDirectFallback('institutions.id:I4210156447,primary_topic.domain.id:1', 'unifunec_vida_openalex', 'UNIFUNEC — Ciências Biológicas e da Vida (OpenAlex)', 'Ciências da Vida', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_fisicas_openalex':
        return await fetchOpenAlexDirectFallback('institutions.id:I4210156447,primary_topic.domain.id:3', 'unifunec_fisicas_openalex', 'UNIFUNEC — Exatas e Engenharias (OpenAlex)', 'Exatas e Engenharias', queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_oasisbr':
        return await fetchUnifunecOasisbrDirect(queryText, page, perPage, scope, exactAuthor);
      case '/api/repos/unifunec_epmc':
        return await fetchUnifunecEpmcDirect(queryText, page, perPage, scope, exactAuthor);
      default:
        return null;
    }
  } catch {
    return { totalCount: 0, items: [] };
  }
}

export function mapFallbackItemsToArticles(
  data: StaticFallbackResponse,
  config: {
    idPrefix: string;
    sourceRepo: string;
    defaultJournal: string;
    defaultDesc: string;
    defaultLanguage: Article['language'];
    defaultType: Article['type'];
  },
): Article[] {
  return data.items.map((entry) => {
    const desc = stripHtml(entry.summary || '') || config.defaultDesc;
    const parsed = entry.published ? new Date(entry.published) : null;
    const pubDate = parsed && !Number.isNaN(parsed.getTime()) ? parsed : null;
    return {
      id: `${config.idPrefix}:${entry.id}`,
      uid: `${config.idPrefix}:${entry.id}`,
      title: stripHtml(entry.title),
      description: desc,
      content: `<p>${desc}</p>`,
      formattedContent: `<p>${desc}</p>`,
      originalUrl: entry.landingUrl,
      authors: entry.authors || [],
      students: [],
      type: config.defaultType,
      language: config.defaultLanguage,
      status: 'published',
      views: 0,
      shares: 0,
      citation: '',
      createdAt: pubDate,
      lastModified: pubDate,
      timestamp: pubDate,
      sources: [],
      keywords: entry.keywords,
      doi: entry.doi,
      journal: entry.journal || config.defaultJournal,
      isExternal: true,
      sourceRepo: config.sourceRepo,
    };
  });
}
