import type { Article } from '../types/academico';
import type { DuplicateCluster, DuplicateClusterItem, DuplicateBotReport } from '../types/extensions';
import {
  normalizeScholarDoi,
  normalizeScholarOpenAlexId,
  normalizeScholarTitle,
  normalizeScholarUrl,
  type DuplicateReason,
} from '../utils/duplicateChecker';
import { archiveArticleAsDraft, deleteArticleDoc, fetchAllArticles } from './academicoService';

const PT_EN_STOPWORDS = new Set([
  'a', 'o', 'as', 'os', 'um', 'uma', 'uns', 'umas', 'de', 'da', 'do', 'das', 'dos',
  'em', 'no', 'na', 'nos', 'nas', 'para', 'por', 'com', 'sem', 'sob', 'sobre', 'e', 'ou',
  'the', 'an', 'of', 'in', 'on', 'at', 'for', 'with', 'and', 'or', 'to', 'from', 'by',
  'el', 'la', 'los', 'las', 'en', 'con', 'del', 'para', 'y', 'sobre',
]);

function tokenizeTitle(title: string): Set<string> {
  const normalized = normalizeScholarTitle(title);
  const tokens = normalized
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !PT_EN_STOPWORDS.has(w));
  return new Set(tokens);
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) {
    if (b.has(token)) intersection += 1;
  }
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function computeMetadataRichnessScore(art: Article): number {
  let score = 0;
  if (art.doi) score += 25;
  if (art.openAlexId) score += 15;
  if (art.oaPdfUrl) score += 12;
  if (art.description && art.description.length > 80) score += 15;
  if (art.formattedContent && art.formattedContent.length > 200) score += 15;
  if (art.authors && art.authors.length > 0) score += Math.min(10, art.authors.length * 3);
  if (art.journal) score += 5;
  if (art.status === 'published') score += 8;
  score += Math.min(20, Math.floor((art.views || 0) / 5));
  return score;
}

function buildRankedCluster(
  clusterId: string,
  members: Article[],
  reason: DuplicateReason | 'Similaridade de Título',
  similarityPercent: number,
): DuplicateCluster {
  const scored: DuplicateClusterItem[] = members
    .map((article) => ({
      article,
      completenessScore: computeMetadataRichnessScore(article),
      isRecommendedPrimary: false,
    }))
    .sort((a, b) => {
      if (b.completenessScore !== a.completenessScore) {
        return b.completenessScore - a.completenessScore;
      }
      const aTime = a.article.createdAt?.getTime() || Number.MAX_SAFE_INTEGER;
      const bTime = b.article.createdAt?.getTime() || Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });

  if (scored.length > 0) {
    scored[0].isRecommendedPrimary = true;
  }

  return {
    clusterId,
    reason,
    similarityPercent,
    primaryArticleId: scored[0]?.article.id || '',
    items: scored,
  };
}

/**
 * WAD.08.HM.01: Automated Database Duplicate Verification Bots
 * Bot 1: Exact identifier collision detector (DOI, OpenAlex ID, PMID, UID, Canonical URL, Exact Normalized Title)
 * Bot 2: Semantic token-similarity detector (>= 85% Jaccard overlap on significant words)
 */
export function runDuplicateBotsOverArticles(articles: Article[]): DuplicateBotReport {
  const clusters: DuplicateCluster[] = [];
  const clusteredArticleIds = new Set<string>();

  // Bot 1: Exact Key Collision Groups (DOI -> OpenAlex ID -> PMID -> Normalized Title -> URL -> UID)
  const keyGroups = new Map<
    string,
    { reason: DuplicateReason; articles: Article[] }
  >();

  const registerKey = (key: string, reason: DuplicateReason, art: Article) => {
    const existing = keyGroups.get(key);
    if (existing) {
      if (!existing.articles.some((a) => a.id === art.id)) {
        existing.articles.push(art);
      }
    } else {
      keyGroups.set(key, { reason, articles: [art] });
    }
  };

  for (const art of articles) {
    const doi = normalizeScholarDoi(art.doi);
    if (doi) registerKey(`doi:${doi}`, 'DOI', art);

    const oa = normalizeScholarOpenAlexId(art.openAlexId);
    if (oa) registerKey(`oa:${oa}`, 'OpenAlex ID', art);

    const pmid = (art.pmid || '').trim().toLowerCase();
    if (pmid) registerKey(`pmid:${pmid}`, 'PMID', art);

    const normTitle = normalizeScholarTitle(art.title);
    if (normTitle.length >= 8) registerKey(`title:${normTitle}`, 'Título', art);

    const url = normalizeScholarUrl(art.originalUrl);
    if (url) registerKey(`url:${url}`, 'URL', art);

    const uid = (art.uid || '').trim().toLowerCase();
    if (uid) registerKey(`uid:${uid}`, 'UID', art);
  }

  let exactBotMatches = 0;
  let clusterSeq = 1;

  for (const group of keyGroups.values()) {
    if (group.articles.length < 2) continue;
    const unclustered = group.articles.filter((a) => !clusteredArticleIds.has(a.id));
    if (unclustered.length < 2) continue;

    for (const art of unclustered) clusteredArticleIds.add(art.id);
    exactBotMatches += unclustered.length - 1;
    clusters.push(
      buildRankedCluster(`bot-exact-${clusterSeq++}`, unclustered, group.reason, 100),
    );
  }

  // Bot 2: Semantic Title Similarity (>= 85% Jaccard similarity among remaining docs)
  const remaining = articles.filter((a) => !clusteredArticleIds.has(a.id));
  const tokenMap = new Map<string, Set<string>>();
  for (const art of remaining) {
    tokenMap.set(art.id, tokenizeTitle(art.title));
  }

  let semanticBotMatches = 0;
  const visitedSemantic = new Set<string>();

  for (let i = 0; i < remaining.length; i += 1) {
    const base = remaining[i];
    if (visitedSemantic.has(base.id)) continue;
    const baseTokens = tokenMap.get(base.id);
    if (!baseTokens || baseTokens.size < 4) continue;

    const clusterMembers: Article[] = [base];
    let minSim = 1;

    for (let j = i + 1; j < remaining.length; j += 1) {
      const other = remaining[j];
      if (visitedSemantic.has(other.id)) continue;
      const otherTokens = tokenMap.get(other.id);
      if (!otherTokens || otherTokens.size < 4) continue;

      const sim = jaccardSimilarity(baseTokens, otherTokens);
      if (sim >= 0.85) {
        clusterMembers.push(other);
        visitedSemantic.add(other.id);
        minSim = Math.min(minSim, sim);
      }
    }

    if (clusterMembers.length >= 2) {
      visitedSemantic.add(base.id);
      semanticBotMatches += clusterMembers.length - 1;
      clusters.push(
        buildRankedCluster(
          `bot-semantic-${clusterSeq++}`,
          clusterMembers,
          'Similaridade de Título',
          Math.round(minSim * 100),
        ),
      );
    }
  }

  const totalRedundantDocs = clusters.reduce((acc, c) => acc + Math.max(0, c.items.length - 1), 0);

  return {
    scannedAt: new Date().toISOString(),
    totalArticlesScanned: articles.length,
    exactBotMatches,
    semanticBotMatches,
    clusters,
    totalRedundantDocs,
  };
}

export async function scanFirestoreForDuplicates(): Promise<DuplicateBotReport> {
  const articles = await fetchAllArticles();
  return runDuplicateBotsOverArticles(articles);
}

export async function cleanupDuplicateArticle(
  articleId: string,
  action: 'delete' | 'archive',
): Promise<void> {
  if (action === 'archive') {
    await archiveArticleAsDraft(articleId);
  } else {
    await deleteArticleDoc(articleId);
  }
}

export async function cleanupDuplicateCluster(
  cluster: DuplicateCluster,
  action: 'delete' | 'archive',
): Promise<number> {
  const redundant = cluster.items.filter((it) => it.article.id !== cluster.primaryArticleId);
  let processed = 0;
  for (const item of redundant) {
    await cleanupDuplicateArticle(item.article.id, action);
    processed += 1;
  }
  return processed;
}

export async function cleanupAllDuplicateClusters(
  report: DuplicateBotReport,
  action: 'delete' | 'archive',
): Promise<number> {
  let totalProcessed = 0;
  for (const cluster of report.clusters) {
    totalProcessed += await cleanupDuplicateCluster(cluster, action);
  }
  return totalProcessed;
}
