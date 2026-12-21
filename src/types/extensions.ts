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
  | 'ext_search_pubmed'
  | 'ext_search_bdtd'
  | 'ext_search_openaire'
  | 'ext_search_eric'
  | 'ext_search_datacite'
  | 'ext_search_osf'
  | 'ext_search_lareferencia'
  | 'ext_search_biorxiv'
  | 'ext_search_elife'
  | 'ext_search_clinicaltrials'
  | 'ext_search_nasa'
  | 'ext_search_worldbank'
  | 'ext_search_dryad'
  | 'ext_search_pmc'
  | 'ext_search_ncbibooks'
  | 'ext_search_harvard'
  | 'ext_search_gbif'
  | 'ext_search_chembl'
  | 'ext_search_undl'
  | 'ext_search_mitdspace'
  | 'ext_search_osti'
  | 'ext_search_usgs'
  | 'ext_search_biostudies'
  | 'ext_search_medlineplus'
  | 'ext_search_crossrefbooks'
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
    id: 'ext_search_pubmed',
    name: 'Buscador PubMed / NCBI',
    description: 'Base oficial MEDLINE e biomédica do NCBI (37M+ artigos) com PMIDs, DOIs e periódicos revisados.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'pubmed',
  },
  {
    id: 'ext_search_bdtd',
    name: 'Buscador BDTD Brasil (Teses & Dissertações)',
    description: 'Biblioteca Digital Brasileira de Teses e Dissertações (IBICT) reunindo mestrados e doutorados do Brasil.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'bdtd',
  },
  {
    id: 'ext_search_openaire',
    name: 'Buscador OpenAIRE (Ciência Aberta EU)',
    description: 'Grafo europeu de ciência aberta (150M+ publicações) integrando repositórios universitários e acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'openaire',
  },
  {
    id: 'ext_search_eric',
    name: 'Buscador ERIC (Educação & Pedagogia)',
    description: 'Repositório do Dept. de Educação dos EUA com artigos revisados por pares e PDFs integrais gratuitos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'eric',
  },
  {
    id: 'ext_search_datacite',
    name: 'Buscador DataCite Commons (DOI Global)',
    description: 'Registro internacional de DOIs para artigos científicos, relatórios técnicos, teses e dados de pesquisa.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'datacite',
  },
  {
    id: 'ext_search_osf',
    name: 'Buscador OSF Preprints (PsyArXiv / SocArXiv)',
    description: 'Rede de pre-prints multidisciplinar (Psicologia, Ciências Sociais, Educação, Direito e Ciência Aberta).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'osf',
  },
  {
    id: 'ext_search_lareferencia',
    name: 'Buscador LA Referencia (América Latina)',
    description: 'Rede latino-americana de repositórios abertos (Brasil, Argentina, Chile, Colômbia, México, Peru e mais).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'lareferencia',
  },
  {
    id: 'ext_search_biorxiv',
    name: 'Buscador bioRxiv / medRxiv Pre-prints',
    description: 'Pre-prints recentes de biologia, genética, neurociências, saúde pública e medicina clínica.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'biorxiv',
  },
  {
    id: 'ext_search_elife',
    name: 'Buscador eLife Sciences',
    description: 'Periódico científico aberto de alto impacto em biologia, neurociências e ciências biomédicas com PDFs diretos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'elife',
  },
  {
    id: 'ext_search_clinicaltrials',
    name: 'Buscador ClinicalTrials.gov (NIH)',
    description: 'Registro oficial do NIH com ensaios clínicos, protocolos médicos e pesquisas em saúde no mundo todo.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'clinicaltrials',
  },
  {
    id: 'ext_search_nasa',
    name: 'Buscador NASA NTRS (Aeroespacial)',
    description: 'Repositório técnico da NASA com artigos, relatórios de engenharia, física, climatologia e exploração espacial.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nasa',
  },
  {
    id: 'ext_search_worldbank',
    name: 'Buscador Banco Mundial (Economia)',
    description: 'Working papers, relatórios econômicos, educação, saúde e políticas públicas do Banco Mundial.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'worldbank',
  },
  {
    id: 'ext_search_dryad',
    name: 'Buscador Dryad (Dados Científicos)',
    description: 'Repositório aberto de conjuntos de dados revisados por pares associados a artigos científicos internacionais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'dryad',
  },
  {
    id: 'ext_search_pmc',
    name: 'Buscador PubMed Central (Texto Integral OA)',
    description: 'Mais de 4 milhões de artigos biomédicos em acesso aberto completo com PDF direto e DOI/PMID.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'pmc',
  },
  {
    id: 'ext_search_ncbibooks',
    name: 'Buscador NCBI Bookshelf (Livros & Manuais)',
    description: 'Livros acadêmicos, capítulos científicos, monografias e diretrizes clínicas revisadas em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ncbibooks',
  },
  {
    id: 'ext_search_harvard',
    name: 'Buscador Harvard Dataverse',
    description: 'Repositório internacional de dados e pesquisas acadêmicas de Harvard e universidades parceiras com DOI.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'harvard',
  },
  {
    id: 'ext_search_gbif',
    name: 'Buscador GBIF Literature (Biodiversidade)',
    description: 'Artigos revisados por pares em biodiversidade, ecologia, conservação, botânica e zoologia com DOI.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'gbif',
  },
  {
    id: 'ext_search_chembl',
    name: 'Buscador ChEMBL / EMBL-EBI (Química)',
    description: 'Literatura de química medicinal, farmacologia, bioquímica e descoberta de fármacos do EMBL-EBI.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'chembl',
  },
  {
    id: 'ext_search_undl',
    name: 'Buscador Biblioteca Digital da ONU',
    description: 'Documentos oficiais, relatórios de pesquisa, resoluções climáticas, direitos humanos e ODS da ONU.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'undl',
  },
  {
    id: 'ext_search_mitdspace',
    name: 'Buscador MIT DSpace (Artigos & Teses)',
    description: 'Repositório institucional aberto do Massachusetts Institute of Technology com artigos, teses e dissertações.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'mitdspace',
  },
  {
    id: 'ext_search_osti',
    name: 'Buscador OSTI.gov (Energia, Física & Eng.)',
    description: 'Base científica do Dept. de Energia dos EUA com artigos de física nuclear, energia renovável, computação e química.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'osti',
  },
  {
    id: 'ext_search_usgs',
    name: 'Buscador USGS (Geociências & Terra)',
    description: 'Publications Warehouse do Serviço Geológico dos EUA (187K+ artigos de geologia, hidrologia, vulcanologia e clima).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'usgs',
  },
  {
    id: 'ext_search_biostudies',
    name: 'Buscador BioStudies / EMBL-EBI',
    description: 'Arquivo europeu de estudos experimentais, genômica, biologia celular e ciência da vida do EMBL-EBI.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'biostudies',
  },
  {
    id: 'ext_search_medlineplus',
    name: 'Buscador MedlinePlus / NLM (Saúde)',
    description: 'Enciclopédia e resumos clínicos revisados da National Library of Medicine dos EUA para pesquisa médica.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'medlineplus',
  },
  {
    id: 'ext_search_crossrefbooks',
    name: 'Buscador Crossref Livros & Monografias',
    description: 'Livros acadêmicos, monografias revisadas e volumes científicos internacionais indexados com DOI oficial.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'crossrefbooks',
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
