export type Locale = 'pt-BR' | 'en-US' | 'es-ES';

export type ArticleType =
  | 'cientifico'
  | 'revisao'
  | 'monografia'
  | 'dissertacao'
  | 'tese'
  | 'noticia'
  | 'tutorial'
  | 'editorial'
  | 'opiniao'
  | 'entrevista';

export type ArticleLanguage = 'pt-BR' | 'en-US' | 'es-ES';

export type ArticleStatus = 'published' | 'draft';

export type SortOrder = 'relevance' | 'recent' | 'oldest' | 'title' | 'views' | 'citations';

export type SearchField = 'all' | 'title' | 'author' | 'abstract';

export type DataSourceMode =
  | 'unified'
  | 'local'
  | 'scholar'
  | 'scielo'
  | 'global'
  | 'epmc'
  | 'doaj'
  | 'crossref'
  | 'arxiv'
  | 'zenodo'
  | 'plos'
  | 'hal'
  | 'pubmed'
  | 'bdtd'
  | 'openaire'
  | 'eric'
  | 'datacite'
  | 'osf'
  | 'lareferencia'
  | 'biorxiv'
  | 'elife'
  | 'clinicaltrials'
  | 'nasa'
  | 'worldbank'
  | 'dryad'
  | 'pmc'
  | 'ncbibooks'
  | 'harvard'
  | 'gbif'
  | 'chembl'
  | 'undl'
  | 'mitdspace'
  | 'osti'
  | 'usgs'
  | 'biostudies'
  | 'medlineplus'
  | 'crossrefbooks'
  | 'inspirehep'
  | 'cinii'
  | 'jstage'
  | 'cepal'
  | 'unesp'
  | 'nber'
  | 'caltechdata'
  | 'b2share'
  | 'ufmg'
  | 'ufba'
  | 'ipea'
  | 'conicet'
  | 'borealis'
  | 'dataversenl'
  | 'heidata'
  | 'tuwien'
  | 'uporto'
  | 'cernopendata'
  | 'ufrj'
  | 'ufu'
  | 'ufla'
  | 'ufes'
  | 'uniandes'
  | 'pucp'
  | 'northwestern'
  | 'nyu'
  | 'ulisboa'
  | 'upv'
  | 'iscte'
  | 'ufscar'
  | 'ufjf'
  | 'udelar'
  | 'csuc'
  | 'qdr'
  | 'tugraz'
  | 'fau'
  | 'ufam'
  | 'ufms'
  | 'ufpa'
  | 'furg'
  | 'darus'
  | 'dataverseno'
  | 'unimi'
  | 'ufv'
  | 'rcaap'
  | 'uac'
  | 'utad'
  | 'osu'
  | 'uva'
  | 'aussda'
  | 'fzjuelich'
  | 'crossda'
  | 'pku'
  | 'ifmg'
  | 'ipl'
  | 'ipb'
  | 'okr'
  | 'uottawa'
  | 'auckland'
  | 'ub'
  | 'us'
  | 'asu'
  | 'fiu'
  | 'penn'
  | 'vt'
  | 'udel'
  | 'nus'
  | 'upza'
  | 'dut'
  | 'uibadan'
  | 'ifba'
  | 'ufca'
  | 'ismt'
  | 'yale'
  | 'dartmouth'
  | 'uoregon'
  | 'unbca'
  | 'gupea'
  | 'ucp'
  | 'ualg'
  | 'utppa'
  | 'unipampa'
  | 'unila'
  | 'adelaide'
  | 'umass'
  | 'wisc'
  | 'ucd'
  | 'ucc'
  | 'manitoba'
  | 'uwc'
  | 'uma'
  | 'ipcb'
  | 'ifb'
  | 'umn'
  | 'iuindy'
  | 'comillas'
  | 'udspace'
  | 'temple'
  | 'tudortmund'
  | 'gmu'
  | 'ipbeja'
  | 'ufersa'
  | 'uepg'
  | 'ifsc'
  | 'ifce'
  | 'dansarch'
  | 'dansssh'
  | 'danslife'
  | 'dansphys'
  | 'mainz'
  | 'giessen'
  | 'ipv'
  | 'pucpdatos'
  | 'ifap'
  | 'ifms'
  | 'unibas'
  | 'upc'
  | 'ucalgary'
  | 'wits'
  | 'dalhousie'
  | 'javeriana'
  | 'upf'
  | 'uv'
  | 'aut'
  | 'mak'
  | 'repod'
  | 'fiocruz'
  | 'udea'
  | 'usil'
  | 'udl'
  | 'upna'
  | 'ual'
  | 'ujaen'
  | 'ifro'
  | 'ubu'
  | 'ifpe'
  | 'ucla'
  | 'redu'
  | 'icarda'
  | 'jagiellonian'
  | 'uce'
  | 'bu'
  | 'ucuenca'
  | 'espol'
  | 'bilkent'
  | 'konstanz'
  | 'quqa'
  | 'huberlin'
  | 'elte'
  | 'hannover'
  | 'upatras'
  | 'arizona'
  | 'upc_pe'
  | 'itu'
  | 'unc_ar'
  | 'ku_us'
  | 'aub'
  | 'unr_ar'
  | 'ukzn'
  | 'hacettepe'
  | 'knust'
  | 'unsaac'
  | 'upch'
  | 'strathke'
  | 'ifrr'
  | 'ntu_dr'
  | 'kyoto'
  | 'ankara'
  | 'espe'
  | 'sun_za'
  | 'unne'
  | 'uu_nl'
  | 'ua_es'
  | 'uib_es'
  | 'uva_es'
  | 'amu_pl'
  | 'uni_pe'
  | 'ntu_tw'
  | 'mcmaster'
  | 'uw_edu'
  | 'lincoln_nz'
  | 'istanbul_tr'
  | 'marmara_tr'
  | 'ul_ie'
  | 'selcuk_tr'
  | 'nuig_ie'
  | 'ucc_gh'
  | 'tut_za'
  | 'cut_za'
  | 'uam_mx'
  | 'uvic_ca'
  | 'uis_co'
  | 'udistrital'
  | 'utn_ar'
  | 'pucp_tesis'
  | 'usm_cl'
  | 'buap_mx'
  | 'reunir'
  | 'tec_cr'
  | 'puce_ec'
  | 'utp_co'
  | 'tspace_ca'
  | 'qspace_ca'
  | 'erepo_uef'
  | 'york_ca'
  | 'cput_za'
  | 'unza_zm'
  | 'udp_cl'
  | 'unilibre'
  | 'uniminuto'
  | 'unalm_pe'
  | 'ucsm_pe'
  | 'uoc'
  | 'uni_stuttgart'
  | 'unipi_gr'
  | 'uned_cr'
  | 'goettingen_dv'
  | 'unab_co'
  | 'unad_co'
  | 'aueb_gr'
  | 'uncp_pe'
  | 'bonn_dv'
  | 'lasalle_co'
  | 'unco_ar'
  | 'icesi'
  | 'vut_cz'
  | 'cefetmg'
  | 'nottingham'
  | 'uandes_cl'
  | 'pucrs'
  | 'ucr_cr'
  | 'rodbuk'
  | 'uba_ar'
  | 'eciencia_dv'
  | 'esan'
  | 'sciencespo'
  | 'cuhk_dv'
  | 'cip_dv'
  | 'ifal_br'
  | 'ufcspa_br'
  | 'cifor_dv'
  | 'umk_pl'
  | 'brin_dv'
  | 'enap_br'
  | 'nycu_dv'
  | 'lida_dv'
  | 'ulpgc_es'
  | 'uw_warsaw'
  | 'odissei_dv'
  | 'vsb_cz'
  | 'up_cz'
  | 'tul_cz'
  | 'iyte_tr'
  | 'uludag_tr'
  | 'mackenzie_br'
  | 'bau_tr'
  | 'balikesir_tr'
  | 'ur_pl'
  | 'kul_pl'
  | 'p_lodz'
  | 'nie_dv'
  | 'unesc_br'
  | 'ipp_pt'
  | 'beykoz_tr'
  | 'kuleuven_be'
  | 'uu_repo_nl'
  | 'gtu_tr'
  | 'dicle_tr'
  | 'omu_tr'
  | 'comu_tr'
  | 'pau_tr'
  | 'izu_tr'
  | 'ihu_tr'
  | 'ipsantarem_pt'
  | 'cut_cy'
  | 'unlu_ar'
  | 'btu_tr'
  | 'bartin_tr'
  | 'uskudar_tr'
  | 'usak_tr'
  | 'sinop_tr'
  | 'erzurum_tr'
  | 'ohu_tr'
  | 'adnan_tr'
  | 'cankiri_tr'
  | 'utk_us'
  | 'unimelb_au'
  | 'ucs_br'
  | 'ibict_br'
  | 'ifrj_br'
  | 'uniube_br'
  | 'adattar_hu'
  | 'emu_ee'
  | 'najah_ps'
  | 'bracu_bd'
  | 'nsu_bd'
  | 'univen_za'
  | 'jpl_dv'
  | 'whoi_dv'
  | 'csda_dv'
  | 'adp_dv'
  | 'lv_dv'
  | 'cidacs_dv'
  | 'ofd_dv'
  | 'issda_dv'
  | 'datadoi_dv'
  | 'ua_dv'
  | 'hkust_dv'
  | 'iit_dv'
  | 'vtti_dv'
  | 'rsu_dv'
  | 'uwyo_dv'
  | 'ipgp_dv'
  | 'bsc_dv'
  | 'rda_unr_dv'
  | 'dare_uol_dv'
  | 'soildata_dv'
  | 'datice_dv'
  | 'datapb_dv'
  | 'polen_fccn_dv'
  | 'resiliencia_cl_dv'
  | 'lore_list_dv'
  | 'uw_dane_dv'
  | 'datasets_up_dv'
  | 'polyu_dv'
  | 'dados_ipb_dv'
  | 'fgv_dv'
  | 'deic_dv'
  | 'ifdc_dv'
  | 'mincultura_dv'
  | 'usach_dv'
  | 'uff_br'
  | 'uneb_br'
  | 'stj_br'
  | 'uniceub_br'
  | 'unifran_br'
  | 'unit_br'
  | 'idp_br'
  | 'mpeg_br'
  | 'unicap_br'
  | 'stf_br'
  | 'uvv_br'
  | 'uern_br'
  | 'embrapa_redape_dv'
  | 'ifpr_br'
  | 'mpf_br'
  | 'sgb_br'
  | 'uepb_br'
  | 'unifoa_br'
  | 'uergs_br'
  | 'cetem_br'
  | 'ibict_repo_br'
  | 'tjmg_br'
  | 'cefetrj_br'
  | 'unespar_br'
  | 'uenp_br'
  | 'unimontes_br'
  | 'ucsal_br'
  | 'ufopa_br'
  | 'unialfa_br'
  | 'cesupa_br'
  | 'cetesb_br'
  | 'unifev_br'
  | 'metodista_br'
  | 'univasf_br'
  | 'unimar_br'
  | 'iz_sp_br'
  | 'iac_br'
  | 'uemg_br'
  | 'trt12_br'
  | 'ifes_br'
  | 'uscs_br'
  | 'puccamp_br'
  | 'domhelder_br'
  | 'tjpa_br'
  | 'depositadados_dv'
  | 'unemat_br'
  | 'ufg_rdp_dv'
  | 'lattesdata_dv'
  | 'ifto_br'
  | 'iris_paho'
  | 'udesc_br'
  | 'inep_riep_br'
  | 'usb_co'
  | 'uniatlantico_co'
  | 'ubi_pt'
  | 'ipleiria_pt'
  | 'up_mz'
  | 'unbosque_co'
  | 'unicordoba_co'
  | 'ut_co'
  | 'ucn_co'
  | 'ucaldas_co'
  | 'cgu_br'
  | 'esp_mg_br'
  | 'unfv_pe'
  | 'upeu_pe'
  | 'unap_pe'
  | 'unjbg_pe'
  | 'unc_pe'
  | 'uss_cl'
  | 'unsch_pe'
  | 'rpsico_ar'
  | 'unamad_pe'
  | 'unj_pe'
  | 'trt3_br'
  | 'camara_br'
  | 'umng_co'
  | 'iteso_mx'
  | 'utem_cl'
  | 'unica_pe'
  | 'elpoli_co'
  | 'udca_co'
  | 'usco_co'
  | 'unamba_pe'
  | 'udh_pe'
  | 'unju_ar'
  | 'ufam_br'
  | 'uea_br'
  | 'uemasul_br'
  | 'ucp_co'
  | 'ces_co'
  | 'umariana_co'
  | 'ean_co'
  | 'uniquindio_co'
  | 'unibague_co'
  | 'untumbes_pe'
  | 'ucundinamarca_co'
  | 'uwiener_pe'
  | 'pmgo_br'
  | 'cmmg_br'
  | 'ucacue_ec'
  | 'uah_cl'
  | 'uabc_mx'
  | 'up_mx'
  | 'uarm_pe'
  | 'uv_mx'
  | 'udem_mx'
  | 'ibero_mx'
  | 'utn_cr'
  | 'uniclaretiana_co';

export type AppRoute =
  | { page: 'home'; initialQuery?: string }
  | { page: 'articles'; initialQuery?: string }
  | { page: 'metrics' }
  | { page: 'admin' }
  | { page: 'view-article'; uid: string }
  | { page: 'add-article'; id?: string }
  | { page: 'privacy' };

export interface Article {
  id: string;
  uid: string;
  userId?: string;
  userEmail?: string;
  title: string;
  description: string;
  content: string;
  formattedContent?: string;
  originalUrl?: string;
  authors: string[];
  students: string[];
  type: ArticleType | string;
  language: ArticleLanguage | string;
  status: ArticleStatus | string;
  views: number;
  shares: number;
  citation: string;
  createdAt: Date | null;
  lastModified: Date | null;
  timestamp?: Date | null;
  sources: string[];
  keywords?: string[];
  // Extended scholarly metadata (populated for global OpenAlex/EuropePMC/DOAJ/Crossref works or enriched records)
  doi?: string;
  journal?: string;
  volume?: string;
  issue?: string;
  pages?: string;
  citedByCount?: number;
  openAlexId?: string;
  oaPdfUrl?: string;
  isExternal?: boolean;
  sourceRepo?: string;
  license?: string;
  pmid?: string;
  referencedWorksCount?: number;
  relatedOpenAlexIds?: string[];
  relevanceScore?: number;
}

export interface ScholarAuthorProfile {
  name: string;
  openAlexId?: string;
  orcid?: string;
  affiliation?: string;
  countryCode?: string;
  worksCount: number;
  citedByCount: number;
  hIndex: number;
  i10Index: number;
  i10Index5y?: number;
  topics: { name: string; count?: number }[];
  countsByYear: { year: number; worksCount: number; citedByCount: number }[];
  localWorks: Article[];
  globalWorks: Article[];
  coauthors: string[];
}

export interface ScholarVenueMetric {
  id: string;
  displayName: string;
  publisher: string;
  issn?: string;
  countryCode?: string;
  homepageUrl?: string;
  isOa: boolean;
  worksCount: number;
  citedByCount: number;
  hIndex: number;
  i10Index: number;
  impactFactor2yr: number;
}

export interface ResearchAlert {
  id: string;
  query: string;
  scope: SearchField;
  sourceMode: DataSourceMode;
  createdAt: string;
  lastCheckedAt: string;
  latestMatchCount: number;
}

export interface SavedLibraryRecord {
  id: string;
  savedAt: string;
  labels: string[];
  note: string;
  snapshot?: Article;
}

export interface UserProfile {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  isAdmin: boolean;
  isBanned: boolean;
  banReason?: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  titulo: string;
  mensagem: string;
  lida: boolean;
  timestamp: Date | null;
}

export interface CookieConsent {
  essential: boolean;
  analytics: boolean;
  advertising: boolean;
  timestamp?: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  type: 'info' | 'success' | 'error' | 'warning';
}
