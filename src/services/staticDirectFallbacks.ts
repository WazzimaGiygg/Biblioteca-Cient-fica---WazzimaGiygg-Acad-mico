import type { Article } from '../types/academico';
import { stripHtml } from '../utils/formatters';
import { fetchWithTimeout } from './backendAvailability';
import { isWikimediaUrl } from '../utils/contentProtection';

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

export async function runStaticDirectFallback(
  endpoint: string,
  queryText: string,
  page = 1,
  perPage = 10,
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
