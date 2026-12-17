import type { Article, DataSourceMode } from './academico';
import type { DuplicateReason } from '../utils/duplicateChecker';
import type { AppearanceTheme } from './theme';

export const APP_UPDATE_CYCLE = 'WAD.08';

export type ExtensionCategory =
  | 'search-engine'
  | 'importer'
  | 'security'
  | 'verification'
  | 'citation'
  | 'ui';

export type ExtensionId =
  | 'ext_search_scholar'
  | 'ext_search_scielo'
  | 'ext_search_openalex'
  | 'ext_search_epmc'
  | 'ext_search_doaj'
  | 'ext_search_crossref'
  | 'ext_search_arxiv'
  | 'ext_search_zenodo'
  | 'ext_search_plos'
  | 'ext_search_hal'
  | 'ext_realtime_unified'
  | 'ext_duplicate_bots'
  | 'ext_scholar_importer'
  | 'ext_citations_abnt'
  | 'ext_link_guard'
  | 'ext_robots_txt'
  | 'ext_theme_switcher'
  | 'ext_archive_ai_shield'
  | 'ext_wikimedia_anti_copy';

export interface ExtensionDefinition {
  id: ExtensionId;
  name: string;
  description: string;
  version: string;
  category: ExtensionCategory;
  required: boolean;
  defaultEnabled: boolean;
  repoMode?: DataSourceMode;
}

export interface ExtensionAppOverride {
  name?: string;
  description?: string;
  version?: string;
  customConfig?: Record<string, unknown>;
}

export interface CustomEditableApp {
  id: string;
  name: string;
  description: string;
  version: string;
  category: ExtensionCategory;
  enabled: boolean;
  configJson: Record<string, unknown>;
  updatedAt: string;
}

export interface AdminSystemSettings {
  version: string;
  strictBootGate: boolean;
  simulateBootFailure: boolean;
  realtimeStreamingUnified: boolean;
  realtimeFirestoreSync: boolean;
  autoRunDuplicateBotsOnLoad: boolean;
  autoOpenAccessOnlyDefault: boolean;
  defaultDataSource: DataSourceMode;
  defaultTheme: AppearanceTheme;
  unifiedMaxPerRepo: number;
  externalRedirectPrefix: string;
  extensionStates: Record<ExtensionId, boolean>;
  extensionOverrides?: Partial<Record<ExtensionId, ExtensionAppOverride>>;
  customExtensionApps?: CustomEditableApp[];
  updatedAt: string;
  updatedByEmail?: string;
}

export type ExtensionBootStatus = 'loading' | 'ready' | 'blocked';

export interface ExtensionLoadDiagnostic {
  id: ExtensionId;
  name: string;
  enabled: boolean;
  loaded: boolean;
  statusText: string;
}

export interface DuplicateClusterItem {
  article: Article;
  completenessScore: number;
  isRecommendedPrimary: boolean;
}

export interface DuplicateCluster {
  clusterId: string;
  reason: DuplicateReason | 'Similaridade de Título';
  similarityPercent: number;
  primaryArticleId: string;
  items: DuplicateClusterItem[];
}

export interface DuplicateBotReport {
  scannedAt: string;
  totalArticlesScanned: number;
  exactBotMatches: number;
  semanticBotMatches: number;
  clusters: DuplicateCluster[];
  totalRedundantDocs: number;
}

export interface UpdateCycleEntry {
  id: string;
  title: string;
  description: string;
  cycle: string;
  status: 'ativo' | 'verificado';
}

export const WAD08_CHANGELOG: UpdateCycleEntry[] = [
  {
    id: 'WAD.08.1AY.01',
    title: 'Importação & Exibição Unificada em Tempo Real',
    description:
      'Aprimoramento do sistema de importação de artigos e exibição em tempo real usando o campo unificado de busca para consultar todos os buscadores de repositórios simultaneamente.',
    cycle: 'WAD.08',
    status: 'ativo',
  },
  {
    id: 'WAD.08.PY.01',
    title: 'Sistema Modular de Extensões',
    description:
      'Implementação do registro central de extensões de repositórios e recursos acadêmicos que podem ser ativados ou desativados dinamicamente pelo administrador.',
    cycle: 'WAD.08',
    status: 'ativo',
  },
  {
    id: 'WAD.08.GJ.01',
    title: 'Regra de Bloqueio de Boot Sem Extensões',
    description:
      'Validação obrigatória na inicialização: o site permanece bloqueado e não abre suas páginas caso o runtime de extensões não seja carregado e verificado com sucesso.',
    cycle: 'WAD.08',
    status: 'verificado',
  },
  {
    id: 'WAD.08.HM.01',
    title: 'Robôs de Verificação de Duplicatas no BD',
    description:
      'Robôs automatizados que auditam o banco de dados Firestore por DOI, OpenAlex ID, PMID, UID, URL e similaridade semântica de títulos com saneamento seguro.',
    cycle: 'WAD.08',
    status: 'ativo',
  },
  {
    id: 'WAD.08.H0.01',
    title: 'Centralização Total na Página do Administrador',
    description:
      'Consolidação de extensões, robôs anti-duplicatas, parâmetros de busca em tempo real, importação e preferências globais na Página do Administrador.',
    cycle: 'WAD.08',
    status: 'verificado',
  },
  {
    id: 'WAD.08.6S.01',
    title: 'Ciclo de Updates Versão WAD.08',
    description:
      'Publicação e rastreabilidade completa do pacote de atualizações acadêmicas e administrativas versão WAD.08.',
    cycle: 'WAD.08',
    status: 'verificado',
  },
  {
    id: 'WAD.08.R9.02',
    title: 'Escudo Anti-Wayback Machine & Anti-Chatbots (Exceto Gemini e DeepSeek)',
    description:
      'Extensão configurável para bloquear arquivamento pelo Internet Archive / Wayback Machine e bloquear crawlers de chatbots de IA, liberando exclusivamente Gemini e DeepSeek.',
    cycle: 'WAD.08',
    status: 'ativo',
  },
  {
    id: 'WAD.08.T2.02',
    title: 'Camadas Iniciais Anti-Wayback e Anti-Rastreadores Wikimedia',
    description:
      'Camadas iniciais em robots.txt, cabeçalhos HTTP (X-Robots-Tag noarchive / TDM-Reservation) e metatags contra Wayback Machine e rastreadores da Wikipédia e Wikimedia Foundation.',
    cycle: 'WAD.08',
    status: 'verificado',
  },
  {
    id: 'WAD.08.B9.02',
    title: 'Adequação Integral às Normas da LGPD (Lei nº 13.709/2018)',
    description:
      'Consentimento opt-in real para cookies não essenciais, portabilidade de dados em JSON (Art. 18, V), revogação/eliminação imediata e transparência no cadastro e Política de Privacidade.',
    cycle: 'WAD.08',
    status: 'verificado',
  },
  {
    id: 'WAD.08.NM.02',
    title: 'Extensão Anti-Cópia Wikipédia & Wikimedia Foundation',
    description:
      'Extensão dedicada para impedir raspagem automatizada e cópia direta de artigos pela Wikipédia e Wikimedia Foundation, preservando citações acadêmicas autorizadas.',
    cycle: 'WAD.08',
    status: 'ativo',
  },
  {
    id: 'WAD.08.6S.02',
    title: 'Ciclo de Updates Versão WAD.08 (Lote 02)',
    description:
      'Consolidação e verificação das atualizações de privacidade LGPD, proteção anti-arquivo/chatbots e escudo anti-Wikimedia da série WAD.08.',
    cycle: 'WAD.08',
    status: 'verificado',
  },
];

export const EXTENSION_REGISTRY: ExtensionDefinition[] = [
  {
    id: 'ext_search_scholar',
    name: 'Buscador Google Acadêmico',
    description: 'Pesquisa direta e federada integrada ao Google Acadêmico com suporte a operadores avançados.',
    version: '2.4.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'scholar',
  },
  {
    id: 'ext_search_scielo',
    name: 'Buscador SciELO Oficial',
    description: 'Índice SciELO Brasil, Chile, Espanha e SciELO Livros com PDFs diretos e metadados JATS.',
    version: '2.1.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'scielo',
  },
  {
    id: 'ext_search_openalex',
    name: 'Buscador OpenAlex (250M+)',
    description: 'Grafo científico global com contagem de citações, trabalhos relacionados e acesso aberto.',
    version: '3.0.1',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'global',
  },
  {
    id: 'ext_search_epmc',
    name: 'Buscador Europe PMC / PubMed',
    description: 'Literatura biomédica e ciências da vida via Europe PMC, PubMed Central e pre-prints.',
    version: '1.9.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'epmc',
  },
  {
    id: 'ext_search_doaj',
    name: 'Buscador DOAJ Open Access',
    description: 'Diretório de periódicos revisados por pares de acesso aberto em múltiplos idiomas.',
    version: '1.7.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'doaj',
  },
  {
    id: 'ext_search_crossref',
    name: 'Buscador Crossref DOI',
    description: 'Registro oficial de DOIs, referências bibliográficas em tempo real e metadados de editoras.',
    version: '2.2.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'crossref',
  },
  {
    id: 'ext_search_arxiv',
    name: 'Buscador arXiv Pre-prints',
    description: 'Pre-prints de Física, Matemática, Computação, IA e Biologia Quantitativa via Atom proxy.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'arxiv',
  },
  {
    id: 'ext_search_zenodo',
    name: 'Buscador Zenodo / CERN OpenAIRE',
    description: 'Publicações europeias de ciência aberta, relatórios técnicos e artigos depositados no CERN.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'zenodo',
  },
  {
    id: 'ext_search_plos',
    name: 'Buscador PLOS Open Science',
    description: 'Periódicos revisados por pares da Public Library of Science (PLOS ONE, Biology, Medicine).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'plos',
  },
  {
    id: 'ext_search_hal',
    name: 'Buscador HAL Science Ouverte',
    description: 'Arquivo aberto multidisciplinar internacional com artigos, teses e PDFs integrais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'hal',
  },
  {
    id: 'ext_realtime_unified',
    name: 'Streaming em Tempo Real na Busca Unificada',
    description: 'Exibe resultados progressivamente na tela conforme cada buscador responde, com sincronia ao vivo no BD.',
    version: '1.2.0',
    category: 'importer',
    required: true,
    defaultEnabled: true,
  },
  {
    id: 'ext_duplicate_bots',
    name: 'Robôs de Verificação Anti-Duplicatas',
    description: 'Bots automáticos para detectar e higienizar artigos repetidos no banco de dados Firestore.',
    version: '1.5.0',
    category: 'verification',
    required: false,
    defaultEnabled: true,
  },
  {
    id: 'ext_scholar_importer',
    name: 'Detector e Importador Bibliográfico',
    description: 'Importação automática a partir de links do Google Acadêmico, BibTeX, RIS, CSV e DOIs.',
    version: '2.0.0',
    category: 'importer',
    required: false,
    defaultEnabled: true,
  },
  {
    id: 'ext_citations_abnt',
    name: 'Gerador Multi-Normas de Citações',
    description: 'Geração em 1 clique para ABNT NBR 6023, APA, Vancouver, Chicago, MLA, IEEE, BibTeX, LaTeX (\\bibitem) e RIS.',
    version: '2.4.0',
    category: 'citation',
    required: false,
    defaultEnabled: true,
  },
  {
    id: 'ext_link_guard',
    name: 'Proteção de Links Externos (RV Guard)',
    description:
      'Prefixa links externos com URL configurável (padrão wazzimagiygg.com/rv/?uid=), permitindo alterar o endereço ou desativar o redirecionamento.',
    version: '1.5.0',
    category: 'security',
    required: false,
    defaultEnabled: true,
  },
  {
    id: 'ext_robots_txt',
    name: 'Buscador & Verificador robots.txt',
    description: 'Consulta arquivos robots.txt, sitemaps e regras de indexação de repositórios e do site cientifico.wazzimagiygg.com.',
    version: '1.0.0',
    category: 'verification',
    required: false,
    defaultEnabled: true,
  },
  {
    id: 'ext_theme_switcher',
    name: 'Extensão de Aparência & Temas Clássicos',
    description:
      'Habilita os temas Windows 95, Windows XP, Windows ME, Google, Wikidiota (Wikiomite Foundation), Stardew Valley e Modo Manutenção além dos modos padrão.',
    version: '1.1.0',
    category: 'ui',
    required: false,
    defaultEnabled: true,
  },
  {
    id: 'ext_archive_ai_shield',
    name: 'Proteção Anti-Wayback Machine & Anti-Chatbots (Exceto Gemini/DeepSeek)',
    description:
      'Bloqueia Wayback Machine (ia_archiver/archive.org) e crawlers/chatbots de IA (GPTBot, ClaudeBot, PerplexityBot, CCBot), permitindo apenas Google Gemini e DeepSeek.',
    version: '1.0.0',
    category: 'security',
    required: false,
    defaultEnabled: true,
  },
  {
    id: 'ext_wikimedia_anti_copy',
    name: 'Proteção Anti-Cópia Wikipédia & Wikimedia Foundation',
    description:
      'Bloqueia rastreadores Wikimedia/Pywikibot/Citoid/MediaWiki e previne cópia não autorizada do texto integral dos artigos pela Wikipédia e Wikimedia Foundation.',
    version: '1.0.0',
    category: 'security',
    required: false,
    defaultEnabled: true,
  },
];

export function createDefaultExtensionStates(): Record<ExtensionId, boolean> {
  const states = {} as Record<ExtensionId, boolean>;
  for (const ext of EXTENSION_REGISTRY) {
    states[ext.id] = ext.defaultEnabled;
  }
  return states;
}

export function createDefaultAdminSettings(): AdminSystemSettings {
  return {
    version: APP_UPDATE_CYCLE,
    strictBootGate: true,
    simulateBootFailure: false,
    realtimeStreamingUnified: true,
    realtimeFirestoreSync: true,
    autoRunDuplicateBotsOnLoad: true,
    autoOpenAccessOnlyDefault: false,
    defaultDataSource: 'unified',
    defaultTheme: 'light',
    unifiedMaxPerRepo: 5,
    externalRedirectPrefix: 'https://wazzimagiygg.com/rv/?uid=',
    extensionStates: createDefaultExtensionStates(),
    extensionOverrides: {},
    customExtensionApps: [],
    updatedAt: new Date().toISOString(),
  };
}
