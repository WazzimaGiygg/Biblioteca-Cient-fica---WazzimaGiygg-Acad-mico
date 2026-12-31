import { useState, useEffect, useMemo, useCallback, Fragment, useRef } from 'react';
import {
  Search,
  Filter,
  Plus,
  Eye,
  Quote,
  Edit3,
  BookOpen,
  Calendar,
  Star,
  Download,
  Sparkles,
  SearchX,
  AlertTriangle,
  RotateCcw,
  Clock,
  X,
  ExternalLink,
  SlidersHorizontal,
  BellPlus,
  BarChart3,
  FileText,
  Tag,
  StickyNote,
  Globe,
  Database,
  Layers,
  History,
  DownloadCloud,
  Copy,
  BookMarked,
  ShieldCheck,
  ShieldAlert,
  GraduationCap,
  Trash2,
  Atom,
  Archive,
  FlaskConical,
  Library,
  Sliders,
  Bot,
  ChevronDown,
  ChevronUp,
  Stethoscope,
  ScrollText,
  Compass,
  School,
  Link2,
  Microscope,
  MapPin,
  Dna,
  HeartPulse,
  Rocket,
  Landmark,
  HardDrive,
  FileCheck2,
  BookText,
  University,
  Leaf,
  Beaker,
  Scale,
  GraduationCap as CapIcon,
  Zap,
  Mountain,
  Activity,
  BriefcaseMedical,
  BookMarked as BookRefIcon,
  Orbit,
  Languages,
  Newspaper,
  Building2,
  BookOpenCheck,
  TrendingUp,
  Cpu,
  Server,
  LineChart,
  FlaskRound,
  Snowflake,
  FolderKanban,
  Binary,
  Cog,
  Sprout,
  Waves,
  MountainSnow,
  LibraryBig,
  Hexagon,
  Building,
  Bug,
  BookA,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useExtensions } from '../context/ExtensionContext';
import { useI18n } from '../i18n/I18nContext';
import {
  fetchAllArticles,
  importScholarArticleToFirestore,
  incrementArticleViews,
  subscribeArticlesRealtime,
} from '../services/academicoService';
import {
  fetchGlobalScholarSuggestions,
  searchGlobalScholarWorks,
} from '../services/scholarApiService';
import {
  buildGoogleScholarExternalSearchUrl,
  buildScieloExternalSearchUrl,
  searchAllActiveReposStreaming,
  searchAdelaideLibrary,
  searchAlicanteRua,
  searchAmuPoznanAmur,
  searchAnkaraRepository,
  searchArizonaRepository,
  searchArxivPapers,
  searchAsuDataverse,
  searchAubScholarWorks,
  searchAucklandResearch,
  searchAuebPyxida,
  searchAussdaArchive,
  searchAutTuwhera,
  searchB2ShareRecords,
  searchBdtdTheses,
  searchBilkentRepository,
  searchBiorxivPreprints,
  searchBioStudies,
  searchBonnData,
  searchBorealisDataverse,
  searchBostonOpenBu,
  searchBuapMexico,
  searchCaltechData,
  searchCefetMg,
  searchCepalWorks,
  searchCernOpenData,
  searchCgiarMelData,
  searchChemblDocuments,
  searchCiniiWorks,
  searchClinicalTrialsStudies,
  searchComillasRepository,
  searchConicetDigital,
  searchCputEtd,
  searchCrossdaArchive,
  searchCrossrefBooks,
  searchCrossrefWorks,
  searchCsucDataverse,
  searchCuhkResearchData,
  searchCipDataverse,
  searchIfalBrazil,
  searchUfcspaBrazil,
  searchCiforData,
  searchUmkPoland,
  searchBrinDataverse,
  searchEnapBrazil,
  searchNycuDataverse,
  searchLidaLithuania,
  searchUlpgcAcceda,
  searchUwWarsawPoland,
  searchOdisseiNetherlands,
  searchVsbOstrava,
  searchUpcePardubice,
  searchTulLiberec,
  searchIyteIzmir,
  searchUludagBursa,
  searchMackenzieBrazil,
  searchBauIstanbul,
  searchBalikesirTurkey,
  searchUrRzeszowPoland,
  searchKulLublinPoland,
  searchLodzTechPoland,
  searchNieSingapore,
  searchUnescBrazil,
  searchIppPorto,
  searchBeykozTurkey,
  searchKuLeuvenBelgium,
  searchUtrechtRepoNetherlands,
  searchGtuGebzeTurkey,
  searchDicleTurkey,
  searchOmuSamsunTurkey,
  searchComuCanakkaleTurkey,
  searchPauPamukkaleTurkey,
  searchIzuIstanbulTurkey,
  searchIhuIbnHaldunTurkey,
  searchIpSantaremPortugal,
  searchKtisisCutCyprus,
  searchUnluLujanArgentina,
  searchBtuBursaTurkey,
  searchBartinTurkey,
  searchUskudarTurkey,
  searchUsakTurkey,
  searchSinopTurkey,
  searchErzurumTechTurkey,
  searchOhuNigdeTurkey,
  searchAdnanMenderesTurkey,
  searchCankiriKaratekinTurkey,
  searchUtkTraceUsa,
  searchUnimelbMinervaAustralia,
  searchUcsBrazil,
  searchIbictRidiBrazil,
  searchIfrjBrazil,
  searchUniubeBrazil,
  searchAdattarDebrecenHungary,
  searchEmuEstonia,
  searchAnNajahPalestine,
  searchBracUnivBangladesh,
  searchNorthSouthBangladesh,
  searchUnivenSouthAfrica,
  searchNasaJplDataverse,
  searchMblwhoiDataverse,
  searchCsdaCzechDataverse,
  searchAdpSloveniaDataverse,
  searchDataverseLatvia,
  searchCidacsBrazilDataverse,
  searchOpenForestDataPoland,
  searchIssdaIrelandDataverse,
  searchDataDoiEstonia,
  searchDataverseUkraine,
  searchHkustDataSpace,
  searchIitItalyDataverse,
  searchVttiUsaDataverse,
  searchRsuLatviaDataverse,
  searchWyomingDataRepo,
  searchIpgpFranceDataverse,
  searchBscSpainDataverse,
  searchRdaUnrArgentinaDataverse,
  searchDareOldenburgGermany,
  searchSoilDataMapBiomasBrazil,
  searchDaticeIcelandDataverse,
  searchDataPbUfpbBrazil,
  searchPolenDataHubPortugal,
  searchResilienciaChileDataverse,
  searchLoreListLuxembourg,
  searchDaneBadawczeUwPoland,
  searchDatasetsUpPeru,
  searchPolyuHongKongDataverse,
  searchDadosIpbPortugal,
  searchFgvBrazilDataverse,
  searchDeicDenmarkDataverse,
  searchIfdcUsaDataverse,
  searchMinCulturaColombiaDataverse,
  searchUsachChileDataverse,
  searchUffBrazil,
  searchUnebBrazil,
  searchStjBrazil,
  searchUniceubBrazil,
  searchUnifranBrazil,
  searchUnitBrazil,
  searchIdpBrazil,
  searchMuseuGoeldiBrazil,
  searchUnicapBrazil,
  searchStfBrazil,
  searchUvvBrazil,
  searchUernBrazil,
  searchEmbrapaRedapeBrazil,
  searchIfprBrazil,
  searchMpfBrazil,
  searchSgbCprmBrazil,
  searchUepbBrazil,
  searchUnifoaBrazil,
  searchUergsBrazil,
  searchCetemMineralisBrazil,
  searchIbictRepoBrazil,
  searchTjmgBrazil,
  searchCefetRjBrazil,
  searchUnesparBrazil,
  searchUenpBrazil,
  searchUnimontesBrazil,
  searchUcsalBrazil,
  searchUfopaBrazil,
  searchUnialfaBrazil,
  searchCesupaBrazil,
  searchCetesbBrazil,
  searchUnifevBrazil,
  searchMetodistaBrazil,
  searchUnivasfBrazil,
  searchUnimarBrazil,
  searchIzSpBrazil,
  searchIacSpBrazil,
  searchUemgBrazil,
  searchTrt12Brazil,
  searchIfesBrazil,
  searchUscsBrazil,
  searchPucCampinasBrazil,
  searchDomHelderBrazil,
  searchTjpaBrazil,
  searchDepositaDadosBrazil,
  searchUnematBrazil,
  searchUfgRdpBrazil,
  searchLattesDataBrazil,
  searchIftoBrazil,
  searchIrisPaho,
  searchUdescBrazil,
  searchInepRiepBrazil,
  searchUsbColombia,
  searchUniatlanticoColombia,
  searchUbiPortugal,
  searchIpleiriaPortugal,
  searchUpMaputoMozambique,
  searchUnBosqueColombia,
  searchUniCordobaColombia,
  searchUtTolimaColombia,
  searchUcnColombia,
  searchUCaldasColombia,
  searchCguBrazil,
  searchEspMgBrazil,
  searchUnfvPeru,
  searchUpeuPeru,
  searchUnapPeru,
  searchUnjbgPeru,
  searchUncPeru,
  searchUssChile,
  searchUnschPeru,
  searchRpsicoArgentina,
  searchUnamadPeru,
  searchUnjPeru,
  searchTrt3Brazil,
  searchCamaraDeputadosBrazil,
  searchUmngColombia,
  searchItesoMexico,
  searchUtemChile,
  searchUnicaPeru,
  searchElPoliColombia,
  searchUdcaColombia,
  searchUscoColombia,
  searchUnambaPeru,
  searchUdhPeru,
  searchUnjuArgentina,
  searchUfamBrazil,
  searchUeaBrazil,
  searchUemasulBrazil,
  searchUcpColombia,
  searchCesColombia,
  searchUMarianaColombia,
  searchEanColombia,
  searchUniquindioColombia,
  searchUnibagueColombia,
  searchUntumbesPeru,
  searchUcundinamarcaColombia,
  searchUwienerPeru,
  searchPmgoBrazil,
  searchCmmgBrazil,
  searchUcacueEcuador,
  searchUahChile,
  searchUabcMexico,
  searchUpMexico,
  searchUarmPeru,
  searchUvMexico,
  searchUdemMexico,
  searchIberoMexico,
  searchUtnCostaRica,
  searchUniclaretianaColombia,
  searchUfsjBrasil,
  searchUnifalBrasil,
  searchUrosarioColombia,
  searchUdecChile,
  searchUnasPeru,
  searchUjatMexico,
  searchUftChile,
  searchUvmChile,
  searchUnlzArgentina,
  searchUnahPeru,
  searchUnseArgentina,
  searchUcentralChile,
  searchUjiEspanha,
  searchUpctEspanha,
  searchUnileonEspanha,
  searchUctPeru,
  searchUmhEspanha,
  searchZamoranoHonduras,
  searchUnaeEquador,
  searchUeesEquador,
  searchOrtUruguai,
  searchUcjcEspanha,
  searchUpecEquador,
  searchUnajPeru,
  searchAliciaPeru,
  searchRraaeEquador,
  searchDuzceTurquia,
  searchHelsinkiFinlandia,
  searchGeorgiaTechUsa,
  searchSunyUsa,
  searchUsherbrookeCanada,
  searchKastamonuTurquia,
  searchSuaTanzania,
  searchEgeTurquia,
  searchBaskentTurquia,
  searchKarabukTurquia,
  searchUpPositivoBrasil,
  searchCgspaceCgiar,
  searchNecmettinTurquia,
  searchUnePeru,
  searchUfsAfricaDoSul,
  searchUtadeoColombia,
  searchUanColombia,
  searchUgcColombia,
  searchPoligranColombia,
  searchKentTurquia,
  searchUnimayorColombia,
  searchUcnChile,
  searchUfvLocusBrasil,
  searchSibdiUcrCostaRica,
  searchUjaEspanha,
  searchNuCazaquistao,
  searchGelisimTurquia,
  searchUmecitPanama,
  searchUlacitCostaRica,
  searchLasallistaColombia,
  searchUdbElSalvador,
  searchFenerbahceTurquia,
  searchUnacColombia,
  searchUamericaColombia,
  searchMissouriEua,
  searchAcuAustralia,
  searchIicaAmericas,
  searchTuDarmstadtAlemanha,
  searchRadboudThesesHolanda,
  searchCimmytInternacional,
  searchViuCanada,
  searchOucChipre,
  searchLakeheadCanada,
  searchUopGrecia,
  searchUnimetaColombia,
  searchKapadokyaTurquia,
  searchTicaretTurquia,
  searchUminhoPortugalDataverse,
  searchEpflSuica,
  searchAaltoFinlandia,
  searchUtbEquador,
  searchUtcEquador,
  searchUpseEquador,
  searchUclvCuba,
  searchUebEquador,
  searchUnitecHonduras,
  searchFucColombia,
  searchHsuAlemanha,
  searchIbictPesquisasBrasilDataverse,
  searchRedcolColombiaVufind,
  searchArpHungriaDataverse,
  searchCaltechAuthorsInvenio,
  searchUchicagoInvenio,
  searchTudodataDortmundDataverse,
  searchBerkeleyDataverse,
  searchTrr170PlanetaryDataverse,
  searchUliegeDataverse,
  searchMuensterInvenio,
  searchUniveVeneziaDataverse,
  searchCesaColombiaDataverse,
  searchOasisbrBrasilVufind,
  searchRogueScholarInvenio,
  searchCernRepositoryInvenio,
  searchIcimodHimaldocInvenio,
  searchHcommonsWorksInvenio,
  searchUnescoOpenScienceInvenio,
  searchMaterialsCloudInvenio,
  searchTaltechEstoniaInvenio,
  searchBollandianumBelgicaInvenio,
  searchMsdliveDoeInvenio,
  searchBambergAlemanhaInvenio,
  searchKthSueciaInvenio,
  searchGriffithAustralia,
  searchApertaTurquiaInvenio,
  searchLoarDinamarca,
  searchIochemBdEspanha,
  searchBerdNfdiAlemanhaInvenio,
  searchEbpInpPolonia,
  searchEoscCzInvenio,
  searchUibkAustriaInvenio,
  searchOpenDataUsmMalasia,
  searchClarinPolonia,
  searchUvciCostaMarfimInvenio,
  searchUistMacedonia,
  searchClarinItalia,
  searchHhuResearchData,
  searchOeDataRepIngv,
  searchFreiDataFreiburg,
  searchClarinLituania,
  searchNuResearchDataKz,
  searchNfdi4PlantsArchive,
  searchUdecChileDataverse,
  searchUscDataverse,
  searchJaverianaDatosDataverse,
  searchClarinDinamarca,
  searchUdistritalDatosDataverse,
  searchIstexCnrs,
  searchObisMarine,
  searchNihReporter,
  searchReactomePathways,
  searchEuropePmcPreprints,
  searchDataEuropaEu,
  searchOpenReviewMl,
  searchHuggingFacePapers,
  searchNsfAwards,
  searchUniprotLiterature,
  searchRcsbPdb,
  searchGutendexBooks,
  searchEbiPride,
  searchEbiOls4,
  searchEbiInterpro,
  searchEuropePmcPatents,
  searchUniprotKb,
  searchDoajJournals,
  searchRorOrgs,
  searchPubchemNcbi,
  searchChecklistbankCol,
  searchInaturalistTaxa,
  searchWormsMarine,
  searchRe3dataRepos,
  searchOrcidResearchers,
  searchCrossrefJournals,
  searchCrossrefFunders,
  searchOsfRegistrations,
  searchOsfProjects,
  searchGbifDatasets,
  searchNasaCmr,
  searchNasaImages,
  searchEuropePmcAgricola,
  searchOpenfdaDrugs,
  searchWhoGho,
  searchUniprotDiseases,
  searchEuropePmcTheses,
  searchNobelLaureates,
  searchEbiBiostudies,
  searchEbiMetabolights,
  searchEbiRnacentral,
  searchEbiBiosamples,
  searchUniprotProteomes,
  searchUniprotTaxonomy,
  searchUniprotKeywords,
  searchGbifSpecies,
  searchOpenlibraryAuthors,
  searchOpenfdaDevices,
  searchEnaPortalStudies,
  searchEuropePmcCtx,
  searchEuropePmcHir,
  searchEbiBiomodels,
  searchEbiAtlas,
  searchEbiEva,
  searchEbiIntact,
  searchUniprotSubcell,
  searchUniprotDatabases,
  searchGbifOrgs,
  searchOpenfdaFoodRecalls,
  searchArticArtworks,
  searchWellcomeWorks,
  searchSmithsonianOpen,
  searchClevelandArt,
  searchUsdaFdc,
  searchEbiOmim,
  searchEbiChebi,
  searchEbiGo,
  searchEbiEmdb,
  searchEbiEfo,
  searchEbiPdbe,
  searchOpenfdaDrugRecalls,
  searchOpenfdaDevice510k,
  searchFederalRegister,
  searchEbiMesh,
  searchEbiPfam,
  searchEbiRfam,
  searchEbiMetabolomicsWb,
  searchEbiEnsemblGenomes,
  searchEbiTaxonomy,
  searchGbifCollections,
  searchGbifInstitutions,
  searchOpenlibrarySubjects,
  searchOpenfdaDrugNdc,
  searchOpenfdaDeviceRecalls,
  searchOpenfdaDrugEvents,
  searchOpenfdaAnimalEvents,
  searchOpenfdaDevicePma,
  searchOpenfdaFoodEvent,
  searchOpenfdaDeviceUdi,
  searchOpenfdaCosmeticEvent,
  searchNasaNeo,
  searchUsgsEarthquakes,
  searchWorldbankIndicators,
  searchEbiMerops,
  searchEbiUniref100,
  searchEbiChemblAssay,
  searchNobelPrizes,
  searchWorldbankCountries,
  searchGbifOccurrences,
  searchNasaDonkiCme,
  searchNasaDonkiGst,
  searchOpenfdaDrugsfda,
  searchOpenfdaDeviceReg,
  searchEbiSraStudy,
  searchEbiRhea,
  searchEbiUniref90,
  searchEbiUniref50,
  searchEbiChemblTarget,
  searchNlmIcd10,
  searchNlmConditions,
  searchNlmRxterms,
  searchNlmGenes,
  searchNlmHpo,
  searchNlmLoinc,
  searchNasaDonkiFlr,
  searchNasaDonkiSep,
  searchNasaDonkiIps,
  searchNoaaSwpcAlerts,
  searchNoaaSolarCycle,
  searchEbiAlphafold,
  searchOpenlibraryBooks,
  searchNasaExoplanets,
  searchNasaEonet,
  searchOpenfdaDrugShortages,
  searchNoaaKpIndex,
  searchRxnavDrugs,
  searchNlmIcd11,
  searchNlmSnps,
  searchNlmDiseases,
  searchNlmIcd9dx,
  searchNlmIcd9sg,
  searchNlmUcum,
  searchDataciteClients,
  searchWbSources,
  searchWbTopics,
  searchNihRxclass,
  searchNlmCosmic,
  searchNlmRefseqs,
  searchNlmHcpcs,
  searchNlmProcedures,
  searchNlmCyto,
  searchOpenfdaTobaccoProblem,
  searchNoaaGoesXray,
  searchNasaDonkiHss,
  searchNoaaGoesProtons,
  searchGdcProjects,
  searchCbioportalStudies,
  searchJplCad,
  searchJplFireball,
  searchJplSentry,
  searchLl2Launches,
  searchVamObjects,
  searchOpenfdaDevRecall,
  searchOpenfdaNsde,
  searchOpenfdaHistorical,
  searchNoaaGoesFlares,
  searchNasaDonkiWsa,
  searchNasaDonkiNotif,
  searchOpenfdaDeviceEvent,
  searchGdcGenes,
  searchCbioportalCancertypes,
  searchNlmNpiOrg,
  searchNlmNpiIdv,
  searchWbRegions,
  searchWbIncome,
  searchNoaaGoesMag,
  searchNoaaGoesElectrons,
  searchNoaaSwpcKp1m,
  searchGdcCases,
  searchGdcFiles,
  searchCbioportalGenePanels,
  searchDatacitePrefixes,
  searchCrossrefTypes,
  searchGbifNetworks,
  searchGbifNodes,
  searchObisInstitutes,
  searchObisNodes,
  searchNoaaSwpcDst,
  searchNoaaSwpcF107,
  searchNoaaSwpcSunspots,
  searchSpaceflightNewsArticles,
  searchSpaceflightNewsReports,
  searchSpaceflightNewsBlogs,
  searchReactomeTopPathways,
  searchReactomeSpecies,
  searchEnsemblSpecies,
  searchGdcAnnotations,
  searchCbioportalGenes,
  searchObisCountries,
  searchObisAreas,
  searchNoaaSwpcRegions,
  searchNoaaSwpcKpForecast,
  searchNasaOsd,
  searchIbgePesquisas,
  searchIbgeNoticias,
  searchBdmepStations,
  searchNoaaSwpcScales,
  searchNasaDonkiRbe,
  searchNasaDonkiMpc,
  searchNoaaSwpcPredictedSc,
  searchEnsemblCompara,
  searchWbLending,
  searchOpenMeteoGeo,
  searchGbifInstallations,
  searchIbgeMetadados,
  searchIbgePaises,
  searchIbgeEstados,
  searchCamaraProposicoes,
  searchCamaraEventos,
  searchBcbSgsSelic,
  searchBcbSgsIpca,
  searchBcbSgsPib,
  searchBcbSgsCambio,
  searchFiocruzDengue,
  searchEbiOlsOntologies,
  searchUsgsM45Week,
  searchUsgsSignificantMonth,
  searchUsgsAllDay,
  searchNoaaSwpcSolarProb,
  searchInmetEstacoesM,
  searchClinicaltrialsFields,
  searchIbgeMesorregioes,
  searchIbgeMunicipios,
  searchCamaraOrgaos,
  searchCamaraFrentes,
  searchBcbSgsCdi,
  searchBcbSgsIgpm,
  searchFiocruzChikungunya,
  searchDicionarioAberto,
  searchDicionarioAbertoPrefix,
  searchDicionarioAbertoInfix,
  searchDicionarioPtFree,
  searchMedlineplusCid10,
  searchMedlineplusCid10Es,
  searchMydiseaseInfo,
  searchOpenTargetsDiseases,
  searchOls4Doid,
  searchOls4Mondo,
  searchOls4Ordo,
  searchOrphadataCid,
  searchOpencitationsIndex,
  searchDicionarioAbertoSuffix,
  searchFreedictEn,
  searchFreedictEs,
  searchDatamuseLexicon,
  searchMygeneInfo,
  searchOpenTargetsTargets,
  searchOpenTargetsDrugs,
  searchOls4Ncit,
  searchOls4Hp,
  searchOls4So,
  searchDiseaseShCountries,
  searchBrasilApiIsbn,
  searchOpenLibraryIsbn,
  searchCrossrefIsbn,
  searchHathiTrustIsbn,
  searchInventaireIsbn,
  searchOpenBdIsbn,
  searchLocBooksIsbn,
  searchCrossrefIssn,
  searchCrossrefIssnWorks,
  searchDoajIssn,
  searchDoajArticlesIssn,
  searchHathiTrustIssn,
  searchNlmCatalogIssn,
  searchEuropePmcIssn,
  searchOpenAireGraphV2,
  searchJossPapers,
  searchSciPostPubs,
  searchHalTheses,
  searchHalComm,
  searchHalReport,
  searchEpmcPreprints,
  searchEpmcReviews,
  searchEpmcClinical,
  searchOpenCitationsRefs,
  searchOpenCitationsMeta,
  searchOrcidPublic,
  searchDataciteDissertations,
  searchDataciteConference,
  searchZenodoSoftware,
  searchZenodoPresentations,
  searchZenodoPosters,
  searchZenodoDatasets,
  searchHalHdr,
  searchHalBook,
  searchHalChapter,
  searchHalPreprint,
  searchEpmcMeta,
  searchEpmcSystematic,
  searchEpmcCases,
  searchEpmcHasPdf,
  searchEpmcOpenAccess,
  searchCordisProjects,
  searchCordisResults,
  searchLocSubjects,
  searchLocNames,
  searchViafAuthorities,
  searchOpenaireDatasets,
  searchOpenaireSoftware,
  searchOpenaireOther,
  searchHalSoftware,
  searchHalPoster,
  searchHalLecture,
  searchHalMem,
  searchHalPatent,
  searchZenodoImages,
  searchZenodoVideos,
  searchZenodoLessons,
  searchZenodoWorkflow,
  searchEpmcRct,
  searchEpmcGuideline,
  searchEpmcComparative,
  searchEpmcMulticenter,
  searchEpmcObservational,
  searchEpmcValidation,
  searchOpenaireOaPubs,
  searchZenodoArticle,
  searchZenodoPreprint,
  searchZenodoReport,
  searchZenodoConfpaper,
  searchZenodoWorkingpaper,
  searchHalArt,
  searchHalProceedings,
  searchHalIssue,
  searchHalBlog,
  searchHalImg,
  searchHalMap,
  searchHalVideo,
  searchHalSon,
  searchEpmcEditorial,
  searchEpmcLetter,
  searchEpmcEvaluation,
  searchEpmcPragmatic,
  searchEpmcPhase1,
  searchEpmcPhase2,
  searchEpmcPhase3,
  searchEpmcHistorical,
  searchEpmcTechreport,
  searchEpmcConsensus,
  searchIdrefSudoc,
  searchDataGouvFr,
  searchUkDataGov,
  searchCaOpenGov,
  searchZenodoDatamanagementplan,
  searchZenodoProposal,
  searchZenodoSoftwaredoc,
  searchZenodoTaxonomictreatment,
  searchZenodoBookSection,
  searchZenodoDeliverable,
  searchZenodoAnnotation,
  searchZenodoDiagram,
  searchZenodoPhoto,
  searchZenodoPlot,
  searchZenodoOther,
  searchHalNotice,
  searchHalOther,
  searchHalTrad,
  searchEpmcComment,
  searchEpmcErratum,
  searchEpmcPhase4,
  searchEpmcControlledTrial,
  searchEpmcBiography,
  searchEpmcRetracted,
  searchEpmcMetaOa,
  searchEpmcTwinStudy,
  searchEpmcEquivalenceTrial,
  searchEpmcClinicalStudy,
  searchEpmcDataset,
  searchEpmcSystematicOa,
  searchEpmcCaseOa,
  searchHfDatasets,
  searchHfModels,
  searchHfSpaces,
  searchOpenmlDatasets,
  searchOpenmlTasks,
  searchOpenmlFlows,
  searchGithubSciRepos,
  searchCratesSci,
  searchOpenaireOaDatasets,
  searchOpenaireOaSoftware,
  searchPlosBiology,
  searchPlosMedicine,
  searchPlosGenetics,
  searchPlosPathogens,
  searchPlosCompbiol,
  searchPlosNtd,
  searchPlosOneOa,
  searchPlosResearchArticles,
  searchPlosReviews,
  searchEpmcClinicalConf,
  searchEpmcGuidelineOa,
  searchEpmcRctOa,
  searchEpmcReviewOa,
  searchEpmcClinicalOa,
  searchEpmcNonusFunded,
  searchEpmcNihFunded,
  searchEpmcNews,
  searchEpmcLecture,
  searchEpmcIntroJournal,
  searchFgvSpDspace,
  searchUspOasisbr,
  searchUnicampOasisbr,
  searchUnespOasisbr,
  searchPucspOasisbr,
  searchUfscarOasisbr,
  searchIpenSpOasisbr,
  searchIfspOasisbr,
  searchUnoesteSpOasisbr,
  searchUnitauSpOasisbr,
  searchFamerpSpOasisbr,
  searchUnisoSpOasisbr,
  searchUnifespEpmc,
  searchUfabcEpmc,
  searchButantanEpmc,
  searchEinsteinSpEpmc,
  searchItaSpCrossref,
  searchInpeSpCrossref,
  searchInsperSpCrossref,
  searchUnipSpCrossref,
  searchUnifafibeNwspOasisbr,
  searchFaceresNwspOasisbr,
  searchFatecNwspOasisbr,
  searchHospitalAmorBarretosEpmc,
  searchUnespIbilceEpmc,
  searchUnespIlhaSolteiraEpmc,
  searchFacisbBarretosEpmc,
  searchUnifipaCatanduvaEpmc,
  searchUnilagoSjrpEpmc,
  searchUnespAracatubaCrossref,
  searchUnirpSjrpCrossref,
  searchUnifebBarretosCrossref,
  searchUnisalesianoAracatubaCrossref,
  searchUnitoledoAracatubaCrossref,
  searchUnivBrasilFernandopolisCrossref,
  searchUnijalesNwspCrossref,
  searchCatanduvaNwspCrossref,
  searchBiriguiNwspCrossref,
  searchUniaraNwspOasisbr,
  searchUnespJaboticabalEpmc,
  searchFunfarmeHbSjrpEpmc,
  searchSantaCasaSjrpEpmc,
  searchSantaCasaBarretosEpmc,
  searchAdolfoLutzSjrpEpmc,
  searchAptaNwspEpmc,
  searchUnorpSjrpEpmc,
  searchUnifunecSfsCrossref,
  searchFunepePenapolisCrossref,
  searchAndradinaFeaCrossref,
  searchTaquaritingaFatecCrossref,
  searchIfspBarretosCrossref,
  searchIfspVotuporangaCrossref,
  searchFatecAracatubaCrossref,
  searchFatecJalesCrossref,
  searchFatecRioPretoEpmc,
  searchSantaCasaVotuporangaEpmc,
  searchSantaCasaCatanduvaEpmc,
  searchBeneficenciaPortSjrpEpmc,
  searchUnespAraraquaraEpmc,
  searchImesCatanduvaCrossref,
  searchFatecCatanduvaCrossref,
  searchFatecBebedouroCrossref,
  searchFatecJaboticabalCrossref,
  searchFatecMataoCrossref,
  searchIfspCatanduvaCrossref,
  searchIfspBiriguiCrossref,
  searchAptaColinaCrossref,
  searchAptaPindoramaCrossref,
  searchFaframItuveravaCrossref,
  searchBebedouroPoloCrossref,
  searchUnespBauruEpmc,
  searchUnespPrudenteEpmc,
  searchUnaerpRpEpmc,
  searchUnespAssisEpmc,
  searchLauroSouzaLimaEpmc,
  searchFamemaMariliaEpmc,
  searchUnespDracenaEpmc,
  searchUnespMariliaEpmc,
  searchUnespFrancaEpmc,
  searchUnicepSaoCarlosEpmc,
  searchUnifaiAdamantinaEpmc,
  searchFemaAssisEpmc,
  searchFatecLinsCrossref,
  searchFatecBauruCrossref,
  searchFatecMariliaCrossref,
  searchFatecSertaozinhoCrossref,
  searchIfspAraraquaraCrossref,
  searchIfspMataoCrossref,
  searchFibBauruCrossref,
  searchMouraLacerdaRpCrossref,
  searchUnespBotucatuEpmc,
  searchUspFobBauruEpmc,
  searchUnespRioClaroEpmc,
  searchUspFfclrpRpEpmc,
  searchUspFcfrpRpEpmc,
  searchUspFmrpRpEpmc,
  searchUspHracBauruEpmc,
  searchUnisagradoBauruEpmc,
  searchUnifioOurinhosEpmc,
  searchUspIfscSaoCarlosEpmc,
  searchUspForpRpEpmc,
  searchUspIqscSaoCarlosEpmc,
  searchUnespRosanaEpmc,
  searchUnifacefFrancaEpmc,
  searchFatecGarcaCrossref,
  searchFatecAdamantinaCrossref,
  searchFatecJahuCrossref,
  searchIfspSertaozinhoCrossref,
  searchFaccatTupaCrossref,
  searchUnivemMariliaCrossref,
  searchUnifevVotuporangaEpmc,
  searchSantaCasaJalesEpmc,
  searchUnimarMariliaEpmc,
  searchUnifranFrancaEpmc,
  searchBaraoMauaRpEpmc,
  searchHospitalAmaralCarvalhoEpmc,
  searchSantaCasaAraraquaraEpmc,
  searchSantaCasaBauruEpmc,
  searchHeBauruEpmc,
  searchSantaCasaMariliaEpmc,
  searchSantaCasaRpEpmc,
  searchHcrpUspEpmc,
  searchUnespOurinhosEpmc,
  searchUnipAraraquaraEpmc,
  searchFatecBarretosCrossref,
  searchFatecAraraquaraCrossref,
  searchIfspIlhaSolteiraCrossref,
  searchIfspEpitacioCrossref,
  searchIfspBotucatuCrossref,
  searchUnespTupaCrossref,
  searchUspEerpRpEpmc,
  searchUspFearpRpEpmc,
  searchHemocentroRpEpmc,
  searchUspEescSaoCarlosEpmc,
  searchEmbrapaPecSudesteEpmc,
  searchSantaCasaFrancaEpmc,
  searchAnhangueraRpEpmc,
  searchEstacioRpEpmc,
  searchHcBotucatuEpmc,
  searchHcMariliaEpmc,
  searchHbBauruEpmc,
  searchFamespBotucatuEpmc,
  searchUnespSorocabaEpmc,
  searchUnespSjcEpmc,
  searchUnespRegistroEpmc,
  searchUnespItapevaEpmc,
  searchUnespGuaratinguetaEpmc,
  searchUnifeobSjbgEpmc,
  searchIfspPiracicabaCrossref,
  searchIfspRegistroCrossref,
  searchHaBarretosIrcEpmc,
  searchUnespFeisEpmc,
  searchUnespFcavEpmc,
  searchUnespFclAraraquaraEpmc,
  searchUnespBauruFcEpmc,
  searchUnespFmvzBotucatuEpmc,
  searchUnespIbbBotucatuEpmc,
  searchUnespFcaBotucatuEpmc,
  searchUnespFctEpmc,
  searchFatecBotucatuEpmc,
  searchUspEsalqPiracicabaEpmc,
  searchUspCenaPiracicabaEpmc,
  searchFopUnicampEpmc,
  searchPuccampEpmc,
  searchUnimepPiracicabaEpmc,
  searchSlmandicCampinasEpmc,
  searchItalCampinasEpmc,
  searchEmbrapaMeioAmbEpmc,
  searchUsfOasisbr,
  searchUnisantosOasisbr,
  searchUnespFcfarEpmc,
  searchUnespFoarEpmc,
  searchUnespIqAraraquaraEpmc,
  searchUnespAraraquaraBioEpmc,
  searchUnespFmbBotucatuEpmc,
  searchUnespFebBauruEpmc,
  searchUnespFclAssisEpmc,
  searchUnespIbRcEpmc,
  searchUnespIgceRcEpmc,
  searchFamerpEpmc,
  searchFaceresEpmc,
  searchUnirpEpmc,
  searchUnifebEpmc,
  searchUniaraEpmc,
  searchUnifafibeBebEpmc,
  searchCentroOncoRpEpmc,
  searchCnpemCampinasEpmc,
  searchIacCampinasEpmc,
  searchFmjJundiaiEpmc,
  searchIfspCampinasEpmc,
  searchHrPrudenteEpmc,
  searchUnipBauruEpmc,
  searchUnipCampinasEpmc,
  searchUnipSorocabaEpmc,
  searchImesCatanduvaEpmc,
  searchBeneficenciaRpEpmc,
  searchUnespFoaAracatubaEpmc,
  searchUnespFmvaAracatubaEpmc,
  searchUnespFcBauruEfEpmc,
  searchUnespMariliaFfcEpmc,
  searchUnespIctSjcEpmc,
  searchUnespIctsSorocabaEpmc,
  searchUnimedPiracicabaEpmc,
  searchFatecJaboticabalEpmc,
  searchUfscarSorocabaEpmc,
  searchUfscarArarasEpmc,
  searchHemocentroUnicampEpmc,
  searchHcUnicampEpmc,
  searchHucPucCampinasEpmc,
  searchUnaspSpEpmc,
  searchFeisOasisbr,
  searchFeisCrossref,
  searchFeisFitossanidadeEpmc,
  searchFeisFitotecniaEpmc,
  searchFeisZootecniaEpmc,
  searchFeisBiologiaEpmc,
  searchFeisEngCivilEpmc,
  searchFeisEngEletricaEpmc,
  searchFeisEngMecanicaEpmc,
  searchFeisFisicaQuimicaEpmc,
  searchFeisMatematicaEpmc,
  searchFeisSolosEpmc,
  searchFeisQuimicaEpmc,
  searchFeisAgroEpmc,
  searchFeisEnergiaEpmc,
  searchFeisAmbienteEpmc,
  searchFeisAlimentosEpmc,
  searchFeisEcologiaEpmc,
  searchFeisBiotecnologiaEpmc,
  searchFeisEngAgricolaEpmc,
  searchUnifunecRfcOai,
  searchUnifunecRfceOai,
  searchUnifunecForumOai,
  searchUnifunecSempexOai,
  searchUnifunecEducOai,
  searchUnifunecRfcoOai,
  searchUnifunecRfcnOai,
  searchUnifunecAsaeOai,
  searchUnifunecAjofOai,
  searchUnifunecAspOai,
  searchUnifunecOpenalex,
  searchUnifunecSaudeOpenalex,
  searchUnifunecSociaisOpenalex,
  searchUnifunecVidaOpenalex,
  searchUnifunecFisicasOpenalex,
  searchUnifunecOasisbr,
  searchUnifunecEpmc,
  searchCutRepository,
  searchDalhousieDalspace,
  searchDansArchaeology,
  searchDansLifeSciences,
  searchDansPhysicalTech,
  searchDansSsh,
  searchDarusStuttgart,
  searchDartmouthDataverse,
  searchDataciteWorks,
  searchDataverseNl,
  searchDataverseNo,
  searchDoajArticles,
  searchDryadDatasets,
  searchDutOpenScholar,
  searchECienciaDatos,
  searchElifeArticles,
  searchElteEdit,
  searchEricArticles,
  searchEsanPeru,
  searchEspeRepository,
  searchEspolRepository,
  searchEuropePmc,
  searchFauOpenRepository,
  searchFiocruzArcaDados,
  searchFiuDataverse,
  searchFurgRepository,
  searchFzJuelichData,
  searchGalwayRepository,
  searchGbifLiterature,
  searchGiessenJlupub,
  searchGmuDataverse,
  searchGoettingenGroData,
  searchGoogleScholarIntegrated,
  searchGupeaGothenburg,
  searchHacettepeOpenAccess,
  searchHalArchives,
  searchHannoverRepo,
  searchHarvardDataverse,
  searchHeiData,
  searchHuBerlinEdoc,
  searchIcesiColombia,
  searchIfapRepository,
  searchIfbRepository,
  searchIfbaRepository,
  searchIfceRepository,
  searchIfmgRepository,
  searchIfmsRepository,
  searchIfpeRepository,
  searchIfroRepository,
  searchIfrrRepository,
  searchIfscRepository,
  searchInspireHep,
  searchIpbRepository,
  searchIpbejaRepository,
  searchIpcbRepository,
  searchIpeaRepository,
  searchIplRepository,
  searchIpvRepository,
  searchIscteRepository,
  searchIsmtRepository,
  searchIstanbulOpenAccess,
  searchItuPolen,
  searchIuIndyScholarWorks,
  searchJagiellonianRuj,
  searchJaverianaRepository,
  searchJstageArticles,
  searchKnustSpace,
  searchKonstanzKops,
  searchKuScholarWorks,
  searchKyotoKurenai,
  searchLaReferenciaWorks,
  searchLasalleColombia,
  searchLincolnResearchArchive,
  searchMainzOpenScience,
  searchMakIr,
  searchManitobaMspace,
  searchMarmaraOpenAccess,
  searchMcMasterMacSphere,
  searchMedlinePlusTopics,
  searchMitDspace,
  searchNasaNtrsWorks,
  searchNberPapers,
  searchNcbiBookshelf,
  searchNorthwesternPrism,
  searchNottinghamRepo,
  searchNtuDrRepository,
  searchNtuTaiwanScholars,
  searchNusScholarBank,
  searchNyuUltraViolet,
  searchOkrRepository,
  searchOpenAirePublications,
  searchOsfPreprints,
  searchOstiRecords,
  searchOsuKnowledgeBank,
  searchPennCommons,
  searchPkuOpenData,
  searchPlosArticles,
  searchPmcFullText,
  searchPubMedArticles,
  searchPucpDatos,
  searchPucpRepository,
  searchPucpTesis,
  searchPuceEcuador,
  searchPucrsTede,
  searchQatarQspace,
  searchQdrSyracuse,
  searchQueensQSpace,
  searchRcaapComum,
  searchReduUnicamp,
  searchRepodIcm,
  searchRodbukPoland,
  searchSciencesPoData,
  searchScieloArticles,
  searchSelcukOpenAccess,
  searchStellenboschSun,
  searchStrathmoreKenya,
  searchStuttgartElib,
  searchTecCostaRica,
  searchTempleScholarShare,
  searchTorontoTSpace,
  searchTuDortmundEldorado,
  searchTuGrazRepository,
  searchTutVitalRepository,
  searchTuWienData,
  searchUacRepository,
  searchUalgSapientia,
  searchUalRepository,
  searchUandesChile,
  searchUbaFilo,
  searchUbDiposit,
  searchUbuRiubu,
  searchUcalgaryPrism,
  searchUccCora,
  searchUccGhanaSpace,
  searchUcdRepository,
  searchUceEcuador,
  searchUclaDataverse,
  searchUcpRepository,
  searchUcrKerwa,
  searchUcsmPeru,
  searchUcuencaRepository,
  searchUdeaRepository,
  searchUdelDataverse,
  searchUdistritalRiud,
  searchUdlRepository,
  searchUdpChile,
  searchUdSpaceRepository,
  searchUefErepo,
  searchUepgRepository,
  searchUfamRepository,
  searchUdelarColibri,
  searchUfbaRepository,
  searchUfcaRepository,
  searchUfersaRepository,
  searchUfesRepository,
  searchUfjfRepository,
  searchUflaRepository,
  searchUfmgRepository,
  searchUfmsRepository,
  searchUfpaRepository,
  searchUfrjPantheon,
  searchUfscarRepository,
  searchUfuRepository,
  searchUfvLocus,
  searchUiIbadan,
  searchUibRepository,
  searchUisNoesis,
  searchUjaenRuja,
  searchUkznResearchSpace,
  searchUlisboaRepository,
  searchUlLimerickRepo,
  searchUmaDigituma,
  searchUmassScholarWorks,
  searchUmnConservancy,
  searchUnabColombia,
  searchUnadColombia,
  searchUnalmPeru,
  searchUnbCaDataverse,
  searchUncCordobaRdu,
  searchUncomahueRdi,
  searchUncpPeru,
  searchUnDigitalLibrary,
  searchUnedCostaRica,
  searchUnespRepository,
  searchUniandesRepository,
  searchUnibasEdoc,
  searchUnilaRepository,
  searchUnilibreColombia,
  searchUnimiDataverse,
  searchUniminutoColombia,
  searchUnipampaRepository,
  searchUniPeruRepository,
  searchUnipiDione,
  searchUnirReunir,
  searchUnneRepository,
  searchUnrRephip,
  searchUnsaacRepository,
  searchUnzaZambia,
  searchUocOpenAccess,
  searchUoregonBank,
  searchUottawaResearch,
  searchUpatrasNemertes,
  searchUpcCommons,
  searchUpchRepository,
  searchUpcPeruRepository,
  searchUpfRepository,
  searchUpnaAcademica,
  searchUportoRepository,
  searchUpPretoria,
  searchUpvRiuNet,
  searchUsgsPublications,
  searchUsIdus,
  searchUsilRepository,
  searchUsmChile,
  searchUtadRepository,
  searchUamAzcapotzalco,
  searchUtnRiaArgentina,
  searchUtpColombia,
  searchUtpPanama,
  searchUtrechtStudentTheses,
  searchUvaLibraData,
  searchValladolidUvadoc,
  searchUvicSpace,
  searchUvRoderic,
  searchUwcEtd,
  searchUwResearchWorks,
  searchVTechWorks,
  searchVutBrno,
  searchWisconsinMinds,
  searchWitsWiredspace,
  searchWorldBankPapers,
  searchYaleDataverse,
  searchYorkSpaceCa,
  searchZenodoRecords,
} from '../services/multiRepoService';
import type {
  AppRoute,
  Article,
  DataSourceMode,
  ResearchAlert,
  SavedLibraryRecord,
  SearchField,
  SortOrder,
} from '../types/academico';
import {
  buildBulkBibtex,
  buildBulkLatex,
  buildBulkRis,
  buildCitations,
  downloadCitationFile,
  estimateReadingTime,
  extractPopularKeywords,
  findRelatedArticles,
  formatDate,
  generateUID,
  getLanguageLabel,
  getSafeYear,
  getTypeLabel,
} from '../utils/formatters';
import { formatExternalUrl } from '../utils/linkUtils';
import {
  IDENTIFIER_PRESETS,
  applyIdentifierPrefix,
  detectAcademicIdentifier,
  getActivePrefixPreset,
  normalizeSearchQueryForRepos,
} from '../utils/academicIdentifiers';
import {
  buildDuplicateIndex,
  deduplicateArticleBatch,
  findDuplicateArticle,
} from '../utils/duplicateChecker';
import {
  extractHighlightTerms,
  parseScholarQuery,
  matchesAuthorName,
  scoreArticleWithScholarQuery,
} from '../utils/scholarQuery';
import {
  buildBulkCsv,
  buildBulkFormattedBibliography,
  createResearchAlert,
  getCustomLabels,
  getImportedScholarArticles,
  getReadingHistory,
  getResearchAlerts,
  getSavedLibraryMap,
  getSearchHistory,
  pushReadingHistory,
  pushSearchHistory,
  removeImportedScholarArticle,
  saveCustomLabels,
  toggleArticleInLibrary,
  updateSavedRecordMeta,
} from '../utils/scholarStorage';
import { QuickViewModal } from './QuickViewModal';
import { RobotsTxtModal } from './RobotsTxtModal';
import { CitationModal } from './CitationModal';
import { AdvancedSearchModal } from './AdvancedSearchModal';
import { AuthorProfileModal } from './AuthorProfileModal';
import { ResearchAlertsModal } from './ResearchAlertsModal';
import { DatabaseImporterModal } from './DatabaseImporterModal';
import { GoogleScholarModal } from './GoogleScholarModal';
import { UntrustedArticleModal, UntrustedWarningBanner } from './UntrustedArticleModal';
import {
  findUntrustedArticle,
  untrustedRecordToPublicArticle,
} from '../utils/untrustedArticles';
import { reportClientRepoError } from '../services/repoErrorLogService';
import { SearchSatisfactionSurvey } from './SearchSatisfactionSurvey';
import { dispatchOpenErrorReport } from '../context/ErrorReportContext';
import { useToast } from './ToastContainer';

interface LibraryPageProps {
  mode: 'home' | 'articles';
  initialQuery?: string;
  onNavigate: (route: AppRoute) => void;
}

const ITEMS_PER_PAGE = 10;

function HighlightText({ text, terms }: { text: string; terms: string[] }) {
  if (!text || terms.length === 0) return <>{text}</>;
  const escaped = terms
    .filter((t) => t.length >= 2)
    .slice(0, 6)
    .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (escaped.length === 0) return <>{text}</>;

  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts = text.split(regex);

  return (
    <>
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <mark
            key={`${part}-${idx}`}
            className="bg-amber-200/80 dark:bg-amber-500/30 text-inherit rounded-xs px-0.5"
          >
            {part}
          </mark>
        ) : (
          <Fragment key={`${part}-${idx}`}>{part}</Fragment>
        ),
      )}
    </>
  );
}

export function LibraryPage({ mode, initialQuery = '', onNavigate }: LibraryPageProps) {
  const { user, isAdmin } = useAuth();
  const {
    settings,
    isExtensionEnabled,
    enabledRepoModes,
    effectiveTheme,
    untrustedArticles,
    untrustedIndex,
    upsertUntrustedArticle,
    removeUntrustedArticle,
  } = useExtensions();
  const { locale, t } = useI18n();
  const { showToast } = useToast();

  const currentYear = new Date().getFullYear();

  // Institutional Firestore pool + locally imported Google Scholar showcase articles
  const [localArticles, setLocalArticles] = useState<Article[]>([]);
  const [importedScholarArticles, setImportedScholarArticles] = useState<Article[]>(
    getImportedScholarArticles,
  );
  const [loadingLocal, setLoadingLocal] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);

  // Global & Federated Repository pool + real-time streaming progress (WAD.08.1AY.01)
  const [globalArticles, setGlobalArticles] = useState<Article[]>([]);
  const [globalTotalCount, setGlobalTotalCount] = useState<number>(0);
  const [loadingGlobal, setLoadingGlobal] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [repoPortalUrl, setRepoPortalUrl] = useState<string>('');
  const [scholarUsedFallback, setScholarUsedFallback] = useState(false);
  const [streamingStatus, setStreamingStatus] = useState<{
    completed: string[];
    total: number;
    done: boolean;
  } | null>(null);

  // Data source & saved collection state
  const [dataSource, setDataSource] = useState<DataSourceMode>(settings.defaultDataSource || 'unified');
  const [libraryMap, setLibraryMap] = useState<Record<string, SavedLibraryRecord>>(getSavedLibraryMap);
  const [customLabels, setCustomLabels] = useState<string[]>(getCustomLabels);
  const [activeLabelFilter, setActiveLabelFilter] = useState<string>('all');
  const [newLabelInput, setNewLabelInput] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  // Alerts, Reading History & Search history / autocomplete
  const [alerts, setAlerts] = useState<ResearchAlert[]>(getResearchAlerts);
  const [searchHistory, setSearchHistory] = useState<string[]>(getSearchHistory);
  const [readingHistory, setReadingHistory] = useState<Article[]>(getReadingHistory);
  const [historyPanelOpen, setHistoryPanelOpen] = useState(false);
  const [remoteSuggestions, setRemoteSuggestions] = useState<string[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Filters
  const [searchInput, setSearchInput] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery.trim());
  const [searchField, setSearchField] = useState<SearchField>('all');
  const [authorFilterInput, setAuthorFilterInput] = useState('');
  const [exactAuthorMatch, setExactAuthorMatch] = useState(false);
  const [authorAcceptReversed, setAuthorAcceptReversed] = useState(true);
  const [authorKeepDiacritics, setAuthorKeepDiacritics] = useState(false);
  const [authorCaseSensitive, setAuthorCaseSensitive] = useState(false);
  const [typeFilter, setTypeFilter] = useState('all');
  const [languageFilter, setLanguageFilter] = useState('all');
  const [sortBy, setSortBy] = useState<SortOrder>('relevance');
  const [yearStart, setYearStart] = useState('');
  const [yearEnd, setYearEnd] = useState('');
  const [oaOnly, setOaOnly] = useState(settings.autoOpenAccessOnlyDefault);
  const [showPublished, setShowPublished] = useState(true);
  const [showDraft, setShowDraft] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [reportedOnly, setReportedOnly] = useState(false);
  const [selectedKeywords, setSelectedKeywords] = useState<string[]>([]);

  // Graph drill-down modes ("Citado por N" and "Artigos relacionados")
  const [relatedTarget, setRelatedTarget] = useState<Article | null>(null);
  const [citedByTarget, setCitedByTarget] = useState<Article | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [sourcesExpanded, setSourcesExpanded] = useState(false);
  const [sourceFilterQuery, setSourceFilterQuery] = useState('');

  // Modals
  const [quickViewArticle, setQuickViewArticle] = useState<Article | null>(null);
  const [citationArticle, setCitationArticle] = useState<Article | null>(null);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [importerOpen, setImporterOpen] = useState(false);
  const [scholarModalOpen, setScholarModalOpen] = useState(false);
  const [scholarModalInitialInput, setScholarModalInitialInput] = useState('');
  const [robotsModalOpen, setRobotsModalOpen] = useState(false);
  const [robotsModalInitialDomain, setRobotsModalInitialDomain] = useState('');
  const [importingId, setImportingId] = useState<string | null>(null);
  const [untrustedModalArticle, setUntrustedModalArticle] = useState<Article | null>(null);
  const [profileAuthor, setProfileAuthor] = useState<string | null>(null);

  useEffect(() => {
    if (initialQuery) {
      setSearchInput(initialQuery);
      setDebouncedSearch(initialQuery.trim());
      setCurrentPage(1);
    }
  }, [initialQuery]);

  // Close autocomplete dropdown on outside click
  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setSuggestionsOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  // Global keyboard shortcut: press "/" to focus scholarly search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const loadLocalArticles = useCallback(async () => {
    setLoadingLocal(true);
    setLocalError(null);
    try {
      const items = await fetchAllArticles();
      setLocalArticles(items);
    } catch (error) {
      const msg = error instanceof Error ? error.message : t.articles.error;
      setLocalError(msg);
    } finally {
      setLoadingLocal(false);
    }
  }, [t.articles.error]);

  useEffect(() => {
    if (settings.realtimeFirestoreSync) {
      setLoadingLocal(true);
      const unsub = subscribeArticlesRealtime(
        (items) => {
          setLocalArticles(items);
          setLoadingLocal(false);
          setLocalError(null);
        },
        () => {
          void loadLocalArticles();
        },
      );
      return () => unsub();
    }
    void loadLocalArticles();
    return undefined;
  }, [settings.realtimeFirestoreSync, loadLocalArticles]);

  // Debounce search query (normalizes standardized ISBN:/ISSN:/DOI:/CID: prefixes for all repositories)
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      const normalized = normalizeSearchQueryForRepos(trimmed);
      setDebouncedSearch(normalized);
      if (normalized.length >= 2) {
        setSearchHistory(pushSearchHistory(trimmed));
      }
      setCurrentPage(1);
    }, 320);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const activeIdPrefix = useMemo(() => getActivePrefixPreset(searchInput), [searchInput]);
  const detectedIdentifier = useMemo(() => detectAcademicIdentifier(searchInput), [searchInput]);

  // Live OpenAlex autocomplete suggestions
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed.length < 3) {
      setRemoteSuggestions([]);
      return;
    }
    const timer = setTimeout(() => {
      fetchGlobalScholarSuggestions(trimmed)
        .then(setRemoteSuggestions)
        .catch(() => setRemoteSuggestions([]));
    }, 240);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Fetch external scholarly repositories (including arXiv, Zenodo, PLOS, HAL + Real-time Streaming Unified)
  const isSingleRemoteRepo =
    dataSource === 'scholar' ||
    dataSource === 'scielo' ||
    dataSource === 'global' ||
    dataSource === 'epmc' ||
    dataSource === 'doaj' ||
    dataSource === 'crossref' ||
    dataSource === 'arxiv' ||
    dataSource === 'zenodo' ||
    dataSource === 'plos' ||
    dataSource === 'hal' ||
    dataSource === 'pubmed' ||
    dataSource === 'bdtd' ||
    dataSource === 'openaire' ||
    dataSource === 'eric' ||
    dataSource === 'datacite' ||
    dataSource === 'osf' ||
    dataSource === 'lareferencia' ||
    dataSource === 'biorxiv' ||
    dataSource === 'elife' ||
    dataSource === 'clinicaltrials' ||
    dataSource === 'nasa' ||
    dataSource === 'worldbank' ||
    dataSource === 'dryad' ||
    dataSource === 'pmc' ||
    dataSource === 'ncbibooks' ||
    dataSource === 'harvard' ||
    dataSource === 'gbif' ||
    dataSource === 'chembl' ||
    dataSource === 'undl' ||
    dataSource === 'mitdspace' ||
    dataSource === 'osti' ||
    dataSource === 'usgs' ||
    dataSource === 'biostudies' ||
    dataSource === 'medlineplus' ||
    dataSource === 'crossrefbooks' ||
    dataSource === 'inspirehep' ||
    dataSource === 'cinii' ||
    dataSource === 'jstage' ||
    dataSource === 'cepal' ||
    dataSource === 'unesp' ||
    dataSource === 'nber' ||
    dataSource === 'caltechdata' ||
    dataSource === 'b2share' ||
    dataSource === 'ufmg' ||
    dataSource === 'ufba' ||
    dataSource === 'ipea' ||
    dataSource === 'conicet' ||
    dataSource === 'borealis' ||
    dataSource === 'dataversenl' ||
    dataSource === 'heidata' ||
    dataSource === 'tuwien' ||
    dataSource === 'uporto' ||
    dataSource === 'cernopendata' ||
    dataSource === 'ufrj' ||
    dataSource === 'ufu' ||
    dataSource === 'ufla' ||
    dataSource === 'ufes' ||
    dataSource === 'uniandes' ||
    dataSource === 'pucp' ||
    dataSource === 'northwestern' ||
    dataSource === 'nyu' ||
    dataSource === 'ulisboa' ||
    dataSource === 'upv' ||
    dataSource === 'iscte' ||
    dataSource === 'ufscar' ||
    dataSource === 'ufjf' ||
    dataSource === 'udelar' ||
    dataSource === 'csuc' ||
    dataSource === 'qdr' ||
    dataSource === 'tugraz' ||
    dataSource === 'fau' ||
    dataSource === 'ufam' ||
    dataSource === 'ufms' ||
    dataSource === 'ufpa' ||
    dataSource === 'furg' ||
    dataSource === 'darus' ||
    dataSource === 'dataverseno' ||
    dataSource === 'unimi' ||
    dataSource === 'ufv' ||
    dataSource === 'rcaap' ||
    dataSource === 'uac' ||
    dataSource === 'utad' ||
    dataSource === 'osu' ||
    dataSource === 'uva' ||
    dataSource === 'aussda' ||
    dataSource === 'fzjuelich' ||
    dataSource === 'crossda' ||
    dataSource === 'pku' ||
    dataSource === 'ifmg' ||
    dataSource === 'ipl' ||
    dataSource === 'ipb' ||
    dataSource === 'okr' ||
    dataSource === 'uottawa' ||
    dataSource === 'auckland' ||
    dataSource === 'ub' ||
    dataSource === 'us' ||
    dataSource === 'asu' ||
    dataSource === 'fiu' ||
    dataSource === 'penn' ||
    dataSource === 'vt' ||
    dataSource === 'udel' ||
    dataSource === 'nus' ||
    dataSource === 'upza' ||
    dataSource === 'dut' ||
    dataSource === 'uibadan' ||
    dataSource === 'ifba' ||
    dataSource === 'ufca' ||
    dataSource === 'ismt' ||
    dataSource === 'yale' ||
    dataSource === 'dartmouth' ||
    dataSource === 'uoregon' ||
    dataSource === 'unbca' ||
    dataSource === 'gupea' ||
    dataSource === 'ucp' ||
    dataSource === 'ualg' ||
    dataSource === 'utppa' ||
    dataSource === 'unipampa' ||
    dataSource === 'unila' ||
    dataSource === 'adelaide' ||
    dataSource === 'umass' ||
    dataSource === 'wisc' ||
    dataSource === 'ucd' ||
    dataSource === 'ucc' ||
    dataSource === 'manitoba' ||
    dataSource === 'uwc' ||
    dataSource === 'uma' ||
    dataSource === 'ipcb' ||
    dataSource === 'ifb' ||
    dataSource === 'umn' ||
    dataSource === 'iuindy' ||
    dataSource === 'comillas' ||
    dataSource === 'udspace' ||
    dataSource === 'temple' ||
    dataSource === 'tudortmund' ||
    dataSource === 'gmu' ||
    dataSource === 'ipbeja' ||
    dataSource === 'ufersa' ||
    dataSource === 'uepg' ||
    dataSource === 'ifsc' ||
    dataSource === 'ifce' ||
    dataSource === 'dansarch' ||
    dataSource === 'dansssh' ||
    dataSource === 'danslife' ||
    dataSource === 'dansphys' ||
    dataSource === 'mainz' ||
    dataSource === 'giessen' ||
    dataSource === 'ipv' ||
    dataSource === 'pucpdatos' ||
    dataSource === 'ifap' ||
    dataSource === 'ifms' ||
    dataSource === 'unibas' ||
    dataSource === 'upc' ||
    dataSource === 'ucalgary' ||
    dataSource === 'wits' ||
    dataSource === 'dalhousie' ||
    dataSource === 'javeriana' ||
    dataSource === 'upf' ||
    dataSource === 'uv' ||
    dataSource === 'aut' ||
    dataSource === 'mak' ||
    dataSource === 'repod' ||
    dataSource === 'fiocruz' ||
    dataSource === 'udea' ||
    dataSource === 'usil' ||
    dataSource === 'udl' ||
    dataSource === 'upna' ||
    dataSource === 'ual' ||
    dataSource === 'ujaen' ||
    dataSource === 'ifro' ||
    dataSource === 'ubu' ||
    dataSource === 'ifpe' ||
    dataSource === 'ucla' ||
    dataSource === 'redu' ||
    dataSource === 'icarda' ||
    dataSource === 'jagiellonian' ||
    dataSource === 'uce' ||
    dataSource === 'bu' ||
    dataSource === 'ucuenca' ||
    dataSource === 'espol' ||
    dataSource === 'bilkent' ||
    dataSource === 'konstanz' ||
    dataSource === 'quqa' ||
    dataSource === 'huberlin' ||
    dataSource === 'elte' ||
    dataSource === 'hannover' ||
    dataSource === 'upatras' ||
    dataSource === 'arizona' ||
    dataSource === 'upc_pe' ||
    dataSource === 'itu' ||
    dataSource === 'unc_ar' ||
    dataSource === 'ku_us' ||
    dataSource === 'aub' ||
    dataSource === 'unr_ar' ||
    dataSource === 'ukzn' ||
    dataSource === 'hacettepe' ||
    dataSource === 'knust' ||
    dataSource === 'unsaac' ||
    dataSource === 'upch' ||
    dataSource === 'strathke' ||
    dataSource === 'ifrr' ||
    dataSource === 'ntu_dr' ||
    dataSource === 'kyoto' ||
    dataSource === 'ankara' ||
    dataSource === 'espe' ||
    dataSource === 'sun_za' ||
    dataSource === 'unne' ||
    dataSource === 'uu_nl' ||
    dataSource === 'ua_es' ||
    dataSource === 'uib_es' ||
    dataSource === 'uva_es' ||
    dataSource === 'amu_pl' ||
    dataSource === 'uni_pe' ||
    dataSource === 'ntu_tw' ||
    dataSource === 'mcmaster' ||
    dataSource === 'uw_edu' ||
    dataSource === 'lincoln_nz' ||
    dataSource === 'istanbul_tr' ||
    dataSource === 'marmara_tr' ||
    dataSource === 'ul_ie' ||
    dataSource === 'selcuk_tr' ||
    dataSource === 'nuig_ie' ||
    dataSource === 'ucc_gh' ||
    dataSource === 'tut_za' ||
    dataSource === 'cut_za' ||
    dataSource === 'uam_mx' ||
    dataSource === 'uvic_ca' ||
    dataSource === 'uis_co' ||
    dataSource === 'udistrital' ||
    dataSource === 'utn_ar' ||
    dataSource === 'pucp_tesis' ||
    dataSource === 'usm_cl' ||
    dataSource === 'buap_mx' ||
    dataSource === 'reunir' ||
    dataSource === 'tec_cr' ||
    dataSource === 'puce_ec' ||
    dataSource === 'utp_co' ||
    dataSource === 'tspace_ca' ||
    dataSource === 'qspace_ca' ||
    dataSource === 'erepo_uef' ||
    dataSource === 'york_ca' ||
    dataSource === 'cput_za' ||
    dataSource === 'unza_zm' ||
    dataSource === 'udp_cl' ||
    dataSource === 'unilibre' ||
    dataSource === 'uniminuto' ||
    dataSource === 'unalm_pe' ||
    dataSource === 'ucsm_pe' ||
    dataSource === 'uoc' ||
    dataSource === 'uni_stuttgart' ||
    dataSource === 'unipi_gr' ||
    dataSource === 'uned_cr' ||
    dataSource === 'goettingen_dv' ||
    dataSource === 'unab_co' ||
    dataSource === 'unad_co' ||
    dataSource === 'aueb_gr' ||
    dataSource === 'uncp_pe' ||
    dataSource === 'bonn_dv' ||
    dataSource === 'lasalle_co' ||
    dataSource === 'unco_ar' ||
    dataSource === 'icesi' ||
    dataSource === 'vut_cz' ||
    dataSource === 'cefetmg' ||
    dataSource === 'nottingham' ||
    dataSource === 'uandes_cl' ||
    dataSource === 'pucrs' ||
    dataSource === 'ucr_cr' ||
    dataSource === 'rodbuk' ||
    dataSource === 'uba_ar' ||
    dataSource === 'eciencia_dv' ||
    dataSource === 'esan' ||
    dataSource === 'sciencespo' ||
    dataSource === 'cuhk_dv' ||
    dataSource === 'cip_dv' ||
    dataSource === 'ifal_br' ||
    dataSource === 'ufcspa_br' ||
    dataSource === 'cifor_dv' ||
    dataSource === 'umk_pl' ||
    dataSource === 'brin_dv' ||
    dataSource === 'enap_br' ||
    dataSource === 'nycu_dv' ||
    dataSource === 'lida_dv' ||
    dataSource === 'ulpgc_es' ||
    dataSource === 'uw_warsaw' ||
    dataSource === 'odissei_dv' ||
    dataSource === 'vsb_cz' ||
    dataSource === 'up_cz' ||
    dataSource === 'tul_cz' ||
    dataSource === 'iyte_tr' ||
    dataSource === 'uludag_tr' ||
    dataSource === 'mackenzie_br' ||
    dataSource === 'bau_tr' ||
    dataSource === 'balikesir_tr' ||
    dataSource === 'ur_pl' ||
    dataSource === 'kul_pl' ||
    dataSource === 'p_lodz' ||
    dataSource === 'nie_dv' ||
    dataSource === 'unesc_br' ||
    dataSource === 'ipp_pt' ||
    dataSource === 'beykoz_tr' ||
    dataSource === 'kuleuven_be' ||
    dataSource === 'uu_repo_nl' ||
    dataSource === 'gtu_tr' ||
    dataSource === 'dicle_tr' ||
    dataSource === 'omu_tr' ||
    dataSource === 'comu_tr' ||
    dataSource === 'pau_tr' ||
    dataSource === 'izu_tr' ||
    dataSource === 'ihu_tr' ||
    dataSource === 'ipsantarem_pt' ||
    dataSource === 'cut_cy' ||
    dataSource === 'unlu_ar' ||
    dataSource === 'btu_tr' ||
    dataSource === 'bartin_tr' ||
    dataSource === 'uskudar_tr' ||
    dataSource === 'usak_tr' ||
    dataSource === 'sinop_tr' ||
    dataSource === 'erzurum_tr' ||
    dataSource === 'ohu_tr' ||
    dataSource === 'adnan_tr' ||
    dataSource === 'cankiri_tr' ||
    dataSource === 'utk_us' ||
    dataSource === 'unimelb_au' ||
    dataSource === 'ucs_br' ||
    dataSource === 'ibict_br' ||
    dataSource === 'ifrj_br' ||
    dataSource === 'uniube_br' ||
    dataSource === 'adattar_hu' ||
    dataSource === 'emu_ee' ||
    dataSource === 'najah_ps' ||
    dataSource === 'bracu_bd' ||
    dataSource === 'nsu_bd' ||
    dataSource === 'univen_za' ||
    dataSource === 'jpl_dv' ||
    dataSource === 'whoi_dv' ||
    dataSource === 'csda_dv' ||
    dataSource === 'adp_dv' ||
    dataSource === 'lv_dv' ||
    dataSource === 'cidacs_dv' ||
    dataSource === 'ofd_dv' ||
    dataSource === 'issda_dv' ||
    dataSource === 'datadoi_dv' ||
    dataSource === 'ua_dv' ||
    dataSource === 'hkust_dv' ||
    dataSource === 'iit_dv' ||
    dataSource === 'vtti_dv' ||
    dataSource === 'rsu_dv' ||
    dataSource === 'uwyo_dv' ||
    dataSource === 'ipgp_dv' ||
    dataSource === 'bsc_dv' ||
    dataSource === 'rda_unr_dv' ||
    dataSource === 'dare_uol_dv' ||
    dataSource === 'soildata_dv' ||
    dataSource === 'datice_dv' ||
    dataSource === 'datapb_dv' ||
    dataSource === 'polen_fccn_dv' ||
    dataSource === 'resiliencia_cl_dv' ||
    dataSource === 'lore_list_dv' ||
    dataSource === 'uw_dane_dv' ||
    dataSource === 'datasets_up_dv' ||
    dataSource === 'polyu_dv' ||
    dataSource === 'dados_ipb_dv' ||
    dataSource === 'fgv_dv' ||
    dataSource === 'deic_dv' ||
    dataSource === 'ifdc_dv' ||
    dataSource === 'mincultura_dv' ||
    dataSource === 'usach_dv' ||
    dataSource === 'uff_br' ||
    dataSource === 'uneb_br' ||
    dataSource === 'stj_br' ||
    dataSource === 'uniceub_br' ||
    dataSource === 'unifran_br' ||
    dataSource === 'unit_br' ||
    dataSource === 'idp_br' ||
    dataSource === 'mpeg_br' ||
    dataSource === 'unicap_br' ||
    dataSource === 'stf_br' ||
    dataSource === 'uvv_br' ||
    dataSource === 'uern_br' ||
    dataSource === 'embrapa_redape_dv' ||
    dataSource === 'ifpr_br' ||
    dataSource === 'mpf_br' ||
    dataSource === 'sgb_br' ||
    dataSource === 'uepb_br' ||
    dataSource === 'unifoa_br' ||
    dataSource === 'uergs_br' ||
    dataSource === 'cetem_br' ||
    dataSource === 'ibict_repo_br' ||
    dataSource === 'tjmg_br' ||
    dataSource === 'cefetrj_br' ||
    dataSource === 'unespar_br' ||
    dataSource === 'uenp_br' ||
    dataSource === 'unimontes_br' ||
    dataSource === 'ucsal_br' ||
    dataSource === 'ufopa_br' ||
    dataSource === 'unialfa_br' ||
    dataSource === 'cesupa_br' ||
    dataSource === 'cetesb_br' ||
    dataSource === 'unifev_br' ||
    dataSource === 'metodista_br' ||
    dataSource === 'univasf_br' ||
    dataSource === 'unimar_br' ||
    dataSource === 'iz_sp_br' ||
    dataSource === 'iac_br' ||
    dataSource === 'uemg_br' ||
    dataSource === 'trt12_br' ||
    dataSource === 'ifes_br' ||
    dataSource === 'uscs_br' ||
    dataSource === 'puccamp_br' ||
    dataSource === 'domhelder_br' ||
    dataSource === 'tjpa_br' ||
    dataSource === 'depositadados_dv' ||
    dataSource === 'unemat_br' ||
    dataSource === 'ufg_rdp_dv' ||
    dataSource === 'lattesdata_dv' ||
    dataSource === 'ifto_br' ||
    dataSource === 'iris_paho' ||
    dataSource === 'udesc_br' ||
    dataSource === 'inep_riep_br' ||
    dataSource === 'usb_co' ||
    dataSource === 'uniatlantico_co' ||
    dataSource === 'ubi_pt' ||
    dataSource === 'ipleiria_pt' ||
    dataSource === 'up_mz' ||
    dataSource === 'unbosque_co' ||
    dataSource === 'unicordoba_co' ||
    dataSource === 'ut_co' ||
    dataSource === 'ucn_co' ||
    dataSource === 'ucaldas_co' ||
    dataSource === 'cgu_br' ||
    dataSource === 'esp_mg_br' ||
    dataSource === 'unfv_pe' ||
    dataSource === 'upeu_pe' ||
    dataSource === 'unap_pe' ||
    dataSource === 'unjbg_pe' ||
    dataSource === 'unc_pe' ||
    dataSource === 'uss_cl' ||
    dataSource === 'unsch_pe' ||
    dataSource === 'rpsico_ar' ||
    dataSource === 'unamad_pe' ||
    dataSource === 'unj_pe' ||
    dataSource === 'trt3_br' ||
    dataSource === 'camara_br' ||
    dataSource === 'umng_co' ||
    dataSource === 'iteso_mx' ||
    dataSource === 'utem_cl' ||
    dataSource === 'unica_pe' ||
    dataSource === 'elpoli_co' ||
    dataSource === 'udca_co' ||
    dataSource === 'usco_co' ||
    dataSource === 'unamba_pe' ||
    dataSource === 'udh_pe' ||
    dataSource === 'unju_ar' ||
    dataSource === 'ufam_br' ||
    dataSource === 'uea_br' ||
    dataSource === 'uemasul_br' ||
    dataSource === 'ucp_co' ||
    dataSource === 'ces_co' ||
    dataSource === 'umariana_co' ||
    dataSource === 'ean_co' ||
    dataSource === 'uniquindio_co' ||
    dataSource === 'unibague_co' ||
    dataSource === 'untumbes_pe' ||
    dataSource === 'ucundinamarca_co' ||
    dataSource === 'uwiener_pe' ||
    dataSource === 'pmgo_br' ||
    dataSource === 'cmmg_br' ||
    dataSource === 'ucacue_ec' ||
    dataSource === 'uah_cl' ||
    dataSource === 'uabc_mx' ||
    dataSource === 'up_mx' ||
    dataSource === 'uarm_pe' ||
    dataSource === 'uv_mx' ||
    dataSource === 'udem_mx' ||
    dataSource === 'ibero_mx' ||
    dataSource === 'utn_cr' ||
    dataSource === 'uniclaretiana_co' ||
    dataSource === 'ufsj_br' ||
    dataSource === 'unifal_br' ||
    dataSource === 'urosario_co' ||
    dataSource === 'udec_cl' ||
    dataSource === 'unas_pe' ||
    dataSource === 'ujat_mx' ||
    dataSource === 'uft_cl' ||
    dataSource === 'uvm_cl' ||
    dataSource === 'unlz_ar' ||
    dataSource === 'unah_pe' ||
    dataSource === 'unse_ar' ||
    dataSource === 'ucentral_cl' ||
    dataSource === 'uji_es' ||
    dataSource === 'upct_es' ||
    dataSource === 'unileon_es' ||
    dataSource === 'uct_pe' ||
    dataSource === 'umh_es' ||
    dataSource === 'zamorano_hn' ||
    dataSource === 'unae_ec' ||
    dataSource === 'uees_ec' ||
    dataSource === 'ort_uy' ||
    dataSource === 'ucjc_es' ||
    dataSource === 'upec_ec' ||
    dataSource === 'unaj_pe' ||
    dataSource === 'alicia_pe' ||
    dataSource === 'rraae_ec' ||
    dataSource === 'duzce_tr' ||
    dataSource === 'helsinki_fi' ||
    dataSource === 'gatech_us' ||
    dataSource === 'suny_us' ||
    dataSource === 'usherbrooke_ca' ||
    dataSource === 'kastamonu_tr' ||
    dataSource === 'sua_tz' ||
    dataSource === 'ege_tr' ||
    dataSource === 'baskent_tr' ||
    dataSource === 'karabuk_tr' ||
    dataSource === 'up_br' ||
    dataSource === 'cgspace_global' ||
    dataSource === 'necmettin_tr' ||
    dataSource === 'une_pe' ||
    dataSource === 'ufs_za' ||
    dataSource === 'utadeo_co' ||
    dataSource === 'uan_co' ||
    dataSource === 'ugc_co' ||
    dataSource === 'poligran_co' ||
    dataSource === 'kent_tr' ||
    dataSource === 'unimayor_co' ||
    dataSource === 'ucn_cl' ||
    dataSource === 'ufv_locus_br' ||
    dataSource === 'sibdi_ucr_cr' ||
    dataSource === 'uja_es' ||
    dataSource === 'nu_kz' ||
    dataSource === 'gelisim_tr' ||
    dataSource === 'umecit_pa' ||
    dataSource === 'ulacit_cr' ||
    dataSource === 'lasallista_co' ||
    dataSource === 'udb_sv' ||
    dataSource === 'fenerbahce_tr' ||
    dataSource === 'unac_co' ||
    dataSource === 'uamerica_co' ||
    dataSource === 'missouri_us' ||
    dataSource === 'acu_au' ||
    dataSource === 'iica_org' ||
    dataSource === 'tu_darmstadt_de' ||
    dataSource === 'radboud_theses_nl' ||
    dataSource === 'cimmyt_org' ||
    dataSource === 'viu_ca' ||
    dataSource === 'ouc_cy' ||
    dataSource === 'lakehead_ca' ||
    dataSource === 'uop_gr' ||
    dataSource === 'unimeta_co' ||
    dataSource === 'kapadokya_tr' ||
    dataSource === 'ticaret_tr' ||
    dataSource === 'uminho_pt_dv' ||
    dataSource === 'epfl_ch' ||
    dataSource === 'aalto_fi' ||
    dataSource === 'utb_ec' ||
    dataSource === 'utc_ec' ||
    dataSource === 'upse_ec' ||
    dataSource === 'uclv_cu' ||
    dataSource === 'ueb_ec' ||
    dataSource === 'unitec_hn' ||
    dataSource === 'fuc_co' ||
    dataSource === 'hsu_de' ||
    dataSource === 'ibict_pesq_br_dv' ||
    dataSource === 'redcol_co_vf' ||
    dataSource === 'arp_hu_dv' ||
    dataSource === 'caltech_authors_us_inv' ||
    dataSource === 'uchicago_us_inv' ||
    dataSource === 'tudodata_de_dv' ||
    dataSource === 'berkeley_us_dv' ||
    dataSource === 'trr170_de_dv' ||
    dataSource === 'uliege_be_dv' ||
    dataSource === 'muenster_de_inv' ||
    dataSource === 'unive_it_dv' ||
    dataSource === 'cesa_co_dv' ||
    dataSource === 'oasisbr_vf' ||
    dataSource === 'rogue_scholar_inv' ||
    dataSource === 'cern_repo_inv' ||
    dataSource === 'icimod_himaldoc_inv' ||
    dataSource === 'hcommons_works_inv' ||
    dataSource === 'unesco_openscience_inv' ||
    dataSource === 'materialscloud_ch_inv' ||
    dataSource === 'taltech_ee_inv' ||
    dataSource === 'bollandianum_be_inv' ||
    dataSource === 'msdlive_us_inv' ||
    dataSource === 'bamberg_de_inv' ||
    dataSource === 'kth_se_inv' ||
    dataSource === 'griffith_au' ||
    dataSource === 'aperta_tr_inv' ||
    dataSource === 'loar_dk' ||
    dataSource === 'iochem_es' ||
    dataSource === 'berd_nfdi_de_inv' ||
    dataSource === 'ebp_inp_pl' ||
    dataSource === 'eosc_cz_inv' ||
    dataSource === 'uibk_at_inv' ||
    dataSource === 'usm_data_my' ||
    dataSource === 'clarin_pl_ds' ||
    dataSource === 'uvci_ci_inv' ||
    dataSource === 'uist_mk_ds' ||
    dataSource === 'clarin_it_ds' ||
    dataSource === 'hhu_data_de_ds' ||
    dataSource === 'oedatarep_it_inv' ||
    dataSource === 'freidata_de_inv' ||
    dataSource === 'clarin_lt_ds' ||
    dataSource === 'nurdata_kz_ds' ||
    dataSource === 'nfdi4plants_de_inv' ||
    dataSource === 'udec_cl_dv' ||
    dataSource === 'usc_us_dv' ||
    dataSource === 'javeriana_co_dv' ||
    dataSource === 'clarin_dk_ds' ||
    dataSource === 'udistrital_co_dv' ||
    dataSource === 'istex_fr' ||
    dataSource === 'obis_marine' ||
    dataSource === 'nih_reporter_us' ||
    dataSource === 'reactome_pw' ||
    dataSource === 'europe_pmc_ppr' ||
    dataSource === 'data_europa_eu' ||
    dataSource === 'openreview_ml' ||
    dataSource === 'hf_papers_ai' ||
    dataSource === 'nsf_awards_us' ||
    dataSource === 'uniprot_lit_eu' ||
    dataSource === 'rcsb_pdb' ||
    dataSource === 'gutendex_books' ||
    dataSource === 'ebi_pride' ||
    dataSource === 'ebi_ols4' ||
    dataSource === 'ebi_interpro' ||
    dataSource === 'europe_pmc_pat' ||
    dataSource === 'uniprot_kb' ||
    dataSource === 'doaj_journals' ||
    dataSource === 'ror_orgs' ||
    dataSource === 'pubchem_ncbi' ||
    dataSource === 'checklistbank_col' ||
    dataSource === 'inaturalist_taxa' ||
    dataSource === 'worms_marine' ||
    dataSource === 're3data_repos' ||
    dataSource === 'orcid_researchers' ||
    dataSource === 'crossref_journals' ||
    dataSource === 'crossref_funders' ||
    dataSource === 'osf_registrations' ||
    dataSource === 'osf_projects' ||
    dataSource === 'gbif_datasets' ||
    dataSource === 'nasa_cmr' ||
    dataSource === 'nasa_images' ||
    dataSource === 'europe_pmc_agr' ||
    dataSource === 'openfda_drugs' ||
    dataSource === 'who_gho' ||
    dataSource === 'uniprot_diseases' ||
    dataSource === 'europe_pmc_eth' ||
    dataSource === 'nobel_laureates' ||
    dataSource === 'ebi_biostudies' ||
    dataSource === 'ebi_metabolights' ||
    dataSource === 'ebi_rnacentral' ||
    dataSource === 'ebi_biosamples' ||
    dataSource === 'uniprot_proteomes' ||
    dataSource === 'uniprot_taxonomy' ||
    dataSource === 'uniprot_keywords' ||
    dataSource === 'gbif_species' ||
    dataSource === 'openlibrary_authors' ||
    dataSource === 'openfda_devices' ||
    dataSource === 'ena_portal_studies' ||
    dataSource === 'europe_pmc_ctx' ||
    dataSource === 'europe_pmc_hir' ||
    dataSource === 'ebi_biomodels' ||
    dataSource === 'ebi_atlas' ||
    dataSource === 'ebi_eva' ||
    dataSource === 'ebi_intact' ||
    dataSource === 'uniprot_subcell' ||
    dataSource === 'uniprot_databases' ||
    dataSource === 'gbif_orgs' ||
    dataSource === 'openfda_food_recalls' ||
    dataSource === 'artic_artworks' ||
    dataSource === 'wellcome_works' ||
    dataSource === 'smithsonian_open' ||
    dataSource === 'cleveland_art' ||
    dataSource === 'usda_fdc' ||
    dataSource === 'ebi_omim' ||
    dataSource === 'ebi_chebi' ||
    dataSource === 'ebi_go' ||
    dataSource === 'ebi_emdb' ||
    dataSource === 'ebi_efo' ||
    dataSource === 'ebi_pdbe' ||
    dataSource === 'openfda_drug_recalls' ||
    dataSource === 'openfda_device_510k' ||
    dataSource === 'federal_register' ||
    dataSource === 'ebi_mesh' ||
    dataSource === 'ebi_pfam' ||
    dataSource === 'ebi_rfam' ||
    dataSource === 'ebi_metabolomics_wb' ||
    dataSource === 'ebi_ensembl_genomes' ||
    dataSource === 'ebi_taxonomy' ||
    dataSource === 'gbif_collections' ||
    dataSource === 'gbif_institutions' ||
    dataSource === 'openlibrary_subjects' ||
    dataSource === 'openfda_drug_ndc' ||
    dataSource === 'openfda_device_recalls' ||
    dataSource === 'openfda_drug_events' ||
    dataSource === 'openfda_animal_events' ||
    dataSource === 'openfda_device_pma' ||
    dataSource === 'openfda_food_event' ||
    dataSource === 'openfda_device_udi' ||
    dataSource === 'openfda_cosmetic_event' ||
    dataSource === 'nasa_neo' ||
    dataSource === 'usgs_earthquakes' ||
    dataSource === 'worldbank_indicators' ||
    dataSource === 'ebi_merops' ||
    dataSource === 'ebi_uniref100' ||
    dataSource === 'ebi_chembl_assay' ||
    dataSource === 'nobel_prizes' ||
    dataSource === 'worldbank_countries' ||
    dataSource === 'gbif_occurrences' ||
    dataSource === 'nasa_donki_cme' ||
    dataSource === 'nasa_donki_gst' ||
    dataSource === 'openfda_drugsfda' ||
    dataSource === 'openfda_device_reg' ||
    dataSource === 'ebi_sra_study' ||
    dataSource === 'ebi_rhea' ||
    dataSource === 'ebi_uniref90' ||
    dataSource === 'ebi_uniref50' ||
    dataSource === 'ebi_chembl_target' ||
    dataSource === 'nlm_icd10' ||
    dataSource === 'nlm_conditions' ||
    dataSource === 'nlm_rxterms' ||
    dataSource === 'nlm_genes' ||
    dataSource === 'nlm_hpo' ||
    dataSource === 'nlm_loinc' ||
    dataSource === 'nasa_donki_flr' ||
    dataSource === 'nasa_donki_sep' ||
    dataSource === 'nasa_donki_ips' ||
    dataSource === 'noaa_swpc_alerts' ||
    dataSource === 'noaa_solar_cycle' ||
    dataSource === 'ebi_alphafold' ||
    dataSource === 'openlibrary_books' ||
    dataSource === 'nasa_exoplanets' ||
    dataSource === 'nasa_eonet' ||
    dataSource === 'openfda_drug_shortages' ||
    dataSource === 'noaa_kp_index' ||
    dataSource === 'rxnav_drugs' ||
    dataSource === 'nlm_icd11' ||
    dataSource === 'nlm_snps' ||
    dataSource === 'nlm_diseases' ||
    dataSource === 'nlm_icd9dx' ||
    dataSource === 'nlm_icd9sg' ||
    dataSource === 'nlm_ucum' ||
    dataSource === 'datacite_clients' ||
    dataSource === 'wb_sources' ||
    dataSource === 'wb_topics' ||
    dataSource === 'nih_rxclass' ||
    dataSource === 'nlm_cosmic' ||
    dataSource === 'nlm_refseqs' ||
    dataSource === 'nlm_hcpcs' ||
    dataSource === 'nlm_procedures' ||
    dataSource === 'nlm_cyto' ||
    dataSource === 'openfda_tobacco_problem' ||
    dataSource === 'noaa_goes_xray' ||
    dataSource === 'nasa_donki_hss' ||
    dataSource === 'noaa_goes_protons' ||
    dataSource === 'gdc_projects' ||
    dataSource === 'cbioportal_studies' ||
    dataSource === 'jpl_cad' ||
    dataSource === 'jpl_fireball' ||
    dataSource === 'jpl_sentry' ||
    dataSource === 'll2_launches' ||
    dataSource === 'vam_objects' ||
    dataSource === 'openfda_dev_recall' ||
    dataSource === 'openfda_nsde' ||
    dataSource === 'openfda_historical' ||
    dataSource === 'noaa_goes_flares' ||
    dataSource === 'nasa_donki_wsa' ||
    dataSource === 'nasa_donki_notif' ||
    dataSource === 'openfda_device_event' ||
    dataSource === 'gdc_genes' ||
    dataSource === 'cbioportal_cancertypes' ||
    dataSource === 'nlm_npi_org' ||
    dataSource === 'nlm_npi_idv' ||
    dataSource === 'wb_regions' ||
    dataSource === 'wb_income' ||
    dataSource === 'noaa_goes_mag' ||
    dataSource === 'noaa_goes_electrons' ||
    dataSource === 'noaa_swpc_kp1m' ||
    dataSource === 'gdc_cases' ||
    dataSource === 'gdc_files' ||
    dataSource === 'cbioportal_gene_panels' ||
    dataSource === 'datacite_prefixes' ||
    dataSource === 'crossref_types' ||
    dataSource === 'gbif_networks' ||
    dataSource === 'gbif_nodes' ||
    dataSource === 'obis_institutes' ||
    dataSource === 'obis_nodes' ||
    dataSource === 'noaa_swpc_dst' ||
    dataSource === 'noaa_swpc_f107' ||
    dataSource === 'noaa_swpc_sunspots' ||
    dataSource === 'spaceflight_news_articles' ||
    dataSource === 'spaceflight_news_reports' ||
    dataSource === 'spaceflight_news_blogs' ||
    dataSource === 'reactome_top_pathways' ||
    dataSource === 'reactome_species' ||
    dataSource === 'ensembl_species' ||
    dataSource === 'gdc_annotations' ||
    dataSource === 'cbioportal_genes' ||
    dataSource === 'obis_countries' ||
    dataSource === 'obis_areas' ||
    dataSource === 'noaa_swpc_regions' ||
    dataSource === 'noaa_swpc_kp_forecast' ||
    dataSource === 'nasa_osd' ||
    dataSource === 'ibge_pesquisas' ||
    dataSource === 'ibge_noticias' ||
    dataSource === 'bdmep_stations' ||
    dataSource === 'noaa_swpc_scales' ||
    dataSource === 'nasa_donki_rbe' ||
    dataSource === 'nasa_donki_mpc' ||
    dataSource === 'noaa_swpc_predicted_sc' ||
    dataSource === 'ensembl_compara' ||
    dataSource === 'wb_lending' ||
    dataSource === 'open_meteo_geo' ||
    dataSource === 'gbif_installations' ||
    dataSource === 'ibge_metadados' ||
    dataSource === 'ibge_paises' ||
    dataSource === 'ibge_estados' ||
    dataSource === 'camara_proposicoes' ||
    dataSource === 'camara_eventos' ||
    dataSource === 'bcb_sgs_selic' ||
    dataSource === 'bcb_sgs_ipca' ||
    dataSource === 'bcb_sgs_pib' ||
    dataSource === 'bcb_sgs_cambio' ||
    dataSource === 'fiocruz_dengue' ||
    dataSource === 'ebi_ols_ontologies' ||
    dataSource === 'usgs_m45_week' ||
    dataSource === 'usgs_significant_month' ||
    dataSource === 'usgs_all_day' ||
    dataSource === 'noaa_swpc_solar_prob' ||
    dataSource === 'inmet_estacoes_m' ||
    dataSource === 'clinicaltrials_fields' ||
    dataSource === 'ibge_mesorregioes' ||
    dataSource === 'ibge_municipios' ||
    dataSource === 'camara_orgaos' ||
    dataSource === 'camara_frentes' ||
    dataSource === 'bcb_sgs_cdi' ||
    dataSource === 'bcb_sgs_igpm' ||
    dataSource === 'fiocruz_chikungunya' ||
    dataSource === 'dicionario_aberto' ||
    dataSource === 'dicionario_aberto_prefix' ||
    dataSource === 'dicionario_aberto_infix' ||
    dataSource === 'dicionario_pt_free' ||
    dataSource === 'medlineplus_cid10' ||
    dataSource === 'medlineplus_cid10_es' ||
    dataSource === 'mydisease_info' ||
    dataSource === 'open_targets_diseases' ||
    dataSource === 'ols4_doid' ||
    dataSource === 'ols4_mondo' ||
    dataSource === 'ols4_ordo' ||
    dataSource === 'orphadata_cid' ||
    dataSource === 'opencitations_index' ||
    dataSource === 'dicionario_aberto_suffix' ||
    dataSource === 'freedict_en' ||
    dataSource === 'freedict_es' ||
    dataSource === 'datamuse_lexicon' ||
    dataSource === 'mygene_info' ||
    dataSource === 'open_targets_targets' ||
    dataSource === 'open_targets_drugs' ||
    dataSource === 'ols4_ncit' ||
    dataSource === 'ols4_hp' ||
    dataSource === 'ols4_so' ||
    dataSource === 'disease_sh_countries' ||
    dataSource === 'brasilapi_isbn' ||
    dataSource === 'openlibrary_isbn' ||
    dataSource === 'crossref_isbn' ||
    dataSource === 'hathitrust_isbn' ||
    dataSource === 'inventaire_isbn' ||
    dataSource === 'openbd_isbn' ||
    dataSource === 'loc_books_isbn' ||
    dataSource === 'crossref_issn' ||
    dataSource === 'crossref_issn_works' ||
    dataSource === 'doaj_issn' ||
    dataSource === 'doaj_articles_issn' ||
    dataSource === 'hathitrust_issn' ||
    dataSource === 'nlm_catalog_issn' ||
    dataSource === 'europepmc_issn' ||
    dataSource === 'openaire_graph_v2' ||
    dataSource === 'joss_papers' ||
    dataSource === 'scipost_pubs' ||
    dataSource === 'hal_theses' ||
    dataSource === 'hal_comm' ||
    dataSource === 'hal_report' ||
    dataSource === 'epmc_preprints' ||
    dataSource === 'epmc_reviews' ||
    dataSource === 'epmc_clinical' ||
    dataSource === 'opencitations_refs' ||
    dataSource === 'opencitations_meta' ||
    dataSource === 'orcid_public' ||
    dataSource === 'datacite_dissertations' ||
    dataSource === 'datacite_conference' ||
    dataSource === 'zenodo_software' ||
    dataSource === 'zenodo_presentations' ||
    dataSource === 'zenodo_posters' ||
    dataSource === 'zenodo_datasets' ||
    dataSource === 'hal_hdr' ||
    dataSource === 'hal_book' ||
    dataSource === 'hal_chapter' ||
    dataSource === 'hal_preprint' ||
    dataSource === 'epmc_meta' ||
    dataSource === 'epmc_systematic' ||
    dataSource === 'epmc_cases' ||
    dataSource === 'epmc_haspdf' ||
    dataSource === 'epmc_openaccess' ||
    dataSource === 'cordis_projects' ||
    dataSource === 'cordis_results' ||
    dataSource === 'loc_subjects' ||
    dataSource === 'loc_names' ||
    dataSource === 'viaf_authorities' ||
    dataSource === 'openaire_datasets' ||
    dataSource === 'openaire_software' ||
    dataSource === 'openaire_other' ||
    dataSource === 'hal_software' ||
    dataSource === 'hal_poster' ||
    dataSource === 'hal_lecture' ||
    dataSource === 'hal_mem' ||
    dataSource === 'hal_patent' ||
    dataSource === 'zenodo_images' ||
    dataSource === 'zenodo_videos' ||
    dataSource === 'zenodo_lessons' ||
    dataSource === 'zenodo_workflow' ||
    dataSource === 'epmc_rct' ||
    dataSource === 'epmc_guideline' ||
    dataSource === 'epmc_comparative' ||
    dataSource === 'epmc_multicenter' ||
    dataSource === 'epmc_observational' ||
    dataSource === 'epmc_validation' ||
    dataSource === 'openaire_oa_pubs' ||
    dataSource === 'zenodo_article' ||
    dataSource === 'zenodo_preprint' ||
    dataSource === 'zenodo_report' ||
    dataSource === 'zenodo_confpaper' ||
    dataSource === 'zenodo_workingpaper' ||
    dataSource === 'hal_art' ||
    dataSource === 'hal_proceedings' ||
    dataSource === 'hal_issue' ||
    dataSource === 'hal_blog' ||
    dataSource === 'hal_img' ||
    dataSource === 'hal_map' ||
    dataSource === 'hal_video' ||
    dataSource === 'hal_son' ||
    dataSource === 'epmc_editorial' ||
    dataSource === 'epmc_letter' ||
    dataSource === 'epmc_evaluation' ||
    dataSource === 'epmc_pragmatic' ||
    dataSource === 'epmc_phase1' ||
    dataSource === 'epmc_phase2' ||
    dataSource === 'epmc_phase3' ||
    dataSource === 'epmc_historical' ||
    dataSource === 'epmc_techreport' ||
    dataSource === 'epmc_consensus' ||
    dataSource === 'idref_sudoc' ||
    dataSource === 'data_gouv_fr' ||
    dataSource === 'uk_data_gov' ||
    dataSource === 'ca_open_gov' ||
    dataSource === 'zenodo_datamanagementplan' ||
    dataSource === 'zenodo_proposal' ||
    dataSource === 'zenodo_softwaredoc' ||
    dataSource === 'zenodo_taxonomictreatment' ||
    dataSource === 'zenodo_book_section' ||
    dataSource === 'zenodo_deliverable' ||
    dataSource === 'zenodo_annotation' ||
    dataSource === 'zenodo_diagram' ||
    dataSource === 'zenodo_photo' ||
    dataSource === 'zenodo_plot' ||
    dataSource === 'zenodo_other' ||
    dataSource === 'hal_notice' ||
    dataSource === 'hal_other' ||
    dataSource === 'hal_trad' ||
    dataSource === 'epmc_comment' ||
    dataSource === 'epmc_erratum' ||
    dataSource === 'epmc_phase4' ||
    dataSource === 'epmc_controlled_trial' ||
    dataSource === 'epmc_biography' ||
    dataSource === 'epmc_retracted' ||
    dataSource === 'epmc_meta_oa' ||
    dataSource === 'epmc_twin_study' ||
    dataSource === 'epmc_equivalence_trial' ||
    dataSource === 'epmc_clinical_study' ||
    dataSource === 'epmc_dataset' ||
    dataSource === 'epmc_systematic_oa' ||
    dataSource === 'epmc_case_oa' ||
    dataSource === 'hf_datasets' ||
    dataSource === 'hf_models' ||
    dataSource === 'hf_spaces' ||
    dataSource === 'openml_datasets' ||
    dataSource === 'openml_tasks' ||
    dataSource === 'openml_flows' ||
    dataSource === 'github_sci_repos' ||
    dataSource === 'crates_sci' ||
    dataSource === 'openaire_oa_datasets' ||
    dataSource === 'openaire_oa_software' ||
    dataSource === 'plos_biology' ||
    dataSource === 'plos_medicine' ||
    dataSource === 'plos_genetics' ||
    dataSource === 'plos_pathogens' ||
    dataSource === 'plos_compbiol' ||
    dataSource === 'plos_ntd' ||
    dataSource === 'plos_one_oa' ||
    dataSource === 'plos_research_articles' ||
    dataSource === 'plos_reviews' ||
    dataSource === 'epmc_clinical_conf' ||
    dataSource === 'epmc_guideline_oa' ||
    dataSource === 'epmc_rct_oa' ||
    dataSource === 'epmc_review_oa' ||
    dataSource === 'epmc_clinical_oa' ||
    dataSource === 'epmc_nonus_funded' ||
    dataSource === 'epmc_nih_funded' ||
    dataSource === 'epmc_news' ||
    dataSource === 'epmc_lecture' ||
    dataSource === 'epmc_intro_journal' ||
    dataSource === 'fgv_sp_dspace' ||
    dataSource === 'usp_oasisbr' ||
    dataSource === 'unicamp_oasisbr' ||
    dataSource === 'unesp_oasisbr' ||
    dataSource === 'pucsp_oasisbr' ||
    dataSource === 'ufscar_oasisbr' ||
    dataSource === 'ipen_sp_oasisbr' ||
    dataSource === 'ifsp_oasisbr' ||
    dataSource === 'unoeste_sp_oasisbr' ||
    dataSource === 'unitau_sp_oasisbr' ||
    dataSource === 'famerp_sp_oasisbr' ||
    dataSource === 'uniso_sp_oasisbr' ||
    dataSource === 'unifesp_epmc' ||
    dataSource === 'ufabc_epmc' ||
    dataSource === 'butantan_epmc' ||
    dataSource === 'einstein_sp_epmc' ||
    dataSource === 'ita_sp_crossref' ||
    dataSource === 'inpe_sp_crossref' ||
    dataSource === 'insper_sp_crossref' ||
    dataSource === 'unip_sp_crossref' ||
    dataSource === 'unifafibe_nwsp_oasisbr' ||
    dataSource === 'faceres_nwsp_oasisbr' ||
    dataSource === 'fatec_nwsp_oasisbr' ||
    dataSource === 'hospital_amor_barretos_epmc' ||
    dataSource === 'unesp_ibilce_epmc' ||
    dataSource === 'unesp_ilha_solteira_epmc' ||
    dataSource === 'facisb_barretos_epmc' ||
    dataSource === 'unifipa_catanduva_epmc' ||
    dataSource === 'unilago_sjrp_epmc' ||
    dataSource === 'unesp_aracatuba_crossref' ||
    dataSource === 'unirp_sjrp_crossref' ||
    dataSource === 'unifeb_barretos_crossref' ||
    dataSource === 'unisalesiano_aracatuba_crossref' ||
    dataSource === 'unitoledo_aracatuba_crossref' ||
    dataSource === 'univ_brasil_fernandopolis_crossref' ||
    dataSource === 'unijales_nwsp_crossref' ||
    dataSource === 'catanduva_nwsp_crossref' ||
    dataSource === 'birigui_nwsp_crossref' ||
    dataSource === 'uniara_nwsp_oasisbr' ||
    dataSource === 'unesp_jaboticabal_epmc' ||
    dataSource === 'funfarme_hb_sjrp_epmc' ||
    dataSource === 'santa_casa_sjrp_epmc' ||
    dataSource === 'santa_casa_barretos_epmc' ||
    dataSource === 'adolfo_lutz_sjrp_epmc' ||
    dataSource === 'apta_nwsp_epmc' ||
    dataSource === 'unorp_sjrp_epmc' ||
    dataSource === 'unifunec_sfs_crossref' ||
    dataSource === 'funepe_penapolis_crossref' ||
    dataSource === 'andradina_fea_crossref' ||
    dataSource === 'taquaritinga_fatec_crossref' ||
    dataSource === 'ifsp_barretos_crossref' ||
    dataSource === 'ifsp_votuporanga_crossref' ||
    dataSource === 'fatec_aracatuba_crossref' ||
    dataSource === 'fatec_jales_crossref' ||
    dataSource === 'fatec_rio_preto_epmc' ||
    dataSource === 'santa_casa_votuporanga_epmc' ||
    dataSource === 'santa_casa_catanduva_epmc' ||
    dataSource === 'beneficencia_port_sjrp_epmc' ||
    dataSource === 'unesp_araraquara_epmc' ||
    dataSource === 'imes_catanduva_crossref' ||
    dataSource === 'fatec_catanduva_crossref' ||
    dataSource === 'fatec_bebedouro_crossref' ||
    dataSource === 'fatec_jaboticabal_crossref' ||
    dataSource === 'fatec_matao_crossref' ||
    dataSource === 'ifsp_catanduva_crossref' ||
    dataSource === 'ifsp_birigui_crossref' ||
    dataSource === 'apta_colina_crossref' ||
    dataSource === 'apta_pindorama_crossref' ||
    dataSource === 'fafram_ituverava_crossref' ||
    dataSource === 'bebedouro_polo_crossref' ||
    dataSource === 'unesp_bauru_epmc' ||
    dataSource === 'unesp_prudente_epmc' ||
    dataSource === 'unaerp_rp_epmc' ||
    dataSource === 'unesp_assis_epmc' ||
    dataSource === 'lauro_souza_lima_epmc' ||
    dataSource === 'famema_marilia_epmc' ||
    dataSource === 'unesp_dracena_epmc' ||
    dataSource === 'unesp_marilia_epmc' ||
    dataSource === 'unesp_franca_epmc' ||
    dataSource === 'unicep_sao_carlos_epmc' ||
    dataSource === 'unifai_adamantina_epmc' ||
    dataSource === 'fema_assis_epmc' ||
    dataSource === 'fatec_lins_crossref' ||
    dataSource === 'fatec_bauru_crossref' ||
    dataSource === 'fatec_marilia_crossref' ||
    dataSource === 'fatec_sertaozinho_crossref' ||
    dataSource === 'ifsp_araraquara_crossref' ||
    dataSource === 'ifsp_matao_crossref' ||
    dataSource === 'fib_bauru_crossref' ||
    dataSource === 'moura_lacerda_rp_crossref' ||
    dataSource === 'unesp_botucatu_epmc' ||
    dataSource === 'usp_fob_bauru_epmc' ||
    dataSource === 'unesp_rio_claro_epmc' ||
    dataSource === 'usp_ffclrp_rp_epmc' ||
    dataSource === 'usp_fcfrp_rp_epmc' ||
    dataSource === 'usp_fmrp_rp_epmc' ||
    dataSource === 'usp_hrac_bauru_epmc' ||
    dataSource === 'unisagrado_bauru_epmc' ||
    dataSource === 'unifio_ourinhos_epmc' ||
    dataSource === 'usp_ifsc_sao_carlos_epmc' ||
    dataSource === 'usp_forp_rp_epmc' ||
    dataSource === 'usp_iqsc_sao_carlos_epmc' ||
    dataSource === 'unesp_rosana_epmc' ||
    dataSource === 'unifacef_franca_epmc' ||
    dataSource === 'fatec_garca_crossref' ||
    dataSource === 'fatec_adamantina_crossref' ||
    dataSource === 'fatec_jahu_crossref' ||
    dataSource === 'ifsp_sertaozinho_crossref' ||
    dataSource === 'faccat_tupa_crossref' ||
    dataSource === 'univem_marilia_crossref' ||
    dataSource === 'unifev_votuporanga_epmc' ||
    dataSource === 'santa_casa_jales_epmc' ||
    dataSource === 'unimar_marilia_epmc' ||
    dataSource === 'unifran_franca_epmc' ||
    dataSource === 'barao_maua_rp_epmc' ||
    dataSource === 'hospital_amaral_carvalho_epmc' ||
    dataSource === 'santa_casa_araraquara_epmc' ||
    dataSource === 'santa_casa_bauru_epmc' ||
    dataSource === 'he_bauru_epmc' ||
    dataSource === 'santa_casa_marilia_epmc' ||
    dataSource === 'santa_casa_rp_epmc' ||
    dataSource === 'hcrp_usp_epmc' ||
    dataSource === 'unesp_ourinhos_epmc' ||
    dataSource === 'unip_araraquara_epmc' ||
    dataSource === 'fatec_barretos_crossref' ||
    dataSource === 'fatec_araraquara_crossref' ||
    dataSource === 'ifsp_ilha_solteira_crossref' ||
    dataSource === 'ifsp_epitacio_crossref' ||
    dataSource === 'ifsp_botucatu_crossref' ||
    dataSource === 'unesp_tupa_crossref' ||
    dataSource === 'usp_eerp_rp_epmc' ||
    dataSource === 'usp_fearp_rp_epmc' ||
    dataSource === 'hemocentro_rp_epmc' ||
    dataSource === 'usp_eesc_sao_carlos_epmc' ||
    dataSource === 'embrapa_pec_sudeste_epmc' ||
    dataSource === 'santa_casa_franca_epmc' ||
    dataSource === 'anhanguera_rp_epmc' ||
    dataSource === 'estacio_rp_epmc' ||
    dataSource === 'hc_botucatu_epmc' ||
    dataSource === 'hc_marilia_epmc' ||
    dataSource === 'hb_bauru_epmc' ||
    dataSource === 'famesp_botucatu_epmc' ||
    dataSource === 'unesp_sorocaba_epmc' ||
    dataSource === 'unesp_sjc_epmc' ||
    dataSource === 'unesp_registro_epmc' ||
    dataSource === 'unesp_itapeva_epmc' ||
    dataSource === 'unesp_guaratingueta_epmc' ||
    dataSource === 'unifeob_sjbg_epmc' ||
    dataSource === 'ifsp_piracicaba_crossref' ||
    dataSource === 'ifsp_registro_crossref' ||
    dataSource === 'ha_barretos_irc_epmc' ||
    dataSource === 'unesp_feis_epmc' ||
    dataSource === 'unesp_fcav_epmc' ||
    dataSource === 'unesp_fcl_araraquara_epmc' ||
    dataSource === 'unesp_bauru_fc_epmc' ||
    dataSource === 'unesp_fmvz_botucatu_epmc' ||
    dataSource === 'unesp_ibb_botucatu_epmc' ||
    dataSource === 'unesp_fca_botucatu_epmc' ||
    dataSource === 'unesp_fct_epmc' ||
    dataSource === 'fatec_botucatu_epmc' ||
    dataSource === 'usp_esalq_piracicaba_epmc' ||
    dataSource === 'usp_cena_piracicaba_epmc' ||
    dataSource === 'fop_unicamp_epmc' ||
    dataSource === 'puccamp_epmc' ||
    dataSource === 'unimep_piracicaba_epmc' ||
    dataSource === 'slmandic_campinas_epmc' ||
    dataSource === 'ital_campinas_epmc' ||
    dataSource === 'embrapa_meio_amb_epmc' ||
    dataSource === 'usf_oasisbr' ||
    dataSource === 'unisantos_oasisbr' ||
    dataSource === 'unesp_fcfar_epmc' ||
    dataSource === 'unesp_foar_epmc' ||
    dataSource === 'unesp_iq_araraquara_epmc' ||
    dataSource === 'unesp_araraquara_bio_epmc' ||
    dataSource === 'unesp_fmb_botucatu_epmc' ||
    dataSource === 'unesp_feb_bauru_epmc' ||
    dataSource === 'unesp_fcl_assis_epmc' ||
    dataSource === 'unesp_ib_rc_epmc' ||
    dataSource === 'unesp_igce_rc_epmc' ||
    dataSource === 'famerp_epmc' ||
    dataSource === 'faceres_epmc' ||
    dataSource === 'unirp_epmc' ||
    dataSource === 'unifeb_epmc' ||
    dataSource === 'uniara_epmc' ||
    dataSource === 'unifafibe_beb_epmc' ||
    dataSource === 'centro_onco_rp_epmc' ||
    dataSource === 'cnpem_campinas_epmc' ||
    dataSource === 'iac_campinas_epmc' ||
    dataSource === 'fmj_jundiai_epmc' ||
    dataSource === 'ifsp_campinas_epmc' ||
    dataSource === 'hr_prudente_epmc' ||
    dataSource === 'unip_bauru_epmc' ||
    dataSource === 'unip_campinas_epmc' ||
    dataSource === 'unip_sorocaba_epmc' ||
    dataSource === 'imes_catanduva_epmc' ||
    dataSource === 'beneficencia_rp_epmc' ||
    dataSource === 'unesp_foa_aracatuba_epmc' ||
    dataSource === 'unesp_fmva_aracatuba_epmc' ||
    dataSource === 'unesp_fc_bauru_ef_epmc' ||
    dataSource === 'unesp_marilia_ffc_epmc' ||
    dataSource === 'unesp_ict_sjc_epmc' ||
    dataSource === 'unesp_icts_sorocaba_epmc' ||
    dataSource === 'unimed_piracicaba_epmc' ||
    dataSource === 'fatec_jaboticabal_epmc' ||
    dataSource === 'ufscar_sorocaba_epmc' ||
    dataSource === 'ufscar_araras_epmc' ||
    dataSource === 'hemocentro_unicamp_epmc' ||
    dataSource === 'hc_unicamp_epmc' ||
    dataSource === 'huc_puc_campinas_epmc' ||
    dataSource === 'unasp_sp_epmc' ||
    dataSource === 'feis_oasisbr' ||
    dataSource === 'feis_crossref' ||
    dataSource === 'feis_fitossanidade_epmc' ||
    dataSource === 'feis_fitotecnia_epmc' ||
    dataSource === 'feis_zootecnia_epmc' ||
    dataSource === 'feis_biologia_epmc' ||
    dataSource === 'feis_eng_civil_epmc' ||
    dataSource === 'feis_eng_eletrica_epmc' ||
    dataSource === 'feis_eng_mecanica_epmc' ||
    dataSource === 'feis_fisica_quimica_epmc' ||
    dataSource === 'feis_matematica_epmc' ||
    dataSource === 'feis_solos_epmc' ||
    dataSource === 'feis_quimica_epmc' ||
    dataSource === 'feis_agro_epmc' ||
    dataSource === 'feis_energia_epmc' ||
    dataSource === 'feis_ambiente_epmc' ||
    dataSource === 'feis_alimentos_epmc' ||
    dataSource === 'feis_ecologia_epmc' ||
    dataSource === 'feis_biotecnologia_epmc' ||
    dataSource === 'feis_eng_agricola_epmc' ||
    dataSource === 'unifunec_rfc_oai' ||
    dataSource === 'unifunec_rfce_oai' ||
    dataSource === 'unifunec_forum_oai' ||
    dataSource === 'unifunec_sempex_oai' ||
    dataSource === 'unifunec_educ_oai' ||
    dataSource === 'unifunec_rfco_oai' ||
    dataSource === 'unifunec_rfcn_oai' ||
    dataSource === 'unifunec_asae_oai' ||
    dataSource === 'unifunec_ajof_oai' ||
    dataSource === 'unifunec_asp_oai' ||
    dataSource === 'unifunec_openalex' ||
    dataSource === 'unifunec_saude_openalex' ||
    dataSource === 'unifunec_sociais_openalex' ||
    dataSource === 'unifunec_vida_openalex' ||
    dataSource === 'unifunec_fisicas_openalex' ||
    dataSource === 'unifunec_oasisbr' ||
    dataSource === 'unifunec_epmc';

  const shouldFetchGlobal =
    !savedOnly &&
    !reportedOnly &&
    (isSingleRemoteRepo ||
      Boolean(citedByTarget?.openAlexId) ||
      Boolean(relatedTarget?.openAlexId) ||
      (dataSource === 'unified' && debouncedSearch.length > 0));

  useEffect(() => {
    let active = true;
    if (!shouldFetchGlobal) {
      setGlobalArticles([]);
      setGlobalTotalCount(0);
      setLoadingGlobal(false);
      setGlobalError(null);
      setRepoPortalUrl('');
      setScholarUsedFallback(false);
      setStreamingStatus(null);
      return;
    }

    setLoadingGlobal(true);
    setGlobalError(null);

    const targetPage = isSingleRemoteRepo || citedByTarget || relatedTarget ? currentPage : 1;

    // WAD.08.1AY.01: Real-time Streaming Unified Search across all active search extensions
    if (
      dataSource === 'unified' &&
      !citedByTarget?.openAlexId &&
      !relatedTarget?.openAlexId
    ) {
      const useStreaming =
        settings.realtimeStreamingUnified && isExtensionEnabled('ext_realtime_unified');

      setGlobalArticles([]);
      setRepoPortalUrl('');
      setScholarUsedFallback(false);

      if (useStreaming) {
        setStreamingStatus({
          completed: [],
          total: enabledRepoModes.length,
          done: enabledRepoModes.length === 0,
        });
      } else {
        setStreamingStatus(null);
      }

      searchAllActiveReposStreaming(
        {
          queryText: debouncedSearch,
          scope: searchField,
          exactAuthor: exactAuthorMatch,
          languageFilter,
          yearStart,
          yearEnd,
          openAccessOnly: oaOnly,
          sortBy,
          page: 1,
          perPage: settings.unifiedMaxPerRepo,
        },
        enabledRepoModes,
        (chunk) => {
          if (!active || !useStreaming) return;
          setGlobalArticles(chunk.items);
          setGlobalTotalCount(chunk.totalCount);
          setStreamingStatus({
            completed: chunk.completedRepos,
            total: chunk.totalRepos,
            done: chunk.done,
          });
          if (chunk.items.length > 0) {
            setLoadingGlobal(false);
          }
        },
        () => !active,
      )
        .then((finalChunk) => {
          if (!active) return;
          setGlobalArticles(finalChunk.items);
          setGlobalTotalCount(finalChunk.totalCount);
          if (useStreaming) {
            setStreamingStatus({
              completed: finalChunk.completedRepos,
              total: finalChunk.totalRepos,
              done: true,
            });
          }
        })
        .catch((err) => {
          if (!active) return;
          void reportClientRepoError({
            repoId: 'unified',
            repoLabel: 'Busca Unificada',
            queryText: debouncedSearch,
            scope: searchField,
            page: targetPage,
            error: err,
            method: 'unified',
          });
          setGlobalError(err instanceof Error ? err.message : 'Erro ao consultar repositórios externos.');
          setGlobalArticles([]);
        })
        .finally(() => {
          if (active) setLoadingGlobal(false);
        });

      return () => {
        active = false;
      };
    }

    setStreamingStatus(null);

    const runQuery = async () => {
      if (citedByTarget?.openAlexId || relatedTarget?.openAlexId || dataSource === 'global') {
        return searchGlobalScholarWorks({
          queryText: debouncedSearch,
          scope: searchField,
          languageFilter,
          yearStart,
          yearEnd,
          openAccessOnly: oaOnly,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
          citedByOpenAlexId: citedByTarget?.openAlexId,
          relatedToOpenAlexId: relatedTarget?.openAlexId,
        });
      }

      if (dataSource === 'scholar') {
        return searchGoogleScholarIntegrated({
          queryText: debouncedSearch,
          scope: searchField,
          languageFilter,
          yearStart,
          yearEnd,
          openAccessOnly: oaOnly,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'scielo') {
        return searchScieloArticles({
          queryText: debouncedSearch,
          scope: searchField,
          languageFilter,
          yearStart,
          yearEnd,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'epmc') {
        return searchEuropePmc({
          queryText: debouncedSearch,
          scope: searchField,
          yearStart,
          yearEnd,
          openAccessOnly: oaOnly,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'doaj') {
        return searchDoajArticles({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'crossref') {
        return searchCrossrefWorks({
          queryText: debouncedSearch,
          scope: searchField,
          yearStart,
          yearEnd,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'arxiv') {
        return searchArxivPapers({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'zenodo') {
        return searchZenodoRecords({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'plos') {
        return searchPlosArticles({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'hal') {
        return searchHalArchives({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'pubmed') {
        return searchPubMedArticles({
          queryText: debouncedSearch,
          scope: searchField,
          yearStart,
          yearEnd,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bdtd') {
        return searchBdtdTheses({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openaire') {
        return searchOpenAirePublications({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'eric') {
        return searchEricArticles({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'datacite') {
        return searchDataciteWorks({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'osf') {
        return searchOsfPreprints({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'lareferencia') {
        return searchLaReferenciaWorks({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'biorxiv') {
        return searchBiorxivPreprints({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'elife') {
        return searchElifeArticles({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'clinicaltrials') {
        return searchClinicalTrialsStudies({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa') {
        return searchNasaNtrsWorks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'worldbank') {
        return searchWorldBankPapers({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dryad') {
        return searchDryadDatasets({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'pmc') {
        return searchPmcFullText({
          queryText: debouncedSearch,
          scope: searchField,
          yearStart,
          yearEnd,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ncbibooks') {
        return searchNcbiBookshelf({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'harvard') {
        return searchHarvardDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gbif') {
        return searchGbifLiterature({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'chembl') {
        return searchChemblDocuments({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'undl') {
        return searchUnDigitalLibrary({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'mitdspace') {
        return searchMitDspace({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'osti') {
        return searchOstiRecords({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usgs') {
        return searchUsgsPublications({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'biostudies') {
        return searchBioStudies({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'medlineplus') {
        return searchMedlinePlusTopics({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'crossrefbooks') {
        return searchCrossrefBooks({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'inspirehep') {
        return searchInspireHep({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cinii') {
        return searchCiniiWorks({
          queryText: debouncedSearch,
          scope: searchField,
          sortBy,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'jstage') {
        return searchJstageArticles({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cepal') {
        return searchCepalWorks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unesp') {
        return searchUnespRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nber') {
        return searchNberPapers({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'caltechdata') {
        return searchCaltechData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'b2share') {
        return searchB2ShareRecords({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufmg') {
        return searchUfmgRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufba') {
        return searchUfbaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ipea') {
        return searchIpeaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'conicet') {
        return searchConicetDigital({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'borealis') {
        return searchBorealisDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dataversenl') {
        return searchDataverseNl({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'heidata') {
        return searchHeiData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'tuwien') {
        return searchTuWienData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uporto') {
        return searchUportoRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cernopendata') {
        return searchCernOpenData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufrj') {
        return searchUfrjPantheon({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufu') {
        return searchUfuRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufla') {
        return searchUflaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufes') {
        return searchUfesRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniandes') {
        return searchUniandesRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'pucp') {
        return searchPucpRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'northwestern') {
        return searchNorthwesternPrism({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nyu') {
        return searchNyuUltraViolet({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ulisboa') {
        return searchUlisboaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'upv') {
        return searchUpvRiuNet({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'iscte') {
        return searchIscteRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufscar') {
        return searchUfscarRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufjf') {
        return searchUfjfRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udelar') {
        return searchUdelarColibri({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'csuc') {
        return searchCsucDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'qdr') {
        return searchQdrSyracuse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'tugraz') {
        return searchTuGrazRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'fau') {
        return searchFauOpenRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufam') {
        return searchUfamRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufms') {
        return searchUfmsRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufpa') {
        return searchUfpaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'furg') {
        return searchFurgRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'darus') {
        return searchDarusStuttgart({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dataverseno') {
        return searchDataverseNo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unimi') {
        return searchUnimiDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufv') {
        return searchUfvLocus({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'rcaap') {
        return searchRcaapComum({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uac') {
        return searchUacRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'utad') {
        return searchUtadRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'osu') {
        return searchOsuKnowledgeBank({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uva') {
        return searchUvaLibraData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'aussda') {
        return searchAussdaArchive({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'fzjuelich') {
        return searchFzJuelichData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'crossda') {
        return searchCrossdaArchive({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'pku') {
        return searchPkuOpenData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifmg') {
        return searchIfmgRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ipl') {
        return searchIplRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ipb') {
        return searchIpbRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'okr') {
        return searchOkrRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uottawa') {
        return searchUottawaResearch({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'auckland') {
        return searchAucklandResearch({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ub') {
        return searchUbDiposit({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'us') {
        return searchUsIdus({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'asu') {
        return searchAsuDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'fiu') {
        return searchFiuDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'penn') {
        return searchPennCommons({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'vt') {
        return searchVTechWorks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udel') {
        return searchUdelDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nus') {
        return searchNusScholarBank({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'upza') {
        return searchUpPretoria({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dut') {
        return searchDutOpenScholar({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uibadan') {
        return searchUiIbadan({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifba') {
        return searchIfbaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufca') {
        return searchUfcaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ismt') {
        return searchIsmtRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'yale') {
        return searchYaleDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dartmouth') {
        return searchDartmouthDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uoregon') {
        return searchUoregonBank({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unbca') {
        return searchUnbCaDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gupea') {
        return searchGupeaGothenburg({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucp') {
        return searchUcpRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ualg') {
        return searchUalgSapientia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'utppa') {
        return searchUtpPanama({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unipampa') {
        return searchUnipampaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unila') {
        return searchUnilaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'adelaide') {
        return searchAdelaideLibrary({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'umass') {
        return searchUmassScholarWorks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'wisc') {
        return searchWisconsinMinds({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucd') {
        return searchUcdRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucc') {
        return searchUccCora({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'manitoba') {
        return searchManitobaMspace({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uwc') {
        return searchUwcEtd({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uma') {
        return searchUmaDigituma({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ipcb') {
        return searchIpcbRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifb') {
        return searchIfbRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'umn') {
        return searchUmnConservancy({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'iuindy') {
        return searchIuIndyScholarWorks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'comillas') {
        return searchComillasRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udspace') {
        return searchUdSpaceRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'temple') {
        return searchTempleScholarShare({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'tudortmund') {
        return searchTuDortmundEldorado({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gmu') {
        return searchGmuDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ipbeja') {
        return searchIpbejaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufersa') {
        return searchUfersaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uepg') {
        return searchUepgRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifsc') {
        return searchIfscRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifce') {
        return searchIfceRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dansarch') {
        return searchDansArchaeology({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dansssh') {
        return searchDansSsh({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'danslife') {
        return searchDansLifeSciences({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dansphys') {
        return searchDansPhysicalTech({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'mainz') {
        return searchMainzOpenScience({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'giessen') {
        return searchGiessenJlupub({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ipv') {
        return searchIpvRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'pucpdatos') {
        return searchPucpDatos({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifap') {
        return searchIfapRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifms') {
        return searchIfmsRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unibas') {
        return searchUnibasEdoc({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'upc') {
        return searchUpcCommons({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucalgary') {
        return searchUcalgaryPrism({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'wits') {
        return searchWitsWiredspace({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dalhousie') {
        return searchDalhousieDalspace({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'javeriana') {
        return searchJaverianaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'upf') {
        return searchUpfRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uv') {
        return searchUvRoderic({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'aut') {
        return searchAutTuwhera({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'mak') {
        return searchMakIr({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'repod') {
        return searchRepodIcm({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'fiocruz') {
        return searchFiocruzArcaDados({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udea') {
        return searchUdeaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usil') {
        return searchUsilRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udl') {
        return searchUdlRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'upna') {
        return searchUpnaAcademica({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ual') {
        return searchUalRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ujaen') {
        return searchUjaenRuja({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifro') {
        return searchIfroRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ubu') {
        return searchUbuRiubu({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifpe') {
        return searchIfpeRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucla') {
        return searchUclaDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'redu') {
        return searchReduUnicamp({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'icarda') {
        return searchCgiarMelData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'jagiellonian') {
        return searchJagiellonianRuj({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uce') {
        return searchUceEcuador({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bu') {
        return searchBostonOpenBu({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucuenca') {
        return searchUcuencaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'espol') {
        return searchEspolRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bilkent') {
        return searchBilkentRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'konstanz') {
        return searchKonstanzKops({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'quqa') {
        return searchQatarQspace({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'huberlin') {
        return searchHuBerlinEdoc({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'elte') {
        return searchElteEdit({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'hannover') {
        return searchHannoverRepo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'upatras') {
        return searchUpatrasNemertes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'arizona') {
        return searchArizonaRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'upc_pe') {
        return searchUpcPeruRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'itu') {
        return searchItuPolen({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unc_ar') {
        return searchUncCordobaRdu({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ku_us') {
        return searchKuScholarWorks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'aub') {
        return searchAubScholarWorks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unr_ar') {
        return searchUnrRephip({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ukzn') {
        return searchUkznResearchSpace({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'hacettepe') {
        return searchHacettepeOpenAccess({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'knust') {
        return searchKnustSpace({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unsaac') {
        return searchUnsaacRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'upch') {
        return searchUpchRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'strathke') {
        return searchStrathmoreKenya({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifrr') {
        return searchIfrrRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ntu_dr') {
        return searchNtuDrRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'kyoto') {
        return searchKyotoKurenai({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ankara') {
        return searchAnkaraRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'espe') {
        return searchEspeRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'sun_za') {
        return searchStellenboschSun({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unne') {
        return searchUnneRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uu_nl') {
        return searchUtrechtStudentTheses({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ua_es') {
        return searchAlicanteRua({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uib_es') {
        return searchUibRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uva_es') {
        return searchValladolidUvadoc({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'amu_pl') {
        return searchAmuPoznanAmur({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uni_pe') {
        return searchUniPeruRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ntu_tw') {
        return searchNtuTaiwanScholars({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'mcmaster') {
        return searchMcMasterMacSphere({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uw_edu') {
        return searchUwResearchWorks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'lincoln_nz') {
        return searchLincolnResearchArchive({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'istanbul_tr') {
        return searchIstanbulOpenAccess({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'marmara_tr') {
        return searchMarmaraOpenAccess({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ul_ie') {
        return searchUlLimerickRepo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'selcuk_tr') {
        return searchSelcukOpenAccess({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nuig_ie') {
        return searchGalwayRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucc_gh') {
        return searchUccGhanaSpace({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'tut_za') {
        return searchTutVitalRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cut_za') {
        return searchCutRepository({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uam_mx') {
        return searchUamAzcapotzalco({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uvic_ca') {
        return searchUvicSpace({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uis_co') {
        return searchUisNoesis({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udistrital') {
        return searchUdistritalRiud({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'utn_ar') {
        return searchUtnRiaArgentina({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'pucp_tesis') {
        return searchPucpTesis({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usm_cl') {
        return searchUsmChile({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'buap_mx') {
        return searchBuapMexico({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'reunir') {
        return searchUnirReunir({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'tec_cr') {
        return searchTecCostaRica({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'puce_ec') {
        return searchPuceEcuador({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'utp_co') {
        return searchUtpColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'tspace_ca') {
        return searchTorontoTSpace({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'qspace_ca') {
        return searchQueensQSpace({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'erepo_uef') {
        return searchUefErepo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'york_ca') {
        return searchYorkSpaceCa({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cput_za') {
        return searchCputEtd({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unza_zm') {
        return searchUnzaZambia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udp_cl') {
        return searchUdpChile({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unilibre') {
        return searchUnilibreColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniminuto') {
        return searchUniminutoColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unalm_pe') {
        return searchUnalmPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucsm_pe') {
        return searchUcsmPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uoc') {
        return searchUocOpenAccess({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uni_stuttgart') {
        return searchStuttgartElib({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unipi_gr') {
        return searchUnipiDione({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uned_cr') {
        return searchUnedCostaRica({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'goettingen_dv') {
        return searchGoettingenGroData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unab_co') {
        return searchUnabColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unad_co') {
        return searchUnadColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'aueb_gr') {
        return searchAuebPyxida({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uncp_pe') {
        return searchUncpPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bonn_dv') {
        return searchBonnData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'lasalle_co') {
        return searchLasalleColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unco_ar') {
        return searchUncomahueRdi({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'icesi') {
        return searchIcesiColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'vut_cz') {
        return searchVutBrno({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cefetmg') {
        return searchCefetMg({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nottingham') {
        return searchNottinghamRepo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uandes_cl') {
        return searchUandesChile({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'pucrs') {
        return searchPucrsTede({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucr_cr') {
        return searchUcrKerwa({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'rodbuk') {
        return searchRodbukPoland({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uba_ar') {
        return searchUbaFilo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'eciencia_dv') {
        return searchECienciaDatos({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'esan') {
        return searchEsanPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'sciencespo') {
        return searchSciencesPoData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cuhk_dv') {
        return searchCuhkResearchData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cip_dv') {
        return searchCipDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifal_br') {
        return searchIfalBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufcspa_br') {
        return searchUfcspaBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cifor_dv') {
        return searchCiforData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'umk_pl') {
        return searchUmkPoland({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'brin_dv') {
        return searchBrinDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'enap_br') {
        return searchEnapBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nycu_dv') {
        return searchNycuDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'lida_dv') {
        return searchLidaLithuania({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ulpgc_es') {
        return searchUlpgcAcceda({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uw_warsaw') {
        return searchUwWarsawPoland({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'odissei_dv') {
        return searchOdisseiNetherlands({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'vsb_cz') {
        return searchVsbOstrava({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'up_cz') {
        return searchUpcePardubice({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'tul_cz') {
        return searchTulLiberec({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'iyte_tr') {
        return searchIyteIzmir({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uludag_tr') {
        return searchUludagBursa({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'mackenzie_br') {
        return searchMackenzieBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bau_tr') {
        return searchBauIstanbul({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'balikesir_tr') {
        return searchBalikesirTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ur_pl') {
        return searchUrRzeszowPoland({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'kul_pl') {
        return searchKulLublinPoland({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'p_lodz') {
        return searchLodzTechPoland({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nie_dv') {
        return searchNieSingapore({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unesc_br') {
        return searchUnescBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ipp_pt') {
        return searchIppPorto({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'beykoz_tr') {
        return searchBeykozTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'kuleuven_be') {
        return searchKuLeuvenBelgium({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uu_repo_nl') {
        return searchUtrechtRepoNetherlands({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gtu_tr') {
        return searchGtuGebzeTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dicle_tr') {
        return searchDicleTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'omu_tr') {
        return searchOmuSamsunTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'comu_tr') {
        return searchComuCanakkaleTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'pau_tr') {
        return searchPauPamukkaleTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'izu_tr') {
        return searchIzuIstanbulTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ihu_tr') {
        return searchIhuIbnHaldunTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ipsantarem_pt') {
        return searchIpSantaremPortugal({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cut_cy') {
        return searchKtisisCutCyprus({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unlu_ar') {
        return searchUnluLujanArgentina({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'btu_tr') {
        return searchBtuBursaTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bartin_tr') {
        return searchBartinTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uskudar_tr') {
        return searchUskudarTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usak_tr') {
        return searchUsakTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'sinop_tr') {
        return searchSinopTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'erzurum_tr') {
        return searchErzurumTechTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ohu_tr') {
        return searchOhuNigdeTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'adnan_tr') {
        return searchAdnanMenderesTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cankiri_tr') {
        return searchCankiriKaratekinTurkey({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'utk_us') {
        return searchUtkTraceUsa({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unimelb_au') {
        return searchUnimelbMinervaAustralia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucs_br') {
        return searchUcsBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ibict_br') {
        return searchIbictRidiBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifrj_br') {
        return searchIfrjBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniube_br') {
        return searchUniubeBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'adattar_hu') {
        return searchAdattarDebrecenHungary({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'emu_ee') {
        return searchEmuEstonia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'najah_ps') {
        return searchAnNajahPalestine({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bracu_bd') {
        return searchBracUnivBangladesh({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nsu_bd') {
        return searchNorthSouthBangladesh({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'univen_za') {
        return searchUnivenSouthAfrica({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'jpl_dv') {
        return searchNasaJplDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'whoi_dv') {
        return searchMblwhoiDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'csda_dv') {
        return searchCsdaCzechDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'adp_dv') {
        return searchAdpSloveniaDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'lv_dv') {
        return searchDataverseLatvia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cidacs_dv') {
        return searchCidacsBrazilDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ofd_dv') {
        return searchOpenForestDataPoland({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'issda_dv') {
        return searchIssdaIrelandDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'datadoi_dv') {
        return searchDataDoiEstonia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ua_dv') {
        return searchDataverseUkraine({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'hkust_dv') {
        return searchHkustDataSpace({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'iit_dv') {
        return searchIitItalyDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'vtti_dv') {
        return searchVttiUsaDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'rsu_dv') {
        return searchRsuLatviaDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uwyo_dv') {
        return searchWyomingDataRepo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ipgp_dv') {
        return searchIpgpFranceDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bsc_dv') {
        return searchBscSpainDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'rda_unr_dv') {
        return searchRdaUnrArgentinaDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dare_uol_dv') {
        return searchDareOldenburgGermany({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'soildata_dv') {
        return searchSoilDataMapBiomasBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'datice_dv') {
        return searchDaticeIcelandDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'datapb_dv') {
        return searchDataPbUfpbBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'polen_fccn_dv') {
        return searchPolenDataHubPortugal({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'resiliencia_cl_dv') {
        return searchResilienciaChileDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'lore_list_dv') {
        return searchLoreListLuxembourg({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uw_dane_dv') {
        return searchDaneBadawczeUwPoland({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'datasets_up_dv') {
        return searchDatasetsUpPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'polyu_dv') {
        return searchPolyuHongKongDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dados_ipb_dv') {
        return searchDadosIpbPortugal({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'fgv_dv') {
        return searchFgvBrazilDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'deic_dv') {
        return searchDeicDenmarkDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifdc_dv') {
        return searchIfdcUsaDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'mincultura_dv') {
        return searchMinCulturaColombiaDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usach_dv') {
        return searchUsachChileDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uff_br') {
        return searchUffBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uneb_br') {
        return searchUnebBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'stj_br') {
        return searchStjBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniceub_br') {
        return searchUniceubBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unifran_br') {
        return searchUnifranBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unit_br') {
        return searchUnitBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'idp_br') {
        return searchIdpBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'mpeg_br') {
        return searchMuseuGoeldiBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unicap_br') {
        return searchUnicapBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'stf_br') {
        return searchStfBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uvv_br') {
        return searchUvvBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uern_br') {
        return searchUernBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'embrapa_redape_dv') {
        return searchEmbrapaRedapeBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifpr_br') {
        return searchIfprBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'mpf_br') {
        return searchMpfBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'sgb_br') {
        return searchSgbCprmBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uepb_br') {
        return searchUepbBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unifoa_br') {
        return searchUnifoaBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uergs_br') {
        return searchUergsBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cetem_br') {
        return searchCetemMineralisBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ibict_repo_br') {
        return searchIbictRepoBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'tjmg_br') {
        return searchTjmgBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cefetrj_br') {
        return searchCefetRjBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unespar_br') {
        return searchUnesparBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uenp_br') {
        return searchUenpBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unimontes_br') {
        return searchUnimontesBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucsal_br') {
        return searchUcsalBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufopa_br') {
        return searchUfopaBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unialfa_br') {
        return searchUnialfaBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cesupa_br') {
        return searchCesupaBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cetesb_br') {
        return searchCetesbBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unifev_br') {
        return searchUnifevBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'metodista_br') {
        return searchMetodistaBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'univasf_br') {
        return searchUnivasfBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unimar_br') {
        return searchUnimarBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'iz_sp_br') {
        return searchIzSpBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'iac_br') {
        return searchIacSpBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uemg_br') {
        return searchUemgBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'trt12_br') {
        return searchTrt12Brazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifes_br') {
        return searchIfesBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uscs_br') {
        return searchUscsBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'puccamp_br') {
        return searchPucCampinasBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'domhelder_br') {
        return searchDomHelderBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'tjpa_br') {
        return searchTjpaBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'depositadados_dv') {
        return searchDepositaDadosBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unemat_br') {
        return searchUnematBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufg_rdp_dv') {
        return searchUfgRdpBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'lattesdata_dv') {
        return searchLattesDataBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ifto_br') {
        return searchIftoBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'iris_paho') {
        return searchIrisPaho({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udesc_br') {
        return searchUdescBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'inep_riep_br') {
        return searchInepRiepBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usb_co') {
        return searchUsbColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniatlantico_co') {
        return searchUniatlanticoColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ubi_pt') {
        return searchUbiPortugal({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ipleiria_pt') {
        return searchIpleiriaPortugal({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'up_mz') {
        return searchUpMaputoMozambique({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unbosque_co') {
        return searchUnBosqueColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unicordoba_co') {
        return searchUniCordobaColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ut_co') {
        return searchUtTolimaColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucn_co') {
        return searchUcnColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucaldas_co') {
        return searchUCaldasColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cgu_br') {
        return searchCguBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'esp_mg_br') {
        return searchEspMgBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unfv_pe') {
        return searchUnfvPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'upeu_pe') {
        return searchUpeuPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unap_pe') {
        return searchUnapPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unjbg_pe') {
        return searchUnjbgPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unc_pe') {
        return searchUncPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uss_cl') {
        return searchUssChile({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unsch_pe') {
        return searchUnschPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'rpsico_ar') {
        return searchRpsicoArgentina({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unamad_pe') {
        return searchUnamadPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unj_pe') {
        return searchUnjPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'trt3_br') {
        return searchTrt3Brazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'camara_br') {
        return searchCamaraDeputadosBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'umng_co') {
        return searchUmngColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'iteso_mx') {
        return searchItesoMexico({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'utem_cl') {
        return searchUtemChile({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unica_pe') {
        return searchUnicaPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'elpoli_co') {
        return searchElPoliColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udca_co') {
        return searchUdcaColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usco_co') {
        return searchUscoColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unamba_pe') {
        return searchUnambaPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udh_pe') {
        return searchUdhPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unju_ar') {
        return searchUnjuArgentina({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufam_br') {
        return searchUfamBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uea_br') {
        return searchUeaBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uemasul_br') {
        return searchUemasulBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucp_co') {
        return searchUcpColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ces_co') {
        return searchCesColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'umariana_co') {
        return searchUMarianaColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ean_co') {
        return searchEanColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniquindio_co') {
        return searchUniquindioColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unibague_co') {
        return searchUnibagueColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'untumbes_pe') {
        return searchUntumbesPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucundinamarca_co') {
        return searchUcundinamarcaColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uwiener_pe') {
        return searchUwienerPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'pmgo_br') {
        return searchPmgoBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cmmg_br') {
        return searchCmmgBrazil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucacue_ec') {
        return searchUcacueEcuador({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uah_cl') {
        return searchUahChile({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uabc_mx') {
        return searchUabcMexico({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'up_mx') {
        return searchUpMexico({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uarm_pe') {
        return searchUarmPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uv_mx') {
        return searchUvMexico({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udem_mx') {
        return searchUdemMexico({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ibero_mx') {
        return searchIberoMexico({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'utn_cr') {
        return searchUtnCostaRica({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniclaretiana_co') {
        return searchUniclaretianaColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufsj_br') {
        return searchUfsjBrasil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unifal_br') {
        return searchUnifalBrasil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'urosario_co') {
        return searchUrosarioColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udec_cl') {
        return searchUdecChile({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unas_pe') {
        return searchUnasPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ujat_mx') {
        return searchUjatMexico({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uft_cl') {
        return searchUftChile({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uvm_cl') {
        return searchUvmChile({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unlz_ar') {
        return searchUnlzArgentina({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unah_pe') {
        return searchUnahPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unse_ar') {
        return searchUnseArgentina({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucentral_cl') {
        return searchUcentralChile({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uji_es') {
        return searchUjiEspanha({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'upct_es') {
        return searchUpctEspanha({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unileon_es') {
        return searchUnileonEspanha({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uct_pe') {
        return searchUctPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'umh_es') {
        return searchUmhEspanha({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'zamorano_hn') {
        return searchZamoranoHonduras({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unae_ec') {
        return searchUnaeEquador({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uees_ec') {
        return searchUeesEquador({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ort_uy') {
        return searchOrtUruguai({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucjc_es') {
        return searchUcjcEspanha({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'upec_ec') {
        return searchUpecEquador({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unaj_pe') {
        return searchUnajPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'alicia_pe') {
        return searchAliciaPeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'rraae_ec') {
        return searchRraaeEquador({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'duzce_tr') {
        return searchDuzceTurquia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'helsinki_fi') {
        return searchHelsinkiFinlandia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gatech_us') {
        return searchGeorgiaTechUsa({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'suny_us') {
        return searchSunyUsa({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usherbrooke_ca') {
        return searchUsherbrookeCanada({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'kastamonu_tr') {
        return searchKastamonuTurquia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'sua_tz') {
        return searchSuaTanzania({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ege_tr') {
        return searchEgeTurquia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'baskent_tr') {
        return searchBaskentTurquia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'karabuk_tr') {
        return searchKarabukTurquia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'up_br') {
        return searchUpPositivoBrasil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cgspace_global') {
        return searchCgspaceCgiar({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'necmettin_tr') {
        return searchNecmettinTurquia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'une_pe') {
        return searchUnePeru({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufs_za') {
        return searchUfsAfricaDoSul({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'utadeo_co') {
        return searchUtadeoColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uan_co') {
        return searchUanColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ugc_co') {
        return searchUgcColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'poligran_co') {
        return searchPoligranColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'kent_tr') {
        return searchKentTurquia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unimayor_co') {
        return searchUnimayorColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ucn_cl') {
        return searchUcnChile({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ufv_locus_br') {
        return searchUfvLocusBrasil({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'sibdi_ucr_cr') {
        return searchSibdiUcrCostaRica({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uja_es') {
        return searchUjaEspanha({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nu_kz') {
        return searchNuCazaquistao({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gelisim_tr') {
        return searchGelisimTurquia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'umecit_pa') {
        return searchUmecitPanama({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ulacit_cr') {
        return searchUlacitCostaRica({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'lasallista_co') {
        return searchLasallistaColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udb_sv') {
        return searchUdbElSalvador({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'fenerbahce_tr') {
        return searchFenerbahceTurquia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unac_co') {
        return searchUnacColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uamerica_co') {
        return searchUamericaColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'missouri_us') {
        return searchMissouriEua({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'acu_au') {
        return searchAcuAustralia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'iica_org') {
        return searchIicaAmericas({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'tu_darmstadt_de') {
        return searchTuDarmstadtAlemanha({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'radboud_theses_nl') {
        return searchRadboudThesesHolanda({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cimmyt_org') {
        return searchCimmytInternacional({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'viu_ca') {
        return searchViuCanada({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ouc_cy') {
        return searchOucChipre({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'lakehead_ca') {
        return searchLakeheadCanada({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uop_gr') {
        return searchUopGrecia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unimeta_co') {
        return searchUnimetaColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'kapadokya_tr') {
        return searchKapadokyaTurquia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ticaret_tr') {
        return searchTicaretTurquia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uminho_pt_dv') {
        return searchUminhoPortugalDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'epfl_ch') {
        return searchEpflSuica({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'aalto_fi') {
        return searchAaltoFinlandia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'utb_ec') {
        return searchUtbEquador({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'utc_ec') {
        return searchUtcEquador({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'upse_ec') {
        return searchUpseEquador({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uclv_cu') {
        return searchUclvCuba({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ueb_ec') {
        return searchUebEquador({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unitec_hn') {
        return searchUnitecHonduras({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'fuc_co') {
        return searchFucColombia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'hsu_de') {
        return searchHsuAlemanha({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ibict_pesq_br_dv') {
        return searchIbictPesquisasBrasilDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'redcol_co_vf') {
        return searchRedcolColombiaVufind({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'arp_hu_dv') {
        return searchArpHungriaDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'caltech_authors_us_inv') {
        return searchCaltechAuthorsInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uchicago_us_inv') {
        return searchUchicagoInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'tudodata_de_dv') {
        return searchTudodataDortmundDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'berkeley_us_dv') {
        return searchBerkeleyDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'trr170_de_dv') {
        return searchTrr170PlanetaryDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uliege_be_dv') {
        return searchUliegeDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'muenster_de_inv') {
        return searchMuensterInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unive_it_dv') {
        return searchUniveVeneziaDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cesa_co_dv') {
        return searchCesaColombiaDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'oasisbr_vf') {
        return searchOasisbrBrasilVufind({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'rogue_scholar_inv') {
        return searchRogueScholarInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cern_repo_inv') {
        return searchCernRepositoryInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'icimod_himaldoc_inv') {
        return searchIcimodHimaldocInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'hcommons_works_inv') {
        return searchHcommonsWorksInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'unesco_openscience_inv') {
        return searchUnescoOpenScienceInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'materialscloud_ch_inv') {
        return searchMaterialsCloudInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'taltech_ee_inv') {
        return searchTaltechEstoniaInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bollandianum_be_inv') {
        return searchBollandianumBelgicaInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'msdlive_us_inv') {
        return searchMsdliveDoeInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bamberg_de_inv') {
        return searchBambergAlemanhaInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'kth_se_inv') {
        return searchKthSueciaInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'griffith_au') {
        return searchGriffithAustralia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'aperta_tr_inv') {
        return searchApertaTurquiaInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'loar_dk') {
        return searchLoarDinamarca({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'iochem_es') {
        return searchIochemBdEspanha({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'berd_nfdi_de_inv') {
        return searchBerdNfdiAlemanhaInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebp_inp_pl') {
        return searchEbpInpPolonia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'eosc_cz_inv') {
        return searchEoscCzInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uibk_at_inv') {
        return searchUibkAustriaInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usm_data_my') {
        return searchOpenDataUsmMalasia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'clarin_pl_ds') {
        return searchClarinPolonia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uvci_ci_inv') {
        return searchUvciCostaMarfimInvenio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uist_mk_ds') {
        return searchUistMacedonia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'clarin_it_ds') {
        return searchClarinItalia({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'hhu_data_de_ds') {
        return searchHhuResearchData({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'oedatarep_it_inv') {
        return searchOeDataRepIngv({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'freidata_de_inv') {
        return searchFreiDataFreiburg({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'clarin_lt_ds') {
        return searchClarinLituania({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nurdata_kz_ds') {
        return searchNuResearchDataKz({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nfdi4plants_de_inv') {
        return searchNfdi4PlantsArchive({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udec_cl_dv') {
        return searchUdecChileDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usc_us_dv') {
        return searchUscDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'javeriana_co_dv') {
        return searchJaverianaDatosDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'clarin_dk_ds') {
        return searchClarinDinamarca({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'udistrital_co_dv') {
        return searchUdistritalDatosDataverse({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'istex_fr') {
        return searchIstexCnrs({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'obis_marine') {
        return searchObisMarine({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nih_reporter_us') {
        return searchNihReporter({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'reactome_pw') {
        return searchReactomePathways({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'europe_pmc_ppr') {
        return searchEuropePmcPreprints({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'data_europa_eu') {
        return searchDataEuropaEu({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openreview_ml') {
        return searchOpenReviewMl({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'hf_papers_ai') {
        return searchHuggingFacePapers({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nsf_awards_us') {
        return searchNsfAwards({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniprot_lit_eu') {
        return searchUniprotLiterature({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'rcsb_pdb') {
        return searchRcsbPdb({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gutendex_books') {
        return searchGutendexBooks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_pride') {
        return searchEbiPride({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_ols4') {
        return searchEbiOls4({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_interpro') {
        return searchEbiInterpro({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'europe_pmc_pat') {
        return searchEuropePmcPatents({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniprot_kb') {
        return searchUniprotKb({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'doaj_journals') {
        return searchDoajJournals({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ror_orgs') {
        return searchRorOrgs({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'pubchem_ncbi') {
        return searchPubchemNcbi({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'checklistbank_col') {
        return searchChecklistbankCol({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'inaturalist_taxa') {
        return searchInaturalistTaxa({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'worms_marine') {
        return searchWormsMarine({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 're3data_repos') {
        return searchRe3dataRepos({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'orcid_researchers') {
        return searchOrcidResearchers({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'crossref_journals') {
        return searchCrossrefJournals({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'crossref_funders') {
        return searchCrossrefFunders({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'osf_registrations') {
        return searchOsfRegistrations({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'osf_projects') {
        return searchOsfProjects({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gbif_datasets') {
        return searchGbifDatasets({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_cmr') {
        return searchNasaCmr({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_images') {
        return searchNasaImages({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'europe_pmc_agr') {
        return searchEuropePmcAgricola({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_drugs') {
        return searchOpenfdaDrugs({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'who_gho') {
        return searchWhoGho({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniprot_diseases') {
        return searchUniprotDiseases({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'europe_pmc_eth') {
        return searchEuropePmcTheses({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nobel_laureates') {
        return searchNobelLaureates({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_biostudies') {
        return searchEbiBiostudies({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_metabolights') {
        return searchEbiMetabolights({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_rnacentral') {
        return searchEbiRnacentral({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_biosamples') {
        return searchEbiBiosamples({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniprot_proteomes') {
        return searchUniprotProteomes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniprot_taxonomy') {
        return searchUniprotTaxonomy({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniprot_keywords') {
        return searchUniprotKeywords({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gbif_species') {
        return searchGbifSpecies({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openlibrary_authors') {
        return searchOpenlibraryAuthors({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_devices') {
        return searchOpenfdaDevices({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ena_portal_studies') {
        return searchEnaPortalStudies({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'europe_pmc_ctx') {
        return searchEuropePmcCtx({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'europe_pmc_hir') {
        return searchEuropePmcHir({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_biomodels') {
        return searchEbiBiomodels({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_atlas') {
        return searchEbiAtlas({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_eva') {
        return searchEbiEva({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_intact') {
        return searchEbiIntact({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniprot_subcell') {
        return searchUniprotSubcell({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'uniprot_databases') {
        return searchUniprotDatabases({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gbif_orgs') {
        return searchGbifOrgs({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_food_recalls') {
        return searchOpenfdaFoodRecalls({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'artic_artworks') {
        return searchArticArtworks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'wellcome_works') {
        return searchWellcomeWorks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'smithsonian_open') {
        return searchSmithsonianOpen({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cleveland_art') {
        return searchClevelandArt({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usda_fdc') {
        return searchUsdaFdc({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_omim') {
        return searchEbiOmim({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_chebi') {
        return searchEbiChebi({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_go') {
        return searchEbiGo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_emdb') {
        return searchEbiEmdb({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_efo') {
        return searchEbiEfo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_pdbe') {
        return searchEbiPdbe({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_drug_recalls') {
        return searchOpenfdaDrugRecalls({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_device_510k') {
        return searchOpenfdaDevice510k({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'federal_register') {
        return searchFederalRegister({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_mesh') {
        return searchEbiMesh({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_pfam') {
        return searchEbiPfam({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_rfam') {
        return searchEbiRfam({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_metabolomics_wb') {
        return searchEbiMetabolomicsWb({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_ensembl_genomes') {
        return searchEbiEnsemblGenomes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_taxonomy') {
        return searchEbiTaxonomy({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gbif_collections') {
        return searchGbifCollections({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gbif_institutions') {
        return searchGbifInstitutions({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openlibrary_subjects') {
        return searchOpenlibrarySubjects({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_drug_ndc') {
        return searchOpenfdaDrugNdc({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_device_recalls') {
        return searchOpenfdaDeviceRecalls({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_drug_events') {
        return searchOpenfdaDrugEvents({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_animal_events') {
        return searchOpenfdaAnimalEvents({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_device_pma') {
        return searchOpenfdaDevicePma({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_food_event') {
        return searchOpenfdaFoodEvent({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_device_udi') {
        return searchOpenfdaDeviceUdi({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_cosmetic_event') {
        return searchOpenfdaCosmeticEvent({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_neo') {
        return searchNasaNeo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usgs_earthquakes') {
        return searchUsgsEarthquakes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'worldbank_indicators') {
        return searchWorldbankIndicators({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_merops') {
        return searchEbiMerops({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_uniref100') {
        return searchEbiUniref100({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_chembl_assay') {
        return searchEbiChemblAssay({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nobel_prizes') {
        return searchNobelPrizes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'worldbank_countries') {
        return searchWorldbankCountries({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gbif_occurrences') {
        return searchGbifOccurrences({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_donki_cme') {
        return searchNasaDonkiCme({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_donki_gst') {
        return searchNasaDonkiGst({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_drugsfda') {
        return searchOpenfdaDrugsfda({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_device_reg') {
        return searchOpenfdaDeviceReg({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_sra_study') {
        return searchEbiSraStudy({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_rhea') {
        return searchEbiRhea({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_uniref90') {
        return searchEbiUniref90({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_uniref50') {
        return searchEbiUniref50({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_chembl_target') {
        return searchEbiChemblTarget({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_icd10') {
        return searchNlmIcd10({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_conditions') {
        return searchNlmConditions({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_rxterms') {
        return searchNlmRxterms({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_genes') {
        return searchNlmGenes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_hpo') {
        return searchNlmHpo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_loinc') {
        return searchNlmLoinc({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_donki_flr') {
        return searchNasaDonkiFlr({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_donki_sep') {
        return searchNasaDonkiSep({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_donki_ips') {
        return searchNasaDonkiIps({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_swpc_alerts') {
        return searchNoaaSwpcAlerts({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_solar_cycle') {
        return searchNoaaSolarCycle({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_alphafold') {
        return searchEbiAlphafold({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openlibrary_books') {
        return searchOpenlibraryBooks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_exoplanets') {
        return searchNasaExoplanets({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_eonet') {
        return searchNasaEonet({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_drug_shortages') {
        return searchOpenfdaDrugShortages({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_kp_index') {
        return searchNoaaKpIndex({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'rxnav_drugs') {
        return searchRxnavDrugs({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_icd11') {
        return searchNlmIcd11({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_snps') {
        return searchNlmSnps({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_diseases') {
        return searchNlmDiseases({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_icd9dx') {
        return searchNlmIcd9dx({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_icd9sg') {
        return searchNlmIcd9sg({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_ucum') {
        return searchNlmUcum({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'datacite_clients') {
        return searchDataciteClients({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'wb_sources') {
        return searchWbSources({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'wb_topics') {
        return searchWbTopics({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nih_rxclass') {
        return searchNihRxclass({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_cosmic') {
        return searchNlmCosmic({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_refseqs') {
        return searchNlmRefseqs({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_hcpcs') {
        return searchNlmHcpcs({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_procedures') {
        return searchNlmProcedures({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_cyto') {
        return searchNlmCyto({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_tobacco_problem') {
        return searchOpenfdaTobaccoProblem({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_goes_xray') {
        return searchNoaaGoesXray({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_donki_hss') {
        return searchNasaDonkiHss({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_goes_protons') {
        return searchNoaaGoesProtons({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gdc_projects') {
        return searchGdcProjects({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cbioportal_studies') {
        return searchCbioportalStudies({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'jpl_cad') {
        return searchJplCad({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'jpl_fireball') {
        return searchJplFireball({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'jpl_sentry') {
        return searchJplSentry({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'll2_launches') {
        return searchLl2Launches({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'vam_objects') {
        return searchVamObjects({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_dev_recall') {
        return searchOpenfdaDevRecall({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_nsde') {
        return searchOpenfdaNsde({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_historical') {
        return searchOpenfdaHistorical({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_goes_flares') {
        return searchNoaaGoesFlares({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_donki_wsa') {
        return searchNasaDonkiWsa({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_donki_notif') {
        return searchNasaDonkiNotif({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openfda_device_event') {
        return searchOpenfdaDeviceEvent({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gdc_genes') {
        return searchGdcGenes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cbioportal_cancertypes') {
        return searchCbioportalCancertypes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_npi_org') {
        return searchNlmNpiOrg({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_npi_idv') {
        return searchNlmNpiIdv({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'wb_regions') {
        return searchWbRegions({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'wb_income') {
        return searchWbIncome({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_goes_mag') {
        return searchNoaaGoesMag({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_goes_electrons') {
        return searchNoaaGoesElectrons({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_swpc_kp1m') {
        return searchNoaaSwpcKp1m({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gdc_cases') {
        return searchGdcCases({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gdc_files') {
        return searchGdcFiles({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cbioportal_gene_panels') {
        return searchCbioportalGenePanels({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'datacite_prefixes') {
        return searchDatacitePrefixes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'crossref_types') {
        return searchCrossrefTypes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gbif_networks') {
        return searchGbifNetworks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gbif_nodes') {
        return searchGbifNodes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'obis_institutes') {
        return searchObisInstitutes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'obis_nodes') {
        return searchObisNodes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_swpc_dst') {
        return searchNoaaSwpcDst({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_swpc_f107') {
        return searchNoaaSwpcF107({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_swpc_sunspots') {
        return searchNoaaSwpcSunspots({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'spaceflight_news_articles') {
        return searchSpaceflightNewsArticles({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'spaceflight_news_reports') {
        return searchSpaceflightNewsReports({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'spaceflight_news_blogs') {
        return searchSpaceflightNewsBlogs({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'reactome_top_pathways') {
        return searchReactomeTopPathways({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'reactome_species') {
        return searchReactomeSpecies({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ensembl_species') {
        return searchEnsemblSpecies({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gdc_annotations') {
        return searchGdcAnnotations({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'cbioportal_genes') {
        return searchCbioportalGenes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'obis_countries') {
        return searchObisCountries({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'obis_areas') {
        return searchObisAreas({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_swpc_regions') {
        return searchNoaaSwpcRegions({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_swpc_kp_forecast') {
        return searchNoaaSwpcKpForecast({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_osd') {
        return searchNasaOsd({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ibge_pesquisas') {
        return searchIbgePesquisas({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ibge_noticias') {
        return searchIbgeNoticias({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bdmep_stations') {
        return searchBdmepStations({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_swpc_scales') {
        return searchNoaaSwpcScales({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_donki_rbe') {
        return searchNasaDonkiRbe({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nasa_donki_mpc') {
        return searchNasaDonkiMpc({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_swpc_predicted_sc') {
        return searchNoaaSwpcPredictedSc({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ensembl_compara') {
        return searchEnsemblCompara({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'wb_lending') {
        return searchWbLending({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'open_meteo_geo') {
        return searchOpenMeteoGeo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'gbif_installations') {
        return searchGbifInstallations({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ibge_metadados') {
        return searchIbgeMetadados({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ibge_paises') {
        return searchIbgePaises({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ibge_estados') {
        return searchIbgeEstados({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'camara_proposicoes') {
        return searchCamaraProposicoes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'camara_eventos') {
        return searchCamaraEventos({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bcb_sgs_selic') {
        return searchBcbSgsSelic({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bcb_sgs_ipca') {
        return searchBcbSgsIpca({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bcb_sgs_pib') {
        return searchBcbSgsPib({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bcb_sgs_cambio') {
        return searchBcbSgsCambio({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'fiocruz_dengue') {
        return searchFiocruzDengue({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ebi_ols_ontologies') {
        return searchEbiOlsOntologies({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usgs_m45_week') {
        return searchUsgsM45Week({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usgs_significant_month') {
        return searchUsgsSignificantMonth({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'usgs_all_day') {
        return searchUsgsAllDay({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'noaa_swpc_solar_prob') {
        return searchNoaaSwpcSolarProb({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'inmet_estacoes_m') {
        return searchInmetEstacoesM({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'clinicaltrials_fields') {
        return searchClinicaltrialsFields({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ibge_mesorregioes') {
        return searchIbgeMesorregioes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ibge_municipios') {
        return searchIbgeMunicipios({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'camara_orgaos') {
        return searchCamaraOrgaos({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'camara_frentes') {
        return searchCamaraFrentes({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bcb_sgs_cdi') {
        return searchBcbSgsCdi({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'bcb_sgs_igpm') {
        return searchBcbSgsIgpm({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'fiocruz_chikungunya') {
        return searchFiocruzChikungunya({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dicionario_aberto') {
        return searchDicionarioAberto({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dicionario_aberto_prefix') {
        return searchDicionarioAbertoPrefix({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dicionario_aberto_infix') {
        return searchDicionarioAbertoInfix({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dicionario_pt_free') {
        return searchDicionarioPtFree({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'medlineplus_cid10') {
        return searchMedlineplusCid10({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'medlineplus_cid10_es') {
        return searchMedlineplusCid10Es({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'mydisease_info') {
        return searchMydiseaseInfo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'open_targets_diseases') {
        return searchOpenTargetsDiseases({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ols4_doid') {
        return searchOls4Doid({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ols4_mondo') {
        return searchOls4Mondo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ols4_ordo') {
        return searchOls4Ordo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'orphadata_cid') {
        return searchOrphadataCid({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'opencitations_index') {
        return searchOpencitationsIndex({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'dicionario_aberto_suffix') {
        return searchDicionarioAbertoSuffix({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'freedict_en') {
        return searchFreedictEn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'freedict_es') {
        return searchFreedictEs({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'datamuse_lexicon') {
        return searchDatamuseLexicon({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'mygene_info') {
        return searchMygeneInfo({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'open_targets_targets') {
        return searchOpenTargetsTargets({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'open_targets_drugs') {
        return searchOpenTargetsDrugs({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ols4_ncit') {
        return searchOls4Ncit({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ols4_hp') {
        return searchOls4Hp({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'ols4_so') {
        return searchOls4So({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'disease_sh_countries') {
        return searchDiseaseShCountries({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'brasilapi_isbn') {
        return searchBrasilApiIsbn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openlibrary_isbn') {
        return searchOpenLibraryIsbn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'crossref_isbn') {
        return searchCrossrefIsbn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'hathitrust_isbn') {
        return searchHathiTrustIsbn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'inventaire_isbn') {
        return searchInventaireIsbn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openbd_isbn') {
        return searchOpenBdIsbn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'loc_books_isbn') {
        return searchLocBooksIsbn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'crossref_issn') {
        return searchCrossrefIssn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'crossref_issn_works') {
        return searchCrossrefIssnWorks({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'doaj_issn') {
        return searchDoajIssn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'doaj_articles_issn') {
        return searchDoajArticlesIssn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'hathitrust_issn') {
        return searchHathiTrustIssn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'nlm_catalog_issn') {
        return searchNlmCatalogIssn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'europepmc_issn') {
        return searchEuropePmcIssn({
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          perPage: ITEMS_PER_PAGE,
        });
      }

      if (dataSource === 'openaire_graph_v2') {
        return searchOpenAireGraphV2({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'joss_papers') {
        return searchJossPapers({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'scipost_pubs') {
        return searchSciPostPubs({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_theses') {
        return searchHalTheses({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_comm') {
        return searchHalComm({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_report') {
        return searchHalReport({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_preprints') {
        return searchEpmcPreprints({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_reviews') {
        return searchEpmcReviews({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_clinical') {
        return searchEpmcClinical({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'opencitations_refs') {
        return searchOpenCitationsRefs({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'opencitations_meta') {
        return searchOpenCitationsMeta({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'orcid_public') {
        return searchOrcidPublic({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'datacite_dissertations') {
        return searchDataciteDissertations({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'datacite_conference') {
        return searchDataciteConference({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_software') {
        return searchZenodoSoftware({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_presentations') {
        return searchZenodoPresentations({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_posters') {
        return searchZenodoPosters({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_datasets') {
        return searchZenodoDatasets({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_hdr') {
        return searchHalHdr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_book') {
        return searchHalBook({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_chapter') {
        return searchHalChapter({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_preprint') {
        return searchHalPreprint({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_meta') {
        return searchEpmcMeta({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_systematic') {
        return searchEpmcSystematic({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_cases') {
        return searchEpmcCases({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_haspdf') {
        return searchEpmcHasPdf({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_openaccess') {
        return searchEpmcOpenAccess({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'cordis_projects') {
        return searchCordisProjects({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'cordis_results') {
        return searchCordisResults({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'loc_subjects') {
        return searchLocSubjects({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'loc_names') {
        return searchLocNames({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'viaf_authorities') {
        return searchViafAuthorities({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'openaire_datasets') {
        return searchOpenaireDatasets({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'openaire_software') {
        return searchOpenaireSoftware({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'openaire_other') {
        return searchOpenaireOther({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_software') {
        return searchHalSoftware({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_poster') {
        return searchHalPoster({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_lecture') {
        return searchHalLecture({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_mem') {
        return searchHalMem({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_patent') {
        return searchHalPatent({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_images') {
        return searchZenodoImages({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_videos') {
        return searchZenodoVideos({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_lessons') {
        return searchZenodoLessons({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_workflow') {
        return searchZenodoWorkflow({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_rct') {
        return searchEpmcRct({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_guideline') {
        return searchEpmcGuideline({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_comparative') {
        return searchEpmcComparative({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_multicenter') {
        return searchEpmcMulticenter({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_observational') {
        return searchEpmcObservational({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_validation') {
        return searchEpmcValidation({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'openaire_oa_pubs') {
        return searchOpenaireOaPubs({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_article') {
        return searchZenodoArticle({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_preprint') {
        return searchZenodoPreprint({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_report') {
        return searchZenodoReport({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_confpaper') {
        return searchZenodoConfpaper({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_workingpaper') {
        return searchZenodoWorkingpaper({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_art') {
        return searchHalArt({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_proceedings') {
        return searchHalProceedings({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_issue') {
        return searchHalIssue({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_blog') {
        return searchHalBlog({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_img') {
        return searchHalImg({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_map') {
        return searchHalMap({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_video') {
        return searchHalVideo({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_son') {
        return searchHalSon({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_editorial') {
        return searchEpmcEditorial({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_letter') {
        return searchEpmcLetter({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_evaluation') {
        return searchEpmcEvaluation({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_pragmatic') {
        return searchEpmcPragmatic({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_phase1') {
        return searchEpmcPhase1({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_phase2') {
        return searchEpmcPhase2({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_phase3') {
        return searchEpmcPhase3({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_historical') {
        return searchEpmcHistorical({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_techreport') {
        return searchEpmcTechreport({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_consensus') {
        return searchEpmcConsensus({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'idref_sudoc') {
        return searchIdrefSudoc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'data_gouv_fr') {
        return searchDataGouvFr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'uk_data_gov') {
        return searchUkDataGov({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ca_open_gov') {
        return searchCaOpenGov({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_datamanagementplan') {
        return searchZenodoDatamanagementplan({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_proposal') {
        return searchZenodoProposal({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_softwaredoc') {
        return searchZenodoSoftwaredoc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_taxonomictreatment') {
        return searchZenodoTaxonomictreatment({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_book_section') {
        return searchZenodoBookSection({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_deliverable') {
        return searchZenodoDeliverable({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_annotation') {
        return searchZenodoAnnotation({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_diagram') {
        return searchZenodoDiagram({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_photo') {
        return searchZenodoPhoto({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_plot') {
        return searchZenodoPlot({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'zenodo_other') {
        return searchZenodoOther({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_notice') {
        return searchHalNotice({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_other') {
        return searchHalOther({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hal_trad') {
        return searchHalTrad({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_comment') {
        return searchEpmcComment({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_erratum') {
        return searchEpmcErratum({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_phase4') {
        return searchEpmcPhase4({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_controlled_trial') {
        return searchEpmcControlledTrial({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_biography') {
        return searchEpmcBiography({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_retracted') {
        return searchEpmcRetracted({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_meta_oa') {
        return searchEpmcMetaOa({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_twin_study') {
        return searchEpmcTwinStudy({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_equivalence_trial') {
        return searchEpmcEquivalenceTrial({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_clinical_study') {
        return searchEpmcClinicalStudy({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_dataset') {
        return searchEpmcDataset({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_systematic_oa') {
        return searchEpmcSystematicOa({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_case_oa') {
        return searchEpmcCaseOa({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hf_datasets') {
        return searchHfDatasets({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hf_models') {
        return searchHfModels({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hf_spaces') {
        return searchHfSpaces({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'openml_datasets') {
        return searchOpenmlDatasets({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'openml_tasks') {
        return searchOpenmlTasks({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'openml_flows') {
        return searchOpenmlFlows({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'github_sci_repos') {
        return searchGithubSciRepos({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'crates_sci') {
        return searchCratesSci({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'openaire_oa_datasets') {
        return searchOpenaireOaDatasets({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'openaire_oa_software') {
        return searchOpenaireOaSoftware({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'plos_biology') {
        return searchPlosBiology({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'plos_medicine') {
        return searchPlosMedicine({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'plos_genetics') {
        return searchPlosGenetics({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'plos_pathogens') {
        return searchPlosPathogens({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'plos_compbiol') {
        return searchPlosCompbiol({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'plos_ntd') {
        return searchPlosNtd({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'plos_one_oa') {
        return searchPlosOneOa({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'plos_research_articles') {
        return searchPlosResearchArticles({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'plos_reviews') {
        return searchPlosReviews({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_clinical_conf') {
        return searchEpmcClinicalConf({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_guideline_oa') {
        return searchEpmcGuidelineOa({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_rct_oa') {
        return searchEpmcRctOa({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_review_oa') {
        return searchEpmcReviewOa({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_clinical_oa') {
        return searchEpmcClinicalOa({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_nonus_funded') {
        return searchEpmcNonusFunded({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_nih_funded') {
        return searchEpmcNihFunded({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_news') {
        return searchEpmcNews({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_lecture') {
        return searchEpmcLecture({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'epmc_intro_journal') {
        return searchEpmcIntroJournal({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fgv_sp_dspace') {
        return searchFgvSpDspace({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_oasisbr') {
        return searchUspOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unicamp_oasisbr') {
        return searchUnicampOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_oasisbr') {
        return searchUnespOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'pucsp_oasisbr') {
        return searchPucspOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ufscar_oasisbr') {
        return searchUfscarOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ipen_sp_oasisbr') {
        return searchIpenSpOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_oasisbr') {
        return searchIfspOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unoeste_sp_oasisbr') {
        return searchUnoesteSpOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unitau_sp_oasisbr') {
        return searchUnitauSpOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'famerp_sp_oasisbr') {
        return searchFamerpSpOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'uniso_sp_oasisbr') {
        return searchUnisoSpOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifesp_epmc') {
        return searchUnifespEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ufabc_epmc') {
        return searchUfabcEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'butantan_epmc') {
        return searchButantanEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'einstein_sp_epmc') {
        return searchEinsteinSpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ita_sp_crossref') {
        return searchItaSpCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'inpe_sp_crossref') {
        return searchInpeSpCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'insper_sp_crossref') {
        return searchInsperSpCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unip_sp_crossref') {
        return searchUnipSpCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifafibe_nwsp_oasisbr') {
        return searchUnifafibeNwspOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'faceres_nwsp_oasisbr') {
        return searchFaceresNwspOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_nwsp_oasisbr') {
        return searchFatecNwspOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hospital_amor_barretos_epmc') {
        return searchHospitalAmorBarretosEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_ibilce_epmc') {
        return searchUnespIbilceEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_ilha_solteira_epmc') {
        return searchUnespIlhaSolteiraEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'facisb_barretos_epmc') {
        return searchFacisbBarretosEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifipa_catanduva_epmc') {
        return searchUnifipaCatanduvaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unilago_sjrp_epmc') {
        return searchUnilagoSjrpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_aracatuba_crossref') {
        return searchUnespAracatubaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unirp_sjrp_crossref') {
        return searchUnirpSjrpCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifeb_barretos_crossref') {
        return searchUnifebBarretosCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unisalesiano_aracatuba_crossref') {
        return searchUnisalesianoAracatubaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unitoledo_aracatuba_crossref') {
        return searchUnitoledoAracatubaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'univ_brasil_fernandopolis_crossref') {
        return searchUnivBrasilFernandopolisCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unijales_nwsp_crossref') {
        return searchUnijalesNwspCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'catanduva_nwsp_crossref') {
        return searchCatanduvaNwspCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'birigui_nwsp_crossref') {
        return searchBiriguiNwspCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'uniara_nwsp_oasisbr') {
        return searchUniaraNwspOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_jaboticabal_epmc') {
        return searchUnespJaboticabalEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'funfarme_hb_sjrp_epmc') {
        return searchFunfarmeHbSjrpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'santa_casa_sjrp_epmc') {
        return searchSantaCasaSjrpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'santa_casa_barretos_epmc') {
        return searchSantaCasaBarretosEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'adolfo_lutz_sjrp_epmc') {
        return searchAdolfoLutzSjrpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'apta_nwsp_epmc') {
        return searchAptaNwspEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unorp_sjrp_epmc') {
        return searchUnorpSjrpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_sfs_crossref') {
        return searchUnifunecSfsCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'funepe_penapolis_crossref') {
        return searchFunepePenapolisCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'andradina_fea_crossref') {
        return searchAndradinaFeaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'taquaritinga_fatec_crossref') {
        return searchTaquaritingaFatecCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_barretos_crossref') {
        return searchIfspBarretosCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_votuporanga_crossref') {
        return searchIfspVotuporangaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_aracatuba_crossref') {
        return searchFatecAracatubaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_jales_crossref') {
        return searchFatecJalesCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_rio_preto_epmc') {
        return searchFatecRioPretoEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'santa_casa_votuporanga_epmc') {
        return searchSantaCasaVotuporangaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'santa_casa_catanduva_epmc') {
        return searchSantaCasaCatanduvaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'beneficencia_port_sjrp_epmc') {
        return searchBeneficenciaPortSjrpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_araraquara_epmc') {
        return searchUnespAraraquaraEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'imes_catanduva_crossref') {
        return searchImesCatanduvaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_catanduva_crossref') {
        return searchFatecCatanduvaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_bebedouro_crossref') {
        return searchFatecBebedouroCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_jaboticabal_crossref') {
        return searchFatecJaboticabalCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_matao_crossref') {
        return searchFatecMataoCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_catanduva_crossref') {
        return searchIfspCatanduvaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_birigui_crossref') {
        return searchIfspBiriguiCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'apta_colina_crossref') {
        return searchAptaColinaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'apta_pindorama_crossref') {
        return searchAptaPindoramaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fafram_ituverava_crossref') {
        return searchFaframItuveravaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'bebedouro_polo_crossref') {
        return searchBebedouroPoloCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_bauru_epmc') {
        return searchUnespBauruEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_prudente_epmc') {
        return searchUnespPrudenteEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unaerp_rp_epmc') {
        return searchUnaerpRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_assis_epmc') {
        return searchUnespAssisEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'lauro_souza_lima_epmc') {
        return searchLauroSouzaLimaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'famema_marilia_epmc') {
        return searchFamemaMariliaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_dracena_epmc') {
        return searchUnespDracenaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_marilia_epmc') {
        return searchUnespMariliaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_franca_epmc') {
        return searchUnespFrancaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unicep_sao_carlos_epmc') {
        return searchUnicepSaoCarlosEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifai_adamantina_epmc') {
        return searchUnifaiAdamantinaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fema_assis_epmc') {
        return searchFemaAssisEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_lins_crossref') {
        return searchFatecLinsCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_bauru_crossref') {
        return searchFatecBauruCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_marilia_crossref') {
        return searchFatecMariliaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_sertaozinho_crossref') {
        return searchFatecSertaozinhoCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_araraquara_crossref') {
        return searchIfspAraraquaraCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_matao_crossref') {
        return searchIfspMataoCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fib_bauru_crossref') {
        return searchFibBauruCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'moura_lacerda_rp_crossref') {
        return searchMouraLacerdaRpCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_botucatu_epmc') {
        return searchUnespBotucatuEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_fob_bauru_epmc') {
        return searchUspFobBauruEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_rio_claro_epmc') {
        return searchUnespRioClaroEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_ffclrp_rp_epmc') {
        return searchUspFfclrpRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_fcfrp_rp_epmc') {
        return searchUspFcfrpRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_fmrp_rp_epmc') {
        return searchUspFmrpRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_hrac_bauru_epmc') {
        return searchUspHracBauruEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unisagrado_bauru_epmc') {
        return searchUnisagradoBauruEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifio_ourinhos_epmc') {
        return searchUnifioOurinhosEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_ifsc_sao_carlos_epmc') {
        return searchUspIfscSaoCarlosEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_forp_rp_epmc') {
        return searchUspForpRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_iqsc_sao_carlos_epmc') {
        return searchUspIqscSaoCarlosEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_rosana_epmc') {
        return searchUnespRosanaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifacef_franca_epmc') {
        return searchUnifacefFrancaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_garca_crossref') {
        return searchFatecGarcaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_adamantina_crossref') {
        return searchFatecAdamantinaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_jahu_crossref') {
        return searchFatecJahuCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_sertaozinho_crossref') {
        return searchIfspSertaozinhoCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'faccat_tupa_crossref') {
        return searchFaccatTupaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'univem_marilia_crossref') {
        return searchUnivemMariliaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifev_votuporanga_epmc') {
        return searchUnifevVotuporangaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'santa_casa_jales_epmc') {
        return searchSantaCasaJalesEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unimar_marilia_epmc') {
        return searchUnimarMariliaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifran_franca_epmc') {
        return searchUnifranFrancaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'barao_maua_rp_epmc') {
        return searchBaraoMauaRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hospital_amaral_carvalho_epmc') {
        return searchHospitalAmaralCarvalhoEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'santa_casa_araraquara_epmc') {
        return searchSantaCasaAraraquaraEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'santa_casa_bauru_epmc') {
        return searchSantaCasaBauruEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'he_bauru_epmc') {
        return searchHeBauruEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'santa_casa_marilia_epmc') {
        return searchSantaCasaMariliaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'santa_casa_rp_epmc') {
        return searchSantaCasaRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hcrp_usp_epmc') {
        return searchHcrpUspEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_ourinhos_epmc') {
        return searchUnespOurinhosEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unip_araraquara_epmc') {
        return searchUnipAraraquaraEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_barretos_crossref') {
        return searchFatecBarretosCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_araraquara_crossref') {
        return searchFatecAraraquaraCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_ilha_solteira_crossref') {
        return searchIfspIlhaSolteiraCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_epitacio_crossref') {
        return searchIfspEpitacioCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_botucatu_crossref') {
        return searchIfspBotucatuCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_tupa_crossref') {
        return searchUnespTupaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_eerp_rp_epmc') {
        return searchUspEerpRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_fearp_rp_epmc') {
        return searchUspFearpRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hemocentro_rp_epmc') {
        return searchHemocentroRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_eesc_sao_carlos_epmc') {
        return searchUspEescSaoCarlosEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'embrapa_pec_sudeste_epmc') {
        return searchEmbrapaPecSudesteEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'santa_casa_franca_epmc') {
        return searchSantaCasaFrancaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'anhanguera_rp_epmc') {
        return searchAnhangueraRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'estacio_rp_epmc') {
        return searchEstacioRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hc_botucatu_epmc') {
        return searchHcBotucatuEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hc_marilia_epmc') {
        return searchHcMariliaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hb_bauru_epmc') {
        return searchHbBauruEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'famesp_botucatu_epmc') {
        return searchFamespBotucatuEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_sorocaba_epmc') {
        return searchUnespSorocabaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_sjc_epmc') {
        return searchUnespSjcEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_registro_epmc') {
        return searchUnespRegistroEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_itapeva_epmc') {
        return searchUnespItapevaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_guaratingueta_epmc') {
        return searchUnespGuaratinguetaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifeob_sjbg_epmc') {
        return searchUnifeobSjbgEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_piracicaba_crossref') {
        return searchIfspPiracicabaCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_registro_crossref') {
        return searchIfspRegistroCrossref({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ha_barretos_irc_epmc') {
        return searchHaBarretosIrcEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_feis_epmc') {
        return searchUnespFeisEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_fcav_epmc') {
        return searchUnespFcavEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_fcl_araraquara_epmc') {
        return searchUnespFclAraraquaraEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_bauru_fc_epmc') {
        return searchUnespBauruFcEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_fmvz_botucatu_epmc') {
        return searchUnespFmvzBotucatuEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_ibb_botucatu_epmc') {
        return searchUnespIbbBotucatuEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_fca_botucatu_epmc') {
        return searchUnespFcaBotucatuEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_fct_epmc') {
        return searchUnespFctEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_botucatu_epmc') {
        return searchFatecBotucatuEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_esalq_piracicaba_epmc') {
        return searchUspEsalqPiracicabaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usp_cena_piracicaba_epmc') {
        return searchUspCenaPiracicabaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fop_unicamp_epmc') {
        return searchFopUnicampEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'puccamp_epmc') {
        return searchPuccampEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unimep_piracicaba_epmc') {
        return searchUnimepPiracicabaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'slmandic_campinas_epmc') {
        return searchSlmandicCampinasEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ital_campinas_epmc') {
        return searchItalCampinasEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'embrapa_meio_amb_epmc') {
        return searchEmbrapaMeioAmbEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'usf_oasisbr') {
        return searchUsfOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unisantos_oasisbr') {
        return searchUnisantosOasisbr({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_fcfar_epmc') {
        return searchUnespFcfarEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_foar_epmc') {
        return searchUnespFoarEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_iq_araraquara_epmc') {
        return searchUnespIqAraraquaraEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_araraquara_bio_epmc') {
        return searchUnespAraraquaraBioEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_fmb_botucatu_epmc') {
        return searchUnespFmbBotucatuEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_feb_bauru_epmc') {
        return searchUnespFebBauruEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_fcl_assis_epmc') {
        return searchUnespFclAssisEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_ib_rc_epmc') {
        return searchUnespIbRcEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_igce_rc_epmc') {
        return searchUnespIgceRcEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'famerp_epmc') {
        return searchFamerpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'faceres_epmc') {
        return searchFaceresEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unirp_epmc') {
        return searchUnirpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifeb_epmc') {
        return searchUnifebEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'uniara_epmc') {
        return searchUniaraEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifafibe_beb_epmc') {
        return searchUnifafibeBebEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'centro_onco_rp_epmc') {
        return searchCentroOncoRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'cnpem_campinas_epmc') {
        return searchCnpemCampinasEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'iac_campinas_epmc') {
        return searchIacCampinasEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fmj_jundiai_epmc') {
        return searchFmjJundiaiEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ifsp_campinas_epmc') {
        return searchIfspCampinasEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hr_prudente_epmc') {
        return searchHrPrudenteEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unip_bauru_epmc') {
        return searchUnipBauruEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unip_campinas_epmc') {
        return searchUnipCampinasEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unip_sorocaba_epmc') {
        return searchUnipSorocabaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'imes_catanduva_epmc') {
        return searchImesCatanduvaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'beneficencia_rp_epmc') {
        return searchBeneficenciaRpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_foa_aracatuba_epmc') {
        return searchUnespFoaAracatubaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_fmva_aracatuba_epmc') {
        return searchUnespFmvaAracatubaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_fc_bauru_ef_epmc') {
        return searchUnespFcBauruEfEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_marilia_ffc_epmc') {
        return searchUnespMariliaFfcEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_ict_sjc_epmc') {
        return searchUnespIctSjcEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unesp_icts_sorocaba_epmc') {
        return searchUnespIctsSorocabaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unimed_piracicaba_epmc') {
        return searchUnimedPiracicabaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'fatec_jaboticabal_epmc') {
        return searchFatecJaboticabalEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ufscar_sorocaba_epmc') {
        return searchUfscarSorocabaEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'ufscar_araras_epmc') {
        return searchUfscarArarasEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hemocentro_unicamp_epmc') {
        return searchHemocentroUnicampEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'hc_unicamp_epmc') {
        return searchHcUnicampEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'huc_puc_campinas_epmc') {
        return searchHucPucCampinasEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unasp_sp_epmc') {
        return searchUnaspSpEpmc({ queryText: debouncedSearch, scope: searchField, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_oasisbr') {
        return searchFeisOasisbr({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_crossref') {
        return searchFeisCrossref({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_fitossanidade_epmc') {
        return searchFeisFitossanidadeEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_fitotecnia_epmc') {
        return searchFeisFitotecniaEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_zootecnia_epmc') {
        return searchFeisZootecniaEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_biologia_epmc') {
        return searchFeisBiologiaEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_eng_civil_epmc') {
        return searchFeisEngCivilEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_eng_eletrica_epmc') {
        return searchFeisEngEletricaEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_eng_mecanica_epmc') {
        return searchFeisEngMecanicaEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_fisica_quimica_epmc') {
        return searchFeisFisicaQuimicaEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_matematica_epmc') {
        return searchFeisMatematicaEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_solos_epmc') {
        return searchFeisSolosEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_quimica_epmc') {
        return searchFeisQuimicaEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_agro_epmc') {
        return searchFeisAgroEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_energia_epmc') {
        return searchFeisEnergiaEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_ambiente_epmc') {
        return searchFeisAmbienteEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_alimentos_epmc') {
        return searchFeisAlimentosEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_ecologia_epmc') {
        return searchFeisEcologiaEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_biotecnologia_epmc') {
        return searchFeisBiotecnologiaEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'feis_eng_agricola_epmc') {
        return searchFeisEngAgricolaEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_rfc_oai') {
        return searchUnifunecRfcOai({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_rfce_oai') {
        return searchUnifunecRfceOai({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_forum_oai') {
        return searchUnifunecForumOai({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_sempex_oai') {
        return searchUnifunecSempexOai({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_educ_oai') {
        return searchUnifunecEducOai({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_rfco_oai') {
        return searchUnifunecRfcoOai({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_rfcn_oai') {
        return searchUnifunecRfcnOai({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_asae_oai') {
        return searchUnifunecAsaeOai({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_ajof_oai') {
        return searchUnifunecAjofOai({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_asp_oai') {
        return searchUnifunecAspOai({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_openalex') {
        return searchUnifunecOpenalex({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_saude_openalex') {
        return searchUnifunecSaudeOpenalex({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_sociais_openalex') {
        return searchUnifunecSociaisOpenalex({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_vida_openalex') {
        return searchUnifunecVidaOpenalex({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_fisicas_openalex') {
        return searchUnifunecFisicasOpenalex({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_oasisbr') {
        return searchUnifunecOasisbr({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }
      if (dataSource === 'unifunec_epmc') {
        return searchUnifunecEpmc({ queryText: debouncedSearch, scope: searchField, exactAuthor: exactAuthorMatch, page: targetPage, perPage: ITEMS_PER_PAGE });
      }

      return { items: [], totalCount: 0 };
    };

    runQuery()
      .then((res) => {
        if (!active) return;
        const typedRes = res as {
          items: Article[];
          totalCount: number;
          externalPortalUrl?: string;
          usedFederatedFallback?: boolean;
        };
        setGlobalArticles(typedRes.items);
        setGlobalTotalCount(typedRes.totalCount);
        setRepoPortalUrl(typedRes.externalPortalUrl || '');
        setScholarUsedFallback(Boolean(typedRes.usedFederatedFallback));
      })
      .catch((err) => {
        if (!active) return;
        void reportClientRepoError({
          repoId: dataSource,
          queryText: debouncedSearch,
          scope: searchField,
          page: targetPage,
          error: err,
          method: 'single-repo',
        });
        setGlobalError(err instanceof Error ? err.message : 'Erro ao consultar repositórios externos.');
        setGlobalArticles([]);
        setRepoPortalUrl('');
        setScholarUsedFallback(false);
      })
      .finally(() => {
        if (active) setLoadingGlobal(false);
      });

    return () => {
      active = false;
    };
  }, [
    shouldFetchGlobal,
    isSingleRemoteRepo,
    dataSource,
    debouncedSearch,
    searchField,
    exactAuthorMatch,
    languageFilter,
    yearStart,
    yearEnd,
    oaOnly,
    sortBy,
    currentPage,
    citedByTarget,
    relatedTarget,
    enabledRepoModes,
    settings.realtimeStreamingUnified,
    settings.unifiedMaxPerRepo,
    isExtensionEnabled,
  ]);

  const parsedQuery = useMemo(() => parseScholarQuery(debouncedSearch), [debouncedSearch]);
  const highlightTerms = useMemo(() => extractHighlightTerms(parsedQuery), [parsedQuery]);

  const activeAuthorQuery = useMemo(() => {
    const raw = debouncedSearch.trim();
    if (!raw) return '';
    const authorMatch = raw.match(/author:\s*(?:"([^"]+)"|([^\s]+))/i);
    if (authorMatch) {
      return (authorMatch[1] || authorMatch[2] || '').trim();
    }
    if (searchField === 'author') {
      return raw.replace(/^"|"$/g, '').trim();
    }
    return '';
  }, [debouncedSearch, searchField]);

  const authorMatchOptions = useMemo(
    () => ({
      exact: exactAuthorMatch,
      keepDiacritics: authorKeepDiacritics,
      caseSensitive: authorCaseSensitive,
      acceptReversed: authorAcceptReversed,
    }),
    [exactAuthorMatch, authorKeepDiacritics, authorCaseSensitive, authorAcceptReversed],
  );

  // Combined site showcase articles (Firestore + Google Scholar local imports, deduped)
  const mergedSiteArticles = useMemo(() => {
    if (importedScholarArticles.length === 0) return localArticles;
    const dupIndex = buildDuplicateIndex(localArticles);
    const extras = importedScholarArticles.filter(
      (imp) => !findDuplicateArticle(imp, dupIndex).isDuplicate,
    );
    return [...extras, ...localArticles];
  }, [localArticles, importedScholarArticles]);

  const firestoreDuplicateIndex = useMemo(
    () => buildDuplicateIndex(localArticles),
    [localArticles],
  );

  // Institutional Stats
  const stats = useMemo(() => {
    const authorsSet = new Set<string>();
    let totalViews = 0;

    for (const art of mergedSiteArticles) {
      for (const author of art.authors) {
        if (author.trim()) authorsSet.add(author.trim());
      }
      totalViews += art.views || 0;
    }

    const latestDate = mergedSiteArticles[0]?.lastModified || null;

    return {
      totalArticles: mergedSiteArticles.length,
      totalAuthors: authorsSet.size,
      totalViews,
      lastUpdate: latestDate ? formatDate(latestDate, locale) : '-',
    };
  }, [mergedSiteArticles, locale]);

  // Facet counts over institutional + Google Scholar showcase pool
  const facetCounts = useMemo(() => {
    const types = new Map<string, number>();
    const languages = new Map<string, number>();
    for (const art of mergedSiteArticles) {
      if (art.status === 'draft' && !showDraft) continue;
      types.set(art.type, (types.get(art.type) || 0) + 1);
      languages.set(art.language, (languages.get(art.language) || 0) + 1);
    }
    return { types, languages };
  }, [mergedSiteArticles, showDraft]);

  const popularKeywords = useMemo(
    () => extractPopularKeywords(mergedSiteArticles, 10),
    [mergedSiteArticles],
  );

  const savedIds = useMemo(() => Object.keys(libraryMap), [libraryMap]);

  // Local suggestions combined with history and OpenAlex autocomplete
  const autocompleteOptions = useMemo(() => {
    const q = searchInput.trim().toLowerCase();
    const list: { text: string; kind: 'history' | 'author' | 'global' }[] = [];
    const seen = new Set<string>();

    if (q.length < 2) {
      for (const h of searchHistory.slice(0, 5)) {
        if (!seen.has(h.toLowerCase())) {
          seen.add(h.toLowerCase());
          list.push({ text: h, kind: 'history' });
        }
      }
      return list;
    }

    for (const h of searchHistory) {
      if (h.toLowerCase().includes(q) && !seen.has(h.toLowerCase())) {
        seen.add(h.toLowerCase());
        list.push({ text: h, kind: 'history' });
      }
    }

    for (const art of mergedSiteArticles) {
      for (const a of art.authors) {
        if (a.toLowerCase().includes(q) && !seen.has(a.toLowerCase())) {
          seen.add(a.toLowerCase());
          list.push({ text: `author:"${a}"`, kind: 'author' });
        }
      }
      if (list.length >= 6) break;
    }

    for (const s of remoteSuggestions) {
      if (!seen.has(s.toLowerCase())) {
        seen.add(s.toLowerCase());
        list.push({ text: s, kind: 'global' });
      }
    }

    return list.slice(0, 8);
  }, [searchInput, searchHistory, mergedSiteArticles, remoteSuggestions]);

  // Filter and score local articles + merge saved external snapshots when savedOnly is active
  const filteredLocalArticles = useMemo(() => {
    if (citedByTarget) return [];
    if (relatedTarget && !relatedTarget.openAlexId) {
      return findRelatedArticles(relatedTarget, mergedSiteArticles, 25);
    }
    if (relatedTarget && relatedTarget.openAlexId) {
      return [];
    }

    // Include external saved snapshots when filtering Minha Biblioteca, or public reported articles when reportedOnly is active
    let basePool: Article[];
    if (reportedOnly) {
      const seenKeys = new Set<string>();
      const reportedPool: Article[] = [];
      for (const localArt of mergedSiteArticles) {
        const matchedRec = findUntrustedArticle(localArt, untrustedIndex);
        if (matchedRec && !seenKeys.has(matchedRec.id)) {
          seenKeys.add(matchedRec.id);
          reportedPool.push(localArt);
        }
      }
      for (const rec of untrustedArticles) {
        if (seenKeys.has(rec.id)) continue;
        seenKeys.add(rec.id);
        reportedPool.push(untrustedRecordToPublicArticle(rec));
      }
      basePool = reportedPool;
    } else if (savedOnly) {
      basePool = [
        ...mergedSiteArticles,
        ...Object.values(libraryMap)
          .map((rec) => rec.snapshot)
          .filter((snap): snap is Article => Boolean(snap)),
      ];
    } else {
      basePool = mergedSiteArticles;
    }

    const filtered: Article[] = [];

    for (const article of basePool) {
      if (!article.isExternal && !reportedOnly) {
        if (!showPublished && article.status === 'published') continue;
        if (!showDraft && article.status === 'draft') continue;
      }

      if (savedOnly && !reportedOnly) {
        const rec = libraryMap[article.id];
        if (!rec) continue;
        if (activeLabelFilter !== 'all' && !rec.labels.includes(activeLabelFilter)) continue;
      }

      if (typeFilter !== 'all' && article.type !== typeFilter) continue;
      if (languageFilter !== 'all' && article.language !== languageFilter) continue;

      if (oaOnly && article.isExternal && !article.oaPdfUrl && !article.originalUrl) continue;

      if (yearStart) {
        const y = getSafeYear(article.createdAt || article.lastModified);
        if (y < parseInt(yearStart, 10)) continue;
      }
      if (yearEnd) {
        const y = getSafeYear(article.createdAt || article.lastModified);
        if (y > parseInt(yearEnd, 10)) continue;
      }

      if (selectedKeywords.length > 0) {
        const text = `${article.title} ${article.description}`.toLowerCase();
        if (!selectedKeywords.some((kw) => text.includes(kw))) continue;
      }

      if (debouncedSearch) {
        const score = scoreArticleWithScholarQuery(
          article,
          parsedQuery,
          searchField,
          exactAuthorMatch ? authorMatchOptions : undefined,
        );
        if (score === null) continue;
        if (
          exactAuthorMatch &&
          activeAuthorQuery &&
          !matchesAuthorName([...article.authors, ...article.students], activeAuthorQuery, authorMatchOptions)
        ) {
          continue;
        }
        filtered.push({ ...article, relevanceScore: score });
      } else {
        filtered.push(article);
      }
    }

    const sorted = [...filtered];
    if (sortBy === 'relevance' && debouncedSearch) {
      sorted.sort((a, b) => (b.relevanceScore || 0) - (a.relevanceScore || 0));
    } else if (sortBy === 'citations') {
      sorted.sort(
        (a, b) =>
          (b.citedByCount || 0) - (a.citedByCount || 0) || (b.views || 0) - (a.views || 0),
      );
    } else if (sortBy === 'oldest') {
      sorted.sort((a, b) => (a.lastModified?.getTime() || 0) - (b.lastModified?.getTime() || 0));
    } else if (sortBy === 'title') {
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === 'views') {
      sorted.sort((a, b) => (b.views || 0) - (a.views || 0));
    } else {
      sorted.sort((a, b) => (b.lastModified?.getTime() || 0) - (a.lastModified?.getTime() || 0));
    }

    return sorted;
  }, [
    mergedSiteArticles,
    libraryMap,
    citedByTarget,
    relatedTarget,
    savedOnly,
    reportedOnly,
    untrustedArticles,
    untrustedIndex,
    activeLabelFilter,
    showPublished,
    showDraft,
    typeFilter,
    languageFilter,
    oaOnly,
    yearStart,
    yearEnd,
    selectedKeywords,
    debouncedSearch,
    parsedQuery,
    searchField,
    exactAuthorMatch,
    activeAuthorQuery,
    authorMatchOptions,
    sortBy,
  ]);

  // Displayed list logic across Local / All 35 External Repositories / Unified
  const isRemotePagedMode =
    !savedOnly &&
    !reportedOnly &&
    (dataSource === 'scholar' ||
      dataSource === 'scielo' ||
      dataSource === 'global' ||
      dataSource === 'epmc' ||
      dataSource === 'doaj' ||
      dataSource === 'crossref' ||
      dataSource === 'arxiv' ||
      dataSource === 'zenodo' ||
      dataSource === 'plos' ||
      dataSource === 'hal' ||
      dataSource === 'pubmed' ||
      dataSource === 'bdtd' ||
      dataSource === 'openaire' ||
      dataSource === 'eric' ||
      dataSource === 'datacite' ||
      dataSource === 'osf' ||
      dataSource === 'lareferencia' ||
      dataSource === 'biorxiv' ||
      dataSource === 'elife' ||
      dataSource === 'clinicaltrials' ||
      dataSource === 'nasa' ||
      dataSource === 'worldbank' ||
      dataSource === 'dryad' ||
      dataSource === 'pmc' ||
      dataSource === 'ncbibooks' ||
      dataSource === 'harvard' ||
      dataSource === 'gbif' ||
      dataSource === 'chembl' ||
      dataSource === 'undl' ||
      dataSource === 'mitdspace' ||
      dataSource === 'osti' ||
      dataSource === 'usgs' ||
      dataSource === 'biostudies' ||
      dataSource === 'medlineplus' ||
      dataSource === 'crossrefbooks' ||
      dataSource === 'inspirehep' ||
      dataSource === 'cinii' ||
      dataSource === 'jstage' ||
      dataSource === 'cepal' ||
      dataSource === 'unesp' ||
      dataSource === 'nber' ||
      dataSource === 'caltechdata' ||
      dataSource === 'b2share' ||
      dataSource === 'ufmg' ||
      dataSource === 'ufba' ||
      dataSource === 'ipea' ||
      dataSource === 'conicet' ||
      dataSource === 'borealis' ||
      dataSource === 'dataversenl' ||
      dataSource === 'heidata' ||
      dataSource === 'tuwien' ||
      dataSource === 'uporto' ||
      dataSource === 'cernopendata' ||
      dataSource === 'ufrj' ||
      dataSource === 'ufu' ||
      dataSource === 'ufla' ||
      dataSource === 'ufes' ||
      dataSource === 'uniandes' ||
      dataSource === 'pucp' ||
      dataSource === 'northwestern' ||
      dataSource === 'nyu' ||
      dataSource === 'ulisboa' ||
      dataSource === 'upv' ||
      dataSource === 'iscte' ||
      dataSource === 'ufscar' ||
      dataSource === 'ufjf' ||
      dataSource === 'udelar' ||
      dataSource === 'csuc' ||
      dataSource === 'qdr' ||
      dataSource === 'tugraz' ||
      dataSource === 'fau' ||
      dataSource === 'ufam' ||
      dataSource === 'ufms' ||
      dataSource === 'ufpa' ||
      dataSource === 'furg' ||
      dataSource === 'darus' ||
      dataSource === 'dataverseno' ||
      dataSource === 'unimi' ||
      dataSource === 'ufv' ||
      dataSource === 'rcaap' ||
      dataSource === 'uac' ||
      dataSource === 'utad' ||
      dataSource === 'osu' ||
      dataSource === 'uva' ||
      dataSource === 'aussda' ||
      dataSource === 'fzjuelich' ||
      dataSource === 'crossda' ||
      dataSource === 'pku' ||
      dataSource === 'ifmg' ||
      dataSource === 'ipl' ||
      dataSource === 'ipb' ||
      dataSource === 'okr' ||
      dataSource === 'uottawa' ||
      dataSource === 'auckland' ||
      dataSource === 'ub' ||
      dataSource === 'us' ||
      dataSource === 'asu' ||
      dataSource === 'fiu' ||
      dataSource === 'penn' ||
      dataSource === 'vt' ||
      dataSource === 'udel' ||
      dataSource === 'nus' ||
      dataSource === 'upza' ||
      dataSource === 'dut' ||
      dataSource === 'uibadan' ||
      dataSource === 'ifba' ||
      dataSource === 'ufca' ||
      dataSource === 'ismt' ||
      dataSource === 'yale' ||
      dataSource === 'dartmouth' ||
      dataSource === 'uoregon' ||
      dataSource === 'unbca' ||
      dataSource === 'gupea' ||
      dataSource === 'ucp' ||
      dataSource === 'ualg' ||
      dataSource === 'utppa' ||
      dataSource === 'unipampa' ||
      dataSource === 'unila' ||
      dataSource === 'adelaide' ||
      dataSource === 'umass' ||
      dataSource === 'wisc' ||
      dataSource === 'ucd' ||
      dataSource === 'ucc' ||
      dataSource === 'manitoba' ||
      dataSource === 'uwc' ||
      dataSource === 'uma' ||
      dataSource === 'ipcb' ||
      dataSource === 'ifb' ||
      dataSource === 'umn' ||
      dataSource === 'iuindy' ||
      dataSource === 'comillas' ||
      dataSource === 'udspace' ||
      dataSource === 'temple' ||
      dataSource === 'tudortmund' ||
      dataSource === 'gmu' ||
      dataSource === 'ipbeja' ||
      dataSource === 'ufersa' ||
      dataSource === 'uepg' ||
      dataSource === 'ifsc' ||
      dataSource === 'ifce' ||
      dataSource === 'dansarch' ||
      dataSource === 'dansssh' ||
      dataSource === 'danslife' ||
      dataSource === 'dansphys' ||
      dataSource === 'mainz' ||
      dataSource === 'giessen' ||
      dataSource === 'ipv' ||
      dataSource === 'pucpdatos' ||
      dataSource === 'ifap' ||
      dataSource === 'ifms' ||
      dataSource === 'unibas' ||
      dataSource === 'upc' ||
      dataSource === 'ucalgary' ||
      dataSource === 'wits' ||
      dataSource === 'dalhousie' ||
      dataSource === 'javeriana' ||
      dataSource === 'upf' ||
      dataSource === 'uv' ||
      dataSource === 'aut' ||
      dataSource === 'mak' ||
      dataSource === 'repod' ||
      dataSource === 'fiocruz' ||
      dataSource === 'udea' ||
      dataSource === 'usil' ||
      dataSource === 'udl' ||
      dataSource === 'upna' ||
      dataSource === 'ual' ||
      dataSource === 'ujaen' ||
      dataSource === 'ifro' ||
      dataSource === 'ubu' ||
      dataSource === 'ifpe' ||
      dataSource === 'ucla' ||
      dataSource === 'redu' ||
      dataSource === 'icarda' ||
      dataSource === 'jagiellonian' ||
      dataSource === 'uce' ||
      dataSource === 'bu' ||
      dataSource === 'ucuenca' ||
      dataSource === 'espol' ||
      dataSource === 'bilkent' ||
      dataSource === 'konstanz' ||
      dataSource === 'quqa' ||
      dataSource === 'huberlin' ||
      dataSource === 'elte' ||
      dataSource === 'hannover' ||
      dataSource === 'upatras' ||
      dataSource === 'arizona' ||
      dataSource === 'upc_pe' ||
      dataSource === 'itu' ||
      dataSource === 'unc_ar' ||
      dataSource === 'ku_us' ||
      dataSource === 'aub' ||
      dataSource === 'unr_ar' ||
      dataSource === 'ukzn' ||
      dataSource === 'hacettepe' ||
      dataSource === 'knust' ||
      dataSource === 'unsaac' ||
      dataSource === 'upch' ||
      dataSource === 'strathke' ||
      dataSource === 'ifrr' ||
      dataSource === 'ntu_dr' ||
      dataSource === 'kyoto' ||
      dataSource === 'ankara' ||
      dataSource === 'espe' ||
      dataSource === 'sun_za' ||
      dataSource === 'unne' ||
      dataSource === 'uu_nl' ||
      dataSource === 'ua_es' ||
      dataSource === 'uib_es' ||
      dataSource === 'uva_es' ||
      dataSource === 'amu_pl' ||
      dataSource === 'uni_pe' ||
      dataSource === 'ntu_tw' ||
      dataSource === 'mcmaster' ||
      dataSource === 'uw_edu' ||
      dataSource === 'lincoln_nz' ||
      dataSource === 'istanbul_tr' ||
      dataSource === 'marmara_tr' ||
      dataSource === 'ul_ie' ||
      dataSource === 'selcuk_tr' ||
      dataSource === 'nuig_ie' ||
      dataSource === 'ucc_gh' ||
      dataSource === 'tut_za' ||
      dataSource === 'cut_za' ||
      dataSource === 'uam_mx' ||
      dataSource === 'uvic_ca' ||
      dataSource === 'uis_co' ||
      dataSource === 'udistrital' ||
      dataSource === 'utn_ar' ||
      dataSource === 'pucp_tesis' ||
      dataSource === 'usm_cl' ||
      dataSource === 'buap_mx' ||
      dataSource === 'reunir' ||
      dataSource === 'tec_cr' ||
      dataSource === 'puce_ec' ||
      dataSource === 'utp_co' ||
      dataSource === 'tspace_ca' ||
      dataSource === 'qspace_ca' ||
      dataSource === 'erepo_uef' ||
      dataSource === 'york_ca' ||
      dataSource === 'cput_za' ||
      dataSource === 'unza_zm' ||
      dataSource === 'udp_cl' ||
      dataSource === 'unilibre' ||
      dataSource === 'uniminuto' ||
      dataSource === 'unalm_pe' ||
      dataSource === 'ucsm_pe' ||
      dataSource === 'uoc' ||
      dataSource === 'uni_stuttgart' ||
      dataSource === 'unipi_gr' ||
      dataSource === 'uned_cr' ||
      dataSource === 'goettingen_dv' ||
      dataSource === 'unab_co' ||
      dataSource === 'unad_co' ||
      dataSource === 'aueb_gr' ||
      dataSource === 'uncp_pe' ||
      dataSource === 'bonn_dv' ||
      dataSource === 'lasalle_co' ||
      dataSource === 'unco_ar' ||
      dataSource === 'icesi' ||
      dataSource === 'vut_cz' ||
      dataSource === 'cefetmg' ||
      dataSource === 'nottingham' ||
      dataSource === 'uandes_cl' ||
      dataSource === 'pucrs' ||
      dataSource === 'ucr_cr' ||
      dataSource === 'rodbuk' ||
      dataSource === 'uba_ar' ||
      dataSource === 'eciencia_dv' ||
      dataSource === 'esan' ||
      dataSource === 'sciencespo' ||
      dataSource === 'cuhk_dv' ||
      dataSource === 'cip_dv' ||
      dataSource === 'ifal_br' ||
      dataSource === 'ufcspa_br' ||
      dataSource === 'cifor_dv' ||
      dataSource === 'umk_pl' ||
      dataSource === 'brin_dv' ||
      dataSource === 'enap_br' ||
      dataSource === 'nycu_dv' ||
      dataSource === 'lida_dv' ||
      dataSource === 'ulpgc_es' ||
      dataSource === 'uw_warsaw' ||
      dataSource === 'odissei_dv' ||
      dataSource === 'vsb_cz' ||
      dataSource === 'up_cz' ||
      dataSource === 'tul_cz' ||
      dataSource === 'iyte_tr' ||
      dataSource === 'uludag_tr' ||
      dataSource === 'mackenzie_br' ||
      dataSource === 'bau_tr' ||
      dataSource === 'balikesir_tr' ||
      dataSource === 'ur_pl' ||
      dataSource === 'kul_pl' ||
      dataSource === 'p_lodz' ||
      dataSource === 'nie_dv' ||
      dataSource === 'unesc_br' ||
      dataSource === 'ipp_pt' ||
      dataSource === 'beykoz_tr' ||
      dataSource === 'kuleuven_be' ||
      dataSource === 'uu_repo_nl' ||
      dataSource === 'gtu_tr' ||
      dataSource === 'dicle_tr' ||
      dataSource === 'omu_tr' ||
      dataSource === 'comu_tr' ||
      dataSource === 'pau_tr' ||
      dataSource === 'izu_tr' ||
      dataSource === 'ihu_tr' ||
      dataSource === 'ipsantarem_pt' ||
      dataSource === 'cut_cy' ||
      dataSource === 'unlu_ar' ||
      dataSource === 'btu_tr' ||
      dataSource === 'bartin_tr' ||
      dataSource === 'uskudar_tr' ||
      dataSource === 'usak_tr' ||
      dataSource === 'sinop_tr' ||
      dataSource === 'erzurum_tr' ||
      dataSource === 'ohu_tr' ||
      dataSource === 'adnan_tr' ||
      dataSource === 'cankiri_tr' ||
      dataSource === 'utk_us' ||
      dataSource === 'unimelb_au' ||
      dataSource === 'ucs_br' ||
      dataSource === 'ibict_br' ||
      dataSource === 'ifrj_br' ||
      dataSource === 'uniube_br' ||
      dataSource === 'adattar_hu' ||
      dataSource === 'emu_ee' ||
      dataSource === 'najah_ps' ||
      dataSource === 'bracu_bd' ||
      dataSource === 'nsu_bd' ||
      dataSource === 'univen_za' ||
      dataSource === 'jpl_dv' ||
      dataSource === 'whoi_dv' ||
      dataSource === 'csda_dv' ||
      dataSource === 'adp_dv' ||
      dataSource === 'lv_dv' ||
      dataSource === 'cidacs_dv' ||
      dataSource === 'ofd_dv' ||
      dataSource === 'issda_dv' ||
      dataSource === 'datadoi_dv' ||
      dataSource === 'ua_dv' ||
      dataSource === 'hkust_dv' ||
      dataSource === 'iit_dv' ||
      dataSource === 'vtti_dv' ||
      dataSource === 'rsu_dv' ||
      dataSource === 'uwyo_dv' ||
      dataSource === 'ipgp_dv' ||
      dataSource === 'bsc_dv' ||
      dataSource === 'rda_unr_dv' ||
      dataSource === 'dare_uol_dv' ||
      dataSource === 'soildata_dv' ||
      dataSource === 'datice_dv' ||
      dataSource === 'datapb_dv' ||
      dataSource === 'polen_fccn_dv' ||
      dataSource === 'resiliencia_cl_dv' ||
      dataSource === 'lore_list_dv' ||
      dataSource === 'uw_dane_dv' ||
      dataSource === 'datasets_up_dv' ||
      dataSource === 'polyu_dv' ||
      dataSource === 'dados_ipb_dv' ||
      dataSource === 'fgv_dv' ||
      dataSource === 'deic_dv' ||
      dataSource === 'ifdc_dv' ||
      dataSource === 'mincultura_dv' ||
      dataSource === 'usach_dv' ||
      dataSource === 'uff_br' ||
      dataSource === 'uneb_br' ||
      dataSource === 'stj_br' ||
      dataSource === 'uniceub_br' ||
      dataSource === 'unifran_br' ||
      dataSource === 'unit_br' ||
      dataSource === 'idp_br' ||
      dataSource === 'mpeg_br' ||
      dataSource === 'unicap_br' ||
      dataSource === 'stf_br' ||
      dataSource === 'uvv_br' ||
      dataSource === 'uern_br' ||
      dataSource === 'embrapa_redape_dv' ||
      dataSource === 'ifpr_br' ||
      dataSource === 'mpf_br' ||
      dataSource === 'sgb_br' ||
      dataSource === 'uepb_br' ||
      dataSource === 'unifoa_br' ||
      dataSource === 'uergs_br' ||
      dataSource === 'cetem_br' ||
      dataSource === 'ibict_repo_br' ||
      dataSource === 'tjmg_br' ||
      dataSource === 'cefetrj_br' ||
      dataSource === 'unespar_br' ||
      dataSource === 'uenp_br' ||
      dataSource === 'unimontes_br' ||
      dataSource === 'ucsal_br' ||
      dataSource === 'ufopa_br' ||
      dataSource === 'unialfa_br' ||
      dataSource === 'cesupa_br' ||
      dataSource === 'cetesb_br' ||
      dataSource === 'unifev_br' ||
      dataSource === 'metodista_br' ||
      dataSource === 'univasf_br' ||
      dataSource === 'unimar_br' ||
      dataSource === 'iz_sp_br' ||
      dataSource === 'iac_br' ||
      dataSource === 'uemg_br' ||
      dataSource === 'trt12_br' ||
      dataSource === 'ifes_br' ||
      dataSource === 'uscs_br' ||
      dataSource === 'puccamp_br' ||
      dataSource === 'domhelder_br' ||
      dataSource === 'tjpa_br' ||
      dataSource === 'depositadados_dv' ||
      dataSource === 'unemat_br' ||
      dataSource === 'ufg_rdp_dv' ||
      dataSource === 'lattesdata_dv' ||
      dataSource === 'ifto_br' ||
      dataSource === 'iris_paho' ||
      dataSource === 'udesc_br' ||
      dataSource === 'inep_riep_br' ||
      dataSource === 'usb_co' ||
      dataSource === 'uniatlantico_co' ||
      dataSource === 'ubi_pt' ||
      dataSource === 'ipleiria_pt' ||
      dataSource === 'up_mz' ||
      dataSource === 'unbosque_co' ||
      dataSource === 'unicordoba_co' ||
      dataSource === 'ut_co' ||
      dataSource === 'ucn_co' ||
      dataSource === 'ucaldas_co' ||
      dataSource === 'cgu_br' ||
      dataSource === 'esp_mg_br' ||
      dataSource === 'unfv_pe' ||
      dataSource === 'upeu_pe' ||
      dataSource === 'unap_pe' ||
      dataSource === 'unjbg_pe' ||
      dataSource === 'unc_pe' ||
      dataSource === 'uss_cl' ||
      dataSource === 'unsch_pe' ||
      dataSource === 'rpsico_ar' ||
      dataSource === 'unamad_pe' ||
      dataSource === 'unj_pe' ||
      dataSource === 'trt3_br' ||
      dataSource === 'camara_br' ||
      dataSource === 'umng_co' ||
      dataSource === 'iteso_mx' ||
      dataSource === 'utem_cl' ||
      dataSource === 'unica_pe' ||
      dataSource === 'elpoli_co' ||
      dataSource === 'udca_co' ||
      dataSource === 'usco_co' ||
      dataSource === 'unamba_pe' ||
      dataSource === 'udh_pe' ||
      dataSource === 'unju_ar' ||
      dataSource === 'ufam_br' ||
      dataSource === 'uea_br' ||
      dataSource === 'uemasul_br' ||
      dataSource === 'ucp_co' ||
      dataSource === 'ces_co' ||
      dataSource === 'umariana_co' ||
      dataSource === 'ean_co' ||
      dataSource === 'uniquindio_co' ||
      dataSource === 'unibague_co' ||
      dataSource === 'untumbes_pe' ||
      dataSource === 'ucundinamarca_co' ||
      dataSource === 'uwiener_pe' ||
      dataSource === 'pmgo_br' ||
      dataSource === 'cmmg_br' ||
      dataSource === 'ucacue_ec' ||
      dataSource === 'uah_cl' ||
      dataSource === 'uabc_mx' ||
      dataSource === 'up_mx' ||
      dataSource === 'uarm_pe' ||
      dataSource === 'uv_mx' ||
      dataSource === 'udem_mx' ||
      dataSource === 'ibero_mx' ||
      dataSource === 'utn_cr' ||
      dataSource === 'uniclaretiana_co' ||
      dataSource === 'ufsj_br' ||
      dataSource === 'unifal_br' ||
      dataSource === 'urosario_co' ||
      dataSource === 'udec_cl' ||
      dataSource === 'unas_pe' ||
      dataSource === 'ujat_mx' ||
      dataSource === 'uft_cl' ||
      dataSource === 'uvm_cl' ||
      dataSource === 'unlz_ar' ||
      dataSource === 'unah_pe' ||
      dataSource === 'unse_ar' ||
      dataSource === 'ucentral_cl' ||
      dataSource === 'uji_es' ||
      dataSource === 'upct_es' ||
      dataSource === 'unileon_es' ||
      dataSource === 'uct_pe' ||
      dataSource === 'umh_es' ||
      dataSource === 'zamorano_hn' ||
      dataSource === 'unae_ec' ||
      dataSource === 'uees_ec' ||
      dataSource === 'ort_uy' ||
      dataSource === 'ucjc_es' ||
      dataSource === 'upec_ec' ||
      dataSource === 'unaj_pe' ||
      dataSource === 'alicia_pe' ||
      dataSource === 'rraae_ec' ||
      dataSource === 'duzce_tr' ||
      dataSource === 'helsinki_fi' ||
      dataSource === 'gatech_us' ||
      dataSource === 'suny_us' ||
      dataSource === 'usherbrooke_ca' ||
      dataSource === 'kastamonu_tr' ||
      dataSource === 'sua_tz' ||
      dataSource === 'ege_tr' ||
      dataSource === 'baskent_tr' ||
      dataSource === 'karabuk_tr' ||
      dataSource === 'up_br' ||
      dataSource === 'cgspace_global' ||
      dataSource === 'necmettin_tr' ||
      dataSource === 'une_pe' ||
      dataSource === 'ufs_za' ||
      dataSource === 'utadeo_co' ||
      dataSource === 'uan_co' ||
      dataSource === 'ugc_co' ||
      dataSource === 'poligran_co' ||
      dataSource === 'kent_tr' ||
      dataSource === 'unimayor_co' ||
      dataSource === 'ucn_cl' ||
      dataSource === 'ufv_locus_br' ||
      dataSource === 'sibdi_ucr_cr' ||
      dataSource === 'uja_es' ||
      dataSource === 'nu_kz' ||
      dataSource === 'gelisim_tr' ||
      dataSource === 'umecit_pa' ||
      dataSource === 'ulacit_cr' ||
      dataSource === 'lasallista_co' ||
      dataSource === 'udb_sv' ||
      dataSource === 'fenerbahce_tr' ||
      dataSource === 'unac_co' ||
      dataSource === 'uamerica_co' ||
      dataSource === 'missouri_us' ||
      dataSource === 'acu_au' ||
      dataSource === 'iica_org' ||
      dataSource === 'tu_darmstadt_de' ||
      dataSource === 'radboud_theses_nl' ||
      dataSource === 'cimmyt_org' ||
      dataSource === 'viu_ca' ||
      dataSource === 'ouc_cy' ||
      dataSource === 'lakehead_ca' ||
      dataSource === 'uop_gr' ||
      dataSource === 'unimeta_co' ||
      dataSource === 'kapadokya_tr' ||
      dataSource === 'ticaret_tr' ||
      dataSource === 'uminho_pt_dv' ||
      dataSource === 'epfl_ch' ||
      dataSource === 'aalto_fi' ||
      dataSource === 'utb_ec' ||
      dataSource === 'utc_ec' ||
      dataSource === 'upse_ec' ||
      dataSource === 'uclv_cu' ||
      dataSource === 'ueb_ec' ||
      dataSource === 'unitec_hn' ||
      dataSource === 'fuc_co' ||
      dataSource === 'hsu_de' ||
      dataSource === 'ibict_pesq_br_dv' ||
      dataSource === 'redcol_co_vf' ||
      dataSource === 'arp_hu_dv' ||
      dataSource === 'caltech_authors_us_inv' ||
      dataSource === 'uchicago_us_inv' ||
      dataSource === 'tudodata_de_dv' ||
      dataSource === 'berkeley_us_dv' ||
      dataSource === 'trr170_de_dv' ||
      dataSource === 'uliege_be_dv' ||
      dataSource === 'muenster_de_inv' ||
      dataSource === 'unive_it_dv' ||
      dataSource === 'cesa_co_dv' ||
      dataSource === 'oasisbr_vf' ||
      dataSource === 'rogue_scholar_inv' ||
      dataSource === 'cern_repo_inv' ||
      dataSource === 'icimod_himaldoc_inv' ||
      dataSource === 'hcommons_works_inv' ||
      dataSource === 'unesco_openscience_inv' ||
      dataSource === 'materialscloud_ch_inv' ||
      dataSource === 'taltech_ee_inv' ||
      dataSource === 'bollandianum_be_inv' ||
      dataSource === 'msdlive_us_inv' ||
      dataSource === 'bamberg_de_inv' ||
      dataSource === 'kth_se_inv' ||
      dataSource === 'griffith_au' ||
      dataSource === 'aperta_tr_inv' ||
      dataSource === 'loar_dk' ||
      dataSource === 'iochem_es' ||
      dataSource === 'berd_nfdi_de_inv' ||
      dataSource === 'ebp_inp_pl' ||
      dataSource === 'eosc_cz_inv' ||
      dataSource === 'uibk_at_inv' ||
      dataSource === 'usm_data_my' ||
      dataSource === 'clarin_pl_ds' ||
      dataSource === 'uvci_ci_inv' ||
      dataSource === 'uist_mk_ds' ||
      dataSource === 'clarin_it_ds' ||
      dataSource === 'hhu_data_de_ds' ||
      dataSource === 'oedatarep_it_inv' ||
      dataSource === 'freidata_de_inv' ||
      dataSource === 'clarin_lt_ds' ||
      dataSource === 'nurdata_kz_ds' ||
      dataSource === 'nfdi4plants_de_inv' ||
      dataSource === 'udec_cl_dv' ||
      dataSource === 'usc_us_dv' ||
      dataSource === 'javeriana_co_dv' ||
      dataSource === 'clarin_dk_ds' ||
      dataSource === 'udistrital_co_dv' ||
      dataSource === 'istex_fr' ||
      dataSource === 'obis_marine' ||
      dataSource === 'nih_reporter_us' ||
      dataSource === 'reactome_pw' ||
      dataSource === 'europe_pmc_ppr' ||
      dataSource === 'data_europa_eu' ||
      dataSource === 'openreview_ml' ||
      dataSource === 'hf_papers_ai' ||
      dataSource === 'nsf_awards_us' ||
      dataSource === 'uniprot_lit_eu' ||
      dataSource === 'rcsb_pdb' ||
      dataSource === 'gutendex_books' ||
      dataSource === 'ebi_pride' ||
      dataSource === 'ebi_ols4' ||
      dataSource === 'ebi_interpro' ||
      dataSource === 'europe_pmc_pat' ||
      dataSource === 'uniprot_kb' ||
      dataSource === 'doaj_journals' ||
      dataSource === 'ror_orgs' ||
      dataSource === 'pubchem_ncbi' ||
      dataSource === 'checklistbank_col' ||
      dataSource === 'inaturalist_taxa' ||
      dataSource === 'worms_marine' ||
      dataSource === 're3data_repos' ||
      dataSource === 'orcid_researchers' ||
      dataSource === 'crossref_journals' ||
      dataSource === 'crossref_funders' ||
      dataSource === 'osf_registrations' ||
      dataSource === 'osf_projects' ||
      dataSource === 'gbif_datasets' ||
      dataSource === 'nasa_cmr' ||
      dataSource === 'nasa_images' ||
      dataSource === 'europe_pmc_agr' ||
      dataSource === 'openfda_drugs' ||
      dataSource === 'who_gho' ||
      dataSource === 'uniprot_diseases' ||
      dataSource === 'europe_pmc_eth' ||
      dataSource === 'nobel_laureates' ||
      dataSource === 'ebi_biostudies' ||
      dataSource === 'ebi_metabolights' ||
      dataSource === 'ebi_rnacentral' ||
      dataSource === 'ebi_biosamples' ||
      dataSource === 'uniprot_proteomes' ||
      dataSource === 'uniprot_taxonomy' ||
      dataSource === 'uniprot_keywords' ||
      dataSource === 'gbif_species' ||
      dataSource === 'openlibrary_authors' ||
      dataSource === 'openfda_devices' ||
      dataSource === 'ena_portal_studies' ||
      dataSource === 'europe_pmc_ctx' ||
      dataSource === 'europe_pmc_hir' ||
      dataSource === 'ebi_biomodels' ||
      dataSource === 'ebi_atlas' ||
      dataSource === 'ebi_eva' ||
      dataSource === 'ebi_intact' ||
      dataSource === 'uniprot_subcell' ||
      dataSource === 'uniprot_databases' ||
      dataSource === 'gbif_orgs' ||
      dataSource === 'openfda_food_recalls' ||
      dataSource === 'artic_artworks' ||
      dataSource === 'wellcome_works' ||
      dataSource === 'smithsonian_open' ||
      dataSource === 'cleveland_art' ||
      dataSource === 'usda_fdc' ||
      dataSource === 'ebi_omim' ||
      dataSource === 'ebi_chebi' ||
      dataSource === 'ebi_go' ||
      dataSource === 'ebi_emdb' ||
      dataSource === 'ebi_efo' ||
      dataSource === 'ebi_pdbe' ||
      dataSource === 'openfda_drug_recalls' ||
      dataSource === 'openfda_device_510k' ||
      dataSource === 'federal_register' ||
      dataSource === 'ebi_mesh' ||
      dataSource === 'ebi_pfam' ||
      dataSource === 'ebi_rfam' ||
      dataSource === 'ebi_metabolomics_wb' ||
      dataSource === 'ebi_ensembl_genomes' ||
      dataSource === 'ebi_taxonomy' ||
      dataSource === 'gbif_collections' ||
      dataSource === 'gbif_institutions' ||
      dataSource === 'openlibrary_subjects' ||
      dataSource === 'openfda_drug_ndc' ||
      dataSource === 'openfda_device_recalls' ||
      dataSource === 'openfda_drug_events' ||
      dataSource === 'openfda_animal_events' ||
      dataSource === 'openfda_device_pma' ||
      dataSource === 'openfda_food_event' ||
      dataSource === 'openfda_device_udi' ||
      dataSource === 'openfda_cosmetic_event' ||
      dataSource === 'nasa_neo' ||
      dataSource === 'usgs_earthquakes' ||
      dataSource === 'worldbank_indicators' ||
      dataSource === 'ebi_merops' ||
      dataSource === 'ebi_uniref100' ||
      dataSource === 'ebi_chembl_assay' ||
      dataSource === 'nobel_prizes' ||
      dataSource === 'worldbank_countries' ||
      dataSource === 'gbif_occurrences' ||
      dataSource === 'nasa_donki_cme' ||
      dataSource === 'nasa_donki_gst' ||
      dataSource === 'openfda_drugsfda' ||
      dataSource === 'openfda_device_reg' ||
      dataSource === 'ebi_sra_study' ||
      dataSource === 'ebi_rhea' ||
      dataSource === 'ebi_uniref90' ||
      dataSource === 'ebi_uniref50' ||
      dataSource === 'ebi_chembl_target' ||
      dataSource === 'nlm_icd10' ||
      dataSource === 'nlm_conditions' ||
      dataSource === 'nlm_rxterms' ||
      dataSource === 'nlm_genes' ||
      dataSource === 'nlm_hpo' ||
      dataSource === 'nlm_loinc' ||
      dataSource === 'nasa_donki_flr' ||
      dataSource === 'nasa_donki_sep' ||
      dataSource === 'nasa_donki_ips' ||
      dataSource === 'noaa_swpc_alerts' ||
      dataSource === 'noaa_solar_cycle' ||
      dataSource === 'ebi_alphafold' ||
      dataSource === 'openlibrary_books' ||
      dataSource === 'nasa_exoplanets' ||
      dataSource === 'nasa_eonet' ||
      dataSource === 'openfda_drug_shortages' ||
      dataSource === 'noaa_kp_index' ||
      dataSource === 'rxnav_drugs' ||
      dataSource === 'nlm_icd11' ||
      dataSource === 'nlm_snps' ||
      dataSource === 'nlm_diseases' ||
      dataSource === 'nlm_icd9dx' ||
      dataSource === 'nlm_icd9sg' ||
      dataSource === 'nlm_ucum' ||
      dataSource === 'datacite_clients' ||
      dataSource === 'wb_sources' ||
      dataSource === 'wb_topics' ||
      dataSource === 'nih_rxclass' ||
      dataSource === 'nlm_cosmic' ||
      dataSource === 'nlm_refseqs' ||
      dataSource === 'nlm_hcpcs' ||
      dataSource === 'nlm_procedures' ||
      dataSource === 'nlm_cyto' ||
      dataSource === 'openfda_tobacco_problem' ||
      dataSource === 'noaa_goes_xray' ||
      dataSource === 'nasa_donki_hss' ||
      dataSource === 'noaa_goes_protons' ||
      dataSource === 'gdc_projects' ||
      dataSource === 'cbioportal_studies' ||
      dataSource === 'jpl_cad' ||
      dataSource === 'jpl_fireball' ||
      dataSource === 'jpl_sentry' ||
      dataSource === 'll2_launches' ||
      dataSource === 'vam_objects' ||
      dataSource === 'openfda_dev_recall' ||
      dataSource === 'openfda_nsde' ||
      dataSource === 'openfda_historical' ||
      dataSource === 'noaa_goes_flares' ||
      dataSource === 'nasa_donki_wsa' ||
      dataSource === 'nasa_donki_notif' ||
      dataSource === 'openfda_device_event' ||
      dataSource === 'gdc_genes' ||
      dataSource === 'cbioportal_cancertypes' ||
      dataSource === 'nlm_npi_org' ||
      dataSource === 'nlm_npi_idv' ||
      dataSource === 'wb_regions' ||
      dataSource === 'wb_income' ||
      dataSource === 'noaa_goes_mag' ||
      dataSource === 'noaa_goes_electrons' ||
      dataSource === 'noaa_swpc_kp1m' ||
      dataSource === 'gdc_cases' ||
      dataSource === 'gdc_files' ||
      dataSource === 'cbioportal_gene_panels' ||
      dataSource === 'datacite_prefixes' ||
      dataSource === 'crossref_types' ||
      dataSource === 'gbif_networks' ||
      dataSource === 'gbif_nodes' ||
      dataSource === 'obis_institutes' ||
      dataSource === 'obis_nodes' ||
      dataSource === 'noaa_swpc_dst' ||
      dataSource === 'noaa_swpc_f107' ||
      dataSource === 'noaa_swpc_sunspots' ||
      dataSource === 'spaceflight_news_articles' ||
      dataSource === 'spaceflight_news_reports' ||
      dataSource === 'spaceflight_news_blogs' ||
      dataSource === 'reactome_top_pathways' ||
      dataSource === 'reactome_species' ||
      dataSource === 'ensembl_species' ||
      dataSource === 'gdc_annotations' ||
      dataSource === 'cbioportal_genes' ||
      dataSource === 'obis_countries' ||
      dataSource === 'obis_areas' ||
      dataSource === 'noaa_swpc_regions' ||
      dataSource === 'noaa_swpc_kp_forecast' ||
      dataSource === 'nasa_osd' ||
      dataSource === 'ibge_pesquisas' ||
      dataSource === 'ibge_noticias' ||
      dataSource === 'bdmep_stations' ||
      dataSource === 'noaa_swpc_scales' ||
      dataSource === 'nasa_donki_rbe' ||
      dataSource === 'nasa_donki_mpc' ||
      dataSource === 'noaa_swpc_predicted_sc' ||
      dataSource === 'ensembl_compara' ||
      dataSource === 'wb_lending' ||
      dataSource === 'open_meteo_geo' ||
      dataSource === 'gbif_installations' ||
      dataSource === 'ibge_metadados' ||
      dataSource === 'ibge_paises' ||
      dataSource === 'ibge_estados' ||
      dataSource === 'camara_proposicoes' ||
      dataSource === 'camara_eventos' ||
      dataSource === 'bcb_sgs_selic' ||
      dataSource === 'bcb_sgs_ipca' ||
      dataSource === 'bcb_sgs_pib' ||
      dataSource === 'bcb_sgs_cambio' ||
      dataSource === 'fiocruz_dengue' ||
      dataSource === 'ebi_ols_ontologies' ||
      dataSource === 'usgs_m45_week' ||
      dataSource === 'usgs_significant_month' ||
      dataSource === 'usgs_all_day' ||
      dataSource === 'noaa_swpc_solar_prob' ||
      dataSource === 'inmet_estacoes_m' ||
      dataSource === 'clinicaltrials_fields' ||
      dataSource === 'ibge_mesorregioes' ||
      dataSource === 'ibge_municipios' ||
      dataSource === 'camara_orgaos' ||
      dataSource === 'camara_frentes' ||
      dataSource === 'bcb_sgs_cdi' ||
      dataSource === 'bcb_sgs_igpm' ||
      dataSource === 'fiocruz_chikungunya' ||
      dataSource === 'dicionario_aberto' ||
      dataSource === 'dicionario_aberto_prefix' ||
      dataSource === 'dicionario_aberto_infix' ||
      dataSource === 'dicionario_pt_free' ||
      dataSource === 'medlineplus_cid10' ||
      dataSource === 'medlineplus_cid10_es' ||
      dataSource === 'mydisease_info' ||
      dataSource === 'open_targets_diseases' ||
      dataSource === 'ols4_doid' ||
      dataSource === 'ols4_mondo' ||
      dataSource === 'ols4_ordo' ||
      dataSource === 'orphadata_cid' ||
      dataSource === 'opencitations_index' ||
      dataSource === 'dicionario_aberto_suffix' ||
      dataSource === 'freedict_en' ||
      dataSource === 'freedict_es' ||
      dataSource === 'datamuse_lexicon' ||
      dataSource === 'mygene_info' ||
      dataSource === 'open_targets_targets' ||
      dataSource === 'open_targets_drugs' ||
      dataSource === 'ols4_ncit' ||
      dataSource === 'ols4_hp' ||
      dataSource === 'ols4_so' ||
      dataSource === 'disease_sh_countries' ||
      dataSource === 'brasilapi_isbn' ||
      dataSource === 'openlibrary_isbn' ||
      dataSource === 'crossref_isbn' ||
      dataSource === 'hathitrust_isbn' ||
      dataSource === 'inventaire_isbn' ||
      dataSource === 'openbd_isbn' ||
      dataSource === 'loc_books_isbn' ||
      dataSource === 'crossref_issn' ||
      dataSource === 'crossref_issn_works' ||
      dataSource === 'doaj_issn' ||
      dataSource === 'doaj_articles_issn' ||
      dataSource === 'hathitrust_issn' ||
      dataSource === 'nlm_catalog_issn' ||
      dataSource === 'europepmc_issn' ||
      dataSource === 'openaire_graph_v2' ||
      dataSource === 'joss_papers' ||
      dataSource === 'scipost_pubs' ||
      dataSource === 'hal_theses' ||
      dataSource === 'hal_comm' ||
      dataSource === 'hal_report' ||
      dataSource === 'epmc_preprints' ||
      dataSource === 'epmc_reviews' ||
      dataSource === 'epmc_clinical' ||
      dataSource === 'opencitations_refs' ||
      dataSource === 'opencitations_meta' ||
      dataSource === 'orcid_public' ||
      dataSource === 'datacite_dissertations' ||
      dataSource === 'datacite_conference' ||
      dataSource === 'zenodo_software' ||
      dataSource === 'zenodo_presentations' ||
      dataSource === 'zenodo_posters' ||
      dataSource === 'zenodo_datasets' ||
      dataSource === 'hal_hdr' ||
      dataSource === 'hal_book' ||
      dataSource === 'hal_chapter' ||
      dataSource === 'hal_preprint' ||
      dataSource === 'epmc_meta' ||
      dataSource === 'epmc_systematic' ||
      dataSource === 'epmc_cases' ||
      dataSource === 'epmc_haspdf' ||
      dataSource === 'epmc_openaccess' ||
      dataSource === 'cordis_projects' ||
      dataSource === 'cordis_results' ||
      dataSource === 'loc_subjects' ||
      dataSource === 'loc_names' ||
      dataSource === 'viaf_authorities' ||
      dataSource === 'openaire_datasets' ||
      dataSource === 'openaire_software' ||
      dataSource === 'openaire_other' ||
      dataSource === 'hal_software' ||
      dataSource === 'hal_poster' ||
      dataSource === 'hal_lecture' ||
      dataSource === 'hal_mem' ||
      dataSource === 'hal_patent' ||
      dataSource === 'zenodo_images' ||
      dataSource === 'zenodo_videos' ||
      dataSource === 'zenodo_lessons' ||
      dataSource === 'zenodo_workflow' ||
      dataSource === 'epmc_rct' ||
      dataSource === 'epmc_guideline' ||
      dataSource === 'epmc_comparative' ||
      dataSource === 'epmc_multicenter' ||
      dataSource === 'epmc_observational' ||
      dataSource === 'epmc_validation' ||
      dataSource === 'openaire_oa_pubs' ||
      dataSource === 'zenodo_article' ||
      dataSource === 'zenodo_preprint' ||
      dataSource === 'zenodo_report' ||
      dataSource === 'zenodo_confpaper' ||
      dataSource === 'zenodo_workingpaper' ||
      dataSource === 'hal_art' ||
      dataSource === 'hal_proceedings' ||
      dataSource === 'hal_issue' ||
      dataSource === 'hal_blog' ||
      dataSource === 'hal_img' ||
      dataSource === 'hal_map' ||
      dataSource === 'hal_video' ||
      dataSource === 'hal_son' ||
      dataSource === 'epmc_editorial' ||
      dataSource === 'epmc_letter' ||
      dataSource === 'epmc_evaluation' ||
      dataSource === 'epmc_pragmatic' ||
      dataSource === 'epmc_phase1' ||
      dataSource === 'epmc_phase2' ||
      dataSource === 'epmc_phase3' ||
      dataSource === 'epmc_historical' ||
      dataSource === 'epmc_techreport' ||
      dataSource === 'epmc_consensus' ||
      dataSource === 'idref_sudoc' ||
      dataSource === 'data_gouv_fr' ||
      dataSource === 'uk_data_gov' ||
      dataSource === 'ca_open_gov' ||
      dataSource === 'zenodo_datamanagementplan' ||
      dataSource === 'zenodo_proposal' ||
      dataSource === 'zenodo_softwaredoc' ||
      dataSource === 'zenodo_taxonomictreatment' ||
      dataSource === 'zenodo_book_section' ||
      dataSource === 'zenodo_deliverable' ||
      dataSource === 'zenodo_annotation' ||
      dataSource === 'zenodo_diagram' ||
      dataSource === 'zenodo_photo' ||
      dataSource === 'zenodo_plot' ||
      dataSource === 'zenodo_other' ||
      dataSource === 'hal_notice' ||
      dataSource === 'hal_other' ||
      dataSource === 'hal_trad' ||
      dataSource === 'epmc_comment' ||
      dataSource === 'epmc_erratum' ||
      dataSource === 'epmc_phase4' ||
      dataSource === 'epmc_controlled_trial' ||
      dataSource === 'epmc_biography' ||
      dataSource === 'epmc_retracted' ||
      dataSource === 'epmc_meta_oa' ||
      dataSource === 'epmc_twin_study' ||
      dataSource === 'epmc_equivalence_trial' ||
      dataSource === 'epmc_clinical_study' ||
      dataSource === 'epmc_dataset' ||
      dataSource === 'epmc_systematic_oa' ||
      dataSource === 'epmc_case_oa' ||
      dataSource === 'hf_datasets' ||
      dataSource === 'hf_models' ||
      dataSource === 'hf_spaces' ||
      dataSource === 'openml_datasets' ||
      dataSource === 'openml_tasks' ||
      dataSource === 'openml_flows' ||
      dataSource === 'github_sci_repos' ||
      dataSource === 'crates_sci' ||
      dataSource === 'openaire_oa_datasets' ||
      dataSource === 'openaire_oa_software' ||
      dataSource === 'plos_biology' ||
      dataSource === 'plos_medicine' ||
      dataSource === 'plos_genetics' ||
      dataSource === 'plos_pathogens' ||
      dataSource === 'plos_compbiol' ||
      dataSource === 'plos_ntd' ||
      dataSource === 'plos_one_oa' ||
      dataSource === 'plos_research_articles' ||
      dataSource === 'plos_reviews' ||
      dataSource === 'epmc_clinical_conf' ||
      dataSource === 'epmc_guideline_oa' ||
      dataSource === 'epmc_rct_oa' ||
      dataSource === 'epmc_review_oa' ||
      dataSource === 'epmc_clinical_oa' ||
      dataSource === 'epmc_nonus_funded' ||
      dataSource === 'epmc_nih_funded' ||
      dataSource === 'epmc_news' ||
      dataSource === 'epmc_lecture' ||
      dataSource === 'epmc_intro_journal' ||
      dataSource === 'fgv_sp_dspace' ||
      dataSource === 'usp_oasisbr' ||
      dataSource === 'unicamp_oasisbr' ||
      dataSource === 'unesp_oasisbr' ||
      dataSource === 'pucsp_oasisbr' ||
      dataSource === 'ufscar_oasisbr' ||
      dataSource === 'ipen_sp_oasisbr' ||
      dataSource === 'ifsp_oasisbr' ||
      dataSource === 'unoeste_sp_oasisbr' ||
      dataSource === 'unitau_sp_oasisbr' ||
      dataSource === 'famerp_sp_oasisbr' ||
      dataSource === 'uniso_sp_oasisbr' ||
      dataSource === 'unifesp_epmc' ||
      dataSource === 'ufabc_epmc' ||
      dataSource === 'butantan_epmc' ||
      dataSource === 'einstein_sp_epmc' ||
      dataSource === 'ita_sp_crossref' ||
      dataSource === 'inpe_sp_crossref' ||
      dataSource === 'insper_sp_crossref' ||
      dataSource === 'unip_sp_crossref' ||
      dataSource === 'unifafibe_nwsp_oasisbr' ||
      dataSource === 'faceres_nwsp_oasisbr' ||
      dataSource === 'fatec_nwsp_oasisbr' ||
      dataSource === 'hospital_amor_barretos_epmc' ||
      dataSource === 'unesp_ibilce_epmc' ||
      dataSource === 'unesp_ilha_solteira_epmc' ||
      dataSource === 'facisb_barretos_epmc' ||
      dataSource === 'unifipa_catanduva_epmc' ||
      dataSource === 'unilago_sjrp_epmc' ||
      dataSource === 'unesp_aracatuba_crossref' ||
      dataSource === 'unirp_sjrp_crossref' ||
      dataSource === 'unifeb_barretos_crossref' ||
      dataSource === 'unisalesiano_aracatuba_crossref' ||
      dataSource === 'unitoledo_aracatuba_crossref' ||
      dataSource === 'univ_brasil_fernandopolis_crossref' ||
      dataSource === 'unijales_nwsp_crossref' ||
      dataSource === 'catanduva_nwsp_crossref' ||
      dataSource === 'birigui_nwsp_crossref' ||
      dataSource === 'uniara_nwsp_oasisbr' ||
      dataSource === 'unesp_jaboticabal_epmc' ||
      dataSource === 'funfarme_hb_sjrp_epmc' ||
      dataSource === 'santa_casa_sjrp_epmc' ||
      dataSource === 'santa_casa_barretos_epmc' ||
      dataSource === 'adolfo_lutz_sjrp_epmc' ||
      dataSource === 'apta_nwsp_epmc' ||
      dataSource === 'unorp_sjrp_epmc' ||
      dataSource === 'unifunec_sfs_crossref' ||
      dataSource === 'funepe_penapolis_crossref' ||
      dataSource === 'andradina_fea_crossref' ||
      dataSource === 'taquaritinga_fatec_crossref' ||
      dataSource === 'ifsp_barretos_crossref' ||
      dataSource === 'ifsp_votuporanga_crossref' ||
      dataSource === 'fatec_aracatuba_crossref' ||
      dataSource === 'fatec_jales_crossref' ||
      dataSource === 'fatec_rio_preto_epmc' ||
      dataSource === 'santa_casa_votuporanga_epmc' ||
      dataSource === 'santa_casa_catanduva_epmc' ||
      dataSource === 'beneficencia_port_sjrp_epmc' ||
      dataSource === 'unesp_araraquara_epmc' ||
      dataSource === 'imes_catanduva_crossref' ||
      dataSource === 'fatec_catanduva_crossref' ||
      dataSource === 'fatec_bebedouro_crossref' ||
      dataSource === 'fatec_jaboticabal_crossref' ||
      dataSource === 'fatec_matao_crossref' ||
      dataSource === 'ifsp_catanduva_crossref' ||
      dataSource === 'ifsp_birigui_crossref' ||
      dataSource === 'apta_colina_crossref' ||
      dataSource === 'apta_pindorama_crossref' ||
      dataSource === 'fafram_ituverava_crossref' ||
      dataSource === 'bebedouro_polo_crossref' ||
      dataSource === 'unesp_bauru_epmc' ||
      dataSource === 'unesp_prudente_epmc' ||
      dataSource === 'unaerp_rp_epmc' ||
      dataSource === 'unesp_assis_epmc' ||
      dataSource === 'lauro_souza_lima_epmc' ||
      dataSource === 'famema_marilia_epmc' ||
      dataSource === 'unesp_dracena_epmc' ||
      dataSource === 'unesp_marilia_epmc' ||
      dataSource === 'unesp_franca_epmc' ||
      dataSource === 'unicep_sao_carlos_epmc' ||
      dataSource === 'unifai_adamantina_epmc' ||
      dataSource === 'fema_assis_epmc' ||
      dataSource === 'fatec_lins_crossref' ||
      dataSource === 'fatec_bauru_crossref' ||
      dataSource === 'fatec_marilia_crossref' ||
      dataSource === 'fatec_sertaozinho_crossref' ||
      dataSource === 'ifsp_araraquara_crossref' ||
      dataSource === 'ifsp_matao_crossref' ||
      dataSource === 'fib_bauru_crossref' ||
      dataSource === 'moura_lacerda_rp_crossref' ||
      dataSource === 'unesp_botucatu_epmc' ||
      dataSource === 'usp_fob_bauru_epmc' ||
      dataSource === 'unesp_rio_claro_epmc' ||
      dataSource === 'usp_ffclrp_rp_epmc' ||
      dataSource === 'usp_fcfrp_rp_epmc' ||
      dataSource === 'usp_fmrp_rp_epmc' ||
      dataSource === 'usp_hrac_bauru_epmc' ||
      dataSource === 'unisagrado_bauru_epmc' ||
      dataSource === 'unifio_ourinhos_epmc' ||
      dataSource === 'usp_ifsc_sao_carlos_epmc' ||
      dataSource === 'usp_forp_rp_epmc' ||
      dataSource === 'usp_iqsc_sao_carlos_epmc' ||
      dataSource === 'unesp_rosana_epmc' ||
      dataSource === 'unifacef_franca_epmc' ||
      dataSource === 'fatec_garca_crossref' ||
      dataSource === 'fatec_adamantina_crossref' ||
      dataSource === 'fatec_jahu_crossref' ||
      dataSource === 'ifsp_sertaozinho_crossref' ||
      dataSource === 'faccat_tupa_crossref' ||
      dataSource === 'univem_marilia_crossref' ||
      dataSource === 'unifev_votuporanga_epmc' ||
      dataSource === 'santa_casa_jales_epmc' ||
      dataSource === 'unimar_marilia_epmc' ||
      dataSource === 'unifran_franca_epmc' ||
      dataSource === 'barao_maua_rp_epmc' ||
      dataSource === 'hospital_amaral_carvalho_epmc' ||
      dataSource === 'santa_casa_araraquara_epmc' ||
      dataSource === 'santa_casa_bauru_epmc' ||
      dataSource === 'he_bauru_epmc' ||
      dataSource === 'santa_casa_marilia_epmc' ||
      dataSource === 'santa_casa_rp_epmc' ||
      dataSource === 'hcrp_usp_epmc' ||
      dataSource === 'unesp_ourinhos_epmc' ||
      dataSource === 'unip_araraquara_epmc' ||
      dataSource === 'fatec_barretos_crossref' ||
      dataSource === 'fatec_araraquara_crossref' ||
      dataSource === 'ifsp_ilha_solteira_crossref' ||
      dataSource === 'ifsp_epitacio_crossref' ||
      dataSource === 'ifsp_botucatu_crossref' ||
      dataSource === 'unesp_tupa_crossref' ||
      dataSource === 'usp_eerp_rp_epmc' ||
      dataSource === 'usp_fearp_rp_epmc' ||
      dataSource === 'hemocentro_rp_epmc' ||
      dataSource === 'usp_eesc_sao_carlos_epmc' ||
      dataSource === 'embrapa_pec_sudeste_epmc' ||
      dataSource === 'santa_casa_franca_epmc' ||
      dataSource === 'anhanguera_rp_epmc' ||
      dataSource === 'estacio_rp_epmc' ||
      dataSource === 'hc_botucatu_epmc' ||
      dataSource === 'hc_marilia_epmc' ||
      dataSource === 'hb_bauru_epmc' ||
      dataSource === 'famesp_botucatu_epmc' ||
      dataSource === 'unesp_sorocaba_epmc' ||
      dataSource === 'unesp_sjc_epmc' ||
      dataSource === 'unesp_registro_epmc' ||
      dataSource === 'unesp_itapeva_epmc' ||
      dataSource === 'unesp_guaratingueta_epmc' ||
      dataSource === 'unifeob_sjbg_epmc' ||
      dataSource === 'ifsp_piracicaba_crossref' ||
      dataSource === 'ifsp_registro_crossref' ||
      dataSource === 'ha_barretos_irc_epmc' ||
      dataSource === 'unesp_feis_epmc' ||
      dataSource === 'unesp_fcav_epmc' ||
      dataSource === 'unesp_fcl_araraquara_epmc' ||
      dataSource === 'unesp_bauru_fc_epmc' ||
      dataSource === 'unesp_fmvz_botucatu_epmc' ||
      dataSource === 'unesp_ibb_botucatu_epmc' ||
      dataSource === 'unesp_fca_botucatu_epmc' ||
      dataSource === 'unesp_fct_epmc' ||
      dataSource === 'fatec_botucatu_epmc' ||
      dataSource === 'usp_esalq_piracicaba_epmc' ||
      dataSource === 'usp_cena_piracicaba_epmc' ||
      dataSource === 'fop_unicamp_epmc' ||
      dataSource === 'puccamp_epmc' ||
      dataSource === 'unimep_piracicaba_epmc' ||
      dataSource === 'slmandic_campinas_epmc' ||
      dataSource === 'ital_campinas_epmc' ||
      dataSource === 'embrapa_meio_amb_epmc' ||
      dataSource === 'usf_oasisbr' ||
      dataSource === 'unisantos_oasisbr' ||
      dataSource === 'unesp_fcfar_epmc' ||
      dataSource === 'unesp_foar_epmc' ||
      dataSource === 'unesp_iq_araraquara_epmc' ||
      dataSource === 'unesp_araraquara_bio_epmc' ||
      dataSource === 'unesp_fmb_botucatu_epmc' ||
      dataSource === 'unesp_feb_bauru_epmc' ||
      dataSource === 'unesp_fcl_assis_epmc' ||
      dataSource === 'unesp_ib_rc_epmc' ||
      dataSource === 'unesp_igce_rc_epmc' ||
      dataSource === 'famerp_epmc' ||
      dataSource === 'faceres_epmc' ||
      dataSource === 'unirp_epmc' ||
      dataSource === 'unifeb_epmc' ||
      dataSource === 'uniara_epmc' ||
      dataSource === 'unifafibe_beb_epmc' ||
      dataSource === 'centro_onco_rp_epmc' ||
      dataSource === 'cnpem_campinas_epmc' ||
      dataSource === 'iac_campinas_epmc' ||
      dataSource === 'fmj_jundiai_epmc' ||
      dataSource === 'ifsp_campinas_epmc' ||
      dataSource === 'hr_prudente_epmc' ||
      dataSource === 'unip_bauru_epmc' ||
      dataSource === 'unip_campinas_epmc' ||
      dataSource === 'unip_sorocaba_epmc' ||
      dataSource === 'imes_catanduva_epmc' ||
      dataSource === 'beneficencia_rp_epmc' ||
      dataSource === 'unesp_foa_aracatuba_epmc' ||
      dataSource === 'unesp_fmva_aracatuba_epmc' ||
      dataSource === 'unesp_fc_bauru_ef_epmc' ||
      dataSource === 'unesp_marilia_ffc_epmc' ||
      dataSource === 'unesp_ict_sjc_epmc' ||
      dataSource === 'unesp_icts_sorocaba_epmc' ||
      dataSource === 'unimed_piracicaba_epmc' ||
      dataSource === 'fatec_jaboticabal_epmc' ||
      dataSource === 'ufscar_sorocaba_epmc' ||
      dataSource === 'ufscar_araras_epmc' ||
      dataSource === 'hemocentro_unicamp_epmc' ||
      dataSource === 'hc_unicamp_epmc' ||
      dataSource === 'huc_puc_campinas_epmc' ||
      dataSource === 'unasp_sp_epmc' ||
      dataSource === 'feis_oasisbr' ||
      dataSource === 'feis_crossref' ||
      dataSource === 'feis_fitossanidade_epmc' ||
      dataSource === 'feis_fitotecnia_epmc' ||
      dataSource === 'feis_zootecnia_epmc' ||
      dataSource === 'feis_biologia_epmc' ||
      dataSource === 'feis_eng_civil_epmc' ||
      dataSource === 'feis_eng_eletrica_epmc' ||
      dataSource === 'feis_eng_mecanica_epmc' ||
      dataSource === 'feis_fisica_quimica_epmc' ||
      dataSource === 'feis_matematica_epmc' ||
      dataSource === 'feis_solos_epmc' ||
      dataSource === 'feis_quimica_epmc' ||
      dataSource === 'feis_agro_epmc' ||
      dataSource === 'feis_energia_epmc' ||
      dataSource === 'feis_ambiente_epmc' ||
      dataSource === 'feis_alimentos_epmc' ||
      dataSource === 'feis_ecologia_epmc' ||
      dataSource === 'feis_biotecnologia_epmc' ||
      dataSource === 'feis_eng_agricola_epmc' ||
      dataSource === 'unifunec_rfc_oai' ||
      dataSource === 'unifunec_rfce_oai' ||
      dataSource === 'unifunec_forum_oai' ||
      dataSource === 'unifunec_sempex_oai' ||
      dataSource === 'unifunec_educ_oai' ||
      dataSource === 'unifunec_rfco_oai' ||
      dataSource === 'unifunec_rfcn_oai' ||
      dataSource === 'unifunec_asae_oai' ||
      dataSource === 'unifunec_ajof_oai' ||
      dataSource === 'unifunec_asp_oai' ||
      dataSource === 'unifunec_openalex' ||
      dataSource === 'unifunec_saude_openalex' ||
      dataSource === 'unifunec_sociais_openalex' ||
      dataSource === 'unifunec_vida_openalex' ||
      dataSource === 'unifunec_fisicas_openalex' ||
      dataSource === 'unifunec_oasisbr' ||
      dataSource === 'unifunec_epmc' ||
      Boolean(citedByTarget) ||
      Boolean(relatedTarget?.openAlexId));

  const combinedResults = useMemo(() => {
    const applyExactAuthorFilter = (list: Article[]) => {
      if (!exactAuthorMatch || !activeAuthorQuery) return list;
      return list.filter((art) =>
        matchesAuthorName([...art.authors, ...art.students], activeAuthorQuery, authorMatchOptions),
      );
    };
    if (reportedOnly) return applyExactAuthorFilter(filteredLocalArticles);
    if (savedOnly) return applyExactAuthorFilter(filteredLocalArticles);
    if (isRemotePagedMode) return applyExactAuthorFilter(globalArticles);
    if (dataSource === 'local') return applyExactAuthorFilter(filteredLocalArticles);

    // Unified: curated WazzimaGiygg results first, followed by deduplicated live global peer-reviewed works
    const localIdx = buildDuplicateIndex(filteredLocalArticles);
    const extraGlobal = applyExactAuthorFilter(
      globalArticles.filter((g) => !findDuplicateArticle(g, localIdx).isDuplicate),
    );
    return [...applyExactAuthorFilter(filteredLocalArticles), ...extraGlobal];
  }, [
    reportedOnly,
    savedOnly,
    isRemotePagedMode,
    dataSource,
    filteredLocalArticles,
    globalArticles,
    exactAuthorMatch,
    activeAuthorQuery,
    authorMatchOptions,
  ]);

  const totalPages = isRemotePagedMode
    ? Math.max(1, Math.min(100, Math.ceil(globalTotalCount / ITEMS_PER_PAGE)))
    : Math.max(1, Math.ceil(combinedResults.length / ITEMS_PER_PAGE));

  const safeCurrentPage = Math.min(currentPage, totalPages);

  const visibleArticles = isRemotePagedMode
    ? combinedResults
    : combinedResults.slice((safeCurrentPage - 1) * ITEMS_PER_PAGE, safeCurrentPage * ITEMS_PER_PAGE);

  const handleToggleSave = (article: Article) => {
    const { nextMap, added } = toggleArticleInLibrary(article, libraryMap);
    setLibraryMap(nextMap);
    showToast(
      added ? 'Artigo salvo em Minha Biblioteca.' : 'Removido da sua biblioteca pessoal.',
      'info',
    );
  };

  const handleToggleArticleLabel = (articleId: string, label: string) => {
    const rec = libraryMap[articleId];
    if (!rec) return;
    const exists = rec.labels.includes(label);
    const nextLabels = exists ? rec.labels.filter((l) => l !== label) : [...rec.labels, label];
    setLibraryMap(updateSavedRecordMeta(articleId, { labels: nextLabels }, libraryMap));
  };

  const handleCreateCustomLabel = () => {
    const clean = newLabelInput.trim();
    if (!clean) return;
    const next = Array.from(new Set([...customLabels, clean]));
    setCustomLabels(next);
    saveCustomLabels(next);
    setNewLabelInput('');
  };

  const handleCreateAlertNow = () => {
    const q = searchInput.trim() || selectedKeywords.join(' ');
    if (!q) {
      setAlertsOpen(true);
      return;
    }
    const next = createResearchAlert(q, searchField, dataSource);
    setAlerts(next);
    showToast(`Alerta criado para "${q}"`, 'success');
  };

  const handleImportSingleToDb = async (article: Article) => {
    if (!user || !isAdmin) return;
    setImportingId(article.id);
    try {
      const uid = generateUID(article.title);
      const res = await importScholarArticleToFirestore(
        article,
        { uid: user.uid, email: user.email },
        uid,
      );
      if (res.skippedDuplicate) {
        showToast(
          `Importação bloqueada: artigo duplicado já existe no banco (mesmo ${res.reason || 'registro'}).`,
          'warning',
        );
      } else {
        showToast('Artigo importado para o banco de dados do site!', 'success');
        await loadLocalArticles();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao importar artigo.', 'error');
    } finally {
      setImportingId(null);
    }
  };

  const handleResetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setSearchField('all');
    setAuthorFilterInput('');
    setExactAuthorMatch(false);
    setAuthorAcceptReversed(true);
    setAuthorKeepDiacritics(false);
    setAuthorCaseSensitive(false);
    setTypeFilter('all');
    setLanguageFilter('all');
    setSortBy('relevance');
    setYearStart('');
    setYearEnd('');
    setOaOnly(false);
    setShowPublished(true);
    setShowDraft(false);
    setSavedOnly(false);
    setReportedOnly(false);
    setActiveLabelFilter('all');
    setSelectedKeywords([]);
    setRelatedTarget(null);
    setCitedByTarget(null);
    setCurrentPage(1);
  };

  const handleOpenArticle = async (article: Article) => {
    setReadingHistory(pushReadingHistory(article));
    if (article.isExternal) {
      setQuickViewArticle(article);
      return;
    }
    if (!article.id.startsWith('gs-')) {
      setLocalArticles((prev) =>
        prev.map((a) => (a.id === article.id ? { ...a, views: (a.views || 0) + 1 } : a)),
      );
      void incrementArticleViews(article.id);
    }
    onNavigate({ page: 'view-article', uid: article.uid });
  };

  const handleQuickCopyAbnt = async (article: Article) => {
    try {
      const abnt = buildCitations(article, window.location.origin).abnt;
      await navigator.clipboard.writeText(abnt);
      showToast('Referência ABNT copiada!', 'success');
    } catch {
      showToast('Não foi possível copiar a citação.', 'error');
    }
  };

  const handleQuickCopyLatex = async (article: Article) => {
    try {
      const latex = buildCitations(article, window.location.origin).latex;
      await navigator.clipboard.writeText(latex);
      showToast('Referência LaTeX (\\bibitem) copiada!', 'success');
    } catch {
      showToast('Não foi possível copiar a citação LaTeX.', 'error');
    }
  };

  const handleBulkCopyBibliography = async (style: 'abnt' | 'apa' | 'vancouver' | 'latex') => {
    if (visibleArticles.length === 0) return;
    try {
      const text = buildBulkFormattedBibliography(visibleArticles, style, window.location.origin);
      await navigator.clipboard.writeText(text);
      showToast(
        style === 'latex'
          ? 'Bibliografia LaTeX (\\begin{thebibliography}) copiada!'
          : `Bibliografia (${style.toUpperCase()}) da página copiada!`,
        'success',
      );
    } catch {
      showToast('Erro ao copiar bibliografia.', 'error');
    }
  };

  const handlePageChange = (page: number) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
    window.scrollTo({ top: 300, behavior: 'smooth' });
  };

  const pageNumbers = useMemo(() => {
    const startPage = Math.max(1, safeCurrentPage - 2);
    const endPage = Math.min(totalPages, safeCurrentPage + 2);
    const pages: number[] = [];
    for (let i = startPage; i <= endPage; i += 1) {
      pages.push(i);
    }
    return { startPage, endPage, pages };
  }, [safeCurrentPage, totalPages]);

  const totalMatchesDisplay = isRemotePagedMode
    ? exactAuthorMatch && activeAuthorQuery
      ? combinedResults.length
      : globalTotalCount
    : dataSource === 'unified' && debouncedSearch && !savedOnly && !reportedOnly
      ? exactAuthorMatch && activeAuthorQuery
        ? combinedResults.length
        : filteredLocalArticles.length + globalTotalCount
      : combinedResults.length;

  const isLoadingList =
    (dataSource === 'local' && loadingLocal) ||
    (isRemotePagedMode && loadingGlobal) ||
    (dataSource === 'unified' && !reportedOnly && loadingLocal && combinedResults.length === 0);

  const hasActiveFilters =
    Boolean(debouncedSearch) ||
    searchField !== 'all' ||
    exactAuthorMatch ||
    typeFilter !== 'all' ||
    languageFilter !== 'all' ||
    Boolean(yearStart) ||
    Boolean(yearEnd) ||
    oaOnly ||
    selectedKeywords.length > 0 ||
    showDraft ||
    savedOnly ||
    reportedOnly ||
    Boolean(relatedTarget) ||
    Boolean(citedByTarget) ||
    !showPublished;

  return (
    <main>
      {/* Scientific Banner */}
      {mode === 'home' && (
        <section className="bg-gradient-to-br from-[#1a5f7a] to-[#2c7da0] text-white py-6 sm:py-9 px-4 sm:px-6 text-center">
          <div className="max-w-4xl mx-auto">
            {effectiveTheme === 'wikidiota' && (
              <p className="text-xs font-serif italic text-slate-600 mb-1.5">
                Wikidiota — Wikiomite Foundation · Edição Sátira &amp; Paródia Livre
              </p>
            )}
            <h1 className="text-xl sm:text-4xl font-bold tracking-tight mb-2 text-balance">
              {effectiveTheme === 'wikidiota'
                ? 'Wikidiota Acadêmico — A Enciclopédia que Quase Sabe Tudo'
                : t.banner.title}
            </h1>
            <p className="text-xs sm:text-base text-sky-100 max-w-2xl mx-auto">
              {effectiveTheme === 'wikidiota'
                ? 'Wikiomite Foundation (Paródia) · «Onde até as notas de rodapé carecem de fontes imaginárias.»'
                : t.banner.subtitle}
            </p>
          </div>
        </section>
      )}

      {/* Institutional + Global Capability Stats Bar */}
      <section className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-3.5 sm:py-4 shadow-xs transition-colors">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-8 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
          <div className="flex items-center gap-2 sm:gap-3">
            <span className="text-xl sm:text-3xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
              {stats.totalArticles.toLocaleString(locale)}
            </span>
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t.stats.articles}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-2xl sm:text-3xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
              {stats.totalAuthors.toLocaleString(locale)}
            </span>
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t.stats.authors}
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-2xl sm:text-3xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
              {stats.totalViews.toLocaleString(locale)}
            </span>
            <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              {t.stats.views}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <span className="text-lg sm:text-2xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] tabular-nums">
                250M+
              </span>
              <span className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Índice Global
              </span>
            </div>
            <div className="hidden sm:flex items-center gap-4">
              <button
                type="button"
                onClick={() =>
                  onNavigate({
                    page: 'dictionaries',
                    initialWord: searchInput.trim() || undefined,
                  })
                }
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
              >
                <BookA className="w-4 h-4" />
                <span>Dicionários</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ page: 'metrics' })}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
              >
                <BarChart3 className="w-4 h-4" />
                <span>Métricas</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Admin Toolbar */}
      {isAdmin && (
        <div className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 py-2.5">
          <div className="max-w-[1400px] mx-auto px-4 sm:px-8 flex sm:flex-wrap items-center justify-start sm:justify-end gap-2 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'admin' })}
              className="inline-flex items-center gap-2 px-4 sm:px-5 min-h-[40px] rounded-full bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold transition-all shadow-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <Sliders className="w-4 h-4" />
              <span>Configurações &amp; Extensões (Admin)</span>
            </button>
            <button
              type="button"
              onClick={() => setImporterOpen(true)}
              className="inline-flex items-center gap-2 px-4 sm:px-5 min-h-[40px] rounded-full border border-[#1a5f7a] text-[#1a5f7a] dark:text-[#61a5c2] dark:border-[#61a5c2] hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <DownloadCloud className="w-4 h-4" />
              <span>Importar Acervo Principal (BD)</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'add-article' })}
              className="inline-flex items-center gap-2 px-4 sm:px-5 min-h-[40px] rounded-full bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs sm:text-sm font-semibold transition-all shadow-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>{t.admin.newArticle}</span>
            </button>
          </div>
        </div>
      )}

      {/* Search Section (Google Scholar Engine + Data Source Mode + Autocomplete) */}
      <section className="max-w-[1400px] mx-auto px-3 sm:px-8 mt-4 sm:mt-7">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-7 shadow-sm border border-slate-200/80 dark:border-slate-800">
          {/* Top Data Source & Scholar Action Row */}
          {(() => {
            const sourceList: { id: DataSourceMode; label: string; icon: typeof Layers }[] = [
                { id: 'unified', label: 'Pesquisa Unificada', icon: Layers },
                { id: 'local', label: 'Acervo WazzimaGiygg', icon: Database },
                { id: 'scholar', label: 'Google Acadêmico', icon: GraduationCap },
                { id: 'scielo', label: 'SciELO', icon: BookOpen },
                { id: 'global', label: 'OpenAlex (250M+)', icon: Globe },
                { id: 'epmc', label: 'Europe PMC / PubMed', icon: BookMarked },
                { id: 'doaj', label: 'DOAJ Open Access', icon: FileText },
                { id: 'crossref', label: 'Crossref DOI', icon: ShieldCheck },
                { id: 'arxiv', label: 'arXiv Pre-prints', icon: Atom },
                { id: 'zenodo', label: 'Zenodo / CERN', icon: Archive },
                { id: 'plos', label: 'PLOS Open Science', icon: FlaskConical },
                { id: 'hal', label: 'HAL Science Ouverte', icon: Library },
                { id: 'pubmed', label: 'PubMed / NCBI', icon: Stethoscope },
                { id: 'bdtd', label: 'BDTD Brasil (Teses)', icon: ScrollText },
                { id: 'openaire', label: 'OpenAIRE (EU)', icon: Compass },
                { id: 'eric', label: 'ERIC (Educação)', icon: School },
                { id: 'datacite', label: 'DataCite Commons', icon: Link2 },
                { id: 'osf', label: 'OSF Preprints', icon: Microscope },
                { id: 'lareferencia', label: 'LA Referencia (LATAM)', icon: MapPin },
                { id: 'biorxiv', label: 'bioRxiv / medRxiv', icon: Dna },
                { id: 'elife', label: 'eLife Sciences', icon: FlaskConical },
                { id: 'clinicaltrials', label: 'ClinicalTrials.gov', icon: HeartPulse },
                { id: 'nasa', label: 'NASA NTRS', icon: Rocket },
                { id: 'worldbank', label: 'Banco Mundial', icon: Landmark },
                { id: 'dryad', label: 'Dryad Data', icon: HardDrive },
                { id: 'pmc', label: 'PubMed Central (OA)', icon: FileCheck2 },
                { id: 'ncbibooks', label: 'NCBI Bookshelf', icon: BookText },
                { id: 'harvard', label: 'Harvard Dataverse', icon: University },
                { id: 'gbif', label: 'GBIF Biodiversidade', icon: Leaf },
                { id: 'chembl', label: 'ChEMBL Química', icon: Beaker },
                { id: 'undl', label: 'Biblioteca ONU', icon: Scale },
                { id: 'mitdspace', label: 'MIT DSpace', icon: CapIcon },
                { id: 'osti', label: 'OSTI.gov (DOE)', icon: Zap },
                { id: 'usgs', label: 'USGS Geociências', icon: Mountain },
                { id: 'biostudies', label: 'BioStudies (EBI)', icon: Activity },
                { id: 'medlineplus', label: 'MedlinePlus (NLM)', icon: BriefcaseMedical },
                { id: 'crossrefbooks', label: 'Crossref Livros', icon: BookRefIcon },
                { id: 'inspirehep', label: 'INSPIRE-HEP (CERN)', icon: Orbit },
                { id: 'cinii', label: 'CiNii (Japão)', icon: Languages },
                { id: 'jstage', label: 'J-STAGE (Japão)', icon: Newspaper },
                { id: 'cepal', label: 'CEPAL / ONU', icon: Building2 },
                { id: 'unesp', label: 'UNESP Repositório', icon: BookOpenCheck },
                { id: 'nber', label: 'NBER (Economia)', icon: TrendingUp },
                { id: 'caltechdata', label: 'CaltechDATA', icon: Cpu },
                { id: 'b2share', label: 'EUDAT B2SHARE', icon: Server },
                { id: 'ufmg', label: 'UFMG Repositório', icon: GraduationCap },
                { id: 'ufba', label: 'UFBA Repositório', icon: BookOpen },
                { id: 'ipea', label: 'IPEA (Brasil)', icon: LineChart },
                { id: 'conicet', label: 'CONICET (Argentina)', icon: FlaskRound },
                { id: 'borealis', label: 'Borealis (Canadá)', icon: Snowflake },
                { id: 'dataversenl', label: 'DataverseNL', icon: FolderKanban },
                { id: 'heidata', label: 'heiDATA (Heidelberg)', icon: Binary },
                { id: 'tuwien', label: 'TU Wien (Áustria)', icon: Cog },
                { id: 'uporto', label: 'UPorto (Portugal)', icon: BookMarked },
                { id: 'cernopendata', label: 'CERN Open Data', icon: Atom },
                { id: 'ufrj', label: 'UFRJ Pantheon', icon: Landmark },
                { id: 'ufu', label: 'UFU Repositório', icon: School },
                { id: 'ufla', label: 'UFLA (Agronomia)', icon: Sprout },
                { id: 'ufes', label: 'UFES Repositório', icon: Waves },
                { id: 'uniandes', label: 'Uniandes (Colômbia)', icon: MountainSnow },
                { id: 'pucp', label: 'PUCP (Peru)', icon: LibraryBig },
                { id: 'northwestern', label: 'Northwestern Prism', icon: Hexagon },
                { id: 'nyu', label: 'NYU UltraViolet', icon: Building },
                { id: 'ulisboa', label: 'ULisboa (Portugal)', icon: University },
                { id: 'upv', label: 'UPV RiuNet (Espanha)', icon: Zap },
                { id: 'iscte', label: 'ISCTE-IUL (Portugal)', icon: Landmark },
                { id: 'ufscar', label: 'UFSCar Repositório', icon: GraduationCap },
                { id: 'ufjf', label: 'UFJF Repositório', icon: BookOpenCheck },
                { id: 'udelar', label: 'UdelaR (Uruguai)', icon: MapPin },
                { id: 'csuc', label: 'CORA / CSUC', icon: Database },
                { id: 'qdr', label: 'QDR Syracuse', icon: FileText },
                { id: 'tugraz', label: 'TU Graz (Áustria)', icon: Cog },
                { id: 'fau', label: 'FAU OPEN (Alemanha)', icon: BookOpen },
                { id: 'ufam', label: 'UFAM (Amazonas)', icon: Compass },
                { id: 'ufms', label: 'UFMS Repositório', icon: School },
                { id: 'ufpa', label: 'UFPA (Amazônia)', icon: Leaf },
                { id: 'furg', label: 'FURG (Oceanografia)', icon: Waves },
                { id: 'darus', label: 'DaRUS (Stuttgart)', icon: Cpu },
                { id: 'dataverseno', label: 'DataverseNO (Noruega)', icon: Snowflake },
                { id: 'unimi', label: 'UniMi (Milão)', icon: LibraryBig },
                { id: 'ufv', label: 'UFV Locus (Brasil)', icon: Sprout },
                { id: 'rcaap', label: 'RCAAP Comum (Portugal)', icon: Globe },
                { id: 'uac', label: 'UAc (Açores)', icon: Waves },
                { id: 'utad', label: 'UTAD (Portugal)', icon: BookOpenCheck },
                { id: 'osu', label: 'Ohio State (EUA)', icon: Landmark },
                { id: 'uva', label: 'UVA LibraData (EUA)', icon: Database },
                { id: 'aussda', label: 'AUSSDA (Áustria)', icon: LineChart },
                { id: 'fzjuelich', label: 'Jülich DATA (Alemanha)', icon: Zap },
                { id: 'crossda', label: 'CROSSDA (Croácia)', icon: FolderKanban },
                { id: 'pku', label: 'PKU Open Data (China)', icon: Cpu },
                { id: 'ifmg', label: 'IFMG (Brasil)', icon: School },
                { id: 'ipl', label: 'IPL (Lisboa)', icon: Building },
                { id: 'ipb', label: 'IPB (Bragança)', icon: Sprout },
                { id: 'okr', label: 'OKR Banco Mundial', icon: Globe },
                { id: 'uottawa', label: 'uO Research (Canadá)', icon: Snowflake },
                { id: 'auckland', label: 'Auckland (Nova Zelândia)', icon: Compass },
                { id: 'ub', label: 'Dipòsit UB (Barcelona)', icon: University },
                { id: 'us', label: 'idUS (Sevilla)', icon: Landmark },
                { id: 'asu', label: 'ASU Dataverse (EUA)', icon: Zap },
                { id: 'fiu', label: 'FIU Dataverse (EUA)', icon: Waves },
                { id: 'penn', label: 'UPenn Commons (EUA)', icon: GraduationCap },
                { id: 'vt', label: 'Virginia Tech (EUA)', icon: Cog },
                { id: 'udel', label: 'UD Dataverse (EUA)', icon: Database },
                { id: 'nus', label: 'NUS (Singapura)', icon: Compass },
                { id: 'upza', label: 'Pretória (África do Sul)', icon: Leaf },
                { id: 'dut', label: 'DUT (África do Sul)', icon: BookOpen },
                { id: 'uibadan', label: 'Ibadan (Nigéria)', icon: Stethoscope },
                { id: 'ifba', label: 'IFBA (Brasil)', icon: School },
                { id: 'ufca', label: 'UFCA (Brasil)', icon: Sprout },
                { id: 'ismt', label: 'ISMT (Coimbra)', icon: BookMarked },
                { id: 'yale', label: 'Yale Dataverse (EUA)', icon: Landmark },
                { id: 'dartmouth', label: 'Dartmouth (EUA)', icon: GraduationCap },
                { id: 'uoregon', label: 'Oregon (EUA)', icon: BookOpen },
                { id: 'unbca', label: 'UNB (Canadá)', icon: Snowflake },
                { id: 'gupea', label: 'GUPEA (Suécia)', icon: HeartPulse },
                { id: 'ucp', label: 'UCP (Portugal)', icon: University },
                { id: 'ualg', label: 'UAlg (Algarve)', icon: Waves },
                { id: 'utppa', label: 'UTP (Panamá)', icon: Cog },
                { id: 'unipampa', label: 'UNIPAMPA (Brasil)', icon: MapPin },
                { id: 'unila', label: 'UNILA (Brasil)', icon: Globe },
                { id: 'adelaide', label: 'Adelaide (Austrália)', icon: Compass },
                { id: 'umass', label: 'UMass (EUA)', icon: GraduationCap },
                { id: 'wisc', label: 'Wisconsin (EUA)', icon: Landmark },
                { id: 'ucd', label: 'UCD Dublin (Irlanda)', icon: BookOpen },
                { id: 'ucc', label: 'CORA Cork (Irlanda)', icon: Leaf },
                { id: 'manitoba', label: 'Manitoba (Canadá)', icon: Snowflake },
                { id: 'uwc', label: 'UWC (África do Sul)', icon: Stethoscope },
                { id: 'uma', label: 'DigitUMa (Madeira)', icon: Waves },
                { id: 'ipcb', label: 'IPCB (Portugal)', icon: Sprout },
                { id: 'ifb', label: 'IFB (Brasília)', icon: School },
                { id: 'umn', label: 'Minnesota (EUA)', icon: Landmark },
                { id: 'iuindy', label: 'IU Indianapolis (EUA)', icon: HeartPulse },
                { id: 'comillas', label: 'Comillas (Madri)', icon: University },
                { id: 'udspace', label: 'UDSpace (Delaware)', icon: BookOpen },
                { id: 'temple', label: 'Temple (EUA)', icon: GraduationCap },
                { id: 'tudortmund', label: 'TU Dortmund (Alemanha)', icon: Cog },
                { id: 'gmu', label: 'Mason Dataverse (EUA)', icon: Database },
                { id: 'ipbeja', label: 'IPBeja (Portugal)', icon: Leaf },
                { id: 'ufersa', label: 'UFERSA (Brasil)', icon: Sprout },
                { id: 'uepg', label: 'UEPG (Paraná)', icon: BookMarked },
                { id: 'ifsc', label: 'IFSC (Santa Catarina)', icon: School },
                { id: 'ifce', label: 'IFCE (Ceará)', icon: MapPin },
                { id: 'dansarch', label: 'DANS Archaeology (NL)', icon: Landmark },
                { id: 'dansssh', label: 'DANS Social Sci. (NL)', icon: LineChart },
                { id: 'danslife', label: 'DANS Life Sci. (NL)', icon: Dna },
                { id: 'dansphys', label: 'DANS Phys & Tech (NL)', icon: Atom },
                { id: 'mainz', label: 'Mainz (Alemanha)', icon: BookOpen },
                { id: 'giessen', label: 'Giessen (Alemanha)', icon: FlaskConical },
                { id: 'ipv', label: 'IPV (Viseu)', icon: BookMarked },
                { id: 'pucpdatos', label: 'PUCP Datos (Peru)', icon: Database },
                { id: 'ifap', label: 'IFAP (Amapá)', icon: Leaf },
                { id: 'ifms', label: 'IFMS (MS)', icon: School },
                { id: 'unibas', label: 'Basel edoc (Suíça)', icon: Landmark },
                { id: 'upc', label: 'UPC (Barcelona)', icon: Cog },
                { id: 'ucalgary', label: 'UCalgary (Canadá)', icon: BookOpen },
                { id: 'wits', label: 'Wits (África do Sul)', icon: BookMarked },
                { id: 'dalhousie', label: 'Dalhousie (Canadá)', icon: School },
                { id: 'javeriana', label: 'Javeriana (Colômbia)', icon: Landmark },
                { id: 'upf', label: 'UPF (Barcelona)', icon: BookOpen },
                { id: 'uv', label: 'Valencia (Espanha)', icon: BookMarked },
                { id: 'aut', label: 'AUT (Nova Zelândia)', icon: MapPin },
                { id: 'mak', label: 'Makerere (Uganda)', icon: Leaf },
                { id: 'repod', label: 'RepOD ICM (Polônia)', icon: Database },
                { id: 'fiocruz', label: 'Fiocruz Dados (Brasil)', icon: Dna },
                { id: 'udea', label: 'UdeA (Colômbia)', icon: Landmark },
                { id: 'usil', label: 'USIL (Peru)', icon: BookOpen },
                { id: 'udl', label: 'UdL (Lleida)', icon: BookMarked },
                { id: 'upna', label: 'UPNA (Navarra)', icon: School },
                { id: 'ual', label: 'UAL (Almería)', icon: MapPin },
                { id: 'ujaen', label: 'Jaén (Espanha)', icon: BookOpen },
                { id: 'ifro', label: 'IFRO (Rondônia)', icon: Leaf },
                { id: 'ubu', label: 'Burgos (Espanha)', icon: BookMarked },
                { id: 'ifpe', label: 'IFPE (Pernambuco)', icon: School },
                { id: 'ucla', label: 'UCLA Dataverse (EUA)', icon: Database },
                { id: 'redu', label: 'REDU Unicamp (Brasil)', icon: Database },
                { id: 'icarda', label: 'CGIAR MEL (Global)', icon: Sprout },
                { id: 'jagiellonian', label: 'Jagiellonian (Polônia)', icon: Landmark },
                { id: 'uce', label: 'UCE (Equador)', icon: BookOpen },
                { id: 'bu', label: 'Boston Univ. (EUA)', icon: School },
                { id: 'ucuenca', label: 'UCuenca (Equador)', icon: BookMarked },
                { id: 'espol', label: 'ESPOL (Equador)', icon: Cog },
                { id: 'bilkent', label: 'Bilkent (Turquia)', icon: Landmark },
                { id: 'konstanz', label: 'Konstanz (Alemanha)', icon: BookOpen },
                { id: 'quqa', label: 'Qatar Univ. (Catar)', icon: MapPin },
                { id: 'huberlin', label: 'HU-Berlin (Alemanha)', icon: BookMarked },
                { id: 'elte', label: 'ELTE (Hungria)', icon: School },
                { id: 'hannover', label: 'Hannover (Alemanha)', icon: FlaskConical },
                { id: 'upatras', label: 'Patras (Grécia)', icon: Landmark },
                { id: 'arizona', label: 'Arizona (EUA)', icon: Landmark },
                { id: 'upc_pe', label: 'UPC (Peru)', icon: BookOpen },
                { id: 'itu', label: 'ITU (Turquia)', icon: Cog },
                { id: 'unc_ar', label: 'Córdoba (Argentina)', icon: BookMarked },
                { id: 'ku_us', label: 'Kansas (EUA)', icon: School },
                { id: 'aub', label: 'AUB (Líbano)', icon: Landmark },
                { id: 'unr_ar', label: 'Rosário (Argentina)', icon: BookOpen },
                { id: 'ukzn', label: 'UKZN (África do Sul)', icon: Leaf },
                { id: 'hacettepe', label: 'Hacettepe (Turquia)', icon: Dna },
                { id: 'knust', label: 'KNUST (Gana)', icon: Cog },
                { id: 'unsaac', label: 'UNSAAC (Peru)', icon: MapPin },
                { id: 'upch', label: 'Cayetano (Peru)', icon: Dna },
                { id: 'strathke', label: 'Strathmore (Quênia)', icon: School },
                { id: 'ifrr', label: 'IFRR (Roraima)', icon: Leaf },
                { id: 'ntu_dr', label: 'DR-NTU (Singapura)', icon: Cog },
                { id: 'kyoto', label: 'Kyoto (Japão)', icon: Landmark },
                { id: 'ankara', label: 'Ankara (Turquia)', icon: BookOpen },
                { id: 'espe', label: 'ESPE (Equador)', icon: School },
                { id: 'sun_za', label: 'SUNScholar (África do Sul)', icon: Leaf },
                { id: 'unne', label: 'UNNE (Argentina)', icon: BookMarked },
                { id: 'uu_nl', label: 'Utrecht (Países Baixos)', icon: Landmark },
                { id: 'ua_es', label: 'Alicante (Espanha)', icon: BookOpen },
                { id: 'uib_es', label: 'UIB (Espanha)', icon: MapPin },
                { id: 'uva_es', label: 'Valladolid (Espanha)', icon: Landmark },
                { id: 'amu_pl', label: 'AMUR (Polônia)', icon: School },
                { id: 'uni_pe', label: 'UNI (Peru)', icon: Cog },
                { id: 'ntu_tw', label: 'NTU (Taiwan)', icon: Landmark },
                { id: 'mcmaster', label: 'McMaster (Canadá)', icon: School },
                { id: 'uw_edu', label: 'Washington (EUA)', icon: BookOpen },
                { id: 'lincoln_nz', label: 'Lincoln (Nova Zelândia)', icon: Sprout },
                { id: 'istanbul_tr', label: 'Istanbul (Turquia)', icon: Landmark },
                { id: 'marmara_tr', label: 'Marmara (Turquia)', icon: BookMarked },
                { id: 'ul_ie', label: 'Limerick (Irlanda)', icon: School },
                { id: 'selcuk_tr', label: 'Selçuk (Turquia)', icon: BookOpen },
                { id: 'nuig_ie', label: 'Galway (Irlanda)', icon: Landmark },
                { id: 'ucc_gh', label: 'UCCSpace (Gana)', icon: MapPin },
                { id: 'tut_za', label: 'TUT Vital (África do Sul)', icon: Cog },
                { id: 'cut_za', label: 'CUT (África do Sul)', icon: FlaskConical },
                { id: 'uam_mx', label: 'Zaloamati UAM (México)', icon: Landmark },
                { id: 'uvic_ca', label: 'UVic (Canadá)', icon: School },
                { id: 'uis_co', label: 'UIS (Colômbia)', icon: Cog },
                { id: 'udistrital', label: 'Distrital (Colômbia)', icon: BookOpen },
                { id: 'utn_ar', label: 'UTN (Argentina)', icon: Cog },
                { id: 'pucp_tesis', label: 'PUCP Tesis (Peru)', icon: BookMarked },
                { id: 'usm_cl', label: 'USM (Chile)', icon: Atom },
                { id: 'buap_mx', label: 'BUAP (México)', icon: Landmark },
                { id: 'reunir', label: 'Re-UNIR (Espanha)', icon: BookOpen },
                { id: 'tec_cr', label: 'TEC (Costa Rica)', icon: Sprout },
                { id: 'puce_ec', label: 'PUCE (Equador)', icon: School },
                { id: 'utp_co', label: 'UTP (Colômbia)', icon: MapPin },
                { id: 'tspace_ca', label: 'TSpace (Toronto)', icon: Landmark },
                { id: 'qspace_ca', label: 'QSpace (Queen’s)', icon: BookOpen },
                { id: 'erepo_uef', label: 'UEF (Finlândia)', icon: Leaf },
                { id: 'york_ca', label: 'YorkSpace (Canadá)', icon: School },
                { id: 'cput_za', label: 'CPUT (África do Sul)', icon: Cog },
                { id: 'unza_zm', label: 'UNZA (Zâmbia)', icon: MapPin },
                { id: 'udp_cl', label: 'UDP (Chile)', icon: BookMarked },
                { id: 'unilibre', label: 'Unilibre (Colômbia)', icon: School },
                { id: 'uniminuto', label: 'UNIMINUTO (Colômbia)', icon: BookOpen },
                { id: 'unalm_pe', label: 'UNALM (Peru)', icon: Sprout },
                { id: 'ucsm_pe', label: 'UCSM (Peru)', icon: Landmark },
                { id: 'uoc', label: 'O2 UOC (Espanha)', icon: BookOpen },
                { id: 'uni_stuttgart', label: 'Stuttgart (Alemanha)', icon: Cog },
                { id: 'unipi_gr', label: 'Dione (Grécia)', icon: Landmark },
                { id: 'uned_cr', label: 'UNED (Costa Rica)', icon: BookOpen },
                { id: 'goettingen_dv', label: 'GRO.data (Göttingen)', icon: Database },
                { id: 'unab_co', label: 'UNAB (Colômbia)', icon: School },
                { id: 'unad_co', label: 'UNAD (Colômbia)', icon: BookMarked },
                { id: 'aueb_gr', label: 'PYXIDA AUEB (Grécia)', icon: LineChart },
                { id: 'uncp_pe', label: 'UNCP (Peru)', icon: MapPin },
                { id: 'bonn_dv', label: 'bonndata (Bonn)', icon: Database },
                { id: 'lasalle_co', label: 'Unisalle (Colômbia)', icon: Sprout },
                { id: 'unco_ar', label: 'UNComa (Argentina)', icon: Leaf },
                { id: 'icesi', label: 'Icesi (Colômbia)', icon: School },
                { id: 'vut_cz', label: 'VUT Brno (Rep. Tcheca)', icon: Cog },
                { id: 'cefetmg', label: 'CEFET-MG (Brasil)', icon: Cog },
                { id: 'nottingham', label: 'Nottingham (Reino Unido)', icon: Landmark },
                { id: 'uandes_cl', label: 'UAndes (Chile)', icon: Mountain },
                { id: 'pucrs', label: 'TEDE PUCRS (Brasil)', icon: GraduationCap },
                { id: 'ucr_cr', label: 'Kérwá UCR (Costa Rica)', icon: Leaf },
                { id: 'rodbuk', label: 'RODBUK (Polônia)', icon: Database },
                { id: 'uba_ar', label: 'UBA FFyL (Argentina)', icon: BookOpen },
                { id: 'eciencia_dv', label: 'e-CienciaDatos (Espanha)', icon: Database },
                { id: 'esan', label: 'ESAN (Peru)', icon: LineChart },
                { id: 'sciencespo', label: 'Sciences Po (França)', icon: Database },
                { id: 'cuhk_dv', label: 'CUHK Data (Hong Kong)', icon: Database },
                { id: 'cip_dv', label: 'CIP Dataverse (Peru / CGIAR)', icon: Leaf },
                { id: 'ifal_br', label: 'IFAL (Brasil)', icon: School },
                { id: 'ufcspa_br', label: 'UFCSPA (Brasil)', icon: HeartPulse },
                { id: 'cifor_dv', label: 'CIFOR Data (Indonésia)', icon: Leaf },
                { id: 'umk_pl', label: 'UMK (Polônia)', icon: Landmark },
                { id: 'brin_dv', label: 'BRIN Data (Indonésia)', icon: Database },
                { id: 'enap_br', label: 'ENAP (Brasil)', icon: Landmark },
                { id: 'nycu_dv', label: 'NYCU Data (Taiwan)', icon: Database },
                { id: 'lida_dv', label: 'LiDA Data (Lituânia)', icon: Database },
                { id: 'ulpgc_es', label: 'AccedaCRIS ULPGC (Espanha)', icon: GraduationCap },
                { id: 'uw_warsaw', label: 'UW Varsóvia (Polônia)', icon: BookOpen },
                { id: 'odissei_dv', label: 'ODISSEI (Holanda)', icon: Globe },
                { id: 'vsb_cz', label: 'VSB-TUO Ostrava (Rep. Tcheca)', icon: Landmark },
                { id: 'up_cz', label: 'UPCE Pardubice (Rep. Tcheca)', icon: GraduationCap },
                { id: 'tul_cz', label: 'TUL Liberec (Rep. Tcheca)', icon: School },
                { id: 'iyte_tr', label: 'IYTE Izmir Tech (Turquia)', icon: Landmark },
                { id: 'uludag_tr', label: 'Bursa Uludağ (Turquia)', icon: School },
                { id: 'mackenzie_br', label: 'Mackenzie Adelpha (Brasil)', icon: GraduationCap },
                { id: 'bau_tr', label: 'Bahçeşehir Univ. (Turquia)', icon: School },
                { id: 'balikesir_tr', label: 'Balıkesir Univ. (Turquia)', icon: Landmark },
                { id: 'ur_pl', label: 'UR Rzeszów (Polônia)', icon: BookOpen },
                { id: 'kul_pl', label: 'KUL Lublin (Polônia)', icon: BookOpen },
                { id: 'p_lodz', label: 'Łódź Tech (Polônia)', icon: Landmark },
                { id: 'nie_dv', label: 'NIE Data (Singapura)', icon: Database },
                { id: 'unesc_br', label: 'UNESC (Brasil)', icon: GraduationCap },
                { id: 'ipp_pt', label: 'RECIPP Porto (Portugal)', icon: School },
                { id: 'beykoz_tr', label: 'Beykoz Univ. (Turquia)', icon: BookOpen },
                { id: 'kuleuven_be', label: 'Lirias KU Leuven (Bélgica)', icon: Landmark },
                { id: 'uu_repo_nl', label: 'Utrecht Univ. (Países Baixos)', icon: Globe },
                { id: 'gtu_tr', label: 'GTU Gebze Tech (Turquia)', icon: Landmark },
                { id: 'dicle_tr', label: 'Dicle Univ. (Turquia)', icon: School },
                { id: 'omu_tr', label: 'OMU Samsun (Turquia)', icon: GraduationCap },
                { id: 'comu_tr', label: 'COMU Çanakkale (Turquia)', icon: School },
                { id: 'pau_tr', label: 'PAU Pamukkale (Turquia)', icon: BookOpen },
                { id: 'izu_tr', label: 'IZU Istanbul (Turquia)', icon: GraduationCap },
                { id: 'ihu_tr', label: 'IHU Ibn Haldun (Turquia)', icon: BookOpen },
                { id: 'ipsantarem_pt', label: 'IPSantarém (Portugal)', icon: School },
                { id: 'cut_cy', label: 'Ktisis CUT (Chipre)', icon: Globe },
                { id: 'unlu_ar', label: 'RI UNLu Luján (Argentina)', icon: GraduationCap },
                { id: 'btu_tr', label: 'Bursa Tech (Turquia)', icon: Landmark },
                { id: 'bartin_tr', label: 'Bartın Univ. (Turquia)', icon: School },
                { id: 'uskudar_tr', label: 'Üsküdar Univ. (Turquia)', icon: HeartPulse },
                { id: 'usak_tr', label: 'Uşak Univ. (Turquia)', icon: BookOpen },
                { id: 'sinop_tr', label: 'Sinop Univ. (Turquia)', icon: Leaf },
                { id: 'erzurum_tr', label: 'Erzurum Tech (Turquia)', icon: Landmark },
                { id: 'ohu_tr', label: 'Ömer Halisdemir (Turquia)', icon: GraduationCap },
                { id: 'adnan_tr', label: 'Adnan Menderes (Turquia)', icon: School },
                { id: 'cankiri_tr', label: 'Çankırı Karatekin (Turquia)', icon: BookOpen },
                { id: 'utk_us', label: 'TRACE Tennessee (EUA)', icon: Landmark },
                { id: 'unimelb_au', label: 'Minerva Melbourne (Austrália)', icon: Globe },
                { id: 'ucs_br', label: 'UCS (Brasil)', icon: GraduationCap },
                { id: 'ibict_br', label: 'RIDI IBICT (Brasil)', icon: Database },
                { id: 'ifrj_br', label: 'IFRJ (Brasil)', icon: School },
                { id: 'uniube_br', label: 'Uniube (Brasil)', icon: GraduationCap },
                { id: 'adattar_hu', label: 'Adattár Debrecen (Hungria)', icon: Database },
                { id: 'emu_ee', label: 'EMU DSpace (Estônia)', icon: Leaf },
                { id: 'najah_ps', label: 'An-Najah (Palestina)', icon: Landmark },
                { id: 'bracu_bd', label: 'BRAC Univ. (Bangladesh)', icon: School },
                { id: 'nsu_bd', label: 'North South (Bangladesh)', icon: GraduationCap },
                { id: 'univen_za', label: 'UniVen (África do Sul)', icon: Leaf },
                { id: 'jpl_dv', label: 'NASA JPL (EUA)', icon: Globe },
                { id: 'whoi_dv', label: 'MBLWHOI (EUA)', icon: Database },
                { id: 'csda_dv', label: 'CSDA (Rep. Tcheca)', icon: Database },
                { id: 'adp_dv', label: 'ADP (Eslovênia)', icon: Database },
                { id: 'lv_dv', label: 'DataverseLV (Letônia)', icon: Database },
                { id: 'cidacs_dv', label: 'CIDACS (Brasil)', icon: HeartPulse },
                { id: 'ofd_dv', label: 'Open Forest Data (Polônia)', icon: Leaf },
                { id: 'issda_dv', label: 'ISSDA (Irlanda)', icon: Database },
                { id: 'datadoi_dv', label: 'DATADOI (Estônia)', icon: Database },
                { id: 'ua_dv', label: 'DataverseUA (Ucrânia)', icon: Database },
                { id: 'hkust_dv', label: 'DataSpace@HKUST (Hong Kong)', icon: Database },
                { id: 'iit_dv', label: 'IIT Dataverse (Itália)', icon: Database },
                { id: 'vtti_dv', label: 'VTTI Dataverse (EUA)', icon: Database },
                { id: 'rsu_dv', label: 'RSU Dataverse (Letônia)', icon: Database },
                { id: 'uwyo_dv', label: 'Wyoming Data Repository (EUA)', icon: Database },
                { id: 'ipgp_dv', label: 'IPGP Research Collection (França)', icon: Globe },
                { id: 'bsc_dv', label: 'BSC Dataverse (Espanha)', icon: Database },
                { id: 'rda_unr_dv', label: 'RDA-UNR Dataverse (Argentina)', icon: GraduationCap },
                { id: 'dare_uol_dv', label: 'DARE Oldenburg (Alemanha)', icon: Database },
                { id: 'soildata_dv', label: 'SoilData MapBiomas (Brasil)', icon: Leaf },
                { id: 'datice_dv', label: 'DATICE (Islândia)', icon: Database },
                { id: 'datapb_dv', label: 'DataPB UFPB (Brasil)', icon: GraduationCap },
                { id: 'polen_fccn_dv', label: 'POLEN DataHub FCCN (Portugal)', icon: Database },
                { id: 'resiliencia_cl_dv', label: 'Datos para Resiliencia (Chile)', icon: Globe },
                { id: 'lore_list_dv', label: 'LORE LIST (Luxemburgo)', icon: Database },
                { id: 'uw_dane_dv', label: 'Dane Badawcze UW (Polônia)', icon: Database },
                { id: 'datasets_up_dv', label: 'DatasetsUP (Peru)', icon: GraduationCap },
                { id: 'polyu_dv', label: 'PolyU Data (Hong Kong)', icon: Database },
                { id: 'dados_ipb_dv', label: 'DADOS IPB (Portugal)', icon: Database },
                { id: 'fgv_dv', label: 'FGV Dataverse (Brasil)', icon: Landmark },
                { id: 'deic_dv', label: 'DeiC Dataverse (Dinamarca)', icon: Database },
                { id: 'ifdc_dv', label: 'IFDC Dataverse (EUA)', icon: Leaf },
                { id: 'mincultura_dv', label: 'MinCultura Artes (Colômbia)', icon: BookOpen },
                { id: 'usach_dv', label: 'USACH Datos (Chile)', icon: GraduationCap },
                { id: 'uff_br', label: 'RI UFF (Brasil)', icon: School },
                { id: 'uneb_br', label: 'Saber Aberto UNEB (Brasil)', icon: School },
                { id: 'stj_br', label: 'BDJur STJ (Brasil)', icon: Landmark },
                { id: 'uniceub_br', label: 'RI UniCEUB (Brasil)', icon: GraduationCap },
                { id: 'unifran_br', label: 'RI UNIFRAN (Brasil)', icon: GraduationCap },
                { id: 'unit_br', label: 'OpenRIT UNIT (Brasil)', icon: School },
                { id: 'idp_br', label: 'RI IDP (Brasil)', icon: Landmark },
                { id: 'mpeg_br', label: 'RI Museu Goeldi (Brasil)', icon: Leaf },
                { id: 'unicap_br', label: 'TEDE UNICAP (Brasil)', icon: BookOpen },
                { id: 'stf_br', label: 'Biblioteca Digital STF (Brasil)', icon: Landmark },
                { id: 'uvv_br', label: 'RI UVV (Brasil)', icon: GraduationCap },
                { id: 'uern_br', label: 'RI UERN (Brasil)', icon: School },
                { id: 'embrapa_redape_dv', label: 'Redape Embrapa (Brasil)', icon: Leaf },
                { id: 'ifpr_br', label: 'RI IFPR (Brasil)', icon: School },
                { id: 'mpf_br', label: 'BD MPF (Brasil)', icon: Landmark },
                { id: 'sgb_br', label: 'RIGeo SGB/CPRM (Brasil)', icon: Globe },
                { id: 'uepb_br', label: 'RI UEPB (Brasil)', icon: School },
                { id: 'unifoa_br', label: 'RI UniFOA (Brasil)', icon: GraduationCap },
                { id: 'uergs_br', label: 'RI UERGS (Brasil)', icon: School },
                { id: 'cetem_br', label: 'Mineralis CETEM (Brasil)', icon: Database },
                { id: 'ibict_repo_br', label: 'RI IBICT (Brasil)', icon: BookOpen },
                { id: 'tjmg_br', label: 'BD TJMG (Brasil)', icon: Landmark },
                { id: 'cefetrj_br', label: 'RI CEFET-RJ (Brasil)', icon: GraduationCap },
                { id: 'unespar_br', label: 'RI UNESPAR (Brasil)', icon: School },
                { id: 'uenp_br', label: 'RI UENP (Brasil)', icon: School },
                { id: 'unimontes_br', label: 'RI Unimontes (Brasil)', icon: School },
                { id: 'ucsal_br', label: 'RI UCSAL (Brasil)', icon: GraduationCap },
                { id: 'ufopa_br', label: 'RI UFOPA (Brasil)', icon: Leaf },
                { id: 'unialfa_br', label: 'RI UNIALFA (Brasil)', icon: GraduationCap },
                { id: 'cesupa_br', label: 'RI CESUPA (Brasil)', icon: School },
                { id: 'cetesb_br', label: 'RI CETESB (Brasil)', icon: Leaf },
                { id: 'unifev_br', label: 'RI UNIFEV (Brasil)', icon: School },
                { id: 'metodista_br', label: 'RI Metodista (Brasil)', icon: GraduationCap },
                { id: 'univasf_br', label: 'RI UNIVASF (Brasil)', icon: School },
                { id: 'unimar_br', label: 'RI UNIMAR (Brasil)', icon: School },
                { id: 'iz_sp_br', label: 'RI IZ-SP (Brasil)', icon: Leaf },
                { id: 'iac_br', label: 'RI IAC (Brasil)', icon: Leaf },
                { id: 'uemg_br', label: 'RI UEMG (Brasil)', icon: School },
                { id: 'trt12_br', label: 'BD TRT-12 (Brasil)', icon: Landmark },
                { id: 'ifes_br', label: 'RI IFES (Brasil)', icon: School },
                { id: 'uscs_br', label: 'RI USCS (Brasil)', icon: GraduationCap },
                { id: 'puccamp_br', label: 'RI PUC-Campinas (Brasil)', icon: GraduationCap },
                { id: 'domhelder_br', label: 'RI Dom Helder (Brasil)', icon: Landmark },
                { id: 'tjpa_br', label: 'BD TJPA (Brasil)', icon: Landmark },
                { id: 'depositadados_dv', label: 'Deposita Dados IBICT (Brasil)', icon: Database },
                { id: 'unemat_br', label: 'RI UNEMAT (Brasil)', icon: School },
                { id: 'ufg_rdp_dv', label: 'RDP UFG (Brasil)', icon: Database },
                { id: 'lattesdata_dv', label: 'LattesData CNPq (Brasil)', icon: Database },
                { id: 'ifto_br', label: 'RI IFTO (Brasil)', icon: School },
                { id: 'iris_paho', label: 'IRIS OPAS/OMS (Brasil/Américas)', icon: HeartPulse },
                { id: 'udesc_br', label: 'RI UDESC (Brasil)', icon: School },
                { id: 'inep_riep_br', label: 'RIEP INEP (Brasil)', icon: BookOpen },
                { id: 'usb_co', label: 'BD USB (Colômbia)', icon: GraduationCap },
                { id: 'uniatlantico_co', label: 'RI Uniatlántico (Colômbia)', icon: GraduationCap },
                { id: 'ubi_pt', label: 'uBibliorum UBI (Portugal)', icon: GraduationCap },
                { id: 'ipleiria_pt', label: 'IC-Online IPLeiria (Portugal)', icon: School },
                { id: 'up_mz', label: 'RI UP Maputo (Moçambique)', icon: School },
                { id: 'unbosque_co', label: 'RI Univ. El Bosque (Colômbia)', icon: HeartPulse },
                { id: 'unicordoba_co', label: 'RI Univ. de Córdoba (Colômbia)', icon: GraduationCap },
                { id: 'ut_co', label: 'RI Univ. del Tolima (Colômbia)', icon: GraduationCap },
                { id: 'ucn_co', label: 'RI UCN (Colômbia)', icon: GraduationCap },
                { id: 'ucaldas_co', label: 'RI Univ. de Caldas (Colômbia)', icon: GraduationCap },
                { id: 'cgu_br', label: 'Base de Conhecimento CGU (Brasil)', icon: Landmark },
                { id: 'esp_mg_br', label: 'RI ESP-MG (Brasil)', icon: HeartPulse },
                { id: 'unfv_pe', label: 'RI UNFV (Peru)', icon: GraduationCap },
                { id: 'upeu_pe', label: 'RI UPeU (Peru)', icon: GraduationCap },
                { id: 'unap_pe', label: 'RI UNAP Puno (Peru)', icon: GraduationCap },
                { id: 'unjbg_pe', label: 'RI UNJBG Tacna (Peru)', icon: GraduationCap },
                { id: 'unc_pe', label: 'RI UNC Cajamarca (Peru)', icon: GraduationCap },
                { id: 'uss_cl', label: 'RI USS (Chile)', icon: GraduationCap },
                { id: 'unsch_pe', label: 'RI UNSCH Ayacucho (Peru)', icon: GraduationCap },
                { id: 'rpsico_ar', label: 'RPSico UNMdP (Argentina)', icon: BookOpen },
                { id: 'unamad_pe', label: 'RI UNAMAD (Peru)', icon: Leaf },
                { id: 'unj_pe', label: 'RI UNJ Jaén (Peru)', icon: GraduationCap },
                { id: 'trt3_br', label: 'BD TRT-3 (Brasil)', icon: Landmark },
                { id: 'camara_br', label: 'BD Câmara dos Deputados (Brasil)', icon: Landmark },
                { id: 'umng_co', label: 'RI UMNG (Colômbia)', icon: GraduationCap },
                { id: 'iteso_mx', label: 'REI ITESO (México)', icon: GraduationCap },
                { id: 'utem_cl', label: 'RI UTEM (Chile)', icon: GraduationCap },
                { id: 'unica_pe', label: 'RI UNICA Ica (Peru)', icon: GraduationCap },
                { id: 'elpoli_co', label: 'RI El Poli (Colômbia)', icon: School },
                { id: 'udca_co', label: 'RI U.D.C.A (Colômbia)', icon: Leaf },
                { id: 'usco_co', label: 'RI USCO (Colômbia)', icon: GraduationCap },
                { id: 'unamba_pe', label: 'RI UNAMBA Apurímac (Peru)', icon: GraduationCap },
                { id: 'udh_pe', label: 'RI UDH Huánuco (Peru)', icon: GraduationCap },
                { id: 'unju_ar', label: 'RI UNJu Jujuy (Argentina)', icon: GraduationCap },
                { id: 'ufam_br', label: 'RIU UFAM (Brasil)', icon: GraduationCap },
                { id: 'uea_br', label: 'RI UEA (Brasil)', icon: GraduationCap },
                { id: 'uemasul_br', label: 'RI UEMASUL (Brasil)', icon: School },
                { id: 'ucp_co', label: 'RI UCP Pereira (Colômbia)', icon: GraduationCap },
                { id: 'ces_co', label: 'RI CES Medellín (Colômbia)', icon: HeartPulse },
                { id: 'umariana_co', label: 'RI Univ. Mariana (Colômbia)', icon: GraduationCap },
                { id: 'ean_co', label: 'RI Univ. EAN (Colômbia)', icon: GraduationCap },
                { id: 'uniquindio_co', label: 'BD Uniquindío (Colômbia)', icon: GraduationCap },
                { id: 'unibague_co', label: 'RI Unibagué (Colômbia)', icon: GraduationCap },
                { id: 'untumbes_pe', label: 'RI UNTumbes (Peru)', icon: GraduationCap },
                { id: 'ucundinamarca_co', label: 'RI UCundinamarca (Colômbia)', icon: GraduationCap },
                { id: 'uwiener_pe', label: 'RI Univ. Wiener (Peru)', icon: GraduationCap },
                { id: 'pmgo_br', label: 'DSpace PMGO (Brasil)', icon: Landmark },
                { id: 'cmmg_br', label: 'RI CMMG (Brasil)', icon: HeartPulse },
                { id: 'ucacue_ec', label: 'RI UCACUE (Equador)', icon: GraduationCap },
                { id: 'uah_cl', label: 'RI UAH (Chile)', icon: GraduationCap },
                { id: 'uabc_mx', label: 'RI UABC (México)', icon: GraduationCap },
                { id: 'up_mx', label: 'Scripta UP (México)', icon: GraduationCap },
                { id: 'uarm_pe', label: 'RI UARM (Peru)', icon: GraduationCap },
                { id: 'uv_mx', label: 'CDigital UV (México)', icon: BookOpen },
                { id: 'udem_mx', label: 'RI UDEM (México)', icon: GraduationCap },
                { id: 'ibero_mx', label: 'RI IBERO (México)', icon: GraduationCap },
                { id: 'utn_cr', label: 'RI UTN (Costa Rica)', icon: School },
                { id: 'uniclaretiana_co', label: 'RI Uniclaretiana (Colômbia)', icon: School },
                { id: 'ufsj_br', label: 'RI UFSJ (Brasil)', icon: GraduationCap },
                { id: 'unifal_br', label: 'RI UNIFAL-MG (Brasil)', icon: GraduationCap },
                { id: 'urosario_co', label: 'RI Univ. del Rosario (Colômbia)', icon: Landmark },
                { id: 'udec_cl', label: 'RI UdeC (Chile)', icon: GraduationCap },
                { id: 'unas_pe', label: 'RI UNAS (Peru)', icon: Leaf },
                { id: 'ujat_mx', label: 'RI UJAT (México)', icon: GraduationCap },
                { id: 'uft_cl', label: 'RI UFT (Chile)', icon: GraduationCap },
                { id: 'uvm_cl', label: 'RI UVM (Chile)', icon: GraduationCap },
                { id: 'unlz_ar', label: 'RI UNLZ (Argentina)', icon: GraduationCap },
                { id: 'unah_pe', label: 'RI UNAH (Peru)', icon: School },
                { id: 'unse_ar', label: 'RI UNSE (Argentina)', icon: School },
                { id: 'ucentral_cl', label: 'RI UCentral (Chile)', icon: School },
                { id: 'uji_es', label: 'Repositori UJI (Espanha)', icon: GraduationCap },
                { id: 'upct_es', label: 'RI UPCT (Espanha)', icon: Building2 },
                { id: 'unileon_es', label: 'BULERIA ULE (Espanha)', icon: GraduationCap },
                { id: 'uct_pe', label: 'RI UCT (Peru)', icon: GraduationCap },
                { id: 'umh_es', label: 'RI UMH (Espanha)', icon: GraduationCap },
                { id: 'zamorano_hn', label: 'BD Zamorano (Honduras)', icon: Leaf },
                { id: 'unae_ec', label: 'RI UNAE (Equador)', icon: GraduationCap },
                { id: 'uees_ec', label: 'RI UEES (Equador)', icon: GraduationCap },
                { id: 'ort_uy', label: 'RAD ORT (Uruguai)', icon: GraduationCap },
                { id: 'ucjc_es', label: 'RI UCJC (Espanha)', icon: School },
                { id: 'upec_ec', label: 'RI UPEC (Equador)', icon: School },
                { id: 'unaj_pe', label: 'RI UNAJ (Peru)', icon: School },
                { id: 'alicia_pe', label: 'ALICIA CONCYTEC (Peru)', icon: Globe },
                { id: 'rraae_ec', label: 'RRAAE CEDIA (Equador)', icon: Globe },
                { id: 'duzce_tr', label: 'Düzce Open Access (Turquia)', icon: GraduationCap },
                { id: 'helsinki_fi', label: 'HELDA Helsinki (Finlândia)', icon: GraduationCap },
                { id: 'gatech_us', label: 'SMARTech Georgia Tech (EUA)', icon: Building2 },
                { id: 'suny_us', label: 'SOAR SUNY (EUA)', icon: GraduationCap },
                { id: 'usherbrooke_ca', label: 'Savoirs UdeS (Canadá)', icon: GraduationCap },
                { id: 'kastamonu_tr', label: 'Kastamonu Open Access (Turquia)', icon: GraduationCap },
                { id: 'sua_tz', label: 'SUAIRE (Tanzânia)', icon: Leaf },
                { id: 'ege_tr', label: 'Ege Open Access (Turquia)', icon: GraduationCap },
                { id: 'baskent_tr', label: 'Başkent Open Access (Turquia)', icon: GraduationCap },
                { id: 'karabuk_tr', label: 'Karabük Open Access (Turquia)', icon: Building2 },
                { id: 'up_br', label: 'RI Universidade Positivo (Brasil)', icon: GraduationCap },
                { id: 'cgspace_global', label: 'CGSpace CGIAR (Internacional)', icon: Leaf },
                { id: 'necmettin_tr', label: 'Necmettin Erbakan Open Access (Turquia)', icon: GraduationCap },
                { id: 'une_pe', label: 'RI UNE La Cantuta (Peru)', icon: GraduationCap },
                { id: 'ufs_za', label: 'KovsieScholar UFS (África do Sul)', icon: GraduationCap },
                { id: 'utadeo_co', label: 'Expeditio UTadeo (Colômbia)', icon: BookOpen },
                { id: 'uan_co', label: 'RI UAN (Colômbia)', icon: GraduationCap },
                { id: 'ugc_co', label: 'RI UGC (Colômbia)', icon: School },
                { id: 'poligran_co', label: 'Alejandría PoliGran (Colômbia)', icon: GraduationCap },
                { id: 'kent_tr', label: 'İstanbul Kent Open Access (Turquia)', icon: GraduationCap },
                { id: 'unimayor_co', label: 'RI Unimayor Cauca (Colômbia)', icon: GraduationCap },
                { id: 'ucn_cl', label: 'RI UCN (Chile)', icon: Building2 },
                { id: 'ufv_locus_br', label: 'LOCUS UFV (Brasil)', icon: GraduationCap },
                { id: 'sibdi_ucr_cr', label: 'SIBDI UCR (Costa Rica)', icon: BookOpen },
                { id: 'uja_es', label: 'CREA UJA (Espanha)', icon: GraduationCap },
                { id: 'nu_kz', label: 'NUR Nazarbayev Univ. (Cazaquistão)', icon: Building2 },
                { id: 'gelisim_tr', label: 'İstanbul Gelişim Open Access (Turquia)', icon: GraduationCap },
                { id: 'umecit_pa', label: 'RI UMECIT (Panamá)', icon: School },
                { id: 'ulacit_cr', label: 'RI ULACIT (Costa Rica)', icon: GraduationCap },
                { id: 'lasallista_co', label: 'RI Unilasallista (Colômbia)', icon: GraduationCap },
                { id: 'udb_sv', label: 'RD UDB (El Salvador)', icon: Building2 },
                { id: 'fenerbahce_tr', label: 'Fenerbahçe Univ. Open Access (Turquia)', icon: GraduationCap },
                { id: 'unac_co', label: 'RI UNAC (Colômbia)', icon: BookOpen },
                { id: 'uamerica_co', label: 'RI UAmérica (Colômbia)', icon: Building2 },
                { id: 'missouri_us', label: 'MOspace Univ. of Missouri (EUA)', icon: GraduationCap },
                { id: 'acu_au', label: 'ACU Research Bank (Austrália)', icon: GraduationCap },
                { id: 'iica_org', label: 'RI IICA (Américas)', icon: Leaf },
                { id: 'tu_darmstadt_de', label: 'TUprints TU Darmstadt (Alemanha)', icon: Building2 },
                { id: 'radboud_theses_nl', label: 'Radboud Univ. Theses (Países Baixos)', icon: BookOpen },
                { id: 'cimmyt_org', label: 'CIMMYT Repository (Internacional)', icon: Leaf },
                { id: 'viu_ca', label: 'VIURRSpace (Canadá)', icon: GraduationCap },
                { id: 'ouc_cy', label: 'Kypseli OUC (Chipre)', icon: School },
                { id: 'lakehead_ca', label: 'Knowledge Commons Lakehead (Canadá)', icon: GraduationCap },
                { id: 'uop_gr', label: 'Amitos UoP (Grécia)', icon: Building2 },
                { id: 'unimeta_co', label: 'RI Unimeta (Colômbia)', icon: GraduationCap },
                { id: 'kapadokya_tr', label: 'Kapadokya Open Access (Turquia)', icon: BookOpen },
                { id: 'ticaret_tr', label: 'İstanbul Ticaret Open Access (Turquia)', icon: GraduationCap },
                { id: 'uminho_pt_dv', label: 'DataRepositorium UMinho (Portugal)', icon: Layers },
                { id: 'epfl_ch', label: 'Infoscience EPFL (Suíça)', icon: Building2 },
                { id: 'aalto_fi', label: 'Aaltodoc Aalto (Finlândia)', icon: Building2 },
                { id: 'utb_ec', label: 'DSpace UTB (Equador)', icon: School },
                { id: 'utc_ec', label: 'RI UTC (Equador)', icon: GraduationCap },
                { id: 'upse_ec', label: 'RI UPSE (Equador)', icon: School },
                { id: 'uclv_cu', label: 'DSpace UCLV (Cuba)', icon: BookOpen },
                { id: 'ueb_ec', label: 'DSpace UEB (Equador)', icon: School },
                { id: 'unitec_hn', label: 'RI UNITEC (Honduras)', icon: GraduationCap },
                { id: 'fuc_co', label: 'RI FUCS (Colômbia)', icon: Building2 },
                { id: 'hsu_de', label: 'OpenHSU (Alemanha)', icon: BookOpen },
                { id: 'ibict_pesq_br_dv', label: 'IBICT Repositório de Pesquisas (Brasil)', icon: Layers },
                { id: 'redcol_co_vf', label: 'RedCol Minciencias (Colômbia)', icon: Building2 },
                { id: 'arp_hu_dv', label: 'ARP Research Data (Hungria)', icon: Layers },
                { id: 'caltech_authors_us_inv', label: 'CaltechAUTHORS (EUA)', icon: GraduationCap },
                { id: 'uchicago_us_inv', label: 'Knowledge@UChicago (EUA)', icon: GraduationCap },
                { id: 'tudodata_de_dv', label: 'TUDOdata TU Dortmund (Alemanha)', icon: Layers },
                { id: 'berkeley_us_dv', label: 'UC Berkeley Library Dataverse (EUA)', icon: Layers },
                { id: 'trr170_de_dv', label: 'TRR170-DB Planetary Data (Alemanha)', icon: Layers },
                { id: 'uliege_be_dv', label: 'ULiège Open Data (Bélgica)', icon: Layers },
                { id: 'muenster_de_inv', label: 'DataStore Münster (Alemanha)', icon: Layers },
                { id: 'unive_it_dv', label: 'Ca’ Foscari Venezia Datarepository (Itália)', icon: Layers },
                { id: 'cesa_co_dv', label: 'CESA Datos Académicos (Colômbia)', icon: School },
                { id: 'oasisbr_vf', label: 'Oasisbr IBICT (Brasil)', icon: Building2 },
                { id: 'rogue_scholar_inv', label: 'Rogue Scholar (Internacional)', icon: BookOpen },
                { id: 'cern_repo_inv', label: 'CERN Scientific Repository (Suíça)', icon: Building2 },
                { id: 'icimod_himaldoc_inv', label: 'HIMALDOC ICIMOD (Internacional)', icon: Leaf },
                { id: 'hcommons_works_inv', label: 'Knowledge Commons Works (Internacional)', icon: GraduationCap },
                { id: 'unesco_openscience_inv', label: 'UNESCO Open Science (Internacional)', icon: Building2 },
                { id: 'materialscloud_ch_inv', label: 'Materials Cloud Archive (Suíça)', icon: Layers },
                { id: 'taltech_ee_inv', label: 'TalTech Data Repository (Estônia)', icon: Layers },
                { id: 'bollandianum_be_inv', label: 'Museum Bollandianum (Bélgica)', icon: BookOpen },
                { id: 'msdlive_us_inv', label: 'MSD-LIVE DOE (EUA)', icon: Layers },
                { id: 'bamberg_de_inv', label: 'FD-Repo Uni Bamberg (Alemanha)', icon: Layers },
                { id: 'kth_se_inv', label: 'KTH Data Repository (Suécia)', icon: Layers },
                { id: 'griffith_au', label: 'Griffith Research Repository (Austrália)', icon: GraduationCap },
                { id: 'aperta_tr_inv', label: 'Aperta Turkey Open Archive (Turquia)', icon: Building2 },
                { id: 'loar_dk', label: 'LOAR Royal Danish Library (Dinamarca)', icon: BookOpen },
                { id: 'iochem_es', label: 'ioChem-BD (Espanha)', icon: Layers },
                { id: 'berd_nfdi_de_inv', label: 'BERD@NFDI Data Portal (Alemanha)', icon: Layers },
                { id: 'ebp_inp_pl', label: 'e-Biblioteka Prawnicza PAN (Polônia)', icon: BookOpen },
                { id: 'eosc_cz_inv', label: 'EOSC CZ Data Repository (Tchéquia)', icon: Layers },
                { id: 'uibk_at_inv', label: 'Universität Innsbruck Research Data (Áustria)', icon: GraduationCap },
                { id: 'usm_data_my', label: 'OpenData@USM (Malásia)', icon: Layers },
                { id: 'clarin_pl_ds', label: 'CLARIN-PL (Polônia)', icon: BookOpen },
                { id: 'uvci_ci_inv', label: 'UVCI Côte d’Ivoire (Costa do Marfim)', icon: GraduationCap },
                { id: 'uist_mk_ds', label: 'UIST Digital Repository (Macedônia do Norte)', icon: GraduationCap },
                { id: 'clarin_it_ds', label: 'ILC-CNR CLARIN-IT (Itália)', icon: BookOpen },
                { id: 'hhu_data_de_ds', label: 'HHU ResearchData (Alemanha)', icon: Layers },
                { id: 'oedatarep_it_inv', label: 'OEDataRep INGV (Itália)', icon: Layers },
                { id: 'freidata_de_inv', label: 'FreiData Uni Freiburg (Alemanha)', icon: GraduationCap },
                { id: 'clarin_lt_ds', label: 'CLARIN-LT (Lituânia)', icon: BookOpen },
                { id: 'nurdata_kz_ds', label: 'NU Research Data Repository (Cazaquistão)', icon: Layers },
                { id: 'nfdi4plants_de_inv', label: 'ARChive NFDI4Plants (Alemanha)', icon: Leaf },
                { id: 'udec_cl_dv', label: 'UdeC Datos Investigación (Chile)', icon: Layers },
                { id: 'usc_us_dv', label: 'USC Dataverse (EUA)', icon: Layers },
                { id: 'javeriana_co_dv', label: 'Javeriana Datos Investigación (Colômbia)', icon: Layers },
                { id: 'clarin_dk_ds', label: 'CLARIN-DK-UCPH (Dinamarca)', icon: BookOpen },
                { id: 'udistrital_co_dv', label: 'UDistrital Datos Investigación (Colômbia)', icon: Layers },
                { id: 'istex_fr', label: 'ISTEX CNRS (França)', icon: Building2 },
                { id: 'obis_marine', label: 'OBIS Ocean Biodiversity (UNESCO/IOC)', icon: Layers },
                { id: 'nih_reporter_us', label: 'NIH RePORTER (EUA)', icon: Building2 },
                { id: 'reactome_pw', label: 'Reactome Pathway Database', icon: BookOpen },
                { id: 'europe_pmc_ppr', label: 'Europe PMC Preprints (Europa)', icon: BookOpen },
                { id: 'data_europa_eu', label: 'data.europa.eu (União Europeia)', icon: Layers },
                { id: 'openreview_ml', label: 'OpenReview (IA / ML)', icon: GraduationCap },
                { id: 'hf_papers_ai', label: 'Hugging Face Papers (IA)', icon: Layers },
                { id: 'nsf_awards_us', label: 'NSF Awards (EUA)', icon: Building2 },
                { id: 'uniprot_lit_eu', label: 'UniProt Literature (EMBL-EBI / SIB)', icon: BookOpen },
                { id: 'rcsb_pdb', label: 'RCSB Protein Data Bank', icon: Layers },
                { id: 'gutendex_books', label: 'Project Gutenberg (Gutendex)', icon: BookOpen },
                { id: 'ebi_pride', label: 'PRIDE Proteomics Archive (EMBL-EBI)', icon: Layers },
                { id: 'ebi_ols4', label: 'EMBL-EBI Ontology Lookup Service (OLS4)', icon: BookOpen },
                { id: 'ebi_interpro', label: 'InterPro Protein Families (EMBL-EBI)', icon: Layers },
                { id: 'europe_pmc_pat', label: 'Europe PMC Patents (EPO / USPTO)', icon: BookOpen },
                { id: 'uniprot_kb', label: 'UniProtKB Swiss-Prot / TrEMBL', icon: Layers },
                { id: 'doaj_journals', label: 'DOAJ Open Access Journals', icon: BookOpen },
                { id: 'ror_orgs', label: 'ROR Research Organization Registry', icon: Building2 },
                { id: 'pubchem_ncbi', label: 'PubChem Compounds (NCBI / NIH)', icon: Layers },
                { id: 'checklistbank_col', label: 'Catalogue of Life (ChecklistBank)', icon: BookOpen },
                { id: 'inaturalist_taxa', label: 'iNaturalist Biodiversity Taxa', icon: Layers },
                { id: 'worms_marine', label: 'WoRMS Marine Species', icon: Layers },
                { id: 're3data_repos', label: 're3data.org Data Repositories', icon: Building2 },
                { id: 'orcid_researchers', label: 'ORCID Researcher Registry', icon: GraduationCap },
                { id: 'crossref_journals', label: 'Crossref Journals Directory', icon: BookOpen },
                { id: 'crossref_funders', label: 'Crossref Funder Registry', icon: Building2 },
                { id: 'osf_registrations', label: 'OSF Preregistrations', icon: BookOpen },
                { id: 'osf_projects', label: 'OSF Research Projects', icon: Layers },
                { id: 'gbif_datasets', label: 'GBIF Biodiversity Datasets', icon: Layers },
                { id: 'nasa_cmr', label: 'NASA Earthdata CMR', icon: Layers },
                { id: 'nasa_images', label: 'NASA Image & Video Library', icon: Layers },
                { id: 'europe_pmc_agr', label: 'Europe PMC Agricola (USDA / NAL)', icon: BookOpen },
                { id: 'openfda_drugs', label: 'openFDA Drug Labels (FDA / EUA)', icon: BookOpen },
                { id: 'who_gho', label: 'WHO Global Health Observatory (OMS)', icon: Building2 },
                { id: 'uniprot_diseases', label: 'UniProt Human Diseases', icon: BookOpen },
                { id: 'europe_pmc_eth', label: 'Europe PMC Theses (EThOS)', icon: GraduationCap },
                { id: 'nobel_laureates', label: 'Nobel Prize Laureates', icon: GraduationCap },
                { id: 'ebi_biostudies', label: 'EMBL-EBI BioStudies', icon: Layers },
                { id: 'ebi_metabolights', label: 'EMBL-EBI MetaboLights', icon: Layers },
                { id: 'ebi_rnacentral', label: 'EMBL-EBI RNAcentral', icon: Layers },
                { id: 'ebi_biosamples', label: 'EMBL-EBI BioSamples', icon: Layers },
                { id: 'uniprot_proteomes', label: 'UniProt Proteomes', icon: Layers },
                { id: 'uniprot_taxonomy', label: 'UniProt Taxonomy', icon: Layers },
                { id: 'uniprot_keywords', label: 'UniProt Keywords Ontology', icon: BookOpen },
                { id: 'gbif_species', label: 'GBIF Species Backbone', icon: Layers },
                { id: 'openlibrary_authors', label: 'Open Library Authors', icon: GraduationCap },
                { id: 'openfda_devices', label: 'openFDA Device Classification', icon: Building2 },
                { id: 'ena_portal_studies', label: 'European Nucleotide Archive (ENA)', icon: Layers },
                { id: 'europe_pmc_ctx', label: 'Europe PMC CiteXplore', icon: BookOpen },
                { id: 'europe_pmc_hir', label: 'Europe PMC NHS Evidence', icon: BookOpen },
                { id: 'ebi_biomodels', label: 'EMBL-EBI BioModels', icon: Layers },
                { id: 'ebi_atlas', label: 'EMBL-EBI Expression Atlas', icon: Layers },
                { id: 'ebi_eva', label: 'EMBL-EBI European Variation Archive', icon: Layers },
                { id: 'ebi_intact', label: 'EMBL-EBI IntAct', icon: Layers },
                { id: 'uniprot_subcell', label: 'UniProt Subcellular Locations', icon: BookOpen },
                { id: 'uniprot_databases', label: 'UniProt Databases', icon: Building2 },
                { id: 'gbif_orgs', label: 'GBIF Research Organizations', icon: Building2 },
                { id: 'openfda_food_recalls', label: 'openFDA Food Safety Recalls', icon: Building2 },
                { id: 'artic_artworks', label: 'Art Institute of Chicago', icon: BookOpen },
                { id: 'wellcome_works', label: 'Wellcome Collection', icon: BookOpen },
                { id: 'smithsonian_open', label: 'Smithsonian Open Access', icon: Building2 },
                { id: 'cleveland_art', label: 'Cleveland Museum of Art', icon: BookOpen },
                { id: 'usda_fdc', label: 'USDA FoodData Central', icon: Layers },
                { id: 'ebi_omim', label: 'OMIM (via EMBL-EBI)', icon: BookOpen },
                { id: 'ebi_chebi', label: 'EMBL-EBI ChEBI', icon: Layers },
                { id: 'ebi_go', label: 'EMBL-EBI Gene Ontology (GO)', icon: BookOpen },
                { id: 'ebi_emdb', label: 'EMBL-EBI EMDB (Cryo-EM)', icon: Layers },
                { id: 'ebi_efo', label: 'EMBL-EBI EFO Ontology', icon: BookOpen },
                { id: 'ebi_pdbe', label: 'Protein Data Bank in Europe (PDBe)', icon: Layers },
                { id: 'openfda_drug_recalls', label: 'openFDA Drug Enforcement', icon: Building2 },
                { id: 'openfda_device_510k', label: 'openFDA 510(k) Clearances', icon: Building2 },
                { id: 'federal_register', label: 'U.S. Federal Register', icon: Building2 },
                { id: 'ebi_mesh', label: 'MeSH Medical Subject Headings', icon: BookOpen },
                { id: 'ebi_pfam', label: 'EMBL-EBI Pfam Protein Families', icon: Layers },
                { id: 'ebi_rfam', label: 'EMBL-EBI Rfam RNA Families', icon: Layers },
                { id: 'ebi_metabolomics_wb', label: 'Metabolomics Workbench (EMBL-EBI)', icon: Layers },
                { id: 'ebi_ensembl_genomes', label: 'Ensembl Genomes (EMBL-EBI)', icon: Layers },
                { id: 'ebi_taxonomy', label: 'EMBL-EBI Taxonomy', icon: BookOpen },
                { id: 'gbif_collections', label: 'GBIF GRSciColl Collections', icon: Building2 },
                { id: 'gbif_institutions', label: 'GBIF GRSciColl Institutions', icon: Building2 },
                { id: 'openlibrary_subjects', label: 'Open Library Academic Subjects', icon: BookOpen },
                { id: 'openfda_drug_ndc', label: 'openFDA Drug NDC Directory', icon: Building2 },
                { id: 'openfda_device_recalls', label: 'openFDA Device Enforcement', icon: Building2 },
                { id: 'openfda_drug_events', label: 'openFDA Drug Adverse Events (FAERS)', icon: Building2 },
                { id: 'openfda_animal_events', label: 'openFDA Animal & Veterinary Events', icon: Building2 },
                { id: 'openfda_device_pma', label: 'openFDA Device PMA Approvals', icon: Building2 },
                { id: 'openfda_food_event', label: 'openFDA Food Adverse Events (CAERS)', icon: Building2 },
                { id: 'openfda_device_udi', label: 'openFDA Device UDI (GUDID)', icon: Building2 },
                { id: 'openfda_cosmetic_event', label: 'openFDA Cosmetic Adverse Events', icon: Building2 },
                { id: 'nasa_neo', label: 'NASA Near-Earth Objects (NeoWs)', icon: Layers },
                { id: 'usgs_earthquakes', label: 'USGS Earthquake Catalog', icon: Layers },
                { id: 'worldbank_indicators', label: 'World Bank Open Data Indicators', icon: Layers },
                { id: 'ebi_merops', label: 'EMBL-EBI MEROPS Peptidases', icon: Layers },
                { id: 'ebi_uniref100', label: 'EMBL-EBI UniRef100 Protein Clusters', icon: Layers },
                { id: 'ebi_chembl_assay', label: 'EMBL-EBI ChEMBL Bioassays', icon: Layers },
                { id: 'nobel_prizes', label: 'Nobel Prize Awards', icon: BookOpen },
                { id: 'worldbank_countries', label: 'World Bank Countries & Economies', icon: Building2 },
                { id: 'gbif_occurrences', label: 'GBIF Biodiversity Occurrences', icon: Layers },
                { id: 'nasa_donki_cme', label: 'NASA DONKI Coronal Mass Ejections', icon: Layers },
                { id: 'nasa_donki_gst', label: 'NASA DONKI Geomagnetic Storms', icon: Layers },
                { id: 'openfda_drugsfda', label: 'openFDA Drugs@FDA Approvals', icon: Building2 },
                { id: 'openfda_device_reg', label: 'openFDA Device Registrations', icon: Building2 },
                { id: 'ebi_sra_study', label: 'EMBL-EBI SRA Sequencing Studies', icon: Layers },
                { id: 'ebi_rhea', label: 'EMBL-EBI Rhea Biochemical Reactions', icon: Layers },
                { id: 'ebi_uniref90', label: 'EMBL-EBI UniRef90 Protein Clusters', icon: Layers },
                { id: 'ebi_uniref50', label: 'EMBL-EBI UniRef50 Protein Clusters', icon: Layers },
                { id: 'ebi_chembl_target', label: 'EMBL-EBI ChEMBL Drug Targets', icon: Layers },
                { id: 'nlm_icd10', label: 'NLM ICD-10-CM Diagnoses', icon: Building2 },
                { id: 'nlm_conditions', label: 'NLM Medical Conditions', icon: Building2 },
                { id: 'nlm_rxterms', label: 'NLM RxTerms Medications', icon: Building2 },
                { id: 'nlm_genes', label: 'NLM NCBI Genes', icon: Building2 },
                { id: 'nlm_hpo', label: 'NLM Human Phenotype Ontology (HPO)', icon: Building2 },
                { id: 'nlm_loinc', label: 'NLM LOINC Clinical Tests', icon: Building2 },
                { id: 'nasa_donki_flr', label: 'NASA DONKI Solar Flares', icon: Globe },
                { id: 'nasa_donki_sep', label: 'NASA DONKI Solar Energetic Particles', icon: Globe },
                { id: 'nasa_donki_ips', label: 'NASA DONKI Interplanetary Shocks', icon: Globe },
                { id: 'noaa_swpc_alerts', label: 'NOAA SWPC Space Weather Alerts', icon: Globe },
                { id: 'noaa_solar_cycle', label: 'NOAA Solar Cycle Indices', icon: Globe },
                { id: 'ebi_alphafold', label: 'AlphaFold Protein Structures (EMBL-EBI)', icon: Layers },
                { id: 'openlibrary_books', label: 'Open Library Books', icon: BookOpen },
                { id: 'nasa_exoplanets', label: 'NASA Exoplanet Archive', icon: Globe },
                { id: 'nasa_eonet', label: 'NASA EONET Natural Events', icon: Globe },
                { id: 'openfda_drug_shortages', label: 'openFDA Drug Shortages', icon: Building2 },
                { id: 'noaa_kp_index', label: 'NOAA Planetary K-index (Kp)', icon: Globe },
                { id: 'rxnav_drugs', label: 'NIH RxNav / RxNorm Drugs', icon: Building2 },
                { id: 'nlm_icd11', label: 'WHO ICD-11 Codes (NLM)', icon: Building2 },
                { id: 'nlm_snps', label: 'NCBI dbSNP Variants (NLM)', icon: Building2 },
                { id: 'nlm_diseases', label: 'NLM Genetic Disease Names', icon: Building2 },
                { id: 'nlm_icd9dx', label: 'NLM ICD-9-CM Diagnoses', icon: Building2 },
                { id: 'nlm_icd9sg', label: 'NLM ICD-9-CM Procedures', icon: Building2 },
                { id: 'nlm_ucum', label: 'NLM UCUM Scientific Units', icon: Layers },
                { id: 'datacite_clients', label: 'DataCite Repositories & Clients', icon: Layers },
                { id: 'wb_sources', label: 'World Bank Data Sources', icon: Building2 },
                { id: 'wb_topics', label: 'World Bank Research Topics', icon: Building2 },
                { id: 'nih_rxclass', label: 'NIH RxClass Drug Classifications', icon: Building2 },
                { id: 'nlm_cosmic', label: 'COSMIC Cancer Mutations (NLM)', icon: Building2 },
                { id: 'nlm_refseqs', label: 'NCBI RefSeq Transcripts (NLM)', icon: Building2 },
                { id: 'nlm_hcpcs', label: 'NLM HCPCS Medical Codes', icon: Building2 },
                { id: 'nlm_procedures', label: 'NLM Clinical Procedures', icon: Building2 },
                { id: 'nlm_cyto', label: 'NLM Cytogenetic Locations', icon: Building2 },
                { id: 'openfda_tobacco_problem', label: 'openFDA Tobacco Problem Reports', icon: Building2 },
                { id: 'noaa_goes_xray', label: 'NOAA GOES Solar X-ray Flux', icon: Globe },
                { id: 'nasa_donki_hss', label: 'NASA DONKI High-Speed Streams', icon: Globe },
                { id: 'noaa_goes_protons', label: 'NOAA GOES Integral Protons Flux', icon: Globe },
                { id: 'gdc_projects', label: 'NCI GDC Cancer Projects', icon: Building2 },
                { id: 'cbioportal_studies', label: 'cBioPortal Cancer Genomics Studies', icon: Building2 },
                { id: 'jpl_cad', label: 'NASA JPL Close-Approach Data', icon: Globe },
                { id: 'jpl_fireball', label: 'NASA JPL Fireball & Bolide Data', icon: Globe },
                { id: 'jpl_sentry', label: 'NASA JPL Sentry Impact Risk', icon: Globe },
                { id: 'll2_launches', label: 'Spaceflight Launch Library 2', icon: Globe },
                { id: 'vam_objects', label: 'V&A Museum Collections', icon: Building2 },
                { id: 'openfda_dev_recall', label: 'openFDA Medical Device Recalls', icon: Building2 },
                { id: 'openfda_nsde', label: 'openFDA NDC SPL Data Elements', icon: Building2 },
                { id: 'openfda_historical', label: 'openFDA Historical Documents', icon: Building2 },
                { id: 'noaa_goes_flares', label: 'NOAA GOES Solar X-ray Flares', icon: Globe },
                { id: 'nasa_donki_wsa', label: 'NASA DONKI WSA-Enlil Simulations', icon: Globe },
                { id: 'nasa_donki_notif', label: 'NASA DONKI Space Weather Notifications', icon: Globe },
                { id: 'openfda_device_event', label: 'openFDA Device Adverse Events (MAUDE)', icon: Building2 },
                { id: 'gdc_genes', label: 'NCI GDC Cancer Genes', icon: Building2 },
                { id: 'cbioportal_cancertypes', label: 'cBioPortal Cancer Types', icon: Building2 },
                { id: 'nlm_npi_org', label: 'NLM NPI Healthcare Organizations', icon: Building2 },
                { id: 'nlm_npi_idv', label: 'NLM NPI Healthcare Providers', icon: Building2 },
                { id: 'wb_regions', label: 'World Bank Regions', icon: Globe },
                { id: 'wb_income', label: 'World Bank Income Levels', icon: Globe },
                { id: 'noaa_goes_mag', label: 'NOAA GOES Magnetometers', icon: Globe },
                { id: 'noaa_goes_electrons', label: 'NOAA GOES Integral Electrons Flux', icon: Globe },
                { id: 'noaa_swpc_kp1m', label: 'NOAA SWPC Planetary K-index (1-Min)', icon: Globe },
                { id: 'gdc_cases', label: 'NCI GDC Cancer Cases', icon: Building2 },
                { id: 'gdc_files', label: 'NCI GDC Genomic Files', icon: Building2 },
                { id: 'cbioportal_gene_panels', label: 'cBioPortal Gene Panels', icon: Building2 },
                { id: 'datacite_prefixes', label: 'DataCite DOI Prefixes', icon: Globe },
                { id: 'crossref_types', label: 'Crossref Publication Types', icon: Globe },
                { id: 'gbif_networks', label: 'GBIF Biodiversity Networks', icon: Globe },
                { id: 'gbif_nodes', label: 'GBIF Country & Regional Nodes', icon: Globe },
                { id: 'obis_institutes', label: 'OBIS Marine Research Institutes', icon: Building2 },
                { id: 'obis_nodes', label: 'OBIS Regional Nodes (UNESCO/IOC)', icon: Globe },
                { id: 'noaa_swpc_dst', label: 'NOAA SWPC Kyoto Dst Index', icon: Globe },
                { id: 'noaa_swpc_f107', label: 'NOAA SWPC Solar F10.7 cm Flux', icon: Globe },
                { id: 'noaa_swpc_sunspots', label: 'NOAA SWPC Sunspot Cycle History', icon: Globe },
                { id: 'spaceflight_news_articles', label: 'Spaceflight News Science Articles', icon: Globe },
                { id: 'spaceflight_news_reports', label: 'Spaceflight News Mission Reports', icon: Globe },
                { id: 'spaceflight_news_blogs', label: 'Spaceflight News Research Blogs', icon: Globe },
                { id: 'reactome_top_pathways', label: 'Reactome Human Top Pathways', icon: Building2 },
                { id: 'reactome_species', label: 'Reactome Model Species', icon: Building2 },
                { id: 'ensembl_species', label: 'Ensembl Genome Species', icon: Building2 },
                { id: 'gdc_annotations', label: 'NCI GDC Genomic Annotations', icon: Building2 },
                { id: 'cbioportal_genes', label: 'cBioPortal Oncology Genes', icon: Building2 },
                { id: 'obis_countries', label: 'OBIS Marine Biodiversity Countries', icon: Globe },
                { id: 'obis_areas', label: 'OBIS Marine Biodiversity Areas', icon: Globe },
                { id: 'noaa_swpc_regions', label: 'NOAA SWPC Active Solar Regions', icon: Globe },
                { id: 'noaa_swpc_kp_forecast', label: 'NOAA SWPC Planetary K-index Forecast', icon: Globe },
                { id: 'nasa_osd', label: 'NASA Open Science Data Repository (OSDR)', icon: Globe },
                { id: 'ibge_pesquisas', label: 'IBGE Pesquisas Oficiais (Brasil)', icon: Building2 },
                { id: 'ibge_noticias', label: 'Agência IBGE de Notícias & Estudos', icon: Building2 },
                { id: 'bdmep_stations', label: 'INMET Estações Meteorológicas (Brasil)', icon: Building2 },
                { id: 'noaa_swpc_scales', label: 'NOAA SWPC Space Weather Scales (R/S/G)', icon: Globe },
                { id: 'nasa_donki_rbe', label: 'NASA DONKI Radiation Belt Enhancements', icon: Globe },
                { id: 'nasa_donki_mpc', label: 'NASA DONKI Magnetopause Crossings', icon: Globe },
                { id: 'noaa_swpc_predicted_sc', label: 'NOAA SWPC Predicted Solar Cycle', icon: Globe },
                { id: 'ensembl_compara', label: 'Ensembl Compara Species Trees', icon: Building2 },
                { id: 'wb_lending', label: 'World Bank Lending Types', icon: Globe },
                { id: 'open_meteo_geo', label: 'Open-Meteo Scientific Geocoding', icon: Globe },
                { id: 'gbif_installations', label: 'GBIF Hosting Installations', icon: Globe },
                { id: 'ibge_metadados', label: 'IBGE Agregados & Séries Estatísticas', icon: Globe },
                { id: 'ibge_paises', label: 'IBGE Países & Indicadores', icon: Globe },
                { id: 'ibge_estados', label: 'IBGE Estados do Brasil (UFs)', icon: Globe },
                { id: 'camara_proposicoes', label: 'Câmara dos Deputados — Proposições', icon: Globe },
                { id: 'camara_eventos', label: 'Câmara dos Deputados — Eventos', icon: Globe },
                { id: 'bcb_sgs_selic', label: 'Banco Central (SGS) — Taxa Selic Diária', icon: Globe },
                { id: 'bcb_sgs_ipca', label: 'Banco Central (SGS) — Inflação IPCA Mensal', icon: Globe },
                { id: 'bcb_sgs_pib', label: 'Banco Central (SGS) — PIB Mensal Estimado', icon: Globe },
                { id: 'bcb_sgs_cambio', label: 'Banco Central (SGS) — Câmbio USD/BRL', icon: Globe },
                { id: 'fiocruz_dengue', label: 'Fiocruz InfoDengue — Alertas', icon: Globe },
                { id: 'ebi_ols_ontologies', label: 'EMBL-EBI OLS4 Ontologies Directory', icon: Globe },
                { id: 'usgs_m45_week', label: 'USGS Earthquakes M4.5+ (7 Dias)', icon: Globe },
                { id: 'usgs_significant_month', label: 'USGS Significant Earthquakes (30 Dias)', icon: Globe },
                { id: 'usgs_all_day', label: 'USGS Earthquakes All Magnitudes (24h)', icon: Globe },
                { id: 'noaa_swpc_solar_prob', label: 'NOAA SWPC Solar Flare Probabilities', icon: Globe },
                { id: 'inmet_estacoes_m', label: 'INMET Estações Convencionais (Brasil)', icon: Globe },
                { id: 'clinicaltrials_fields', label: 'ClinicalTrials.gov Schema & Fields', icon: Globe },
                { id: 'ibge_mesorregioes', label: 'IBGE Mesorregiões do Brasil', icon: Globe },
                { id: 'ibge_municipios', label: 'IBGE Municípios do Brasil (5.571)', icon: Globe },
                { id: 'camara_orgaos', label: 'Câmara dos Deputados — Órgãos', icon: Globe },
                { id: 'camara_frentes', label: 'Câmara dos Deputados — Frentes', icon: Globe },
                { id: 'bcb_sgs_cdi', label: 'Banco Central (SGS) — Taxa CDI Diária', icon: Globe },
                { id: 'bcb_sgs_igpm', label: 'Banco Central (SGS) — Índice IGP-M', icon: Globe },
                { id: 'fiocruz_chikungunya', label: 'Fiocruz InfoDengue — Chikungunya', icon: Globe },
                { id: 'dicionario_aberto', label: 'Dicionário Aberto (PT) — Definições', icon: Globe },
                { id: 'dicionario_aberto_prefix', label: 'Dicionário Aberto (PT) — Prefixo', icon: Globe },
                { id: 'dicionario_aberto_infix', label: 'Dicionário Aberto (PT) — Termo Interno', icon: Globe },
                { id: 'dicionario_pt_free', label: 'Free Dictionary API (Português)', icon: Globe },
                { id: 'medlineplus_cid10', label: 'MedlinePlus Connect (NLM) — CID-10', icon: Globe },
                { id: 'medlineplus_cid10_es', label: 'MedlinePlus Connect (ES) — CID-10', icon: Globe },
                { id: 'mydisease_info', label: 'MyDisease.info — Doenças & CID', icon: Globe },
                { id: 'open_targets_diseases', label: 'Open Targets — Doenças & Alvos', icon: Globe },
                { id: 'ols4_doid', label: 'Human Disease Ontology (DOID)', icon: Globe },
                { id: 'ols4_mondo', label: 'Mondo Disease Ontology (MONDO)', icon: Globe },
                { id: 'ols4_ordo', label: 'Orphanet Rare Disease (ORDO)', icon: Globe },
                { id: 'orphadata_cid', label: 'Orphadata — Doenças Raras & CID', icon: Globe },
                { id: 'opencitations_index', label: 'OpenCitations Index v2 (Citações)', icon: Globe },
                { id: 'dicionario_aberto_suffix', label: 'Dicionário Aberto (PT) — Sufixo', icon: Globe },
                { id: 'freedict_en', label: 'Free Dictionary API (Inglês)', icon: Globe },
                { id: 'freedict_es', label: 'Free Dictionary API (Espanhol)', icon: Globe },
                { id: 'datamuse_lexicon', label: 'Datamuse — Termos Relacionados', icon: Globe },
                { id: 'mygene_info', label: 'MyGene.info — Genes', icon: Globe },
                { id: 'open_targets_targets', label: 'Open Targets — Genes & Alvos', icon: Globe },
                { id: 'open_targets_drugs', label: 'Open Targets — Fármacos', icon: Globe },
                { id: 'ols4_ncit', label: 'NCI Thesaurus Ontology (NCIT)', icon: Globe },
                { id: 'ols4_hp', label: 'Human Phenotype Ontology (HPO)', icon: Globe },
                { id: 'ols4_so', label: 'Sequence Ontology (SO)', icon: Globe },
                { id: 'disease_sh_countries', label: 'Disease.sh — COVID-19 por País', icon: Globe },
                { id: 'brasilapi_isbn', label: 'BrasilAPI / CBL — Livros por ISBN', icon: Globe },
                { id: 'openlibrary_isbn', label: 'Open Library — Livros por ISBN', icon: Globe },
                { id: 'crossref_isbn', label: 'Crossref Works — Livros por ISBN', icon: Globe },
                { id: 'hathitrust_isbn', label: 'HathiTrust — Livros por ISBN', icon: Globe },
                { id: 'inventaire_isbn', label: 'Inventaire — Livros por ISBN', icon: Globe },
                { id: 'openbd_isbn', label: 'OpenBD (ONIX) — Livros por ISBN', icon: Globe },
                { id: 'loc_books_isbn', label: 'Library of Congress — Livros por ISBN', icon: Globe },
                { id: 'crossref_issn', label: 'Crossref Journals — Periódicos por ISSN', icon: Globe },
                { id: 'crossref_issn_works', label: 'Crossref Works — Artigos por ISSN', icon: Globe },
                { id: 'doaj_issn', label: 'DOAJ — Periódicos por ISSN', icon: Globe },
                { id: 'doaj_articles_issn', label: 'DOAJ — Artigos por ISSN', icon: Globe },
                { id: 'hathitrust_issn', label: 'HathiTrust — Periódicos por ISSN', icon: Globe },
                { id: 'nlm_catalog_issn', label: 'NLM Catalog (NCBI) — Periódicos por ISSN', icon: Globe },
                { id: 'europepmc_issn', label: 'Europe PMC — Artigos por ISSN', icon: Globe },
                { id: 'openaire_graph_v2', label: 'OpenAIRE Graph v2 — Produtos de Pesquisa', icon: Globe },
                { id: 'joss_papers', label: 'JOSS — Artigos de Software Científico', icon: Globe },
                { id: 'scipost_pubs', label: 'SciPost — Publicações Diamond OA', icon: Globe },
                { id: 'hal_theses', label: 'HAL Science Ouverte — Teses', icon: Globe },
                { id: 'hal_comm', label: 'HAL Science Ouverte — Conferências', icon: Globe },
                { id: 'hal_report', label: 'HAL Science Ouverte — Relatórios Técnicos', icon: Globe },
                { id: 'epmc_preprints', label: 'Europe PMC — Preprints (bioRxiv / medRxiv)', icon: Globe },
                { id: 'epmc_reviews', label: 'Europe PMC — Artigos de Revisão', icon: Globe },
                { id: 'epmc_clinical', label: 'Europe PMC — Ensaios Clínicos', icon: Globe },
                { id: 'opencitations_refs', label: 'OpenCitations v2 — Referências por DOI', icon: Globe },
                { id: 'opencitations_meta', label: 'OpenCitations Meta v1 — Metadados por DOI', icon: Globe },
                { id: 'orcid_public', label: 'ORCID Public API — Pesquisadores', icon: Globe },
                { id: 'datacite_dissertations', label: 'DataCite Commons — Teses & Dissertações', icon: Globe },
                { id: 'datacite_conference', label: 'DataCite Commons — Artigos de Conferência', icon: Globe },
                { id: 'zenodo_software', label: 'Zenodo — Software Científico', icon: Globe },
                { id: 'zenodo_presentations', label: 'Zenodo — Apresentações Científicas', icon: Globe },
                { id: 'zenodo_posters', label: 'Zenodo — Pôsteres Científicos', icon: Globe },
                { id: 'zenodo_datasets', label: 'Zenodo — Datasets Abertos', icon: Globe },
                { id: 'hal_hdr', label: 'HAL Science Ouverte — Teses HDR', icon: Globe },
                { id: 'hal_book', label: 'HAL Science Ouverte — Livros Acadêmicos', icon: Globe },
                { id: 'hal_chapter', label: 'HAL Science Ouverte — Capítulos de Livros', icon: Globe },
                { id: 'hal_preprint', label: 'HAL Science Ouverte — Preprints', icon: Globe },
                { id: 'epmc_meta', label: 'Europe PMC — Meta-Análises', icon: Globe },
                { id: 'epmc_systematic', label: 'Europe PMC — Revisões Sistemáticas', icon: Globe },
                { id: 'epmc_cases', label: 'Europe PMC — Relatos de Caso Clínico', icon: Globe },
                { id: 'epmc_haspdf', label: 'Europe PMC — Acesso Aberto com PDF', icon: Globe },
                { id: 'epmc_openaccess', label: 'Europe PMC — Artigos Open Access', icon: Globe },
                { id: 'cordis_projects', label: 'CORDIS / UE — Projetos Científicos', icon: Globe },
                { id: 'cordis_results', label: 'CORDIS / UE — Resultados & Entregáveis', icon: Globe },
                { id: 'loc_subjects', label: 'Library of Congress — Assuntos (LCSH)', icon: Globe },
                { id: 'loc_names', label: 'Library of Congress — Autoridades (LCNAF)', icon: Globe },
                { id: 'viaf_authorities', label: 'VIAF — Arquivo Virtual de Autoridades', icon: Globe },
                { id: 'openaire_datasets', label: 'OpenAIRE Graph v2 — Datasets Científicos', icon: Globe },
                { id: 'openaire_software', label: 'OpenAIRE Graph v2 — Software Científico', icon: Globe },
                { id: 'openaire_other', label: 'OpenAIRE Graph v2 — Outros Produtos', icon: Globe },
                { id: 'hal_software', label: 'HAL Science Ouverte — Software Científico', icon: Globe },
                { id: 'hal_poster', label: 'HAL Science Ouverte — Pôsteres Científicos', icon: Globe },
                { id: 'hal_lecture', label: 'HAL Science Ouverte — Aulas & Cursos', icon: Globe },
                { id: 'hal_mem', label: 'HAL Science Ouverte — Dissertações & Memórias', icon: Globe },
                { id: 'hal_patent', label: 'HAL Science Ouverte — Patentes', icon: Globe },
                { id: 'zenodo_images', label: 'Zenodo — Figuras & Imagens Científicas', icon: Globe },
                { id: 'zenodo_videos', label: 'Zenodo — Vídeos & Palestras', icon: Globe },
                { id: 'zenodo_lessons', label: 'Zenodo — Materiais Didáticos & Lições', icon: Globe },
                { id: 'zenodo_workflow', label: 'Zenodo — Fluxos de Trabalho Científicos', icon: Globe },
                { id: 'epmc_rct', label: 'Europe PMC — Ensaios Randomizados (RCT)', icon: Globe },
                { id: 'epmc_guideline', label: 'Europe PMC — Diretrizes Clínicas', icon: Globe },
                { id: 'epmc_comparative', label: 'Europe PMC — Estudos Comparativos', icon: Globe },
                { id: 'epmc_multicenter', label: 'Europe PMC — Estudos Multicêntricos', icon: Globe },
                { id: 'epmc_observational', label: 'Europe PMC — Estudos Observacionais', icon: Globe },
                { id: 'epmc_validation', label: 'Europe PMC — Estudos de Validação', icon: Globe },
                { id: 'openaire_oa_pubs', label: 'OpenAIRE Graph v2 — Publicações Open Access', icon: Globe },
                { id: 'zenodo_article', label: 'Zenodo — Artigos Científicos', icon: Globe },
                { id: 'zenodo_preprint', label: 'Zenodo — Preprints Científicos', icon: Globe },
                { id: 'zenodo_report', label: 'Zenodo — Relatórios Técnicos', icon: Globe },
                { id: 'zenodo_confpaper', label: 'Zenodo — Artigos de Conferência', icon: Globe },
                { id: 'zenodo_workingpaper', label: 'Zenodo — Working Papers', icon: Globe },
                { id: 'hal_art', label: 'HAL Science Ouverte — Artigos de Periódicos', icon: Globe },
                { id: 'hal_proceedings', label: 'HAL Science Ouverte — Anais de Conferência', icon: Globe },
                { id: 'hal_issue', label: 'HAL Science Ouverte — Números Especiais', icon: Globe },
                { id: 'hal_blog', label: 'HAL Science Ouverte — Blogs Científicos', icon: Globe },
                { id: 'hal_img', label: 'HAL Science Ouverte — Imagens Científicas', icon: Globe },
                { id: 'hal_map', label: 'HAL Science Ouverte — Mapas Cartográficos', icon: Globe },
                { id: 'hal_video', label: 'HAL Science Ouverte — Vídeos Científicos', icon: Globe },
                { id: 'hal_son', label: 'HAL Science Ouverte — Registros em Áudio', icon: Globe },
                { id: 'epmc_editorial', label: 'Europe PMC — Editoriais Científicos', icon: Globe },
                { id: 'epmc_letter', label: 'Europe PMC — Cartas Científicas', icon: Globe },
                { id: 'epmc_evaluation', label: 'Europe PMC — Estudos de Avaliação', icon: Globe },
                { id: 'epmc_pragmatic', label: 'Europe PMC — Ensaios Clínicos Pragmáticos', icon: Globe },
                { id: 'epmc_phase1', label: 'Europe PMC — Ensaios Clínicos Fase I', icon: Globe },
                { id: 'epmc_phase2', label: 'Europe PMC — Ensaios Clínicos Fase II', icon: Globe },
                { id: 'epmc_phase3', label: 'Europe PMC — Ensaios Clínicos Fase III', icon: Globe },
                { id: 'epmc_historical', label: 'Europe PMC — Artigos Históricos', icon: Globe },
                { id: 'epmc_techreport', label: 'Europe PMC — Relatórios Técnicos', icon: Globe },
                { id: 'epmc_consensus', label: 'Europe PMC — Conferências de Consenso', icon: Globe },
                { id: 'idref_sudoc', label: 'IdRef / ABES — Autoridades Acadêmicas (França)', icon: Globe },
                { id: 'data_gouv_fr', label: 'data.gouv.fr — Datasets Científicos & Públicos', icon: Globe },
                { id: 'uk_data_gov', label: 'data.gov.uk — Dados Abertos (Reino Unido)', icon: Globe },
                { id: 'ca_open_gov', label: 'Open Government Canada — Dados Científicos', icon: Globe },
                { id: 'zenodo_datamanagementplan', label: 'Zenodo — Planos de Gestão de Dados (DMP)', icon: Globe },
                { id: 'zenodo_proposal', label: 'Zenodo — Propostas de Pesquisa', icon: Globe },
                { id: 'zenodo_softwaredoc', label: 'Zenodo — Documentação de Software', icon: Globe },
                { id: 'zenodo_taxonomictreatment', label: 'Zenodo — Tratamentos Taxonômicos', icon: Globe },
                { id: 'zenodo_book_section', label: 'Zenodo — Capítulos de Livro', icon: Globe },
                { id: 'zenodo_deliverable', label: 'Zenodo — Entregáveis de Projeto', icon: Globe },
                { id: 'zenodo_annotation', label: 'Zenodo — Coleções de Anotações', icon: Globe },
                { id: 'zenodo_diagram', label: 'Zenodo — Diagramas Científicos', icon: Globe },
                { id: 'zenodo_photo', label: 'Zenodo — Fotografias Científicas', icon: Globe },
                { id: 'zenodo_plot', label: 'Zenodo — Gráficos & Plots', icon: Globe },
                { id: 'zenodo_other', label: 'Zenodo — Outros Recursos Científicos', icon: Globe },
                { id: 'hal_notice', label: 'HAL Science Ouverte — Registros Bibliográficos', icon: Globe },
                { id: 'hal_other', label: 'HAL Science Ouverte — Outras Publicações', icon: Globe },
                { id: 'hal_trad', label: 'HAL Science Ouverte — Traduções Acadêmicas', icon: Globe },
                { id: 'epmc_comment', label: 'Europe PMC — Comentários Científicos', icon: Globe },
                { id: 'epmc_erratum', label: 'Europe PMC — Erratas Publicadas', icon: Globe },
                { id: 'epmc_phase4', label: 'Europe PMC — Ensaios Clínicos Fase IV', icon: Globe },
                { id: 'epmc_controlled_trial', label: 'Europe PMC — Ensaios Clínicos Controlados', icon: Globe },
                { id: 'epmc_biography', label: 'Europe PMC — Biografias Científicas', icon: Globe },
                { id: 'epmc_retracted', label: 'Europe PMC — Publicações Retratadas', icon: Globe },
                { id: 'epmc_meta_oa', label: 'Europe PMC — Meta-Análises Open Access', icon: Globe },
                { id: 'epmc_twin_study', label: 'Europe PMC — Estudos com Gêmeos', icon: Globe },
                { id: 'epmc_equivalence_trial', label: 'Europe PMC — Ensaios de Equivalência', icon: Globe },
                { id: 'epmc_clinical_study', label: 'Europe PMC — Estudos Clínicos', icon: Globe },
                { id: 'epmc_dataset', label: 'Europe PMC — Conjuntos de Dados', icon: Globe },
                { id: 'epmc_systematic_oa', label: 'Europe PMC — Revisões Sistemáticas OA', icon: Globe },
                { id: 'epmc_case_oa', label: 'Europe PMC — Relatos de Caso Open Access', icon: Globe },
            ];
            sourceList.push(
                { id: 'hf_datasets', label: 'Hugging Face — Datasets Científicos & IA', icon: Globe },
                { id: 'hf_models', label: 'Hugging Face — Modelos Científicos & Biomédicos', icon: Globe },
                { id: 'hf_spaces', label: 'Hugging Face — Spaces & Demos Científicas', icon: Globe },
                { id: 'openml_datasets', label: 'OpenML — Datasets de Machine Learning', icon: Globe },
                { id: 'openml_tasks', label: 'OpenML — Tarefas & Benchmarks ML', icon: Globe },
                { id: 'openml_flows', label: 'OpenML — Algoritmos & Pipelines (Flows)', icon: Globe },
                { id: 'github_sci_repos', label: 'GitHub — Repositórios de Computação Científica', icon: Globe },
                { id: 'crates_sci', label: 'crates.io — Bibliotecas Científicas Rust', icon: Globe },
                { id: 'openaire_oa_datasets', label: 'OpenAIRE Graph v2 — Datasets Open Access', icon: Globe },
                { id: 'openaire_oa_software', label: 'OpenAIRE Graph v2 — Software Open Access', icon: Globe },
                { id: 'plos_biology', label: 'PLOS Biology', icon: Globe },
                { id: 'plos_medicine', label: 'PLOS Medicine', icon: Globe },
                { id: 'plos_genetics', label: 'PLOS Genetics', icon: Globe },
                { id: 'plos_pathogens', label: 'PLOS Pathogens', icon: Globe },
                { id: 'plos_compbiol', label: 'PLOS Computational Biology', icon: Globe },
                { id: 'plos_ntd', label: 'PLOS Neglected Tropical Diseases', icon: Globe },
                { id: 'plos_one_oa', label: 'PLOS ONE (Acesso Aberto)', icon: Globe },
                { id: 'plos_research_articles', label: 'PLOS — Artigos de Pesquisa', icon: Globe },
                { id: 'plos_reviews', label: 'PLOS — Artigos de Revisão', icon: Globe },
                { id: 'epmc_clinical_conf', label: 'Europe PMC — Conferências Clínicas', icon: Globe },
                { id: 'epmc_guideline_oa', label: 'Europe PMC — Diretrizes Clínicas OA', icon: Globe },
                { id: 'epmc_rct_oa', label: 'Europe PMC — Ensaios Randomizados OA', icon: Globe },
                { id: 'epmc_review_oa', label: 'Europe PMC — Revisões Open Access', icon: Globe },
                { id: 'epmc_clinical_oa', label: 'Europe PMC — Ensaios Clínicos OA', icon: Globe },
                { id: 'epmc_nonus_funded', label: 'Europe PMC — Financiamento Internacional', icon: Globe },
                { id: 'epmc_nih_funded', label: 'Europe PMC — Financiamento NIH Extramural', icon: Globe },
                { id: 'epmc_news', label: 'Europe PMC — Notícias Científicas', icon: Globe },
                { id: 'epmc_lecture', label: 'Europe PMC — Aulas & Palestras', icon: Globe },
                { id: 'epmc_intro_journal', label: 'Europe PMC — Artigos Introdutórios', icon: Globe },
                { id: 'fgv_sp_dspace', label: 'Repositório Digital FGV (SP)', icon: Globe },
                { id: 'usp_oasisbr', label: 'USP — Universidade de São Paulo (OASISBR)', icon: Globe },
                { id: 'unicamp_oasisbr', label: 'UNICAMP — Campinas (OASISBR)', icon: Globe },
                { id: 'unesp_oasisbr', label: 'UNESP — Estadual Paulista (OASISBR)', icon: Globe },
                { id: 'pucsp_oasisbr', label: 'PUC-SP — Pontifícia Universidade Católica (OASISBR)', icon: Globe },
                { id: 'ufscar_oasisbr', label: 'UFSCar — São Carlos (OASISBR)', icon: Globe },
                { id: 'ipen_sp_oasisbr', label: 'IPEN/CNEN-SP — Energia Nuclear (OASISBR)', icon: Globe },
                { id: 'ifsp_oasisbr', label: 'IFSP — Instituto Federal de SP (OASISBR)', icon: Globe },
                { id: 'unoeste_sp_oasisbr', label: 'UNOESTE — Oeste Paulista (OASISBR)', icon: Globe },
                { id: 'unitau_sp_oasisbr', label: 'UNITAU — Taubaté (OASISBR)', icon: Globe },
                { id: 'famerp_sp_oasisbr', label: 'FAMERP — Medicina de Rio Preto (OASISBR)', icon: Globe },
                { id: 'uniso_sp_oasisbr', label: 'UNISO — Sorocaba (OASISBR)', icon: Globe },
                { id: 'unifesp_epmc', label: 'UNIFESP — Federal de SP (Europe PMC)', icon: Globe },
                { id: 'ufabc_epmc', label: 'UFABC — Federal do ABC (Europe PMC)', icon: Globe },
                { id: 'butantan_epmc', label: 'Instituto Butantan — SP (Europe PMC)', icon: Globe },
                { id: 'einstein_sp_epmc', label: 'Hospital Albert Einstein — SP (Europe PMC)', icon: Globe },
                { id: 'ita_sp_crossref', label: 'ITA — Aeronáutica SP (Crossref)', icon: Globe },
                { id: 'inpe_sp_crossref', label: 'INPE — Pesquisas Espaciais SP (Crossref)', icon: Globe },
                { id: 'insper_sp_crossref', label: 'Insper — São Paulo (Crossref)', icon: Globe },
                { id: 'unip_sp_crossref', label: 'UNIP — Universidade Paulista (Crossref)', icon: Globe },
                { id: 'unifafibe_nwsp_oasisbr', label: 'UNIFAFIBE — Bebedouro / Noroeste SP (OASISBR)', icon: Globe },
                { id: 'faceres_nwsp_oasisbr', label: 'FACERES — Medicina SJRP / Noroeste SP (OASISBR)', icon: Globe },
                { id: 'fatec_nwsp_oasisbr', label: 'FATEC / CPS — Tecnologia SP / Noroeste (OASISBR)', icon: Globe },
                { id: 'hospital_amor_barretos_epmc', label: 'Hospital de Amor / Barretos — Noroeste SP (Europe PMC)', icon: Globe },
                { id: 'unesp_ibilce_epmc', label: 'UNESP IBILCE — São José do Rio Preto (Europe PMC)', icon: Globe },
                { id: 'unesp_ilha_solteira_epmc', label: 'UNESP FEIS — Ilha Solteira / Noroeste SP (Europe PMC)', icon: Globe },
                { id: 'facisb_barretos_epmc', label: 'FACISB — Ciências da Saúde de Barretos (Europe PMC)', icon: Globe },
                { id: 'unifipa_catanduva_epmc', label: 'UNIFIPA / FAMECA — Catanduva / Noroeste SP (Europe PMC)', icon: Globe },
                { id: 'unilago_sjrp_epmc', label: 'UNILAGO — Grandes Lagos SJRP (Europe PMC)', icon: Globe },
                { id: 'unesp_aracatuba_crossref', label: 'UNESP Araçatuba — FOA/FMVA (Crossref)', icon: Globe },
                { id: 'unirp_sjrp_crossref', label: 'UNIRP — Rio Preto / Noroeste SP (Crossref)', icon: Globe },
                { id: 'unifeb_barretos_crossref', label: 'UNIFEB — Barretos / Noroeste SP (Crossref)', icon: Globe },
                { id: 'unisalesiano_aracatuba_crossref', label: 'UniSALESIANO — Araçatuba e Região (Crossref)', icon: Globe },
                { id: 'unitoledo_aracatuba_crossref', label: 'UniToledo — Araçatuba / Noroeste SP (Crossref)', icon: Globe },
                { id: 'univ_brasil_fernandopolis_crossref', label: 'Universidade Brasil — Fernandópolis (Crossref)', icon: Globe },
                { id: 'unijales_nwsp_crossref', label: 'Polo Acadêmico de Jales — Noroeste SP (Crossref)', icon: Globe },
                { id: 'catanduva_nwsp_crossref', label: 'Polo Acadêmico de Catanduva — Noroeste SP (Crossref)', icon: Globe },
                { id: 'birigui_nwsp_crossref', label: 'Polo Acadêmico de Birigui — Noroeste SP (Crossref)', icon: Globe },
                { id: 'uniara_nwsp_oasisbr', label: 'UNIARA — Universidade de Araraquara (OASISBR)', icon: Globe },
                { id: 'unesp_jaboticabal_epmc', label: 'UNESP FCAV — Jaboticabal / Agrárias e Vet. (Europe PMC)', icon: Globe },
                { id: 'funfarme_hb_sjrp_epmc', label: 'Hospital de Base / FUNFARME — SJRP (Europe PMC)', icon: Globe },
                { id: 'santa_casa_sjrp_epmc', label: 'Santa Casa de São José do Rio Preto (Europe PMC)', icon: Globe },
                { id: 'santa_casa_barretos_epmc', label: 'Santa Casa de Barretos — Noroeste SP (Europe PMC)', icon: Globe },
                { id: 'adolfo_lutz_sjrp_epmc', label: 'Instituto Adolfo Lutz — SJRP (Europe PMC)', icon: Globe },
                { id: 'apta_nwsp_epmc', label: 'APTA — Polo Regional Noroeste Paulista (Europe PMC)', icon: Globe },
                { id: 'unorp_sjrp_epmc', label: 'UNORP — Norte Paulista SJRP (Europe PMC)', icon: Globe },
                { id: 'unifunec_sfs_crossref', label: 'UNIFUNEC — Santa Fé do Sul / Noroeste SP (Crossref)', icon: Globe },
                { id: 'funepe_penapolis_crossref', label: 'FUNEPE — Penápolis / Noroeste SP (Crossref)', icon: Globe },
                { id: 'andradina_fea_crossref', label: 'Polo Acadêmico de Andradina — FEA/UNESP (Crossref)', icon: Globe },
                { id: 'taquaritinga_fatec_crossref', label: 'FATEC / ITQ — Taquaritinga (Crossref)', icon: Globe },
                { id: 'ifsp_barretos_crossref', label: 'IFSP — Câmpus Barretos / Noroeste SP (Crossref)', icon: Globe },
                { id: 'ifsp_votuporanga_crossref', label: 'IFSP — Câmpus Votuporanga / Noroeste SP (Crossref)', icon: Globe },
                { id: 'fatec_aracatuba_crossref', label: 'FATEC Araçatuba — Noroeste SP (Crossref)', icon: Globe },
                { id: 'fatec_jales_crossref', label: 'FATEC Jales — Noroeste SP (Crossref)', icon: Globe },
                { id: 'fatec_rio_preto_epmc', label: 'FATEC São José do Rio Preto (Europe PMC)', icon: Globe },
                { id: 'santa_casa_votuporanga_epmc', label: 'Santa Casa de Votuporanga — Noroeste SP (Europe PMC)', icon: Globe },
                { id: 'santa_casa_catanduva_epmc', label: 'Santa Casa de Catanduva — Noroeste SP (Europe PMC)', icon: Globe },
                { id: 'beneficencia_port_sjrp_epmc', label: 'Beneficência Portuguesa de SJRP (Europe PMC)', icon: Globe },
                { id: 'unesp_araraquara_epmc', label: 'UNESP Araraquara — FOAr/FCF/IQ/FCLAr (Europe PMC)', icon: Globe },
                { id: 'imes_catanduva_crossref', label: 'IMES Catanduva — Noroeste SP (Crossref)', icon: Globe },
                { id: 'fatec_catanduva_crossref', label: 'FATEC Catanduva — Noroeste SP (Crossref)', icon: Globe },
                { id: 'fatec_bebedouro_crossref', label: 'FATEC Bebedouro — Noroeste SP (Crossref)', icon: Globe },
                { id: 'fatec_jaboticabal_crossref', label: 'FATEC Jaboticabal — SP (Crossref)', icon: Globe },
                { id: 'fatec_matao_crossref', label: 'FATEC Matão — SP (Crossref)', icon: Globe },
                { id: 'ifsp_catanduva_crossref', label: 'IFSP — Câmpus Catanduva / Noroeste SP (Crossref)', icon: Globe },
                { id: 'ifsp_birigui_crossref', label: 'IFSP — Câmpus Birigui / Noroeste SP (Crossref)', icon: Globe },
                { id: 'apta_colina_crossref', label: 'APTA Colina — Polo Regional / Noroeste SP (Crossref)', icon: Globe },
                { id: 'apta_pindorama_crossref', label: 'APTA Pindorama — Polo Regional / Noroeste SP (Crossref)', icon: Globe },
                { id: 'fafram_ituverava_crossref', label: 'FAFRAM — Ituverava / SP (Crossref)', icon: Globe },
                { id: 'bebedouro_polo_crossref', label: 'Polo Acadêmico de Bebedouro — Noroeste SP (Crossref)', icon: Globe },
                { id: 'unesp_bauru_epmc', label: 'UNESP Bauru — FEB/FC/FAAC (Europe PMC)', icon: Globe },
                { id: 'unesp_prudente_epmc', label: 'UNESP Presidente Prudente — FCT (Europe PMC)', icon: Globe },
                { id: 'unaerp_rp_epmc', label: 'UNAERP — Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'unesp_assis_epmc', label: 'UNESP Assis — FCL (Europe PMC)', icon: Globe },
                { id: 'lauro_souza_lima_epmc', label: 'Instituto Lauro de Souza Lima — Bauru (Europe PMC)', icon: Globe },
                { id: 'famema_marilia_epmc', label: 'FAMEMA — Medicina de Marília (Europe PMC)', icon: Globe },
                { id: 'unesp_dracena_epmc', label: 'UNESP Dracena — FCAT (Europe PMC)', icon: Globe },
                { id: 'unesp_marilia_epmc', label: 'UNESP Marília — FFC (Europe PMC)', icon: Globe },
                { id: 'unesp_franca_epmc', label: 'UNESP Franca — FCHS (Europe PMC)', icon: Globe },
                { id: 'unicep_sao_carlos_epmc', label: 'UNICEP — São Carlos (Europe PMC)', icon: Globe },
                { id: 'unifai_adamantina_epmc', label: 'UNIFAI — Adamantina (Europe PMC)', icon: Globe },
                { id: 'fema_assis_epmc', label: 'FEMA — Assis (Europe PMC)', icon: Globe },
                { id: 'fatec_lins_crossref', label: 'FATEC Lins — SP (Crossref)', icon: Globe },
                { id: 'fatec_bauru_crossref', label: 'FATEC Bauru — SP (Crossref)', icon: Globe },
                { id: 'fatec_marilia_crossref', label: 'FATEC Marília — SP (Crossref)', icon: Globe },
                { id: 'fatec_sertaozinho_crossref', label: 'FATEC Sertãozinho — SP (Crossref)', icon: Globe },
                { id: 'ifsp_araraquara_crossref', label: 'IFSP — Câmpus Araraquara (Crossref)', icon: Globe },
                { id: 'ifsp_matao_crossref', label: 'IFSP — Câmpus Matão (Crossref)', icon: Globe },
                { id: 'fib_bauru_crossref', label: 'FIB — Faculdades Integradas de Bauru (Crossref)', icon: Globe },
                { id: 'moura_lacerda_rp_crossref', label: 'Moura Lacerda — Ribeirão Preto (Crossref)', icon: Globe },
                { id: 'unesp_botucatu_epmc', label: 'UNESP Botucatu — FMB / FMVZ / FCA / IBB (Europe PMC)', icon: Globe },
                { id: 'usp_fob_bauru_epmc', label: 'USP FOB — Odontologia de Bauru (Europe PMC)', icon: Globe },
                { id: 'unesp_rio_claro_epmc', label: 'UNESP Rio Claro — IB / IGCE (Europe PMC)', icon: Globe },
                { id: 'usp_ffclrp_rp_epmc', label: 'USP FFCLRP — Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'usp_fcfrp_rp_epmc', label: 'USP FCFRP — Farmácia de Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'usp_fmrp_rp_epmc', label: 'USP FMRP — Medicina de Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'usp_hrac_bauru_epmc', label: 'USP HRAC — Centrinho de Bauru (Europe PMC)', icon: Globe },
                { id: 'unisagrado_bauru_epmc', label: 'UNISAGRADO — Bauru (Europe PMC)', icon: Globe },
                { id: 'unifio_ourinhos_epmc', label: 'UNIFIO — Ourinhos (Europe PMC)', icon: Globe },
                { id: 'usp_ifsc_sao_carlos_epmc', label: 'USP IFSC — Física de São Carlos (Europe PMC)', icon: Globe },
                { id: 'usp_forp_rp_epmc', label: 'USP FORP — Odontologia de Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'usp_iqsc_sao_carlos_epmc', label: 'USP IQSC — Química de São Carlos (Europe PMC)', icon: Globe },
                { id: 'unesp_rosana_epmc', label: 'UNESP Rosana — Engenharia e Turismo (Europe PMC)', icon: Globe },
                { id: 'unifacef_franca_epmc', label: 'Uni-FACEF — Franca (Europe PMC)', icon: Globe },
                { id: 'fatec_garca_crossref', label: 'FATEC Garça — SP (Crossref)', icon: Globe },
                { id: 'fatec_adamantina_crossref', label: 'FATEC Adamantina — SP (Crossref)', icon: Globe },
                { id: 'fatec_jahu_crossref', label: 'FATEC Jahu — SP (Crossref)', icon: Globe },
                { id: 'ifsp_sertaozinho_crossref', label: 'IFSP — Câmpus Sertãozinho (Crossref)', icon: Globe },
                { id: 'faccat_tupa_crossref', label: 'FACCAT — Faculdades de Tupã (Crossref)', icon: Globe },
                { id: 'univem_marilia_crossref', label: 'UNIVEM — Centro Univ. de Marília (Crossref)', icon: Globe },
                { id: 'unifev_votuporanga_epmc', label: 'UNIFEV — Votuporanga (Europe PMC)', icon: Globe },
                { id: 'santa_casa_jales_epmc', label: 'Santa Casa de Jales — Noroeste SP (Europe PMC)', icon: Globe },
                { id: 'unimar_marilia_epmc', label: 'UNIMAR — Marília (Europe PMC)', icon: Globe },
                { id: 'unifran_franca_epmc', label: 'UNIFRAN — Franca (Europe PMC)', icon: Globe },
                { id: 'barao_maua_rp_epmc', label: 'Barão de Mauá — Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'hospital_amaral_carvalho_epmc', label: 'Hospital Amaral Carvalho — Jaú (Europe PMC)', icon: Globe },
                { id: 'santa_casa_araraquara_epmc', label: 'Santa Casa de Araraquara (Europe PMC)', icon: Globe },
                { id: 'santa_casa_bauru_epmc', label: 'Santa Casa de Bauru (Europe PMC)', icon: Globe },
                { id: 'he_bauru_epmc', label: 'Hospital Estadual de Bauru (Europe PMC)', icon: Globe },
                { id: 'santa_casa_marilia_epmc', label: 'Santa Casa de Marília (Europe PMC)', icon: Globe },
                { id: 'santa_casa_rp_epmc', label: 'Santa Casa de Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'hcrp_usp_epmc', label: 'HC-FMRP-USP — Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'unesp_ourinhos_epmc', label: 'UNESP — Câmpus de Ourinhos (Europe PMC)', icon: Globe },
                { id: 'unip_araraquara_epmc', label: 'UNIP — Câmpus Araraquara (Europe PMC)', icon: Globe },
                { id: 'fatec_barretos_crossref', label: 'FATEC Barretos — Noroeste SP (Crossref)', icon: Globe },
                { id: 'fatec_araraquara_crossref', label: 'FATEC Araraquara — SP (Crossref)', icon: Globe },
                { id: 'ifsp_ilha_solteira_crossref', label: 'IFSP — Ilha Solteira (Crossref)', icon: Globe },
                { id: 'ifsp_epitacio_crossref', label: 'IFSP — Presidente Epitácio (Crossref)', icon: Globe },
                { id: 'ifsp_botucatu_crossref', label: 'IFSP — Botucatu (Crossref)', icon: Globe },
                { id: 'unesp_tupa_crossref', label: 'UNESP — Câmpus de Tupã (Crossref)', icon: Globe },
                { id: 'usp_eerp_rp_epmc', label: 'USP EERP — Enfermagem de Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'usp_fearp_rp_epmc', label: 'USP FEA-RP — Economia e Adm. (Europe PMC)', icon: Globe },
                { id: 'hemocentro_rp_epmc', label: 'Hemocentro de Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'usp_eesc_sao_carlos_epmc', label: 'USP EESC — Engenharia de São Carlos (Europe PMC)', icon: Globe },
                { id: 'embrapa_pec_sudeste_epmc', label: 'Embrapa Pecuária Sudeste — São Carlos (Europe PMC)', icon: Globe },
                { id: 'santa_casa_franca_epmc', label: 'Santa Casa de Franca (Europe PMC)', icon: Globe },
                { id: 'anhanguera_rp_epmc', label: 'Anhanguera — Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'estacio_rp_epmc', label: 'Estácio — Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'hc_botucatu_epmc', label: 'HC-FMB-UNESP — Botucatu (Europe PMC)', icon: Globe },
                { id: 'hc_marilia_epmc', label: 'HC-FAMEMA — Marília (Europe PMC)', icon: Globe },
                { id: 'hb_bauru_epmc', label: 'Hospital de Base de Bauru (Europe PMC)', icon: Globe },
                { id: 'famesp_botucatu_epmc', label: 'FAMESP — Botucatu (Europe PMC)', icon: Globe },
                { id: 'unesp_sorocaba_epmc', label: 'UNESP — Sorocaba (Europe PMC)', icon: Globe },
                { id: 'unesp_sjc_epmc', label: 'UNESP — São José dos Campos (Europe PMC)', icon: Globe },
                { id: 'unesp_registro_epmc', label: 'UNESP — Registro (Europe PMC)', icon: Globe },
                { id: 'unesp_itapeva_epmc', label: 'UNESP — Itapeva (Europe PMC)', icon: Globe },
                { id: 'unesp_guaratingueta_epmc', label: 'UNESP — Guaratinguetá (Europe PMC)', icon: Globe },
                { id: 'unifeob_sjbg_epmc', label: 'UNIFEOB — São João da Boa Vista (Europe PMC)', icon: Globe },
                { id: 'ifsp_piracicaba_crossref', label: 'IFSP — Piracicaba (Crossref)', icon: Globe },
                { id: 'ifsp_registro_crossref', label: 'IFSP — Registro (Crossref)', icon: Globe },
                { id: 'ha_barretos_irc_epmc', label: 'CPOM Barretos — Oncologia Molecular (Europe PMC)', icon: Globe },
                { id: 'unesp_feis_epmc', label: 'UNESP FEIS — Engenharia de Ilha Solteira (Europe PMC)', icon: Globe },
                { id: 'unesp_fcav_epmc', label: 'UNESP FCAV — Jaboticabal (Europe PMC)', icon: Globe },
                { id: 'unesp_fcl_araraquara_epmc', label: 'UNESP FCLAr — Araraquara (Europe PMC)', icon: Globe },
                { id: 'unesp_bauru_fc_epmc', label: 'UNESP FC — Ciências de Bauru (Europe PMC)', icon: Globe },
                { id: 'unesp_fmvz_botucatu_epmc', label: 'UNESP FMVZ — Botucatu (Europe PMC)', icon: Globe },
                { id: 'unesp_ibb_botucatu_epmc', label: 'UNESP IBB — Botucatu (Europe PMC)', icon: Globe },
                { id: 'unesp_fca_botucatu_epmc', label: 'UNESP FCA — Botucatu (Europe PMC)', icon: Globe },
                { id: 'unesp_fct_epmc', label: 'UNESP FCT — Presidente Prudente (Europe PMC)', icon: Globe },
                { id: 'fatec_botucatu_epmc', label: 'FATEC Botucatu (Europe PMC)', icon: Globe },
                { id: 'usp_esalq_piracicaba_epmc', label: 'USP ESALQ — Piracicaba (Europe PMC)', icon: Globe },
                { id: 'usp_cena_piracicaba_epmc', label: 'USP CENA — Piracicaba (Europe PMC)', icon: Globe },
                { id: 'fop_unicamp_epmc', label: 'UNICAMP FOP — Odontologia de Piracicaba (Europe PMC)', icon: Globe },
                { id: 'puccamp_epmc', label: 'PUC-Campinas (Europe PMC)', icon: Globe },
                { id: 'unimep_piracicaba_epmc', label: 'UNIMEP — Piracicaba (Europe PMC)', icon: Globe },
                { id: 'slmandic_campinas_epmc', label: 'São Leopoldo Mandic — Campinas (Europe PMC)', icon: Globe },
                { id: 'ital_campinas_epmc', label: 'ITAL — Campinas (Europe PMC)', icon: Globe },
                { id: 'embrapa_meio_amb_epmc', label: 'Embrapa Meio Ambiente — Jaguariúna (Europe PMC)', icon: Globe },
                { id: 'usf_oasisbr', label: 'USF — Universidade São Francisco (OASISBR)', icon: Globe },
                { id: 'unisantos_oasisbr', label: 'UNISANTOS — Santos (OASISBR)', icon: Globe },
                { id: 'unesp_fcfar_epmc', label: 'UNESP FCFAr — Farmácia de Araraquara (Europe PMC)', icon: Globe },
                { id: 'unesp_foar_epmc', label: 'UNESP FOAr — Odontologia de Araraquara (Europe PMC)', icon: Globe },
                { id: 'unesp_iq_araraquara_epmc', label: 'UNESP IQ — Química de Araraquara (Europe PMC)', icon: Globe },
                { id: 'unesp_araraquara_bio_epmc', label: 'UNESP Araraquara — Bioquímica (Europe PMC)', icon: Globe },
                { id: 'unesp_fmb_botucatu_epmc', label: 'UNESP FMB — Medicina de Botucatu (Europe PMC)', icon: Globe },
                { id: 'unesp_feb_bauru_epmc', label: 'UNESP FEB — Engenharia de Bauru (Europe PMC)', icon: Globe },
                { id: 'unesp_fcl_assis_epmc', label: 'UNESP FCL — Ciências e Letras de Assis (Europe PMC)', icon: Globe },
                { id: 'unesp_ib_rc_epmc', label: 'UNESP IB — Biociências Rio Claro (Europe PMC)', icon: Globe },
                { id: 'unesp_igce_rc_epmc', label: 'UNESP IGCE — Rio Claro (Europe PMC)', icon: Globe },
                { id: 'famerp_epmc', label: 'FAMERP — SJRP (Europe PMC)', icon: Globe },
                { id: 'faceres_epmc', label: 'FACERES — SJRP (Europe PMC)', icon: Globe },
                { id: 'unirp_epmc', label: 'UNIRP — Rio Preto (Europe PMC)', icon: Globe },
                { id: 'unifeb_epmc', label: 'UNIFEB — Barretos (Europe PMC)', icon: Globe },
                { id: 'uniara_epmc', label: 'UNIARA — Araraquara (Europe PMC)', icon: Globe },
                { id: 'unifafibe_beb_epmc', label: 'UNIFAFIBE — Bebedouro (Europe PMC)', icon: Globe },
                { id: 'centro_onco_rp_epmc', label: 'InORP / Oncologia Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'cnpem_campinas_epmc', label: 'CNPEM — Campinas (Europe PMC)', icon: Globe },
                { id: 'iac_campinas_epmc', label: 'IAC — Instituto Agronômico de Campinas (Europe PMC)', icon: Globe },
                { id: 'fmj_jundiai_epmc', label: 'FMJ — Medicina de Jundiaí (Europe PMC)', icon: Globe },
                { id: 'ifsp_campinas_epmc', label: 'IFSP — Câmpus Campinas (Europe PMC)', icon: Globe },
                { id: 'hr_prudente_epmc', label: 'HRPP — Presidente Prudente (Europe PMC)', icon: Globe },
                { id: 'unip_bauru_epmc', label: 'UNIP — Câmpus Bauru (Europe PMC)', icon: Globe },
                { id: 'unip_campinas_epmc', label: 'UNIP — Câmpus Campinas (Europe PMC)', icon: Globe },
                { id: 'unip_sorocaba_epmc', label: 'UNIP — Câmpus Sorocaba (Europe PMC)', icon: Globe },
                { id: 'imes_catanduva_epmc', label: 'IMES — Catanduva (Europe PMC)', icon: Globe },
                { id: 'beneficencia_rp_epmc', label: 'Beneficência Portuguesa — Ribeirão Preto (Europe PMC)', icon: Globe },
                { id: 'unesp_foa_aracatuba_epmc', label: 'UNESP FOA — Odontologia Araçatuba (Europe PMC)', icon: Globe },
                { id: 'unesp_fmva_aracatuba_epmc', label: 'UNESP FMVA — Veterinária Araçatuba (Europe PMC)', icon: Globe },
                { id: 'unesp_fc_bauru_ef_epmc', label: 'UNESP FC — Educação Física Bauru (Europe PMC)', icon: Globe },
                { id: 'unesp_marilia_ffc_epmc', label: 'UNESP FFC — Marília (Europe PMC)', icon: Globe },
                { id: 'unesp_ict_sjc_epmc', label: 'UNESP ICT — Odontologia SJC (Europe PMC)', icon: Globe },
                { id: 'unesp_icts_sorocaba_epmc', label: 'UNESP ICTS — Sorocaba (Europe PMC)', icon: Globe },
                { id: 'unimed_piracicaba_epmc', label: 'Hospital Unimed Piracicaba (Europe PMC)', icon: Globe },
                { id: 'fatec_jaboticabal_epmc', label: 'FATEC Jaboticabal — Nilo de Stéfani (Europe PMC)', icon: Globe },
                { id: 'ufscar_sorocaba_epmc', label: 'UFSCar — Câmpus Sorocaba (Europe PMC)', icon: Globe },
                { id: 'ufscar_araras_epmc', label: 'UFSCar — Câmpus Araras (Europe PMC)', icon: Globe },
                { id: 'hemocentro_unicamp_epmc', label: 'Hemocentro UNICAMP (Europe PMC)', icon: Globe },
                { id: 'hc_unicamp_epmc', label: 'HC UNICAMP — Hospital de Clínicas (Europe PMC)', icon: Globe },
                { id: 'huc_puc_campinas_epmc', label: 'Hospital Universitário PUC-Campinas (Europe PMC)', icon: Globe },
                { id: 'unasp_sp_epmc', label: 'UNASP — São Paulo (Europe PMC)', icon: Globe },
                { id: 'feis_oasisbr', label: 'UNESP Ilha Solteira — Repositório (OASISBR)', icon: Globe },
                { id: 'feis_crossref', label: 'UNESP Ilha Solteira — FEIS (Crossref)', icon: Globe },
                { id: 'feis_fitossanidade_epmc', label: 'UNESP Ilha Solteira — Fitossanidade (Europe PMC)', icon: Globe },
                { id: 'feis_fitotecnia_epmc', label: 'UNESP Ilha Solteira — Fitotecnia (Europe PMC)', icon: Globe },
                { id: 'feis_zootecnia_epmc', label: 'UNESP Ilha Solteira — Zootecnia (Europe PMC)', icon: Globe },
                { id: 'feis_biologia_epmc', label: 'UNESP Ilha Solteira — Biologia (Europe PMC)', icon: Globe },
                { id: 'feis_eng_civil_epmc', label: 'UNESP Ilha Solteira — Eng. Civil (Europe PMC)', icon: Globe },
                { id: 'feis_eng_eletrica_epmc', label: 'UNESP Ilha Solteira — Eng. Elétrica (Europe PMC)', icon: Globe },
                { id: 'feis_eng_mecanica_epmc', label: 'UNESP Ilha Solteira — Eng. Mecânica (Europe PMC)', icon: Globe },
                { id: 'feis_fisica_quimica_epmc', label: 'UNESP Ilha Solteira — Física e Química (Europe PMC)', icon: Globe },
                { id: 'feis_matematica_epmc', label: 'UNESP Ilha Solteira — Matemática (Europe PMC)', icon: Globe },
                { id: 'feis_solos_epmc', label: 'UNESP Ilha Solteira — Solos (Europe PMC)', icon: Globe },
                { id: 'feis_quimica_epmc', label: 'UNESP Ilha Solteira — Química (Europe PMC)', icon: Globe },
                { id: 'feis_agro_epmc', label: 'UNESP Ilha Solteira — Agronomia (Europe PMC)', icon: Globe },
                { id: 'feis_energia_epmc', label: 'UNESP Ilha Solteira — Energia e Bioenergia (Europe PMC)', icon: Globe },
                { id: 'feis_ambiente_epmc', label: 'UNESP Ilha Solteira — Ciências Ambientais (Europe PMC)', icon: Globe },
                { id: 'feis_alimentos_epmc', label: 'UNESP Ilha Solteira — Alimentos (Europe PMC)', icon: Globe },
                { id: 'feis_ecologia_epmc', label: 'UNESP Ilha Solteira — Ecologia (Europe PMC)', icon: Globe },
                { id: 'feis_biotecnologia_epmc', label: 'UNESP Ilha Solteira — Biotecnologia (Europe PMC)', icon: Globe },
                { id: 'feis_eng_agricola_epmc', label: 'UNESP Ilha Solteira — Eng. Agrícola (Europe PMC)', icon: Globe },
                { id: 'unifunec_rfc_oai', label: 'UNIFUNEC — Científica Multidisciplinar (OAI-PMH)', icon: Globe },
                { id: 'unifunec_rfce_oai', label: 'UNIFUNEC — Ciências da Saúde e Biológicas (OAI-PMH)', icon: Globe },
                { id: 'unifunec_forum_oai', label: 'UNIFUNEC — Fórum de Iniciação Científica (OAI-PMH)', icon: Globe },
                { id: 'unifunec_sempex_oai', label: 'UNIFUNEC — Anais SEMPEX Direito (OAI-PMH)', icon: Globe },
                { id: 'unifunec_educ_oai', label: 'FUNEC — Revista Científica Educação (OAI-PMH)', icon: Globe },
                { id: 'unifunec_rfco_oai', label: 'FUNEC — Revista Científica Odontologia (OAI-PMH)', icon: Globe },
                { id: 'unifunec_rfcn_oai', label: 'FUNEC — Revista Científica Nutrição (OAI-PMH)', icon: Globe },
                { id: 'unifunec_asae_oai', label: 'UNIFUNEC — Anais de Enfermagem (OAI-PMH)', icon: Globe },
                { id: 'unifunec_ajof_oai', label: 'UNIFUNEC — Anais de Odontologia (OAI-PMH)', icon: Globe },
                { id: 'unifunec_asp_oai', label: 'UNIFUNEC — Anais de Psicologia (OAI-PMH)', icon: Globe },
                { id: 'unifunec_openalex', label: 'UNIFUNEC — Produção Institucional (OpenAlex)', icon: Globe },
                { id: 'unifunec_saude_openalex', label: 'UNIFUNEC — Ciências da Saúde (OpenAlex)', icon: Globe },
                { id: 'unifunec_sociais_openalex', label: 'UNIFUNEC — Sociais e Humanas (OpenAlex)', icon: Globe },
                { id: 'unifunec_vida_openalex', label: 'UNIFUNEC — Ciências da Vida (OpenAlex)', icon: Globe },
                { id: 'unifunec_fisicas_openalex', label: 'UNIFUNEC — Exatas e Engenharias (OpenAlex)', icon: Globe },
                { id: 'unifunec_oasisbr', label: 'UNIFUNEC / FUNEC — OASISBR', icon: Globe },
                { id: 'unifunec_epmc', label: 'UNIFUNEC / FUNEC — Europe PMC', icon: Globe },
            );
            const availableSources = sourceList.filter(
              (src) =>
                src.id === 'unified' ||
                src.id === 'local' ||
                enabledRepoModes.includes(src.id),
            );

            const activeSource =
              availableSources.find((src) => src.id === dataSource) || availableSources[0];
            const ActiveIcon = activeSource?.icon || Layers;
            const normalizedFilter = sourceFilterQuery.trim().toLowerCase();
            const filteredSources = normalizedFilter
              ? availableSources.filter(
                  (src) =>
                    src.label.toLowerCase().includes(normalizedFilter) ||
                    src.id.toLowerCase().includes(normalizedFilter),
                )
              : availableSources;

            return (
              <div className="mb-4 pb-3 border-b border-slate-100 dark:border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setSourcesExpanded((prev) => !prev)}
                      aria-expanded={sourcesExpanded}
                      className="inline-flex items-center gap-2 px-3 min-h-[38px] rounded-lg bg-[#1a5f7a] hover:bg-[#144c63] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <ActiveIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>{activeSource?.label || 'Pesquisa Unificada'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSourcesExpanded((prev) => !prev)}
                      aria-expanded={sourcesExpanded}
                      aria-controls="library-source-selector-panel"
                      className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums"
                    >
                      {sourcesExpanded ? (
                        <>
                          <ChevronUp className="w-3.5 h-3.5 shrink-0" />
                          <span>Recolher fontes</span>
                        </>
                      ) : (
                        <>
                          <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                          <span>Fontes ({availableSources.length})</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex sm:flex-wrap items-center gap-3 overflow-x-auto pb-0.5 no-scrollbar w-full sm:w-auto text-xs">
              {isExtensionEnabled('ext_scholar_importer') && (
                <button
                  type="button"
                  onClick={() => {
                    setScholarModalInitialInput('');
                    setScholarModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Importar / Detectar Google Acadêmico</span>
                </button>
              )}
              {isExtensionEnabled('ext_robots_txt') && (
                <button
                  type="button"
                  onClick={() => {
                    setRobotsModalInitialDomain('');
                    setRobotsModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 min-h-[36px] font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Bot className="w-3.5 h-3.5" />
                  <span>Buscar robots.txt</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setAdvancedOpen(true)}
                className="inline-flex items-center gap-1.5 min-h-[36px] font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>Pesquisa avançada</span>
              </button>
              <button
                type="button"
                onClick={() => setAlertsOpen(true)}
                className="inline-flex items-center gap-1.5 min-h-[36px] font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer tabular-nums whitespace-nowrap shrink-0"
              >
                <BellPlus className="w-3.5 h-3.5" />
                <span>Alertas ({alerts.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setHistoryPanelOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 min-h-[36px] font-semibold hover:underline cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                  historyPanelOpen
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-[#1a5f7a] dark:text-[#61a5c2]'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                <span>Histórico ({readingHistory.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSavedOnly((prev) => {
                    const next = !prev;
                    if (next) setReportedOnly(false);
                    return next;
                  });
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[36px] font-semibold hover:underline cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                  savedOnly
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[#1a5f7a] dark:text-[#61a5c2]'
                }`}
              >
                <Star className={`w-3.5 h-3.5 ${savedOnly ? 'fill-current' : ''}`} />
                <span>Minha Biblioteca ({savedIds.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRelatedTarget(null);
                  setCitedByTarget(null);
                  setReportedOnly((prev) => {
                    const next = !prev;
                    if (next) setSavedOnly(false);
                    return next;
                  });
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1.5 min-h-[36px] font-semibold hover:underline cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                  reportedOnly
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-[#1a5f7a] dark:text-[#61a5c2]'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>Listar todos os artigos reportados ({untrustedArticles.length})</span>
              </button>
                  </div>
                </div>

                {sourcesExpanded && (
                  <div
                    id="library-source-selector-panel"
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div className="relative flex-1 max-w-sm">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={sourceFilterQuery}
                          onChange={(e) => setSourceFilterQuery(e.target.value)}
                          placeholder="Filtrar fonte ou repositório..."
                          aria-label="Filtrar fonte ou repositório"
                          className="w-full pl-8 pr-8 py-1.5 min-h-[36px] text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1a5f7a]/30 focus:border-[#1a5f7a]"
                        />
                        {sourceFilterQuery && (
                          <button
                            type="button"
                            onClick={() => setSourceFilterQuery('')}
                            aria-label="Limpar filtro de fontes"
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {filteredSources.length} de {availableSources.length} fontes
                      </span>
                    </div>

                    {filteredSources.length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                        Nenhuma fonte encontrada para &ldquo;{sourceFilterQuery}&rdquo;.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 max-h-[240px] overflow-y-auto pr-1">
                        {filteredSources.map((src) => {
                          const Icon = src.icon;
                          const active = dataSource === src.id;
                          return (
                            <button
                              key={src.id}
                              type="button"
                              onClick={() => {
                                setDataSource(src.id);
                                setCurrentPage(1);
                                setSourceFilterQuery('');
                                setSourcesExpanded(false);
                              }}
                              aria-pressed={active}
                              className={`inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                                active
                                  ? 'bg-[#1a5f7a] text-white border-[#1a5f7a]'
                                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              <Icon className="w-3.5 h-3.5 shrink-0" />
                              <span>{src.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Collapsible Reading History Bar */}
          {historyPanelOpen && (
            <div className="mb-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#1a5f7a] dark:text-[#61a5c2]">
                  Histórico Recente de Leitura
                </span>
                <button
                  type="button"
                  onClick={() => setHistoryPanelOpen(false)}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  Fechar
                </button>
              </div>
              {readingHistory.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Nenhum artigo visualizado recentemente nesta sessão.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                  {readingHistory.slice(0, 6).map((hist) => (
                    <button
                      key={hist.id}
                      type="button"
                      onClick={() => void handleOpenArticle(hist)}
                      className="text-left p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#1a5f7a] transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] line-clamp-1">
                        {hist.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {hist.sourceRepo || hist.journal || 'Acervo WazzimaGiygg'}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setCitedByTarget(null);
              setRelatedTarget(null);
              setSuggestionsOpen(false);
              const trimmed = searchInput.trim();
              const normalized = normalizeSearchQueryForRepos(trimmed);
              setDebouncedSearch(normalized);
              if (searchField === 'author') {
                setAuthorFilterInput(trimmed.replace(/^author:\s*/i, '').replace(/^"|"$/g, '').trim());
              }
              if (normalized.length >= 2) {
                setSearchHistory(pushSearchHistory(trimmed));
              }
              setCurrentPage(1);
            }}
            className="flex flex-col md:flex-row gap-3 mb-4"
          >
            <select
              value={searchField}
              onChange={(e) => {
                setSearchField(e.target.value as SearchField);
                setCurrentPage(1);
              }}
              aria-label={t.search.scopeLabel}
              className="px-3.5 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-base sm:text-sm font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#1a5f7a] md:w-44 shrink-0"
            >
              <option value="all">{t.search.scopes.all}</option>
              <option value="title">{t.search.scopes.title}</option>
              <option value="author">{t.search.scopes.author}</option>
              <option value="abstract">{t.search.scopes.abstract}</option>
            </select>

            <div className="flex-1 relative" ref={searchBoxRef}>
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchInput}
                onFocus={() => setSuggestionsOpen(true)}
                onChange={(e) => {
                  setCitedByTarget(null);
                  setRelatedTarget(null);
                  setSearchInput(e.target.value);
                  setSuggestionsOpen(true);
                }}
                placeholder={
                  searchField === 'author'
                    ? 'Digite o nome ou sobrenome do autor (ex.: Paulo Freire, Silva)...'
                    : 'Pesquisar artigos, autores ou usar ISBN:, ISSN:, DOI:, CID: (ex.: ISBN: 978-85-457-0287-0)'
                }
                className="w-full pl-10 sm:pl-11 pr-10 py-2.5 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1a5f7a] focus:ring-2 focus:ring-[#1a5f7a]/15 transition-all"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput('');
                    setDebouncedSearch('');
                    if (searchField === 'author') setAuthorFilterInput('');
                  }}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {/* Autocomplete Suggestions Dropdown */}
              {suggestionsOpen && autocompleteOptions.length > 0 && (
                <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl z-40 overflow-hidden">
                  {autocompleteOptions.map((sug) => (
                    <button
                      key={`${sug.kind}-${sug.text}`}
                      type="button"
                      onClick={() => {
                        if (sug.kind === 'author') {
                          setSearchField('author');
                          const cleanAuthor = sug.text.replace(/^author:\s*/i, '').replace(/^"|"$/g, '').trim();
                          setAuthorFilterInput(cleanAuthor);
                          setSearchInput(cleanAuthor);
                          setDebouncedSearch(cleanAuthor);
                        } else {
                          setSearchInput(sug.text);
                          setDebouncedSearch(sug.text);
                        }
                        setSuggestionsOpen(false);
                        setCurrentPage(1);
                      }}
                      className="w-full text-left px-4 py-2.5 text-xs hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 text-slate-800 dark:text-slate-200 truncate">
                        {sug.kind === 'history' ? (
                          <History className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        ) : (
                          <Search className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
                        )}
                        <span className="truncate">{sug.text}</span>
                      </span>
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 shrink-0">
                        {sug.kind === 'history'
                          ? 'Recente'
                          : sug.kind === 'author'
                            ? 'Autor'
                            : 'Acadêmico'}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-6 min-h-[44px] rounded-xl bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4" />
              <span>{t.search.button}</span>
            </button>
          </form>

          {/* Standardized ID Quick-Format Toolbar (ISBN, ISSN, DOI, CID) */}
          <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setCitedByTarget(null);
                setRelatedTarget(null);
                if (searchField === 'author') {
                  setSearchField('all');
                } else {
                  setSearchField('author');
                  setAuthorFilterInput(searchInput.replace(/^author:\s*/i, '').replace(/^"|"$/g, '').trim());
                }
                setSuggestionsOpen(false);
                setCurrentPage(1);
                searchInputRef.current?.focus();
              }}
              aria-pressed={searchField === 'author'}
              title="Ativar busca dedicada por nome ou sobrenome do autor"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                searchField === 'author'
                  ? 'bg-[#1a5f7a] text-white border-[#1a5f7a]'
                  : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#1a5f7a] hover:text-[#1a5f7a] dark:hover:text-[#61a5c2]'
              }`}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span>Procurar por autor</span>
            </button>
            <span className="text-slate-300 dark:text-slate-700 mx-0.5 select-none">|</span>
            <span className="text-slate-500 dark:text-slate-400 font-medium mr-0.5">
              Padrão por ID:
            </span>
            {IDENTIFIER_PRESETS.map((preset) => {
              const isActive =
                activeIdPrefix?.kind === preset.kind || detectedIdentifier?.kind === preset.kind;
              return (
                <button
                  key={preset.kind}
                  type="button"
                  title={`${preset.hint} — Ex.: ${preset.prefix}${preset.example}`}
                  onClick={() => {
                    setCitedByTarget(null);
                    setRelatedTarget(null);
                    const nextVal = applyIdentifierPrefix(searchInput, preset.kind);
                    setSearchInput(nextVal);
                    setSuggestionsOpen(false);
                    searchInputRef.current?.focus();
                  }}
                  className={`px-2.5 py-1 rounded-md border font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#1a5f7a] text-white border-[#1a5f7a]'
                      : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#1a5f7a] hover:text-[#1a5f7a] dark:hover:text-[#61a5c2]'
                  }`}
                >
                  {preset.shortLabel}:
                </button>
              );
            })}
            {activeIdPrefix && !detectedIdentifier && (
              <button
                type="button"
                onClick={() => {
                  const sample = `${activeIdPrefix.prefix}${activeIdPrefix.example}`;
                  setSearchInput(sample);
                  setDebouncedSearch(normalizeSearchQueryForRepos(sample));
                  setCurrentPage(1);
                }}
                className="text-[11px] text-slate-500 dark:text-slate-400 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] underline underline-offset-2 cursor-pointer ml-1"
              >
                Usar exemplo: {activeIdPrefix.prefix}
                {activeIdPrefix.example}
              </button>
            )}
          </div>

          {/* Active Author Search Banner */}
          {(searchField === 'author' || Boolean(activeAuthorQuery)) && (
            <div className="mb-3 px-4 py-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800 space-y-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-teal-950 dark:text-teal-100">
                  <User className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
                  <span>
                    {activeAuthorQuery ? (
                      <>
                        Procurando publicações pelo autor:{' '}
                        <strong>{activeAuthorQuery}</strong>
                        {exactAuthorMatch && (
                          <span className="ml-1.5 text-[11px] font-semibold text-[#1a5f7a] dark:text-[#61a5c2]">
                            (nome exato)
                          </span>
                        )}
                      </>
                    ) : (
                      <>
                        Modo <strong>Procurar por autor</strong> ativo — digite o nome ou sobrenome do pesquisador acima.
                      </>
                    )}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSearchField('all');
                    setAuthorFilterInput('');
                    setExactAuthorMatch(false);
                    setCurrentPage(1);
                  }}
                  className="text-[11px] font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline underline-offset-2 cursor-pointer"
                >
                  Voltar para todos os campos
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 border-t border-teal-200/70 dark:border-teal-800/70 text-[11px] text-teal-900 dark:text-teal-100">
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    checked={exactAuthorMatch}
                    onChange={(e) => {
                      setExactAuthorMatch(e.target.checked);
                      setCurrentPage(1);
                    }}
                    className="accent-[#1a5f7a] w-3.5 h-3.5 rounded"
                  />
                  <span>Nome exato</span>
                </label>
                {exactAuthorMatch && (
                  <>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={authorAcceptReversed}
                        onChange={(e) => setAuthorAcceptReversed(e.target.checked)}
                        className="accent-[#1a5f7a] w-3.5 h-3.5 rounded"
                      />
                      <span>Aceitar &ldquo;Sobrenome, Nome&rdquo;</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={authorKeepDiacritics}
                        onChange={(e) => setAuthorKeepDiacritics(e.target.checked)}
                        className="accent-[#1a5f7a] w-3.5 h-3.5 rounded"
                      />
                      <span>Considerar acentos</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={authorCaseSensitive}
                        onChange={(e) => setAuthorCaseSensitive(e.target.checked)}
                        className="accent-[#1a5f7a] w-3.5 h-3.5 rounded"
                      />
                      <span>Maiús./Minús.</span>
                    </label>
                  </>
                )}
              </div>
              {exactAuthorMatch && activeAuthorQuery && !isLoadingList && combinedResults.length === 0 && (
                <p className="text-[11px] text-amber-800 dark:text-amber-300">
                  Nenhum registro desta página corresponde ao nome completo exato (algumas bases abreviam nomes para iniciais).{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setExactAuthorMatch(false);
                      setCurrentPage(1);
                    }}
                    className="underline underline-offset-2 font-semibold cursor-pointer"
                  >
                    Desativar filtro de nome exato
                  </button>
                </p>
              )}
            </div>
          )}

          {/* Detected Identifier Helper & Direct Repository Jump */}
          {detectedIdentifier && (
            <div className="mb-3 px-4 py-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 text-sky-950 dark:text-sky-100">
                <span className="font-semibold">
                  {detectedIdentifier.label} detectado:
                </span>
                <code className="px-1.5 py-0.5 rounded bg-white/80 dark:bg-slate-900/70 border border-sky-200 dark:border-sky-700 font-mono text-[11px]">
                  {detectedIdentifier.queryValue}
                </code>
                {!detectedIdentifier.checksumValid && (
                  <span className="text-[11px] text-amber-700 dark:text-amber-300">
                    (dígito verificador incomum — confira os números)
                  </span>
                )}
                {!detectedIdentifier.isStandardized && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput(detectedIdentifier.formattedInput);
                      setDebouncedSearch(detectedIdentifier.queryValue);
                      setCurrentPage(1);
                    }}
                    className="text-[11px] font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline underline-offset-2 cursor-pointer"
                  >
                    Padronizar ({detectedIdentifier.formattedInput})
                  </button>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {detectedIdentifier.recommendedSources
                  .filter((src) => enabledRepoModes.includes(src.mode))
                  .slice(0, 4)
                  .map((src) => (
                    <button
                      key={src.mode}
                      type="button"
                      onClick={() => {
                        setCitedByTarget(null);
                        setRelatedTarget(null);
                        setSavedOnly(false);
                        setDataSource(src.mode);
                        setSearchInput(detectedIdentifier.formattedInput);
                        setDebouncedSearch(detectedIdentifier.queryValue);
                        setCurrentPage(1);
                      }}
                      className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors cursor-pointer ${
                        dataSource === src.mode
                          ? 'bg-[#1a5f7a] text-white border-[#1a5f7a]'
                          : 'bg-white dark:bg-slate-900 text-sky-900 dark:text-sky-100 border-sky-300 dark:border-sky-700 hover:bg-sky-100 dark:hover:bg-sky-900/50'
                      }`}
                    >
                      {src.label}
                    </button>
                  ))}
              </div>
            </div>
          )}

          {/* Instant Google Scholar URL / DOI / BibTeX Auto-Detection Banner */}
          {/(^https?:\/\/|10\.\d{4,9}\/|^@\w+\s*[{(]|^TY\s{1,3}-\s|scholar\.google\.)/i.test(
            searchInput.trim(),
          ) && (
            <div className="mb-4 px-4 py-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>
                  Detectamos um link, DOI ou formato bibliográfico do Google Acadêmico na sua entrada.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setScholarModalInitialInput(searchInput.trim());
                  setScholarModalOpen(true);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer shrink-0"
              >
                Detectar e Importar para o Site
              </button>
            </div>
          )}

          {/* Instant robots.txt Lookup Auto-Detection Banner */}
          {isExtensionEnabled('ext_robots_txt') &&
            /(^robots:|robots\.txt)/i.test(searchInput.trim()) && (
              <div className="mb-4 px-4 py-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-sky-900 dark:text-sky-200">
                  <Bot className="w-4 h-4 shrink-0" />
                  <span>
                    Detectamos uma consulta para <strong>robots.txt</strong> na sua busca.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const cleaned = searchInput
                      .trim()
                      .replace(/^robots:\s*/i, '')
                      .replace(/\/robots\.txt.*$/i, '')
                      .replace(/\s*robots\.txt\s*/i, '')
                      .trim();
                    setRobotsModalInitialDomain(cleaned || 'self');
                    setRobotsModalOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white font-semibold cursor-pointer shrink-0"
                >
                  Abrir Buscador robots.txt
                </button>
              </div>
            )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <select
              value={typeFilter}
              onChange={(e) => {
                setRelatedTarget(null);
                setCitedByTarget(null);
                setTypeFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label={t.reader.type}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#1a5f7a]"
            >
              {Object.entries(t.search.types).map(([val, label]) => {
                const count = val === 'all' ? mergedSiteArticles.length : facetCounts.types.get(val) || 0;
                return (
                  <option key={val} value={val}>
                    {label} ({count})
                  </option>
                );
              })}
            </select>

            <select
              value={languageFilter}
              onChange={(e) => {
                setRelatedTarget(null);
                setCitedByTarget(null);
                setLanguageFilter(e.target.value);
                setCurrentPage(1);
              }}
              aria-label={t.reader.language}
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#1a5f7a]"
            >
              {Object.entries(t.search.languages).map(([val, label]) => {
                const count =
                  val === 'all' ? mergedSiteArticles.length : facetCounts.languages.get(val) || 0;
                return (
                  <option key={val} value={val}>
                    {label} ({count})
                  </option>
                );
              })}
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOrder);
                setCurrentPage(1);
              }}
              aria-label="Ordenação"
              className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#1a5f7a]"
            >
              {Object.entries(t.search.sort).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Main Content Layout: Google Scholar Faceted Rail + Results */}
      <section className="max-w-[1400px] mx-auto px-3 sm:px-8 mt-4 sm:mt-7 grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-4 sm:gap-7 items-start">
        {/* Sidebar Facets (Collapsible on mobile so search results appear immediately) */}
        <aside className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-200/80 dark:border-slate-800 lg:sticky lg:top-20">
          <div className="flex items-center justify-between gap-2 lg:border-b lg:border-slate-200 lg:dark:border-slate-800 lg:pb-3 lg:mb-5">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen((prev) => !prev)}
              aria-expanded={mobileFiltersOpen}
              className="lg:hidden flex-1 flex items-center justify-between gap-2 min-h-[40px] text-left cursor-pointer"
            >
              <span className="text-sm font-bold text-[#1a5f7a] dark:text-[#61a5c2] flex items-center gap-2">
                <Filter className="w-4 h-4" />
                <span>{t.filters.title}</span>
                {hasActiveFilters && (
                  <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                    (Ativos)
                  </span>
                )}
              </span>
              {mobileFiltersOpen ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>

            <h2 className="hidden lg:flex text-base font-bold text-[#1a5f7a] dark:text-[#61a5c2] items-center gap-2">
              <Filter className="w-4 h-4" />
              <span>{t.filters.title}</span>
            </h2>

            <button
              type="button"
              onClick={handleResetFilters}
              title={t.filters.clear}
              className="min-h-[36px] min-w-[36px] flex items-center justify-center text-xs text-slate-500 dark:text-slate-400 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className={`${mobileFiltersOpen ? 'block mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 lg:border-t-0 lg:pt-0 lg:mt-0' : 'hidden lg:block'} space-y-6`}>
            {/* Dedicated Search by Author Filter */}
            <div>
              <label
                htmlFor="sidebar-author-search"
                className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2"
              >
                <User className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                <span>Procurar por autor</span>
              </label>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const clean = authorFilterInput.trim();
                  setCitedByTarget(null);
                  setRelatedTarget(null);
                  if (!clean) {
                    if (searchField === 'author') {
                      setSearchField('all');
                      setSearchInput('');
                      setDebouncedSearch('');
                    }
                    setCurrentPage(1);
                    return;
                  }
                  setSearchField('author');
                  setSearchInput(clean);
                  setDebouncedSearch(clean);
                  setSearchHistory(pushSearchHistory(`author:"${clean}"`));
                  setCurrentPage(1);
                }}
                className="flex gap-1.5"
              >
                <input
                  id="sidebar-author-search"
                  type="text"
                  value={authorFilterInput}
                  onChange={(e) => setAuthorFilterInput(e.target.value)}
                  placeholder="Nome ou sobrenome..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#1a5f7a]"
                />
                <button
                  type="submit"
                  aria-label="Buscar por autor"
                  className="px-3 py-2 rounded-lg bg-[#1a5f7a] hover:bg-[#0d3b4f] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0 inline-flex items-center justify-center"
                >
                  <Search className="w-3.5 h-3.5" />
                </button>
              </form>
              <div className="mt-2.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={exactAuthorMatch}
                    onChange={(e) => {
                      setExactAuthorMatch(e.target.checked);
                      setCurrentPage(1);
                    }}
                    className="accent-[#1a5f7a] w-3.5 h-3.5 rounded"
                  />
                  <span>Nome exato do autor</span>
                </label>
                {exactAuthorMatch && (
                  <div className="pl-5 space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={authorAcceptReversed}
                        onChange={(e) => setAuthorAcceptReversed(e.target.checked)}
                        className="accent-[#1a5f7a] w-3.5 h-3.5 rounded"
                      />
                      <span>Aceitar &ldquo;Sobrenome, Nome&rdquo;</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={authorKeepDiacritics}
                        onChange={(e) => setAuthorKeepDiacritics(e.target.checked)}
                        className="accent-[#1a5f7a] w-3.5 h-3.5 rounded"
                      />
                      <span>Considerar acentos exatos</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={authorCaseSensitive}
                        onChange={(e) => setAuthorCaseSensitive(e.target.checked)}
                        className="accent-[#1a5f7a] w-3.5 h-3.5 rounded"
                      />
                      <span>Diferenciar maiús./minús.</span>
                    </label>
                  </div>
                )}
              </div>
              {(searchField === 'author' || exactAuthorMatch) && debouncedSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setAuthorFilterInput('');
                    setSearchField('all');
                    setExactAuthorMatch(false);
                    setSearchInput('');
                    setDebouncedSearch('');
                    setCurrentPage(1);
                  }}
                  className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] underline underline-offset-2 cursor-pointer"
                >
                  Limpar busca por autor
                </button>
              )}
            </div>

            {/* Period Presets + Custom Year Range */}
            <div>
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                {t.filters.year}
              </span>
              <div className="space-y-1 text-sm mb-3">
                {[
                  { label: t.filters.anyPeriod, start: '', end: '' },
                  {
                    label: t.filters.sinceYear.replace('{{year}}', String(currentYear)),
                    start: String(currentYear),
                    end: '',
                  },
                  {
                    label: t.filters.sinceYear.replace('{{year}}', String(currentYear - 1)),
                    start: String(currentYear - 1),
                    end: '',
                  },
                  {
                    label: t.filters.sinceYear.replace('{{year}}', String(currentYear - 4)),
                    start: String(currentYear - 4),
                    end: '',
                  },
                ].map((preset) => {
                  const active = yearStart === preset.start && yearEnd === preset.end;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setRelatedTarget(null);
                        setCitedByTarget(null);
                        setYearStart(preset.start);
                        setYearEnd(preset.end);
                        setCurrentPage(1);
                      }}
                      className={`block w-full text-left px-2 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                        active
                          ? 'font-bold text-[#1a5f7a] dark:text-[#61a5c2] bg-slate-100 dark:bg-slate-800'
                          : 'text-slate-600 dark:text-slate-300 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  value={yearStart}
                  onChange={(e) => {
                    setRelatedTarget(null);
                    setCitedByTarget(null);
                    setYearStart(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder={t.filters.yearFrom}
                  min={1800}
                  max={2035}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs tabular-nums focus:outline-none focus:border-[#1a5f7a]"
                />
                <input
                  type="number"
                  value={yearEnd}
                  onChange={(e) => {
                    setRelatedTarget(null);
                    setCitedByTarget(null);
                    setYearEnd(e.target.value);
                    setCurrentPage(1);
                  }}
                  placeholder={t.filters.yearTo}
                  min={1800}
                  max={2035}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs tabular-nums focus:outline-none focus:border-[#1a5f7a]"
                />
              </div>
            </div>

            {/* Collection, OA PDF & Saved Library */}
            <div>
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                {t.filters.status}
              </span>
              <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={oaOnly}
                    onChange={(e) => {
                      setOaOnly(e.target.checked);
                      setCurrentPage(1);
                    }}
                    className="accent-[#1a5f7a] w-4 h-4 rounded"
                  />
                  <span>Apenas Acesso Aberto / PDF</span>
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={savedOnly}
                      onChange={(e) => {
                        setRelatedTarget(null);
                        setCitedByTarget(null);
                        setSavedOnly(e.target.checked);
                        if (e.target.checked) setReportedOnly(false);
                        setCurrentPage(1);
                      }}
                      className="accent-[#1a5f7a] w-4 h-4 rounded"
                    />
                    <span className="font-medium">{t.filters.savedOnly}</span>
                  </span>
                  <span className="text-xs text-slate-400 tabular-nums">({savedIds.length})</span>
                </label>
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={reportedOnly}
                      onChange={(e) => {
                        setRelatedTarget(null);
                        setCitedByTarget(null);
                        setReportedOnly(e.target.checked);
                        if (e.target.checked) setSavedOnly(false);
                        setCurrentPage(1);
                      }}
                      className="accent-rose-600 w-4 h-4 rounded"
                    />
                    <span className="font-medium">Listar todos os artigos reportados</span>
                  </span>
                  <span className="text-xs text-slate-400 tabular-nums">
                    ({untrustedArticles.length})
                  </span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showPublished}
                    onChange={(e) => {
                      setShowPublished(e.target.checked);
                      setCurrentPage(1);
                    }}
                    className="accent-[#1a5f7a] w-4 h-4 rounded"
                  />
                  <span>{t.filters.statusPublished}</span>
                </label>
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showDraft}
                    onChange={(e) => {
                      setShowDraft(e.target.checked);
                      setCurrentPage(1);
                    }}
                    className="accent-[#1a5f7a] w-4 h-4 rounded"
                  />
                  <span>{t.filters.statusDraft}</span>
                </label>
              </div>
            </div>

            {/* Organized Personal Library Labels / Folders */}
            {savedOnly && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                  Etiquetas da Biblioteca
                </span>
                <div className="space-y-1 text-xs mb-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveLabelFilter('all')}
                    className={`block w-full text-left px-2 py-1 rounded-md cursor-pointer ${
                      activeLabelFilter === 'all'
                        ? 'font-bold text-[#1a5f7a] dark:text-[#61a5c2] bg-slate-100 dark:bg-slate-800'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    Todas as pastas ({savedIds.length})
                  </button>
                  {customLabels.map((lbl) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => setActiveLabelFilter(lbl)}
                      className={`block w-full text-left px-2 py-1 rounded-md cursor-pointer ${
                        activeLabelFilter === lbl
                          ? 'font-bold text-[#1a5f7a] dark:text-[#61a5c2] bg-slate-100 dark:bg-slate-800'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={newLabelInput}
                    onChange={(e) => setNewLabelInput(e.target.value)}
                    placeholder="Nova etiqueta..."
                    className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleCreateCustomLabel}
                    className="px-2.5 py-1.5 rounded-lg bg-[#1a5f7a] text-white text-xs font-semibold cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            {/* Create Research Alert (Google Scholar Sidebar Action) */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                onClick={handleCreateAlertNow}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#1a5f7a]/40 text-[#1a5f7a] dark:text-[#61a5c2] hover:bg-sky-50 dark:hover:bg-sky-950/30 text-xs font-bold transition-colors cursor-pointer"
              >
                <BellPlus className="w-4 h-4" />
                <span>Criar alerta de pesquisa</span>
              </button>
            </div>

            {/* Popular Keywords */}
            {popularKeywords.length > 0 && (
              <div>
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-2">
                  {t.filters.keywords}
                </span>
                <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                  {popularKeywords.map(([kw, count]) => (
                    <label
                      key={kw}
                      className="flex items-center justify-between gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer py-0.5 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2]"
                    >
                      <span className="flex items-center gap-2 truncate">
                        <input
                          type="checkbox"
                          checked={selectedKeywords.includes(kw)}
                          onChange={() => {
                            setRelatedTarget(null);
                            setCitedByTarget(null);
                            setCurrentPage(1);
                            setSelectedKeywords((prev) =>
                              prev.includes(kw) ? prev.filter((item) => item !== kw) : [...prev, kw],
                            );
                          }}
                          className="accent-[#1a5f7a] w-4 h-4 rounded shrink-0"
                        />
                        <span className="truncate">{kw}</span>
                      </span>
                      <span className="text-xs text-slate-400 tabular-nums shrink-0">({count})</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Results Container */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-7 shadow-sm border border-slate-200/80 dark:border-slate-800 min-w-0">
          {/* Active Cited By / Related Graph Banner */}
          {(citedByTarget || relatedTarget) && (
            <div className="mb-4 px-4 py-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-900 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-slate-700 dark:text-slate-200">
                <span className="font-semibold text-[#1a5f7a] dark:text-[#61a5c2]">
                  {citedByTarget ? 'Artigos que citam: ' : `${t.search.relatedBanner} `}
                </span>
                <span className="font-medium italic">
                  “{(citedByTarget || relatedTarget)?.title}”
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRelatedTarget(null);
                  setCitedByTarget(null);
                  setCurrentPage(1);
                }}
                className="font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer shrink-0"
              >
                {t.search.clearRelated}
              </button>
            </div>
          )}

          {/* Results Header Toolbar */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-2.5 sm:gap-3 pb-4 mb-2 border-b border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-3">
              <p className="text-sm font-medium text-slate-600 dark:text-slate-300 tabular-nums">
                {isLoadingList
                  ? t.articles.loading
                  : `Aproximadamente ${totalMatchesDisplay.toLocaleString(locale)} resultado(s)`}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer"
                >
                  {t.filters.clear}
                </button>
              )}
            </div>

            {/* Bulk Export & Copy Bibliography Controls (.bib, .ris, .csv, ABNT/APA/LaTeX) */}
            {!isLoadingList && visibleArticles.length > 0 && (
              <div className="flex sm:flex-wrap items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 no-scrollbar max-w-full">
                <button
                  type="button"
                  onClick={() => void handleBulkCopyBibliography('abnt')}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Bibliografia (ABNT)</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleBulkCopyBibliography('apa')}
                  className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>APA</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleBulkCopyBibliography('latex')}
                  className="inline-flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>LaTeX</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCitationFile(
                      buildBulkBibtex(visibleArticles, window.location.origin),
                      'wazzimagiygg-scholar.bib',
                      'application/x-bibtex',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                  <span>{t.search.exportBibtex}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCitationFile(
                      buildBulkLatex(visibleArticles, window.location.origin),
                      'wazzimagiygg-scholar.tex',
                      'application/x-tex',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                  <span>{t.search.exportLatex}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCitationFile(
                      buildBulkRis(visibleArticles, window.location.origin),
                      'wazzimagiygg-scholar.ris',
                      'application/x-research-info-systems',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                  <span>{t.search.exportRis}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadCitationFile(
                      buildBulkCsv(visibleArticles, window.location.origin),
                      'wazzimagiygg-scholar.csv',
                      'text/csv',
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                  <span>Exportar .csv</span>
                </button>
              </div>
            )}
          </div>

          {/* WAD.08.1AY.01 Real-Time Unified Streaming Indicator */}
          {dataSource === 'unified' && debouncedSearch.length > 0 && streamingStatus && (
            <div className="my-3 px-4 py-2 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    streamingStatus.done ? 'bg-emerald-600' : 'bg-amber-500 animate-ping'
                  }`}
                />
                <span className="font-semibold">
                  {streamingStatus.done
                    ? `Busca em tempo real concluída em ${streamingStatus.total} buscadores ativos.`
                    : `Exibindo artigos em tempo real (${streamingStatus.completed.length}/${streamingStatus.total} buscadores)...`}
                </span>
              </div>
              {streamingStatus.completed.length > 0 && (
                <span className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80 truncate max-w-full">
                  Fontes: {streamingStatus.completed.join(' · ')}
                </span>
              )}
            </div>
          )}

          {/* Optional post-search satisfaction survey (visible only to moderation & bureaucrats) */}
          <SearchSatisfactionSurvey
            searchQuery={debouncedSearch}
            searchSource={dataSource}
            resultsCount={totalMatchesDisplay}
            searchCompleted={
              !savedOnly &&
              !reportedOnly &&
              debouncedSearch.trim().length > 0 &&
              !isLoadingList &&
              (dataSource !== 'unified' || !streamingStatus || streamingStatus.done)
            }
          />

          {reportedOnly && (
            <div className="my-3 px-4 py-3 rounded-xl bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 flex flex-wrap items-center justify-between gap-3 text-xs text-rose-900 dark:text-rose-200">
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-bold">
                    Listagem pública de artigos reportados ({untrustedArticles.length})
                  </strong>
                  <p className="text-rose-800/90 dark:text-rose-200/90 mt-0.5">
                    Exibindo todos os artigos reportados ou sinalizados para consulta pública. Eles
                    continuam aparecendo normalmente nos demais resultados de pesquisa.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReportedOnly(false);
                  setCurrentPage(1);
                }}
                className="px-3 min-h-[34px] rounded-lg border border-rose-300 dark:border-rose-800 bg-white dark:bg-slate-900 text-rose-800 dark:text-rose-200 font-semibold hover:bg-rose-100 dark:hover:bg-rose-950/60 cursor-pointer shrink-0"
              >
                Voltar à busca normal
              </button>
            </div>
          )}

          {(dataSource === 'scholar' || dataSource === 'scielo') && !savedOnly && !reportedOnly && (
            <div className="my-3 px-4 py-2.5 rounded-xl bg-sky-50/90 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                {dataSource === 'scholar' ? (
                  <GraduationCap className="w-4 h-4 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
                ) : (
                  <BookOpen className="w-4 h-4 text-[#1a5f7a] dark:text-[#61a5c2] shrink-0" />
                )}
                <span>
                  {dataSource === 'scholar'
                    ? scholarUsedFallback
                      ? 'Busca integrada do Google Acadêmico sincronizada com o índice federado (SciELO, Crossref, OpenAlex, Europe PMC e DOAJ).'
                      : 'Resultados diretos integrados do Google Acadêmico.'
                    : 'Busca integrada ao índice oficial SciELO (Brasil, Chile, Espanha e SciELO Livros) com links diretos e PDFs abertos.'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {dataSource === 'scholar' && (
                  <button
                    type="button"
                    onClick={() => {
                      setScholarModalInitialInput(debouncedSearch || '');
                      setScholarModalOpen(true);
                    }}
                    className="px-3 py-1 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold cursor-pointer"
                  >
                    Importar via Link / BibTeX
                  </button>
                )}
                <a
                  href={formatExternalUrl(
                    repoPortalUrl ||
                      (dataSource === 'scholar'
                        ? buildGoogleScholarExternalSearchUrl(
                            debouncedSearch,
                            searchField,
                            yearStart,
                            yearEnd,
                            languageFilter === 'all' ? 'pt-BR' : languageFilter,
                          )
                        : buildScieloExternalSearchUrl(
                            debouncedSearch,
                            languageFilter === 'all' ? 'pt-BR' : languageFilter,
                          )),
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-[#1a5f7a]/30 text-[#1a5f7a] dark:text-[#61a5c2] font-semibold hover:bg-white dark:hover:bg-slate-900"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>
                    {dataSource === 'scholar' ? 'Abrir no Google Acadêmico' : 'Abrir no SciELO'}
                  </span>
                </a>
              </div>
            </div>
          )}

          {globalError && !isLoadingList && (
            <div className="my-3 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 flex-1">
                Índice global temporariamente indisponível ({globalError}). Exibindo resultados do acervo local.
              </span>
              <button
                type="button"
                onClick={() =>
                  dispatchOpenErrorReport({
                    category: 'search',
                    errorContext: 'Busca em repositórios externos',
                    errorMessage: globalError,
                    searchQuery: debouncedSearch,
                    searchSource: dataSource,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-semibold shrink-0 transition-colors cursor-pointer"
              >
                <Bug className="w-3.5 h-3.5" />
                <span>Reportar erro</span>
              </button>
            </div>
          )}

          {isLoadingList ? (
            <div className="py-16 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400">
              <div className="w-11 h-11 rounded-full border-4 border-slate-200 dark:border-slate-700 border-t-[#1a5f7a] animate-spin mb-4" />
              <p className="text-sm">{t.articles.loading}</p>
            </div>
          ) : localError && dataSource === 'local' ? (
            <div className="py-16 text-center text-slate-600 dark:text-slate-300">
              <AlertTriangle className="w-12 h-12 text-rose-500 mx-auto mb-3 opacity-80" />
              <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-1">{t.articles.error}</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-4">{localError}</p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void loadLocalArticles()}
                  className="px-5 py-2 rounded-xl bg-[#1a5f7a] text-white text-sm font-semibold hover:bg-[#0d3b4f] transition-colors cursor-pointer"
                >
                  Tentar novamente
                </button>
                <button
                  type="button"
                  onClick={() =>
                    dispatchOpenErrorReport({
                      category: 'search',
                      errorContext: 'Busca no acervo local',
                      errorMessage: localError,
                      searchQuery: debouncedSearch,
                      searchSource: 'local',
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Bug className="w-4 h-4" />
                  <span>Reportar erro aos admins e burocratas</span>
                </button>
              </div>
            </div>
          ) : visibleArticles.length === 0 ? (
            <div className="py-16 text-center text-slate-500 dark:text-slate-400">
              {reportedOnly ? (
                <ShieldAlert className="w-12 h-12 mx-auto mb-3 opacity-40 text-rose-500" />
              ) : (
                <SearchX className="w-12 h-12 mx-auto mb-3 opacity-40" />
              )}
              <h3 className="text-lg font-bold text-slate-700 dark:text-slate-200 mb-1">
                {reportedOnly ? 'Nenhum artigo reportado encontrado' : t.articles.noResults}
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                {reportedOnly
                  ? untrustedArticles.length === 0
                    ? 'Não há artigos reportados registrados publicamente até o momento.'
                    : 'Nenhum artigo reportado corresponde aos filtros aplicados.'
                  : t.articles.notFound}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {visibleArticles.map((article) => {
                const savedRecord = libraryMap[article.id];
                const isSaved = Boolean(savedRecord);
                const readInfo = estimateReadingTime(
                  article.formattedContent || article.content || article.description,
                );
                const pubYear = getSafeYear(article.lastModified || article.createdAt || article.timestamp);
                const noteOpen = editingNoteId === article.id;
                const untrustedRecord = findUntrustedArticle(article, untrustedIndex);

                return (
                  <article
                    key={article.id}
                    className={`py-6 first:pt-4 last:pb-2 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 -mx-3 px-3 rounded-xl transition-colors ${
                      untrustedRecord ? 'border-l-4 border-rose-500 pl-4 bg-rose-50/20 dark:bg-rose-950/10' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        {/* Unboxed Scholarly Kicker Line (Zero-Pill Discipline) */}
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                          <span className="font-semibold text-[#1a5f7a] dark:text-[#61a5c2]">
                            [{getTypeLabel(article.type, locale)}]
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {article.sourceRepo ||
                              (article.isExternal ? 'Índice Global' : 'Acervo WazzimaGiygg')}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{getLanguageLabel(article.language)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{pubYear}</span>
                          {article.doi && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-[11px] break-all">DOI: {article.doi}</span>
                            </>
                          )}
                          {(article.oaPdfUrl || !article.isExternal) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                                {t.articles.openAccess}
                              </span>
                            </>
                          )}
                          {article.status === 'draft' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-amber-700 dark:text-amber-400">
                                {t.status.draft}
                              </span>
                            </>
                          )}
                        </div>

                        {/* Title */}
                        <h3 className="text-base sm:text-xl font-bold text-[#1a5f7a] dark:text-[#61a5c2] leading-snug mb-1.5 break-words">
                          <button
                            type="button"
                            onClick={() => void handleOpenArticle(article)}
                            className="text-left hover:text-[#0d3b4f] dark:hover:text-sky-300 hover:underline underline-offset-2 cursor-pointer"
                          >
                            <HighlightText text={article.title} terms={highlightTerms} />
                          </button>
                        </h3>
                      </div>

                      {/* Right Google Scholar PDF / Source column */}
                      {(article.oaPdfUrl || article.originalUrl) && (
                        <a
                          href={formatExternalUrl(article.oaPdfUrl || article.originalUrl || '')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="shrink-0 hidden sm:inline-flex items-center gap-1 text-xs font-bold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline pt-1"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>{article.oaPdfUrl ? '[PDF]' : '[HTML/DOI]'}</span>
                        </a>
                      )}
                    </div>

                    {/* Clickable Authors (Opens Google Scholar Bibliometric Profile) */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-emerald-800 dark:text-emerald-400 font-medium mb-2">
                      {article.authors.length > 0 ? (
                        article.authors.slice(0, 6).map((author, idx) => (
                          <Fragment key={`${author}-${idx}`}>
                            <button
                              type="button"
                              onClick={() => setProfileAuthor(author)}
                              title={`Ver perfil bibliométrico de ${author}`}
                              className="hover:underline cursor-pointer text-left"
                            >
                              <HighlightText text={author} terms={highlightTerms} />
                            </button>
                            {idx < Math.min(article.authors.length, 6) - 1 && (
                              <span className="text-slate-400" aria-hidden="true">
                                ,
                              </span>
                            )}
                          </Fragment>
                        ))
                      ) : (
                        <span>{t.articles.unknownAuthor}</span>
                      )}
                      {article.authors.length > 6 && (
                        <span className="text-xs text-slate-400">et al.</span>
                      )}
                      <span className="text-slate-400" aria-hidden="true">
                        —
                      </span>
                      <span className="text-xs text-slate-500 dark:text-slate-400 font-normal">
                        {article.journal || 'WazzimaGiygg Acadêmico'},{' '}
                        {formatDate(article.lastModified, locale)}
                      </span>
                    </div>

                    {/* Untrusted Warning Banner */}
                    {untrustedRecord && (
                      <UntrustedWarningBanner
                        record={untrustedRecord}
                        isAdmin={isAdmin}
                        compact
                        onManage={() => setUntrustedModalArticle(article)}
                      />
                    )}

                    {/* Abstract Snippet */}
                    {article.description && (
                      <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed mb-3 max-w-4xl">
                        <HighlightText
                          text={
                            article.description.length > 290
                              ? `${article.description.substring(0, 290)}...`
                              : article.description
                          }
                          terms={highlightTerms}
                        />
                      </p>
                    )}

                    {/* Saved Personal Labels & Notes preview */}
                    {isSaved && (savedRecord.labels.length > 0 || savedRecord.note) && (
                      <div className="mb-3 text-xs text-slate-600 dark:text-slate-400 space-y-1">
                        {savedRecord.labels.length > 0 && (
                          <div className="flex flex-wrap items-center gap-x-2">
                            <Tag className="w-3.5 h-3.5 text-[#1a5f7a] dark:text-[#61a5c2]" />
                            <span className="font-semibold">Etiquetas:</span>
                            <span>{savedRecord.labels.join(' · ')}</span>
                          </div>
                        )}
                        {savedRecord.note && (
                          <div className="flex items-start gap-2 italic">
                            <StickyNote className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                            <span>{savedRecord.note}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Collapsible Personal Note & Labels Editor */}
                    {isSaved && noteOpen && (
                      <div className="mb-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-slate-700 dark:text-slate-300">
                            Etiquetas:
                          </span>
                          {customLabels.map((lbl) => {
                            const hasLbl = savedRecord.labels.includes(lbl);
                            return (
                              <button
                                key={lbl}
                                type="button"
                                onClick={() => handleToggleArticleLabel(article.id, lbl)}
                                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                                  hasLbl
                                    ? 'bg-[#1a5f7a] text-white'
                                    : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                                }`}
                              >
                                {lbl}
                              </button>
                            );
                          })}
                        </div>
                        <textarea
                          rows={2}
                          value={savedRecord.note}
                          onChange={(e) =>
                            setLibraryMap(
                              updateSavedRecordMeta(
                                article.id,
                                { note: e.target.value },
                                libraryMap,
                              ),
                            )
                          }
                          placeholder="Escreva anotações ou fichamento pessoal sobre este artigo..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 text-xs focus:outline-none focus:border-[#1a5f7a]"
                        />
                      </div>
                    )}

                    {/* Google Scholar Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => handleToggleSave(article)}
                          className={`inline-flex items-center gap-1 font-medium transition-colors cursor-pointer ${
                            isSaved
                              ? 'text-amber-600 dark:text-amber-400 font-semibold'
                              : 'text-slate-600 dark:text-slate-300 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2]'
                          }`}
                        >
                          <Star className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
                          <span>{isSaved ? t.articles.saved : t.articles.save}</span>
                        </button>

                        {isSaved && (
                          <button
                            type="button"
                            onClick={() => setEditingNoteId(noteOpen ? null : article.id)}
                            className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] cursor-pointer"
                          >
                            <StickyNote className="w-3.5 h-3.5" />
                            <span>{noteOpen ? 'Fechar notas' : 'Etiquetas/Nota'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setCitationArticle(article)}
                          className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] transition-colors cursor-pointer"
                        >
                          <Quote className="w-3.5 h-3.5" />
                          <span>{t.actions.cite}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleQuickCopyAbnt(article)}
                          className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] transition-colors cursor-pointer"
                          title="Copiar citação ABNT instantaneamente"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar ABNT</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleQuickCopyLatex(article)}
                          className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] transition-colors cursor-pointer"
                          title="Copiar referência em LaTeX (\bibitem)"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar LaTeX</span>
                        </button>

                        {typeof article.citedByCount === 'number' &&
                          article.citedByCount > 0 &&
                          article.openAlexId && (
                            <button
                              type="button"
                              onClick={() => {
                                setRelatedTarget(null);
                                setCitedByTarget(article);
                                setCurrentPage(1);
                                window.scrollTo({ top: 240, behavior: 'smooth' });
                              }}
                              className="inline-flex items-center gap-1 font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline cursor-pointer tabular-nums"
                            >
                              <span>Citado por {article.citedByCount.toLocaleString(locale)}</span>
                            </button>
                          )}

                        <button
                          type="button"
                          onClick={() => {
                            setCitedByTarget(null);
                            setRelatedTarget(article);
                            setCurrentPage(1);
                            window.scrollTo({ top: 240, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{t.articles.related}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setQuickViewArticle(article)}
                          className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2] transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>{t.actions.view}</span>
                        </button>

                        {!article.isExternal && (
                          <button
                            type="button"
                            onClick={() => void handleOpenArticle(article)}
                            className="inline-flex items-center gap-1 font-semibold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline transition-colors cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>{t.actions.readMore}</span>
                          </button>
                        )}

                        {(article.oaPdfUrl || article.originalUrl) && (
                          <a
                            href={formatExternalUrl(article.oaPdfUrl || article.originalUrl || '')}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="sm:hidden inline-flex items-center gap-1 font-bold text-[#1a5f7a] dark:text-[#61a5c2] hover:underline"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>{article.oaPdfUrl ? '[PDF]' : '[HTML/DOI]'}</span>
                          </a>
                        )}

                        {article.originalUrl && (
                          <a
                            href={formatExternalUrl(article.originalUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:text-[#1a5f7a] dark:hover:text-[#61a5c2]"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Fonte</span>
                          </a>
                        )}

                        {isAdmin && !article.isExternal && !article.id.startsWith('gs-') && (
                          <button
                            type="button"
                            onClick={() => onNavigate({ page: 'add-article', id: article.id })}
                            className="inline-flex items-center gap-1 font-medium text-amber-800 dark:text-amber-300 hover:underline transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>{t.actions.edit}</span>
                          </button>
                        )}

                        {article.id.startsWith('gs-') && (
                          <button
                            type="button"
                            onClick={() => {
                              setImportedScholarArticles(removeImportedScholarArticle(article.id));
                              showToast('Artigo removido da vitrine importada.', 'info');
                            }}
                            className="inline-flex items-center gap-1 font-medium text-rose-700 dark:text-rose-400 hover:underline transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remover importação</span>
                          </button>
                        )}

                        {isAdmin && article.isExternal && (() => {
                          const dupInDb = findDuplicateArticle(article, firestoreDuplicateIndex);
                          if (dupInDb.isDuplicate) {
                            return (
                              <span className="inline-flex items-center gap-1 font-semibold text-slate-500 dark:text-slate-400">
                                <span>Já no BD ({dupInDb.reason})</span>
                              </span>
                            );
                          }
                          return (
                            <button
                              type="button"
                              disabled={importingId === article.id}
                              onClick={() => void handleImportSingleToDb(article)}
                              className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline transition-colors cursor-pointer disabled:opacity-50"
                            >
                              <DownloadCloud className="w-3.5 h-3.5" />
                              <span>
                                {importingId === article.id ? 'Importando...' : 'Importar para o BD'}
                              </span>
                            </button>
                          );
                        })()}

                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setUntrustedModalArticle(article)}
                            className={`inline-flex items-center gap-1 font-semibold hover:underline transition-colors cursor-pointer ${
                              untrustedRecord
                                ? 'text-rose-700 dark:text-rose-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            <span>
                              {untrustedRecord ? 'Gerenciar sinalização' : 'Sinalizar não confiável'}
                            </span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {!article.isExternal && (
                          <>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {t.articles.readTime.replace('{{min}}', String(readInfo.minutes))}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3.5 h-3.5" />
                              {(article.views || 0).toLocaleString(locale)} {t.articles.views}
                            </span>
                          </>
                        )}
                        {article.isExternal && typeof article.referencedWorksCount === 'number' && (
                          <span>{article.referencedWorksCount} referências</span>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 mt-7 pt-5 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                disabled={safeCurrentPage === 1}
                onClick={() => handlePageChange(safeCurrentPage - 1)}
                className="min-w-[40px] min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-[#1a5f7a] hover:text-white hover:border-[#1a5f7a] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer flex items-center justify-center"
              >
                «
              </button>

              {pageNumbers.startPage > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => handlePageChange(1)}
                    className="min-w-[40px] min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-[#1a5f7a] hover:text-white transition-colors cursor-pointer tabular-nums flex items-center justify-center"
                  >
                    1
                  </button>
                  {pageNumbers.startPage > 2 && <span className="px-2 text-slate-400">...</span>}
                </>
              )}

              {pageNumbers.pages.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => handlePageChange(p)}
                  className={`min-w-[40px] min-h-[40px] px-3 rounded-lg border text-sm font-medium transition-colors cursor-pointer tabular-nums flex items-center justify-center ${
                    p === safeCurrentPage
                      ? 'bg-[#1a5f7a] text-white border-[#1a5f7a]'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-[#1a5f7a] hover:text-white hover:border-[#1a5f7a]'
                  }`}
                >
                  {p}
                </button>
              ))}

              {pageNumbers.endPage < totalPages && (
                <>
                  {pageNumbers.endPage < totalPages - 1 && (
                    <span className="px-2 text-slate-400">...</span>
                  )}
                  <button
                    type="button"
                    onClick={() => handlePageChange(totalPages)}
                    className="min-w-[40px] min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-[#1a5f7a] hover:text-white transition-colors cursor-pointer tabular-nums flex items-center justify-center"
                  >
                    {totalPages}
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={safeCurrentPage === totalPages}
                onClick={() => handlePageChange(safeCurrentPage + 1)}
                className="min-w-[40px] min-h-[40px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-[#1a5f7a] hover:text-white hover:border-[#1a5f7a] disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer flex items-center justify-center"
              >
                »
              </button>
            </div>
          )}
        </div>
      </section>

      <QuickViewModal
        article={quickViewArticle}
        untrustedRecord={findUntrustedArticle(quickViewArticle, untrustedIndex)}
        isAdmin={isAdmin}
        onManageUntrusted={(art) => setUntrustedModalArticle(art)}
        onClose={() => setQuickViewArticle(null)}
        onReadFull={(art) => void handleOpenArticle(art)}
        onCite={(art) => setCitationArticle(art)}
      />

      <UntrustedArticleModal
        open={Boolean(untrustedModalArticle)}
        article={untrustedModalArticle}
        existingRecord={findUntrustedArticle(untrustedModalArticle, untrustedIndex)}
        adminEmail={user?.email}
        onClose={() => setUntrustedModalArticle(null)}
        onSave={async (record) => {
          const { syncedWithCloud } = await upsertUntrustedArticle(record, user?.email);
          showToast(
            syncedWithCloud
              ? 'Artigo sinalizado como não confiável e sincronizado!'
              : 'Artigo sinalizado como não confiável (salvo em cache local).',
            'warning',
          );
        }}
        onRemove={async (recordId) => {
          const { syncedWithCloud } = await removeUntrustedArticle(recordId, user?.email);
          showToast(
            syncedWithCloud
              ? 'Sinalização removida com sucesso!'
              : 'Sinalização removida localmente.',
            'success',
          );
        }}
      />

      <CitationModal article={citationArticle} onClose={() => setCitationArticle(null)} />

      <AdvancedSearchModal
        open={advancedOpen}
        initialYearStart={yearStart}
        initialYearEnd={yearEnd}
        onClose={() => setAdvancedOpen(false)}
        onApply={({ query: q, scope, exactAuthor: isExact, yearStart: ys, yearEnd: ye }) => {
          setCitedByTarget(null);
          setRelatedTarget(null);
          setSearchInput(q);
          setDebouncedSearch(q);
          setSearchField(scope);
          setExactAuthorMatch(Boolean(isExact));
          if (isExact) {
            const match = q.match(/author:\s*(?:"([^"]+)"|([^\s]+))/i);
            if (match) setAuthorFilterInput((match[1] || match[2] || '').trim());
          }
          setYearStart(ys);
          setYearEnd(ye);
          setCurrentPage(1);
        }}
      />

      <ResearchAlertsModal
        open={alertsOpen}
        alerts={alerts}
        localArticles={localArticles}
        currentQuery={searchInput}
        onUpdateAlerts={setAlerts}
        onRunAlertQuery={(alert) => {
          setCitedByTarget(null);
          setRelatedTarget(null);
          setSearchInput(alert.query);
          setDebouncedSearch(alert.query);
          setSearchField(alert.scope);
          setDataSource(alert.sourceMode);
          setCurrentPage(1);
        }}
        onClose={() => setAlertsOpen(false)}
      />

      <AuthorProfileModal
        authorName={profileAuthor}
        localPool={mergedSiteArticles}
        onClose={() => setProfileAuthor(null)}
        onSelectAuthor={(name) => setProfileAuthor(name)}
        onFilterLibraryByAuthor={(name) => {
          setCitedByTarget(null);
          setRelatedTarget(null);
          setSearchField('author');
          setExactAuthorMatch(true);
          setAuthorFilterInput(name);
          setSearchInput(name);
          setDebouncedSearch(name);
          setCurrentPage(1);
        }}
        onOpenLocalArticle={(targetUid) => onNavigate({ page: 'view-article', uid: targetUid })}
        onCiteArticle={(art) => setCitationArticle(art)}
      />

      <DatabaseImporterModal
        open={importerOpen}
        existingArticles={mergedSiteArticles}
        onImported={loadLocalArticles}
        onClose={() => setImporterOpen(false)}
      />

      <GoogleScholarModal
        open={scholarModalOpen}
        initialInput={scholarModalInitialInput}
        existingArticles={mergedSiteArticles}
        onImportedLocal={(updated) => setImportedScholarArticles(updated)}
        onImportedFirestore={loadLocalArticles}
        onClose={() => {
          setScholarModalOpen(false);
          setScholarModalInitialInput('');
        }}
      />

      <RobotsTxtModal
        open={robotsModalOpen}
        initialDomain={robotsModalInitialDomain}
        onClose={() => {
          setRobotsModalOpen(false);
          setRobotsModalInitialDomain('');
        }}
      />
    </main>
  );
}
