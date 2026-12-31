import {
  EXTENSION_REGISTRY,
  type AdminSystemSettings,
  type ExtensionDefinition,
  type ExtensionId,
  type ExtensionLoadDiagnostic,
} from '../types/extensions';
import { ALL_THEME_OPTIONS, isValidAppearanceTheme } from '../types/theme';
import {
  buildBulkLatex,
  buildCitations,
} from './formatters';
import {
  formatExternalUrl,
  getRuntimeLinkGuardConfig,
  normalizeRedirectPrefix,
  syncLinkGuardRuntime,
} from './linkUtils';
import {
  getContentProtectionState,
  isArchiveProxyEnvironment,
  isWikimediaEnvironment,
  syncContentProtectionRuntime,
} from './contentProtection';
import {
  buildGoogleScholarExternalSearchUrl,
  buildScieloExternalSearchUrl,
  fetchReferencesByDoi,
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
import {
  fetchGlobalScholarSuggestions,
  searchGlobalScholarWorks,
} from '../services/scholarApiService';
import {
  runDuplicateBotsOverArticles,
  scanFirestoreForDuplicates,
} from '../services/duplicateBotService';
import {
  detectGoogleScholarInput,
  parseBibtexEntries,
  resolveArticleByDoi,
} from '../services/googleScholarImportService';

export interface ExtensionCompletenessCheck {
  complete: boolean;
  verifiedCount: number;
  expectedCount: number;
  failedIds: ExtensionId[];
  reason: string | null;
}

function verifySingleExtensionRuntime(
  ext: ExtensionDefinition,
  settings: AdminSystemSettings,
  enabled: boolean,
): { ok: boolean; errorDetail?: string } {
  if (!ext.id || !ext.name || !ext.version || !ext.category) {
    return { ok: false, errorDetail: 'Metadados da extensão incompletos' };
  }

  switch (ext.id) {
    case 'ext_search_scholar':
      return typeof searchGoogleScholarIntegrated === 'function' &&
        typeof buildGoogleScholarExternalSearchUrl === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Google Acadêmico indisponível' };

    case 'ext_search_scielo':
      return typeof searchScieloArticles === 'function' &&
        typeof buildScieloExternalSearchUrl === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo SciELO indisponível' };

    case 'ext_search_openalex':
      return typeof searchGlobalScholarWorks === 'function' &&
        typeof fetchGlobalScholarSuggestions === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenAlex indisponível' };

    case 'ext_search_epmc':
      return typeof searchEuropePmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC indisponível' };

    case 'ext_search_doaj':
      return typeof searchDoajArticles === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DOAJ indisponível' };

    case 'ext_search_crossref':
      return typeof searchCrossrefWorks === 'function' &&
        typeof fetchReferencesByDoi === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Crossref indisponível' };

    case 'ext_search_arxiv':
      return typeof searchArxivPapers === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo arXiv indisponível' };

    case 'ext_search_zenodo':
      return typeof searchZenodoRecords === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo indisponível' };

    case 'ext_search_plos':
      return typeof searchPlosArticles === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PLOS indisponível' };

    case 'ext_search_hal':
      return typeof searchHalArchives === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL indisponível' };

    case 'ext_search_pubmed':
      return typeof searchPubMedArticles === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PubMed indisponível' };

    case 'ext_search_bdtd':
      return typeof searchBdtdTheses === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BDTD Brasil indisponível' };

    case 'ext_search_openaire':
      return typeof searchOpenAirePublications === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenAIRE indisponível' };

    case 'ext_search_eric':
      return typeof searchEricArticles === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ERIC indisponível' };

    case 'ext_search_datacite':
      return typeof searchDataciteWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataCite indisponível' };

    case 'ext_search_osf':
      return typeof searchOsfPreprints === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OSF Preprints indisponível' };

    case 'ext_search_lareferencia':
      return typeof searchLaReferenciaWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo LA Referencia indisponível' };

    case 'ext_search_biorxiv':
      return typeof searchBiorxivPreprints === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo bioRxiv / medRxiv indisponível' };

    case 'ext_search_elife':
      return typeof searchElifeArticles === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo eLife Sciences indisponível' };

    case 'ext_search_clinicaltrials':
      return typeof searchClinicalTrialsStudies === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ClinicalTrials.gov indisponível' };

    case 'ext_search_nasa':
      return typeof searchNasaNtrsWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA NTRS indisponível' };

    case 'ext_search_worldbank':
      return typeof searchWorldBankPapers === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Banco Mundial indisponível' };

    case 'ext_search_dryad':
      return typeof searchDryadDatasets === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Dryad indisponível' };

    case 'ext_search_pmc':
      return typeof searchPmcFullText === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PubMed Central indisponível' };

    case 'ext_search_ncbibooks':
      return typeof searchNcbiBookshelf === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NCBI Bookshelf indisponível' };

    case 'ext_search_harvard':
      return typeof searchHarvardDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Harvard Dataverse indisponível' };

    case 'ext_search_gbif':
      return typeof searchGbifLiterature === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GBIF Literature indisponível' };

    case 'ext_search_chembl':
      return typeof searchChemblDocuments === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ChEMBL indisponível' };

    case 'ext_search_undl':
      return typeof searchUnDigitalLibrary === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Biblioteca Digital da ONU indisponível' };

    case 'ext_search_mitdspace':
      return typeof searchMitDspace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MIT DSpace indisponível' };

    case 'ext_search_osti':
      return typeof searchOstiRecords === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OSTI.gov indisponível' };

    case 'ext_search_usgs':
      return typeof searchUsgsPublications === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USGS indisponível' };

    case 'ext_search_biostudies':
      return typeof searchBioStudies === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BioStudies indisponível' };

    case 'ext_search_medlineplus':
      return typeof searchMedlinePlusTopics === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MedlinePlus indisponível' };

    case 'ext_search_crossrefbooks':
      return typeof searchCrossrefBooks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Crossref Livros indisponível' };

    case 'ext_search_inspirehep':
      return typeof searchInspireHep === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo INSPIRE-HEP indisponível' };

    case 'ext_search_cinii':
      return typeof searchCiniiWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CiNii Research indisponível' };

    case 'ext_search_jstage':
      return typeof searchJstageArticles === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo J-STAGE indisponível' };

    case 'ext_search_cepal':
      return typeof searchCepalWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CEPAL / ONU indisponível' };

    case 'ext_search_unesp':
      return typeof searchUnespRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Repositório indisponível' };

    case 'ext_search_nber':
      return typeof searchNberPapers === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NBER indisponível' };

    case 'ext_search_caltechdata':
      return typeof searchCaltechData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CaltechDATA indisponível' };

    case 'ext_search_b2share':
      return typeof searchB2ShareRecords === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EUDAT B2SHARE indisponível' };

    case 'ext_search_ufmg':
      return typeof searchUfmgRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFMG Repositório indisponível' };

    case 'ext_search_ufba':
      return typeof searchUfbaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFBA Repositório indisponível' };

    case 'ext_search_ipea':
      return typeof searchIpeaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IPEA Repositório indisponível' };

    case 'ext_search_conicet':
      return typeof searchConicetDigital === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CONICET Digital indisponível' };

    case 'ext_search_borealis':
      return typeof searchBorealisDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Borealis indisponível' };

    case 'ext_search_dataversenl':
      return typeof searchDataverseNl === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataverseNL indisponível' };

    case 'ext_search_heidata':
      return typeof searchHeiData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo heiDATA indisponível' };

    case 'ext_search_tuwien':
      return typeof searchTuWienData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TU Wien Research Data indisponível' };

    case 'ext_search_uporto':
      return typeof searchUportoRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UPorto indisponível' };

    case 'ext_search_cernopendata':
      return typeof searchCernOpenData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CERN Open Data indisponível' };

    case 'ext_search_ufrj':
      return typeof searchUfrjPantheon === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFRJ Pantheon indisponível' };

    case 'ext_search_ufu':
      return typeof searchUfuRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFU Repositório indisponível' };

    case 'ext_search_ufla':
      return typeof searchUflaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFLA Repositório indisponível' };

    case 'ext_search_ufes':
      return typeof searchUfesRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFES Repositório indisponível' };

    case 'ext_search_uniandes':
      return typeof searchUniandesRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Uniandes indisponível' };

    case 'ext_search_pucp':
      return typeof searchPucpRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PUCP Repositório indisponível' };

    case 'ext_search_northwestern':
      return typeof searchNorthwesternPrism === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Northwestern Prism indisponível' };

    case 'ext_search_nyu':
      return typeof searchNyuUltraViolet === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NYU UltraViolet indisponível' };

    case 'ext_search_ulisboa':
      return typeof searchUlisboaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ULisboa indisponível' };

    case 'ext_search_upv':
      return typeof searchUpvRiuNet === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UPV RiuNet indisponível' };

    case 'ext_search_iscte':
      return typeof searchIscteRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ISCTE-IUL indisponível' };

    case 'ext_search_ufscar':
      return typeof searchUfscarRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFSCar indisponível' };

    case 'ext_search_ufjf':
      return typeof searchUfjfRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFJF indisponível' };

    case 'ext_search_udelar':
      return typeof searchUdelarColibri === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UdelaR Colibrí indisponível' };

    case 'ext_search_csuc':
      return typeof searchCsucDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CORA / CSUC indisponível' };

    case 'ext_search_qdr':
      return typeof searchQdrSyracuse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo QDR Syracuse indisponível' };

    case 'ext_search_tugraz':
      return typeof searchTuGrazRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TU Graz indisponível' };

    case 'ext_search_fau':
      return typeof searchFauOpenRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FAU OPEN indisponível' };

    case 'ext_search_ufam':
      return typeof searchUfamRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFAM TEDE indisponível' };

    case 'ext_search_ufms':
      return typeof searchUfmsRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFMS indisponível' };

    case 'ext_search_ufpa':
      return typeof searchUfpaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFPA indisponível' };

    case 'ext_search_furg':
      return typeof searchFurgRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FURG indisponível' };

    case 'ext_search_darus':
      return typeof searchDarusStuttgart === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DaRUS indisponível' };

    case 'ext_search_dataverseno':
      return typeof searchDataverseNo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataverseNO indisponível' };

    case 'ext_search_unimi':
      return typeof searchUnimiDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UniMi Dataverse indisponível' };

    case 'ext_search_ufv':
      return typeof searchUfvLocus === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFV Locus indisponível' };

    case 'ext_search_rcaap':
      return typeof searchRcaapComum === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RCAAP Comum indisponível' };

    case 'ext_search_uac':
      return typeof searchUacRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UAc Repositório indisponível' };

    case 'ext_search_utad':
      return typeof searchUtadRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UTAD Repositório indisponível' };

    case 'ext_search_osu':
      return typeof searchOsuKnowledgeBank === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Ohio State Knowledge Bank indisponível' };

    case 'ext_search_uva':
      return typeof searchUvaLibraData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UVA LibraData indisponível' };

    case 'ext_search_aussda':
      return typeof searchAussdaArchive === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo AUSSDA indisponível' };

    case 'ext_search_fzjuelich':
      return typeof searchFzJuelichData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Jülich DATA indisponível' };

    case 'ext_search_crossda':
      return typeof searchCrossdaArchive === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CROSSDA indisponível' };

    case 'ext_search_pku':
      return typeof searchPkuOpenData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PKU Open Data indisponível' };

    case 'ext_search_ifmg':
      return typeof searchIfmgRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFMG Repositório indisponível' };

    case 'ext_search_ipl':
      return typeof searchIplRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IPL Repositório indisponível' };

    case 'ext_search_ipb':
      return typeof searchIpbRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IPB Biblioteca Digital indisponível' };

    case 'ext_search_okr':
      return typeof searchOkrRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Open Knowledge Repository indisponível' };

    case 'ext_search_uottawa':
      return typeof searchUottawaResearch === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo uO Research indisponível' };

    case 'ext_search_auckland':
      return typeof searchAucklandResearch === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ResearchSpace Auckland indisponível' };

    case 'ext_search_ub':
      return typeof searchUbDiposit === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Dipòsit UB indisponível' };

    case 'ext_search_us':
      return typeof searchUsIdus === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo idUS Sevilla indisponível' };

    case 'ext_search_asu':
      return typeof searchAsuDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ASU Dataverse indisponível' };

    case 'ext_search_fiu':
      return typeof searchFiuDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FIU Dataverse indisponível' };

    case 'ext_search_penn':
      return typeof searchPennCommons === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Penn ScholarlyCommons indisponível' };

    case 'ext_search_vt':
      return typeof searchVTechWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo VTechWorks indisponível' };

    case 'ext_search_udel':
      return typeof searchUdelDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UD Dataverse indisponível' };

    case 'ext_search_nus':
      return typeof searchNusScholarBank === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ScholarBank@NUS indisponível' };

    case 'ext_search_upza':
      return typeof searchUpPretoria === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UPSpace Pretoria indisponível' };

    case 'ext_search_dut':
      return typeof searchDutOpenScholar === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenScholar DUT indisponível' };

    case 'ext_search_uibadan':
      return typeof searchUiIbadan === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UI Repository indisponível' };

    case 'ext_search_ifba':
      return typeof searchIfbaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFBA Repositório indisponível' };

    case 'ext_search_ufca':
      return typeof searchUfcaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFCA Repositório indisponível' };

    case 'ext_search_ismt':
      return typeof searchIsmtRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ISMT Repositório indisponível' };

    case 'ext_search_yale':
      return typeof searchYaleDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Yale Dataverse indisponível' };

    case 'ext_search_dartmouth':
      return typeof searchDartmouthDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Dartmouth Dataverse indisponível' };

    case 'ext_search_uoregon':
      return typeof searchUoregonBank === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Scholars\' Bank Oregon indisponível' };

    case 'ext_search_unbca':
      return typeof searchUnbCaDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNB Dataverse indisponível' };

    case 'ext_search_gupea':
      return typeof searchGupeaGothenburg === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GUPEA Gothenburg indisponível' };

    case 'ext_search_ucp':
      return typeof searchUcpRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UCP Repositório indisponível' };

    case 'ext_search_ualg':
      return typeof searchUalgSapientia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Sapientia UAlg indisponível' };

    case 'ext_search_utppa':
      return typeof searchUtpPanama === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RIDDA2 UTP indisponível' };

    case 'ext_search_unipampa':
      return typeof searchUnipampaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIPAMPA Repositório indisponível' };

    case 'ext_search_unila':
      return typeof searchUnilaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNILA DSpace indisponível' };

    case 'ext_search_adelaide':
      return typeof searchAdelaideLibrary === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Adelaide Digital Library indisponível' };

    case 'ext_search_umass':
      return typeof searchUmassScholarWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ScholarWorks@UMass indisponível' };

    case 'ext_search_wisc':
      return typeof searchWisconsinMinds === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MINDS@UW indisponível' };

    case 'ext_search_ucd':
      return typeof searchUcdRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UCD Research Repository indisponível' };

    case 'ext_search_ucc':
      return typeof searchUccCora === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CORA Cork indisponível' };

    case 'ext_search_manitoba':
      return typeof searchManitobaMspace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MSpace Manitoba indisponível' };

    case 'ext_search_uwc':
      return typeof searchUwcEtd === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UWC ETD indisponível' };

    case 'ext_search_uma':
      return typeof searchUmaDigituma === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DigitUMa Madeira indisponível' };

    case 'ext_search_ipcb':
      return typeof searchIpcbRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IPCB Repositório indisponível' };

    case 'ext_search_ifb':
      return typeof searchIfbRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFB Repositório indisponível' };

    case 'ext_search_umn':
      return typeof searchUmnConservancy === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Digital Conservancy Minnesota indisponível' };

    case 'ext_search_iuindy':
      return typeof searchIuIndyScholarWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IU Indianapolis ScholarWorks indisponível' };

    case 'ext_search_comillas':
      return typeof searchComillasRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Comillas Repositório indisponível' };

    case 'ext_search_udspace':
      return typeof searchUdSpaceRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UDSpace Delaware indisponível' };

    case 'ext_search_temple':
      return typeof searchTempleScholarShare === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Temple ScholarShare indisponível' };

    case 'ext_search_tudortmund':
      return typeof searchTuDortmundEldorado === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Eldorado TU Dortmund indisponível' };

    case 'ext_search_gmu':
      return typeof searchGmuDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Mason Dataverse indisponível' };

    case 'ext_search_ipbeja':
      return typeof searchIpbejaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IPBeja Repositório indisponível' };

    case 'ext_search_ufersa':
      return typeof searchUfersaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFERSA Repositório indisponível' };

    case 'ext_search_uepg':
      return typeof searchUepgRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UEPG indisponível' };

    case 'ext_search_ifsc':
      return typeof searchIfscRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSC Repositório indisponível' };

    case 'ext_search_ifce':
      return typeof searchIfceRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFCE Repositório indisponível' };

    case 'ext_search_dansarch':
      return typeof searchDansArchaeology === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DANS Archaeology indisponível' };

    case 'ext_search_dansssh':
      return typeof searchDansSsh === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DANS Social Sciences indisponível' };

    case 'ext_search_danslife':
      return typeof searchDansLifeSciences === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DANS Life Sciences indisponível' };

    case 'ext_search_dansphys':
      return typeof searchDansPhysicalTech === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DANS Physical & Tech indisponível' };

    case 'ext_search_mainz':
      return typeof searchMainzOpenScience === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Gutenberg Open Science indisponível' };

    case 'ext_search_giessen':
      return typeof searchGiessenJlupub === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo JLUpub Giessen indisponível' };

    case 'ext_search_ipv':
      return typeof searchIpvRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IPV Repositório indisponível' };

    case 'ext_search_pucpdatos':
      return typeof searchPucpDatos === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PUCP Datos indisponível' };

    case 'ext_search_ifap':
      return typeof searchIfapRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFAP Repositório indisponível' };

    case 'ext_search_ifms':
      return typeof searchIfmsRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFMS Repositório indisponível' };

    case 'ext_search_unibas':
      return typeof searchUnibasEdoc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo edoc.unibas.ch indisponível' };

    case 'ext_search_upc':
      return typeof searchUpcCommons === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UPCommons UPC indisponível' };

    case 'ext_search_ucalgary':
      return typeof searchUcalgaryPrism === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PRISM UCalgary indisponível' };

    case 'ext_search_wits':
      return typeof searchWitsWiredspace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo WIReDSpace Wits indisponível' };

    case 'ext_search_dalhousie':
      return typeof searchDalhousieDalspace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DalSpace Dalhousie indisponível' };

    case 'ext_search_javeriana':
      return typeof searchJaverianaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Javeriana Repositório indisponível' };

    case 'ext_search_upf':
      return typeof searchUpfRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo e-Repositori UPF indisponível' };

    case 'ext_search_uv':
      return typeof searchUvRoderic === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RODERIC Valencia indisponível' };

    case 'ext_search_aut':
      return typeof searchAutTuwhera === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Tuwhera AUT indisponível' };

    case 'ext_search_mak':
      return typeof searchMakIr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MakIR Makerere indisponível' };

    case 'ext_search_repod':
      return typeof searchRepodIcm === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RepOD ICM indisponível' };

    case 'ext_search_fiocruz':
      return typeof searchFiocruzArcaDados === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Arca Dados Fiocruz indisponível' };

    case 'ext_search_udea':
      return typeof searchUdeaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Biblioteca Digital UdeA indisponível' };

    case 'ext_search_usil':
      return typeof searchUsilRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Repositorio USIL indisponível' };

    case 'ext_search_udl':
      return typeof searchUdlRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Repositori UdL indisponível' };

    case 'ext_search_upna':
      return typeof searchUpnaAcademica === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Academica-e UPNA indisponível' };

    case 'ext_search_ual':
      return typeof searchUalRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Repositorio UAL indisponível' };

    case 'ext_search_ujaen':
      return typeof searchUjaenRuja === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RUJA Jaén indisponível' };

    case 'ext_search_ifro':
      return typeof searchIfroRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFRO Repositório indisponível' };

    case 'ext_search_ubu':
      return typeof searchUbuRiubu === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RIUBU Burgos indisponível' };

    case 'ext_search_ifpe':
      return typeof searchIfpeRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFPE Repositório indisponível' };

    case 'ext_search_ucla':
      return typeof searchUclaDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UCLA Dataverse indisponível' };

    case 'ext_search_redu':
      return typeof searchReduUnicamp === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo REDU Unicamp indisponível' };

    case 'ext_search_icarda':
      return typeof searchCgiarMelData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CGIAR MEL Data indisponível' };

    case 'ext_search_jagiellonian':
      return typeof searchJagiellonianRuj === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RUJ Jagiellonian indisponível' };

    case 'ext_search_uce':
      return typeof searchUceEcuador === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UCE DSpace indisponível' };

    case 'ext_search_bu':
      return typeof searchBostonOpenBu === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenBU Boston Univ. indisponível' };

    case 'ext_search_ucuenca':
      return typeof searchUcuencaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UCuenca DSpace indisponível' };

    case 'ext_search_espol':
      return typeof searchEspolRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ESPOL DSpace indisponível' };

    case 'ext_search_bilkent':
      return typeof searchBilkentRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Bilkent Repository indisponível' };

    case 'ext_search_konstanz':
      return typeof searchKonstanzKops === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo KOPS Konstanz indisponível' };

    case 'ext_search_quqa':
      return typeof searchQatarQspace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo QSpace Qatar Univ. indisponível' };

    case 'ext_search_huberlin':
      return typeof searchHuBerlinEdoc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo edoc HU-Berlin indisponível' };

    case 'ext_search_elte':
      return typeof searchElteEdit === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ELTE EDIT indisponível' };

    case 'ext_search_hannover':
      return typeof searchHannoverRepo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hannover Repo indisponível' };

    case 'ext_search_upatras':
      return typeof searchUpatrasNemertes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Nemertes Patras indisponível' };

    case 'ext_search_arizona':
      return typeof searchArizonaRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UA Repository indisponível' };

    case 'ext_search_upc_pe':
      return typeof searchUpcPeruRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UPC Repositório indisponível' };

    case 'ext_search_itu':
      return typeof searchItuPolen === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo POLEN ITU indisponível' };

    case 'ext_search_unc_ar':
      return typeof searchUncCordobaRdu === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RDU UNC indisponível' };

    case 'ext_search_ku_us':
      return typeof searchKuScholarWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo KU ScholarWorks indisponível' };

    case 'ext_search_aub':
      return typeof searchAubScholarWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ScholarWorks AUB indisponível' };

    case 'ext_search_unr_ar':
      return typeof searchUnrRephip === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RepHip UNR indisponível' };

    case 'ext_search_ukzn':
      return typeof searchUkznResearchSpace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ResearchSpace UKZN indisponível' };

    case 'ext_search_hacettepe':
      return typeof searchHacettepeOpenAccess === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hacettepe Open Access indisponível' };

    case 'ext_search_knust':
      return typeof searchKnustSpace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo KNUSTSpace indisponível' };

    case 'ext_search_unsaac':
      return typeof searchUnsaacRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNSAAC Repositório indisponível' };

    case 'ext_search_upch':
      return typeof searchUpchRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UPCH Cayetano Heredia indisponível' };

    case 'ext_search_strathke':
      return typeof searchStrathmoreKenya === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo SU+ Strathmore indisponível' };

    case 'ext_search_ifrr':
      return typeof searchIfrrRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFRR Repositório indisponível' };

    case 'ext_search_ntu_dr':
      return typeof searchNtuDrRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DR-NTU indisponível' };

    case 'ext_search_kyoto':
      return typeof searchKyotoKurenai === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Kyoto KURENAI indisponível' };

    case 'ext_search_ankara':
      return typeof searchAnkaraRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Ankara Open Access indisponível' };

    case 'ext_search_espe':
      return typeof searchEspeRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ESPE Repositório indisponível' };

    case 'ext_search_sun_za':
      return typeof searchStellenboschSun === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo SUNScholar indisponível' };

    case 'ext_search_unne':
      return typeof searchUnneRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNNE Repositório indisponível' };

    case 'ext_search_uu_nl':
      return typeof searchUtrechtStudentTheses === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Utrecht Theses indisponível' };

    case 'ext_search_ua_es':
      return typeof searchAlicanteRua === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RUA Alicante indisponível' };

    case 'ext_search_uib_es':
      return typeof searchUibRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UIB Repositório indisponível' };

    case 'ext_search_uva_es':
      return typeof searchValladolidUvadoc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UVaDOC Valladolid indisponível' };

    case 'ext_search_amu_pl':
      return typeof searchAmuPoznanAmur === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo AMUR Poznań indisponível' };

    case 'ext_search_uni_pe':
      return typeof searchUniPeruRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNI Repositório indisponível' };

    case 'ext_search_ntu_tw':
      return typeof searchNtuTaiwanScholars === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NTU Scholars indisponível' };

    case 'ext_search_mcmaster':
      return typeof searchMcMasterMacSphere === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MacSphere indisponível' };

    case 'ext_search_uw_edu':
      return typeof searchUwResearchWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UW ResearchWorks indisponível' };

    case 'ext_search_lincoln_nz':
      return typeof searchLincolnResearchArchive === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Lincoln Archive indisponível' };

    case 'ext_search_istanbul_tr':
      return typeof searchIstanbulOpenAccess === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Istanbul Open Access indisponível' };

    case 'ext_search_marmara_tr':
      return typeof searchMarmaraOpenAccess === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Marmara Open Access indisponível' };

    case 'ext_search_ul_ie':
      return typeof searchUlLimerickRepo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UL Limerick indisponível' };

    case 'ext_search_selcuk_tr':
      return typeof searchSelcukOpenAccess === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Selçuk Open Access indisponível' };

    case 'ext_search_nuig_ie':
      return typeof searchGalwayRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Galway Repository indisponível' };

    case 'ext_search_ucc_gh':
      return typeof searchUccGhanaSpace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UCCSpace indisponível' };

    case 'ext_search_tut_za':
      return typeof searchTutVitalRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TUT Vital indisponível' };

    case 'ext_search_cut_za':
      return typeof searchCutRepository === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CUT Repository indisponível' };

    case 'ext_search_uam_mx':
      return typeof searchUamAzcapotzalco === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zaloamati UAM indisponível' };

    case 'ext_search_uvic_ca':
      return typeof searchUvicSpace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UVicSpace indisponível' };

    case 'ext_search_uis_co':
      return typeof searchUisNoesis === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Noesis UIS indisponível' };

    case 'ext_search_udistrital':
      return typeof searchUdistritalRiud === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RIUD Distrital indisponível' };

    case 'ext_search_utn_ar':
      return typeof searchUtnRiaArgentina === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RIA UTN indisponível' };

    case 'ext_search_pucp_tesis':
      return typeof searchPucpTesis === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PUCP Tesis indisponível' };

    case 'ext_search_usm_cl':
      return typeof searchUsmChile === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USM Repositório indisponível' };

    case 'ext_search_buap_mx':
      return typeof searchBuapMexico === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BUAP Repositório indisponível' };

    case 'ext_search_reunir':
      return typeof searchUnirReunir === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Re-UNIR indisponível' };

    case 'ext_search_tec_cr':
      return typeof searchTecCostaRica === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TEC Repositório indisponível' };

    case 'ext_search_puce_ec':
      return typeof searchPuceEcuador === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PUCE Repositório indisponível' };

    case 'ext_search_utp_co':
      return typeof searchUtpColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UTP Pereira indisponível' };

    case 'ext_search_tspace_ca':
      return typeof searchTorontoTSpace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TSpace Toronto indisponível' };

    case 'ext_search_qspace_ca':
      return typeof searchQueensQSpace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo QSpace Queen’s indisponível' };

    case 'ext_search_erepo_uef':
      return typeof searchUefErepo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo eRepo UEF indisponível' };

    case 'ext_search_york_ca':
      return typeof searchYorkSpaceCa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo YorkSpace indisponível' };

    case 'ext_search_cput_za':
      return typeof searchCputEtd === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CPUT ETD indisponível' };

    case 'ext_search_unza_zm':
      return typeof searchUnzaZambia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNZA Repository indisponível' };

    case 'ext_search_udp_cl':
      return typeof searchUdpChile === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UDP Repositório indisponível' };

    case 'ext_search_unilibre':
      return typeof searchUnilibreColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Unilibre Repositório indisponível' };

    case 'ext_search_uniminuto':
      return typeof searchUniminutoColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIMINUTO indisponível' };

    case 'ext_search_unalm_pe':
      return typeof searchUnalmPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNALM La Molina indisponível' };

    case 'ext_search_ucsm_pe':
      return typeof searchUcsmPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UCSM Santa María indisponível' };

    case 'ext_search_uoc':
      return typeof searchUocOpenAccess === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo O2 UOC indisponível' };

    case 'ext_search_uni_stuttgart':
      return typeof searchStuttgartElib === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ELIB Stuttgart indisponível' };

    case 'ext_search_unipi_gr':
      return typeof searchUnipiDione === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Dione Piraeus indisponível' };

    case 'ext_search_uned_cr':
      return typeof searchUnedCostaRica === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNED Costa Rica indisponível' };

    case 'ext_search_goettingen_dv':
      return typeof searchGoettingenGroData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GRO.data Göttingen indisponível' };

    case 'ext_search_unab_co':
      return typeof searchUnabColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNAB Bucaramanga indisponível' };

    case 'ext_search_unad_co':
      return typeof searchUnadColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNAD Colômbia indisponível' };

    case 'ext_search_aueb_gr':
      return typeof searchAuebPyxida === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PYXIDA AUEB indisponível' };

    case 'ext_search_uncp_pe':
      return typeof searchUncpPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNCP Huancayo indisponível' };

    case 'ext_search_bonn_dv':
      return typeof searchBonnData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo bonndata Bonn indisponível' };

    case 'ext_search_lasalle_co':
      return typeof searchLasalleColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Ciencia Unisalle indisponível' };

    case 'ext_search_unco_ar':
      return typeof searchUncomahueRdi === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RDI UNComa indisponível' };

    case 'ext_search_icesi':
      return typeof searchIcesiColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Icesi Repositório indisponível' };

    case 'ext_search_vut_cz':
      return typeof searchVutBrno === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo VUT Brno indisponível' };

    case 'ext_search_cefetmg':
      return typeof searchCefetMg === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CEFET-MG indisponível' };

    case 'ext_search_nottingham':
      return typeof searchNottinghamRepo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Nottingham Repository indisponível' };

    case 'ext_search_uandes_cl':
      return typeof searchUandesChile === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UAndes Repositório indisponível' };

    case 'ext_search_pucrs':
      return typeof searchPucrsTede === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TEDE PUCRS indisponível' };

    case 'ext_search_ucr_cr':
      return typeof searchUcrKerwa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Kérwá UCR indisponível' };

    case 'ext_search_rodbuk':
      return typeof searchRodbukPoland === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RODBUK Cracóvia indisponível' };

    case 'ext_search_uba_ar':
      return typeof searchUbaFilo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UBA FFyL indisponível' };

    case 'ext_search_eciencia_dv':
      return typeof searchECienciaDatos === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo e-CienciaDatos indisponível' };

    case 'ext_search_esan':
      return typeof searchEsanPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ESAN Repositório indisponível' };

    case 'ext_search_sciencespo':
      return typeof searchSciencesPoData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Sciences Po Data indisponível' };

    case 'ext_search_cuhk_dv':
      return typeof searchCuhkResearchData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CUHK Research Data indisponível' };

    case 'ext_search_cip_dv':
      return typeof searchCipDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CIP Dataverse indisponível' };

    case 'ext_search_ifal_br':
      return typeof searchIfalBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFAL Repositório indisponível' };

    case 'ext_search_ufcspa_br':
      return typeof searchUfcspaBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFCSPA Repositório indisponível' };

    case 'ext_search_cifor_dv':
      return typeof searchCiforData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CIFOR Data indisponível' };

    case 'ext_search_umk_pl':
      return typeof searchUmkPoland === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UMK Repozytorium indisponível' };

    case 'ext_search_brin_dv':
      return typeof searchBrinDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BRIN Dataverse indisponível' };

    case 'ext_search_enap_br':
      return typeof searchEnapBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ENAP Repositório indisponível' };

    case 'ext_search_nycu_dv':
      return typeof searchNycuDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NYCU Dataverse indisponível' };

    case 'ext_search_lida_dv':
      return typeof searchLidaLithuania === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo LiDA Dataverse indisponível' };

    case 'ext_search_ulpgc_es':
      return typeof searchUlpgcAcceda === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo AccedaCRIS ULPGC indisponível' };

    case 'ext_search_uw_warsaw':
      return typeof searchUwWarsawPoland === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UW Repozytorium indisponível' };

    case 'ext_search_odissei_dv':
      return typeof searchOdisseiNetherlands === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ODISSEI Portal indisponível' };

    case 'ext_search_vsb_cz':
      return typeof searchVsbOstrava === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo VSB-TUO Ostrava indisponível' };

    case 'ext_search_up_cz':
      return typeof searchUpcePardubice === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UPCE Pardubice indisponível' };

    case 'ext_search_tul_cz':
      return typeof searchTulLiberec === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TUL Liberec indisponível' };

    case 'ext_search_iyte_tr':
      return typeof searchIyteIzmir === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IYTE Izmir Tech indisponível' };

    case 'ext_search_uludag_tr':
      return typeof searchUludagBursa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Bursa Uludağ indisponível' };

    case 'ext_search_mackenzie_br':
      return typeof searchMackenzieBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Mackenzie Adelpha indisponível' };

    case 'ext_search_bau_tr':
      return typeof searchBauIstanbul === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Bahçeşehir Univ. indisponível' };

    case 'ext_search_balikesir_tr':
      return typeof searchBalikesirTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Balıkesir Univ. indisponível' };

    case 'ext_search_ur_pl':
      return typeof searchUrRzeszowPoland === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UR Rzeszów indisponível' };

    case 'ext_search_kul_pl':
      return typeof searchKulLublinPoland === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo KUL Lublin indisponível' };

    case 'ext_search_p_lodz':
      return typeof searchLodzTechPoland === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Łódź Univ. of Tech. indisponível' };

    case 'ext_search_nie_dv':
      return typeof searchNieSingapore === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NIE Data Repository indisponível' };

    case 'ext_search_unesc_br':
      return typeof searchUnescBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESC Repositório indisponível' };

    case 'ext_search_ipp_pt':
      return typeof searchIppPorto === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RECIPP Porto indisponível' };

    case 'ext_search_beykoz_tr':
      return typeof searchBeykozTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Beykoz Univ. indisponível' };

    case 'ext_search_kuleuven_be':
      return typeof searchKuLeuvenBelgium === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Lirias KU Leuven indisponível' };

    case 'ext_search_uu_repo_nl':
      return typeof searchUtrechtRepoNetherlands === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Utrecht Univ. Repo indisponível' };

    case 'ext_search_gtu_tr':
      return typeof searchGtuGebzeTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GTU Gebze Tech indisponível' };

    case 'ext_search_dicle_tr':
      return typeof searchDicleTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Dicle Univ. indisponível' };

    case 'ext_search_omu_tr':
      return typeof searchOmuSamsunTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OMU Samsun indisponível' };

    case 'ext_search_comu_tr':
      return typeof searchComuCanakkaleTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo COMU Çanakkale indisponível' };

    case 'ext_search_pau_tr':
      return typeof searchPauPamukkaleTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PAU Pamukkale indisponível' };

    case 'ext_search_izu_tr':
      return typeof searchIzuIstanbulTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IZU Istanbul indisponível' };

    case 'ext_search_ihu_tr':
      return typeof searchIhuIbnHaldunTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IHU Ibn Haldun indisponível' };

    case 'ext_search_ipsantarem_pt':
      return typeof searchIpSantaremPortugal === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IPSantarém Repositório indisponível' };

    case 'ext_search_cut_cy':
      return typeof searchKtisisCutCyprus === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Ktisis CUT indisponível' };

    case 'ext_search_unlu_ar':
      return typeof searchUnluLujanArgentina === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNLu Luján indisponível' };

    case 'ext_search_btu_tr':
      return typeof searchBtuBursaTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Bursa Tech Univ. indisponível' };

    case 'ext_search_bartin_tr':
      return typeof searchBartinTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Bartın Univ. indisponível' };

    case 'ext_search_uskudar_tr':
      return typeof searchUskudarTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Üsküdar Univ. indisponível' };

    case 'ext_search_usak_tr':
      return typeof searchUsakTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Uşak Univ. indisponível' };

    case 'ext_search_sinop_tr':
      return typeof searchSinopTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Sinop Univ. indisponível' };

    case 'ext_search_erzurum_tr':
      return typeof searchErzurumTechTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Erzurum Tech Univ. indisponível' };

    case 'ext_search_ohu_tr':
      return typeof searchOhuNigdeTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Ömer Halisdemir Univ. indisponível' };

    case 'ext_search_adnan_tr':
      return typeof searchAdnanMenderesTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Aydın Adnan Menderes indisponível' };

    case 'ext_search_cankiri_tr':
      return typeof searchCankiriKaratekinTurkey === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Çankırı Karatekin indisponível' };

    case 'ext_search_utk_us':
      return typeof searchUtkTraceUsa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TRACE Tennessee indisponível' };

    case 'ext_search_unimelb_au':
      return typeof searchUnimelbMinervaAustralia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Minerva Access Melbourne indisponível' };

    case 'ext_search_ucs_br':
      return typeof searchUcsBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UCS Repositório indisponível' };

    case 'ext_search_ibict_br':
      return typeof searchIbictRidiBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RIDI IBICT indisponível' };

    case 'ext_search_ifrj_br':
      return typeof searchIfrjBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFRJ Repositório indisponível' };

    case 'ext_search_uniube_br':
      return typeof searchUniubeBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Uniube Repositório indisponível' };

    case 'ext_search_adattar_hu':
      return typeof searchAdattarDebrecenHungary === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Adattár Debrecen indisponível' };

    case 'ext_search_emu_ee':
      return typeof searchEmuEstonia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMU DSpace indisponível' };

    case 'ext_search_najah_ps':
      return typeof searchAnNajahPalestine === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo An-Najah Repo indisponível' };

    case 'ext_search_bracu_bd':
      return typeof searchBracUnivBangladesh === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BRAC Univ. Repo indisponível' };

    case 'ext_search_nsu_bd':
      return typeof searchNorthSouthBangladesh === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo North South Univ. indisponível' };

    case 'ext_search_univen_za':
      return typeof searchUnivenSouthAfrica === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UniVen DSpace indisponível' };

    case 'ext_search_jpl_dv':
      return typeof searchNasaJplDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA JPL Open Repository indisponível' };

    case 'ext_search_whoi_dv':
      return typeof searchMblwhoiDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MBLWHOI Library Dataverse indisponível' };

    case 'ext_search_csda_dv':
      return typeof searchCsdaCzechDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CSDA Dataverse indisponível' };

    case 'ext_search_adp_dv':
      return typeof searchAdpSloveniaDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ADP Dataverse indisponível' };

    case 'ext_search_lv_dv':
      return typeof searchDataverseLatvia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataverseLV indisponível' };

    case 'ext_search_cidacs_dv':
      return typeof searchCidacsBrazilDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CIDACS Dataverse indisponível' };

    case 'ext_search_ofd_dv':
      return typeof searchOpenForestDataPoland === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Open Forest Data indisponível' };

    case 'ext_search_issda_dv':
      return typeof searchIssdaIrelandDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ISSDA Dataverse indisponível' };

    case 'ext_search_datadoi_dv':
      return typeof searchDataDoiEstonia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DATADOI indisponível' };

    case 'ext_search_ua_dv':
      return typeof searchDataverseUkraine === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataverseUA indisponível' };

    case 'ext_search_hkust_dv':
      return typeof searchHkustDataSpace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataSpace@HKUST indisponível' };

    case 'ext_search_iit_dv':
      return typeof searchIitItalyDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IIT Dataverse indisponível' };

    case 'ext_search_vtti_dv':
      return typeof searchVttiUsaDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo VTTI Dataverse indisponível' };

    case 'ext_search_rsu_dv':
      return typeof searchRsuLatviaDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RSU Dataverse indisponível' };

    case 'ext_search_uwyo_dv':
      return typeof searchWyomingDataRepo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Wyoming Data Repository indisponível' };

    case 'ext_search_ipgp_dv':
      return typeof searchIpgpFranceDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IPGP Research Collection indisponível' };

    case 'ext_search_bsc_dv':
      return typeof searchBscSpainDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BSC Dataverse indisponível' };

    case 'ext_search_rda_unr_dv':
      return typeof searchRdaUnrArgentinaDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RDA-UNR Dataverse indisponível' };

    case 'ext_search_dare_uol_dv':
      return typeof searchDareOldenburgGermany === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DARE Oldenburg indisponível' };

    case 'ext_search_soildata_dv':
      return typeof searchSoilDataMapBiomasBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo SoilData MapBiomas indisponível' };

    case 'ext_search_datice_dv':
      return typeof searchDaticeIcelandDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DATICE indisponível' };

    case 'ext_search_datapb_dv':
      return typeof searchDataPbUfpbBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataPB UFPB indisponível' };

    case 'ext_search_polen_fccn_dv':
      return typeof searchPolenDataHubPortugal === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo POLEN DataHub FCCN indisponível' };

    case 'ext_search_resiliencia_cl_dv':
      return typeof searchResilienciaChileDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Datos para Resiliencia indisponível' };

    case 'ext_search_lore_list_dv':
      return typeof searchLoreListLuxembourg === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo LORE LIST indisponível' };

    case 'ext_search_uw_dane_dv':
      return typeof searchDaneBadawczeUwPoland === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Dane Badawcze UW indisponível' };

    case 'ext_search_datasets_up_dv':
      return typeof searchDatasetsUpPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DatasetsUP indisponível' };

    case 'ext_search_polyu_dv':
      return typeof searchPolyuHongKongDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PolyU Data indisponível' };

    case 'ext_search_dados_ipb_dv':
      return typeof searchDadosIpbPortugal === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DADOS IPB indisponível' };

    case 'ext_search_fgv_dv':
      return typeof searchFgvBrazilDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FGV Dataverse indisponível' };

    case 'ext_search_deic_dv':
      return typeof searchDeicDenmarkDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DeiC Dataverse indisponível' };

    case 'ext_search_ifdc_dv':
      return typeof searchIfdcUsaDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFDC Dataverse indisponível' };

    case 'ext_search_mincultura_dv':
      return typeof searchMinCulturaColombiaDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MinCultura Artes indisponível' };

    case 'ext_search_usach_dv':
      return typeof searchUsachChileDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USACH Datos indisponível' };

    case 'ext_search_uff_br':
      return typeof searchUffBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UFF indisponível' };

    case 'ext_search_uneb_br':
      return typeof searchUnebBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Saber Aberto UNEB indisponível' };

    case 'ext_search_stj_br':
      return typeof searchStjBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BDJur STJ indisponível' };

    case 'ext_search_uniceub_br':
      return typeof searchUniceubBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UniCEUB indisponível' };

    case 'ext_search_unifran_br':
      return typeof searchUnifranBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNIFRAN indisponível' };

    case 'ext_search_unit_br':
      return typeof searchUnitBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenRIT UNIT indisponível' };

    case 'ext_search_idp_br':
      return typeof searchIdpBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI IDP indisponível' };

    case 'ext_search_mpeg_br':
      return typeof searchMuseuGoeldiBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Museu Goeldi indisponível' };

    case 'ext_search_unicap_br':
      return typeof searchUnicapBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TEDE UNICAP indisponível' };

    case 'ext_search_stf_br':
      return typeof searchStfBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Biblioteca Digital STF indisponível' };

    case 'ext_search_uvv_br':
      return typeof searchUvvBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UVV indisponível' };

    case 'ext_search_uern_br':
      return typeof searchUernBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UERN indisponível' };

    case 'ext_search_embrapa_redape_dv':
      return typeof searchEmbrapaRedapeBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Redape Embrapa indisponível' };

    case 'ext_search_ifpr_br':
      return typeof searchIfprBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI IFPR indisponível' };

    case 'ext_search_mpf_br':
      return typeof searchMpfBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BD MPF indisponível' };

    case 'ext_search_sgb_br':
      return typeof searchSgbCprmBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RIGeo SGB/CPRM indisponível' };

    case 'ext_search_uepb_br':
      return typeof searchUepbBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UEPB indisponível' };

    case 'ext_search_unifoa_br':
      return typeof searchUnifoaBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UniFOA indisponível' };

    case 'ext_search_uergs_br':
      return typeof searchUergsBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UERGS indisponível' };

    case 'ext_search_cetem_br':
      return typeof searchCetemMineralisBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Mineralis CETEM indisponível' };

    case 'ext_search_ibict_repo_br':
      return typeof searchIbictRepoBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI IBICT indisponível' };

    case 'ext_search_tjmg_br':
      return typeof searchTjmgBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BD TJMG indisponível' };

    case 'ext_search_cefetrj_br':
      return typeof searchCefetRjBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI CEFET-RJ indisponível' };

    case 'ext_search_unespar_br':
      return typeof searchUnesparBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNESPAR indisponível' };

    case 'ext_search_uenp_br':
      return typeof searchUenpBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UENP indisponível' };

    case 'ext_search_unimontes_br':
      return typeof searchUnimontesBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Unimontes indisponível' };

    case 'ext_search_ucsal_br':
      return typeof searchUcsalBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UCSAL indisponível' };

    case 'ext_search_ufopa_br':
      return typeof searchUfopaBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UFOPA indisponível' };

    case 'ext_search_unialfa_br':
      return typeof searchUnialfaBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNIALFA indisponível' };

    case 'ext_search_cesupa_br':
      return typeof searchCesupaBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI CESUPA indisponível' };

    case 'ext_search_cetesb_br':
      return typeof searchCetesbBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI CETESB indisponível' };

    case 'ext_search_unifev_br':
      return typeof searchUnifevBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNIFEV indisponível' };

    case 'ext_search_metodista_br':
      return typeof searchMetodistaBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Metodista indisponível' };

    case 'ext_search_univasf_br':
      return typeof searchUnivasfBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNIVASF indisponível' };

    case 'ext_search_unimar_br':
      return typeof searchUnimarBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNIMAR indisponível' };

    case 'ext_search_iz_sp_br':
      return typeof searchIzSpBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI IZ-SP indisponível' };

    case 'ext_search_iac_br':
      return typeof searchIacSpBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI IAC indisponível' };

    case 'ext_search_uemg_br':
      return typeof searchUemgBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UEMG indisponível' };

    case 'ext_search_trt12_br':
      return typeof searchTrt12Brazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BD TRT-12 indisponível' };

    case 'ext_search_ifes_br':
      return typeof searchIfesBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI IFES indisponível' };

    case 'ext_search_uscs_br':
      return typeof searchUscsBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI USCS indisponível' };

    case 'ext_search_puccamp_br':
      return typeof searchPucCampinasBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI PUC-Campinas indisponível' };

    case 'ext_search_domhelder_br':
      return typeof searchDomHelderBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Dom Helder indisponível' };

    case 'ext_search_tjpa_br':
      return typeof searchTjpaBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BD TJPA indisponível' };

    case 'ext_search_depositadados_dv':
      return typeof searchDepositaDadosBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Deposita Dados IBICT indisponível' };

    case 'ext_search_unemat_br':
      return typeof searchUnematBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNEMAT indisponível' };

    case 'ext_search_ufg_rdp_dv':
      return typeof searchUfgRdpBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RDP UFG indisponível' };

    case 'ext_search_lattesdata_dv':
      return typeof searchLattesDataBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo LattesData CNPq indisponível' };

    case 'ext_search_ifto_br':
      return typeof searchIftoBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI IFTO indisponível' };

    case 'ext_search_iris_paho':
      return typeof searchIrisPaho === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IRIS OPAS/OMS indisponível' };

    case 'ext_search_udesc_br':
      return typeof searchUdescBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UDESC indisponível' };

    case 'ext_search_inep_riep_br':
      return typeof searchInepRiepBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RIEP INEP indisponível' };

    case 'ext_search_usb_co':
      return typeof searchUsbColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BD USB indisponível' };

    case 'ext_search_uniatlantico_co':
      return typeof searchUniatlanticoColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Uniatlántico indisponível' };

    case 'ext_search_ubi_pt':
      return typeof searchUbiPortugal === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo uBibliorum UBI indisponível' };

    case 'ext_search_ipleiria_pt':
      return typeof searchIpleiriaPortugal === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IC-Online IPLeiria indisponível' };

    case 'ext_search_up_mz':
      return typeof searchUpMaputoMozambique === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UP Maputo indisponível' };

    case 'ext_search_unbosque_co':
      return typeof searchUnBosqueColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Univ. El Bosque indisponível' };

    case 'ext_search_unicordoba_co':
      return typeof searchUniCordobaColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Univ. de Córdoba indisponível' };

    case 'ext_search_ut_co':
      return typeof searchUtTolimaColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Univ. del Tolima indisponível' };

    case 'ext_search_ucn_co':
      return typeof searchUcnColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UCN indisponível' };

    case 'ext_search_ucaldas_co':
      return typeof searchUCaldasColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Univ. de Caldas indisponível' };

    case 'ext_search_cgu_br':
      return typeof searchCguBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Base de Conhecimento CGU indisponível' };

    case 'ext_search_esp_mg_br':
      return typeof searchEspMgBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI ESP-MG indisponível' };

    case 'ext_search_unfv_pe':
      return typeof searchUnfvPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNFV indisponível' };

    case 'ext_search_upeu_pe':
      return typeof searchUpeuPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UPeU indisponível' };

    case 'ext_search_unap_pe':
      return typeof searchUnapPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNAP Puno indisponível' };

    case 'ext_search_unjbg_pe':
      return typeof searchUnjbgPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNJBG Tacna indisponível' };

    case 'ext_search_unc_pe':
      return typeof searchUncPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNC Cajamarca indisponível' };

    case 'ext_search_uss_cl':
      return typeof searchUssChile === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI USS indisponível' };

    case 'ext_search_unsch_pe':
      return typeof searchUnschPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNSCH Ayacucho indisponível' };

    case 'ext_search_rpsico_ar':
      return typeof searchRpsicoArgentina === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RPSico UNMdP indisponível' };

    case 'ext_search_unamad_pe':
      return typeof searchUnamadPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNAMAD indisponível' };

    case 'ext_search_unj_pe':
      return typeof searchUnjPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNJ Jaén indisponível' };

    case 'ext_search_trt3_br':
      return typeof searchTrt3Brazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BD TRT-3 indisponível' };

    case 'ext_search_camara_br':
      return typeof searchCamaraDeputadosBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BD Câmara dos Deputados indisponível' };

    case 'ext_search_umng_co':
      return typeof searchUmngColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UMNG indisponível' };

    case 'ext_search_iteso_mx':
      return typeof searchItesoMexico === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo REI ITESO indisponível' };

    case 'ext_search_utem_cl':
      return typeof searchUtemChile === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UTEM indisponível' };

    case 'ext_search_unica_pe':
      return typeof searchUnicaPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNICA Ica indisponível' };

    case 'ext_search_elpoli_co':
      return typeof searchElPoliColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI El Poli indisponível' };

    case 'ext_search_udca_co':
      return typeof searchUdcaColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI U.D.C.A indisponível' };

    case 'ext_search_usco_co':
      return typeof searchUscoColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI USCO indisponível' };

    case 'ext_search_unamba_pe':
      return typeof searchUnambaPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNAMBA Apurímac indisponível' };

    case 'ext_search_udh_pe':
      return typeof searchUdhPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UDH Huánuco indisponível' };

    case 'ext_search_unju_ar':
      return typeof searchUnjuArgentina === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNJu Jujuy indisponível' };

    case 'ext_search_ufam_br':
      return typeof searchUfamBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RIU UFAM indisponível' };

    case 'ext_search_uea_br':
      return typeof searchUeaBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UEA indisponível' };

    case 'ext_search_uemasul_br':
      return typeof searchUemasulBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UEMASUL indisponível' };

    case 'ext_search_ucp_co':
      return typeof searchUcpColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UCP Pereira indisponível' };

    case 'ext_search_ces_co':
      return typeof searchCesColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI CES Medellín indisponível' };

    case 'ext_search_umariana_co':
      return typeof searchUMarianaColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Univ. Mariana indisponível' };

    case 'ext_search_ean_co':
      return typeof searchEanColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Univ. EAN indisponível' };

    case 'ext_search_uniquindio_co':
      return typeof searchUniquindioColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BD Uniquindío indisponível' };

    case 'ext_search_unibague_co':
      return typeof searchUnibagueColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Unibagué indisponível' };

    case 'ext_search_untumbes_pe':
      return typeof searchUntumbesPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNTumbes indisponível' };

    case 'ext_search_ucundinamarca_co':
      return typeof searchUcundinamarcaColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UCundinamarca indisponível' };

    case 'ext_search_uwiener_pe':
      return typeof searchUwienerPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Univ. Wiener indisponível' };

    case 'ext_search_pmgo_br':
      return typeof searchPmgoBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DSpace PMGO indisponível' };

    case 'ext_search_cmmg_br':
      return typeof searchCmmgBrazil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI CMMG indisponível' };

    case 'ext_search_ucacue_ec':
      return typeof searchUcacueEcuador === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UCACUE indisponível' };

    case 'ext_search_uah_cl':
      return typeof searchUahChile === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UAH indisponível' };

    case 'ext_search_uabc_mx':
      return typeof searchUabcMexico === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UABC indisponível' };

    case 'ext_search_up_mx':
      return typeof searchUpMexico === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Scripta UP indisponível' };

    case 'ext_search_uarm_pe':
      return typeof searchUarmPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UARM indisponível' };

    case 'ext_search_uv_mx':
      return typeof searchUvMexico === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CDigital UV indisponível' };

    case 'ext_search_udem_mx':
      return typeof searchUdemMexico === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UDEM indisponível' };

    case 'ext_search_ibero_mx':
      return typeof searchIberoMexico === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI IBERO indisponível' };

    case 'ext_search_utn_cr':
      return typeof searchUtnCostaRica === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UTN Costa Rica indisponível' };

    case 'ext_search_uniclaretiana_co':
      return typeof searchUniclaretianaColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Uniclaretiana indisponível' };

    case 'ext_search_ufsj_br':
      return typeof searchUfsjBrasil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UFSJ indisponível' };

    case 'ext_search_unifal_br':
      return typeof searchUnifalBrasil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNIFAL-MG indisponível' };

    case 'ext_search_urosario_co':
      return typeof searchUrosarioColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Univ. del Rosario indisponível' };

    case 'ext_search_udec_cl':
      return typeof searchUdecChile === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UdeC indisponível' };

    case 'ext_search_unas_pe':
      return typeof searchUnasPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNAS indisponível' };

    case 'ext_search_ujat_mx':
      return typeof searchUjatMexico === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UJAT indisponível' };

    case 'ext_search_uft_cl':
      return typeof searchUftChile === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UFT indisponível' };

    case 'ext_search_uvm_cl':
      return typeof searchUvmChile === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UVM indisponível' };

    case 'ext_search_unlz_ar':
      return typeof searchUnlzArgentina === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNLZ indisponível' };

    case 'ext_search_unah_pe':
      return typeof searchUnahPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNAH indisponível' };

    case 'ext_search_unse_ar':
      return typeof searchUnseArgentina === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNSE indisponível' };

    case 'ext_search_ucentral_cl':
      return typeof searchUcentralChile === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UCentral indisponível' };

    case 'ext_search_uji_es':
      return typeof searchUjiEspanha === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Repositori UJI indisponível' };

    case 'ext_search_upct_es':
      return typeof searchUpctEspanha === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UPCT indisponível' };

    case 'ext_search_unileon_es':
      return typeof searchUnileonEspanha === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BULERIA ULE indisponível' };

    case 'ext_search_uct_pe':
      return typeof searchUctPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UCT indisponível' };

    case 'ext_search_umh_es':
      return typeof searchUmhEspanha === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UMH indisponível' };

    case 'ext_search_zamorano_hn':
      return typeof searchZamoranoHonduras === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BD Zamorano indisponível' };

    case 'ext_search_unae_ec':
      return typeof searchUnaeEquador === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNAE indisponível' };

    case 'ext_search_uees_ec':
      return typeof searchUeesEquador === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UEES indisponível' };

    case 'ext_search_ort_uy':
      return typeof searchOrtUruguai === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RAD ORT indisponível' };

    case 'ext_search_ucjc_es':
      return typeof searchUcjcEspanha === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UCJC indisponível' };

    case 'ext_search_upec_ec':
      return typeof searchUpecEquador === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UPEC indisponível' };

    case 'ext_search_unaj_pe':
      return typeof searchUnajPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNAJ indisponível' };

    case 'ext_search_alicia_pe':
      return typeof searchAliciaPeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ALICIA CONCYTEC indisponível' };

    case 'ext_search_rraae_ec':
      return typeof searchRraaeEquador === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RRAAE CEDIA indisponível' };

    case 'ext_search_duzce_tr':
      return typeof searchDuzceTurquia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Düzce Open Access indisponível' };

    case 'ext_search_helsinki_fi':
      return typeof searchHelsinkiFinlandia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HELDA Helsinki indisponível' };

    case 'ext_search_gatech_us':
      return typeof searchGeorgiaTechUsa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo SMARTech Georgia Tech indisponível' };

    case 'ext_search_suny_us':
      return typeof searchSunyUsa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo SOAR SUNY indisponível' };

    case 'ext_search_usherbrooke_ca':
      return typeof searchUsherbrookeCanada === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Savoirs UdeS indisponível' };

    case 'ext_search_kastamonu_tr':
      return typeof searchKastamonuTurquia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Kastamonu Open Access indisponível' };

    case 'ext_search_sua_tz':
      return typeof searchSuaTanzania === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo SUAIRE indisponível' };

    case 'ext_search_ege_tr':
      return typeof searchEgeTurquia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Ege Open Access indisponível' };

    case 'ext_search_baskent_tr':
      return typeof searchBaskentTurquia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Başkent Open Access indisponível' };

    case 'ext_search_karabuk_tr':
      return typeof searchKarabukTurquia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Karabük Open Access indisponível' };

    case 'ext_search_up_br':
      return typeof searchUpPositivoBrasil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Universidade Positivo indisponível' };

    case 'ext_search_cgspace_global':
      return typeof searchCgspaceCgiar === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CGSpace CGIAR indisponível' };

    case 'ext_search_necmettin_tr':
      return typeof searchNecmettinTurquia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Necmettin Erbakan Open Access indisponível' };

    case 'ext_search_une_pe':
      return typeof searchUnePeru === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNE La Cantuta indisponível' };

    case 'ext_search_ufs_za':
      return typeof searchUfsAfricaDoSul === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo KovsieScholar UFS indisponível' };

    case 'ext_search_utadeo_co':
      return typeof searchUtadeoColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Expeditio UTadeo indisponível' };

    case 'ext_search_uan_co':
      return typeof searchUanColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UAN indisponível' };

    case 'ext_search_ugc_co':
      return typeof searchUgcColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UGC indisponível' };

    case 'ext_search_poligran_co':
      return typeof searchPoligranColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Alejandría PoliGran indisponível' };

    case 'ext_search_kent_tr':
      return typeof searchKentTurquia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo İstanbul Kent Open Access indisponível' };

    case 'ext_search_unimayor_co':
      return typeof searchUnimayorColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Unimayor Cauca indisponível' };

    case 'ext_search_ucn_cl':
      return typeof searchUcnChile === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UCN Chile indisponível' };

    case 'ext_search_ufv_locus_br':
      return typeof searchUfvLocusBrasil === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo LOCUS UFV indisponível' };

    case 'ext_search_sibdi_ucr_cr':
      return typeof searchSibdiUcrCostaRica === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo SIBDI UCR indisponível' };

    case 'ext_search_uja_es':
      return typeof searchUjaEspanha === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CREA UJA indisponível' };

    case 'ext_search_nu_kz':
      return typeof searchNuCazaquistao === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NUR Nazarbayev Univ. indisponível' };

    case 'ext_search_gelisim_tr':
      return typeof searchGelisimTurquia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo İstanbul Gelişim Open Access indisponível' };

    case 'ext_search_umecit_pa':
      return typeof searchUmecitPanama === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UMECIT indisponível' };

    case 'ext_search_ulacit_cr':
      return typeof searchUlacitCostaRica === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI ULACIT indisponível' };

    case 'ext_search_lasallista_co':
      return typeof searchLasallistaColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Unilasallista indisponível' };

    case 'ext_search_udb_sv':
      return typeof searchUdbElSalvador === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RD UDB indisponível' };

    case 'ext_search_fenerbahce_tr':
      return typeof searchFenerbahceTurquia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Fenerbahçe Univ. Open Access indisponível' };

    case 'ext_search_unac_co':
      return typeof searchUnacColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNAC indisponível' };

    case 'ext_search_uamerica_co':
      return typeof searchUamericaColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UAmérica indisponível' };

    case 'ext_search_missouri_us':
      return typeof searchMissouriEua === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MOspace Univ. of Missouri indisponível' };

    case 'ext_search_acu_au':
      return typeof searchAcuAustralia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ACU Research Bank indisponível' };

    case 'ext_search_iica_org':
      return typeof searchIicaAmericas === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI IICA indisponível' };

    case 'ext_search_tu_darmstadt_de':
      return typeof searchTuDarmstadtAlemanha === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TUprints TU Darmstadt indisponível' };

    case 'ext_search_radboud_theses_nl':
      return typeof searchRadboudThesesHolanda === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Radboud Univ. Theses indisponível' };

    case 'ext_search_cimmyt_org':
      return typeof searchCimmytInternacional === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CIMMYT Repository indisponível' };

    case 'ext_search_viu_ca':
      return typeof searchViuCanada === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo VIURRSpace indisponível' };

    case 'ext_search_ouc_cy':
      return typeof searchOucChipre === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Kypseli OUC indisponível' };

    case 'ext_search_lakehead_ca':
      return typeof searchLakeheadCanada === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Knowledge Commons Lakehead indisponível' };

    case 'ext_search_uop_gr':
      return typeof searchUopGrecia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Amitos UoP indisponível' };

    case 'ext_search_unimeta_co':
      return typeof searchUnimetaColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI Unimeta indisponível' };

    case 'ext_search_kapadokya_tr':
      return typeof searchKapadokyaTurquia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Kapadokya Open Access indisponível' };

    case 'ext_search_ticaret_tr':
      return typeof searchTicaretTurquia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo İstanbul Ticaret Open Access indisponível' };

    case 'ext_search_uminho_pt_dv':
      return typeof searchUminhoPortugalDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataRepositorium UMinho indisponível' };

    case 'ext_search_epfl_ch':
      return typeof searchEpflSuica === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Infoscience EPFL indisponível' };

    case 'ext_search_aalto_fi':
      return typeof searchAaltoFinlandia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Aaltodoc Aalto indisponível' };

    case 'ext_search_utb_ec':
      return typeof searchUtbEquador === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DSpace UTB indisponível' };

    case 'ext_search_utc_ec':
      return typeof searchUtcEquador === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UTC indisponível' };

    case 'ext_search_upse_ec':
      return typeof searchUpseEquador === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UPSE indisponível' };

    case 'ext_search_uclv_cu':
      return typeof searchUclvCuba === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DSpace UCLV indisponível' };

    case 'ext_search_ueb_ec':
      return typeof searchUebEquador === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DSpace UEB indisponível' };

    case 'ext_search_unitec_hn':
      return typeof searchUnitecHonduras === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI UNITEC indisponível' };

    case 'ext_search_fuc_co':
      return typeof searchFucColombia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RI FUCS indisponível' };

    case 'ext_search_hsu_de':
      return typeof searchHsuAlemanha === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenHSU indisponível' };

    case 'ext_search_ibict_pesq_br_dv':
      return typeof searchIbictPesquisasBrasilDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IBICT Repositório de Pesquisas indisponível' };

    case 'ext_search_redcol_co_vf':
      return typeof searchRedcolColombiaVufind === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RedCol Minciencias indisponível' };

    case 'ext_search_arp_hu_dv':
      return typeof searchArpHungriaDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ARP Research Data indisponível' };

    case 'ext_search_caltech_authors_us_inv':
      return typeof searchCaltechAuthorsInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CaltechAUTHORS indisponível' };

    case 'ext_search_uchicago_us_inv':
      return typeof searchUchicagoInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Knowledge@UChicago indisponível' };

    case 'ext_search_tudodata_de_dv':
      return typeof searchTudodataDortmundDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TUDOdata TU Dortmund indisponível' };

    case 'ext_search_berkeley_us_dv':
      return typeof searchBerkeleyDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UC Berkeley Library Dataverse indisponível' };

    case 'ext_search_trr170_de_dv':
      return typeof searchTrr170PlanetaryDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TRR170-DB Planetary Data indisponível' };

    case 'ext_search_uliege_be_dv':
      return typeof searchUliegeDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ULiège Open Data indisponível' };

    case 'ext_search_muenster_de_inv':
      return typeof searchMuensterInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataStore Münster indisponível' };

    case 'ext_search_unive_it_dv':
      return typeof searchUniveVeneziaDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Ca’ Foscari Venezia Datarepository indisponível' };

    case 'ext_search_cesa_co_dv':
      return typeof searchCesaColombiaDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CESA Datos Académicos indisponível' };

    case 'ext_search_oasisbr_vf':
      return typeof searchOasisbrBrasilVufind === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Oasisbr IBICT indisponível' };

    case 'ext_search_rogue_scholar_inv':
      return typeof searchRogueScholarInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Rogue Scholar indisponível' };

    case 'ext_search_cern_repo_inv':
      return typeof searchCernRepositoryInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CERN Scientific Repository indisponível' };

    case 'ext_search_icimod_himaldoc_inv':
      return typeof searchIcimodHimaldocInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HIMALDOC ICIMOD indisponível' };

    case 'ext_search_hcommons_works_inv':
      return typeof searchHcommonsWorksInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Knowledge Commons Works indisponível' };

    case 'ext_search_unesco_openscience_inv':
      return typeof searchUnescoOpenScienceInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESCO Open Science indisponível' };

    case 'ext_search_materialscloud_ch_inv':
      return typeof searchMaterialsCloudInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Materials Cloud Archive indisponível' };

    case 'ext_search_taltech_ee_inv':
      return typeof searchTaltechEstoniaInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo TalTech Data Repository indisponível' };

    case 'ext_search_bollandianum_be_inv':
      return typeof searchBollandianumBelgicaInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Museum Bollandianum indisponível' };

    case 'ext_search_msdlive_us_inv':
      return typeof searchMsdliveDoeInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MSD-LIVE DOE indisponível' };

    case 'ext_search_bamberg_de_inv':
      return typeof searchBambergAlemanhaInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FD-Repo Uni Bamberg indisponível' };

    case 'ext_search_kth_se_inv':
      return typeof searchKthSueciaInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo KTH Data Repository indisponível' };

    case 'ext_search_griffith_au':
      return typeof searchGriffithAustralia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Griffith Research Repository indisponível' };

    case 'ext_search_aperta_tr_inv':
      return typeof searchApertaTurquiaInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Aperta Turkey Open Archive indisponível' };

    case 'ext_search_loar_dk':
      return typeof searchLoarDinamarca === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo LOAR Royal Danish Library indisponível' };

    case 'ext_search_iochem_es':
      return typeof searchIochemBdEspanha === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ioChem-BD indisponível' };

    case 'ext_search_berd_nfdi_de_inv':
      return typeof searchBerdNfdiAlemanhaInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BERD@NFDI Data Portal indisponível' };

    case 'ext_search_ebp_inp_pl':
      return typeof searchEbpInpPolonia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo e-Biblioteka Prawnicza PAN indisponível' };

    case 'ext_search_eosc_cz_inv':
      return typeof searchEoscCzInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EOSC CZ Data Repository indisponível' };

    case 'ext_search_uibk_at_inv':
      return typeof searchUibkAustriaInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Universität Innsbruck Research Data indisponível' };

    case 'ext_search_usm_data_my':
      return typeof searchOpenDataUsmMalasia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenData@USM indisponível' };

    case 'ext_search_clarin_pl_ds':
      return typeof searchClarinPolonia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CLARIN-PL indisponível' };

    case 'ext_search_uvci_ci_inv':
      return typeof searchUvciCostaMarfimInvenio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UVCI Côte d’Ivoire indisponível' };

    case 'ext_search_uist_mk_ds':
      return typeof searchUistMacedonia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UIST Digital Repository indisponível' };

    case 'ext_search_clarin_it_ds':
      return typeof searchClarinItalia === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ILC-CNR CLARIN-IT indisponível' };

    case 'ext_search_hhu_data_de_ds':
      return typeof searchHhuResearchData === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HHU ResearchData indisponível' };

    case 'ext_search_oedatarep_it_inv':
      return typeof searchOeDataRepIngv === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OEDataRep INGV indisponível' };

    case 'ext_search_freidata_de_inv':
      return typeof searchFreiDataFreiburg === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FreiData Uni Freiburg indisponível' };

    case 'ext_search_clarin_lt_ds':
      return typeof searchClarinLituania === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CLARIN-LT indisponível' };

    case 'ext_search_nurdata_kz_ds':
      return typeof searchNuResearchDataKz === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NU Research Data Repository indisponível' };

    case 'ext_search_nfdi4plants_de_inv':
      return typeof searchNfdi4PlantsArchive === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ARChive NFDI4Plants indisponível' };

    case 'ext_search_udec_cl_dv':
      return typeof searchUdecChileDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UdeC Datos Investigación indisponível' };

    case 'ext_search_usc_us_dv':
      return typeof searchUscDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USC Dataverse indisponível' };

    case 'ext_search_javeriana_co_dv':
      return typeof searchJaverianaDatosDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Javeriana Datos Investigación indisponível' };

    case 'ext_search_clarin_dk_ds':
      return typeof searchClarinDinamarca === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CLARIN-DK-UCPH indisponível' };

    case 'ext_search_udistrital_co_dv':
      return typeof searchUdistritalDatosDataverse === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UDistrital Datos Investigación indisponível' };

    case 'ext_search_istex_fr':
      return typeof searchIstexCnrs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ISTEX CNRS indisponível' };

    case 'ext_search_obis_marine':
      return typeof searchObisMarine === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OBIS indisponível' };

    case 'ext_search_nih_reporter_us':
      return typeof searchNihReporter === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NIH RePORTER indisponível' };

    case 'ext_search_reactome_pw':
      return typeof searchReactomePathways === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Reactome indisponível' };

    case 'ext_search_europe_pmc_ppr':
      return typeof searchEuropePmcPreprints === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Preprints indisponível' };

    case 'ext_search_data_europa_eu':
      return typeof searchDataEuropaEu === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo data.europa.eu indisponível' };

    case 'ext_search_openreview_ml':
      return typeof searchOpenReviewMl === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenReview indisponível' };

    case 'ext_search_hf_papers_ai':
      return typeof searchHuggingFacePapers === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hugging Face Papers indisponível' };

    case 'ext_search_nsf_awards_us':
      return typeof searchNsfAwards === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NSF Awards indisponível' };

    case 'ext_search_uniprot_lit_eu':
      return typeof searchUniprotLiterature === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UniProt Literature indisponível' };

    case 'ext_search_rcsb_pdb':
      return typeof searchRcsbPdb === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo RCSB PDB indisponível' };

    case 'ext_search_gutendex_books':
      return typeof searchGutendexBooks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Gutendex indisponível' };

    case 'ext_search_ebi_pride':
      return typeof searchEbiPride === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PRIDE indisponível' };

    case 'ext_search_ebi_ols4':
      return typeof searchEbiOls4 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OLS4 indisponível' };

    case 'ext_search_ebi_interpro':
      return typeof searchEbiInterpro === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo InterPro indisponível' };

    case 'ext_search_europe_pmc_pat':
      return typeof searchEuropePmcPatents === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Patents indisponível' };

    case 'ext_search_uniprot_kb':
      return typeof searchUniprotKb === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UniProtKB indisponível' };

    case 'ext_search_doaj_journals':
      return typeof searchDoajJournals === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DOAJ Journals indisponível' };

    case 'ext_search_ror_orgs':
      return typeof searchRorOrgs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ROR indisponível' };

    case 'ext_search_pubchem_ncbi':
      return typeof searchPubchemNcbi === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PubChem indisponível' };

    case 'ext_search_checklistbank_col':
      return typeof searchChecklistbankCol === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Catalogue of Life indisponível' };

    case 'ext_search_inaturalist_taxa':
      return typeof searchInaturalistTaxa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo iNaturalist indisponível' };

    case 'ext_search_worms_marine':
      return typeof searchWormsMarine === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo WoRMS indisponível' };

    case 'ext_search_re3data_repos':
      return typeof searchRe3dataRepos === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo re3data.org indisponível' };

    case 'ext_search_orcid_researchers':
      return typeof searchOrcidResearchers === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ORCID indisponível' };

    case 'ext_search_crossref_journals':
      return typeof searchCrossrefJournals === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Crossref Journals indisponível' };

    case 'ext_search_crossref_funders':
      return typeof searchCrossrefFunders === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Crossref Funders indisponível' };

    case 'ext_search_osf_registrations':
      return typeof searchOsfRegistrations === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OSF Preregistrations indisponível' };

    case 'ext_search_osf_projects':
      return typeof searchOsfProjects === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OSF Projects indisponível' };

    case 'ext_search_gbif_datasets':
      return typeof searchGbifDatasets === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GBIF Datasets indisponível' };

    case 'ext_search_nasa_cmr':
      return typeof searchNasaCmr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA CMR indisponível' };

    case 'ext_search_nasa_images':
      return typeof searchNasaImages === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA Images indisponível' };

    case 'ext_search_europe_pmc_agr':
      return typeof searchEuropePmcAgricola === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Agricola indisponível' };

    case 'ext_search_openfda_drugs':
      return typeof searchOpenfdaDrugs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA indisponível' };

    case 'ext_search_who_gho':
      return typeof searchWhoGho === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo WHO GHO indisponível' };

    case 'ext_search_uniprot_diseases':
      return typeof searchUniprotDiseases === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UniProt Diseases indisponível' };

    case 'ext_search_europe_pmc_eth':
      return typeof searchEuropePmcTheses === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Theses indisponível' };

    case 'ext_search_nobel_laureates':
      return typeof searchNobelLaureates === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Nobel Prize Laureates indisponível' };

    case 'ext_search_ebi_biostudies':
      return typeof searchEbiBiostudies === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI BioStudies indisponível' };

    case 'ext_search_ebi_metabolights':
      return typeof searchEbiMetabolights === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI MetaboLights indisponível' };

    case 'ext_search_ebi_rnacentral':
      return typeof searchEbiRnacentral === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI RNAcentral indisponível' };

    case 'ext_search_ebi_biosamples':
      return typeof searchEbiBiosamples === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI BioSamples indisponível' };

    case 'ext_search_uniprot_proteomes':
      return typeof searchUniprotProteomes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UniProt Proteomes indisponível' };

    case 'ext_search_uniprot_taxonomy':
      return typeof searchUniprotTaxonomy === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UniProt Taxonomy indisponível' };

    case 'ext_search_uniprot_keywords':
      return typeof searchUniprotKeywords === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UniProt Keywords indisponível' };

    case 'ext_search_gbif_species':
      return typeof searchGbifSpecies === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GBIF Species indisponível' };

    case 'ext_search_openlibrary_authors':
      return typeof searchOpenlibraryAuthors === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Open Library Authors indisponível' };

    case 'ext_search_openfda_devices':
      return typeof searchOpenfdaDevices === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Devices indisponível' };

    case 'ext_search_ena_portal_studies':
      return typeof searchEnaPortalStudies === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ENA Portal indisponível' };

    case 'ext_search_europe_pmc_ctx':
      return typeof searchEuropePmcCtx === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC CiteXplore indisponível' };

    case 'ext_search_europe_pmc_hir':
      return typeof searchEuropePmcHir === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC NHS Evidence indisponível' };

    case 'ext_search_ebi_biomodels':
      return typeof searchEbiBiomodels === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI BioModels indisponível' };

    case 'ext_search_ebi_atlas':
      return typeof searchEbiAtlas === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI Expression Atlas indisponível' };

    case 'ext_search_ebi_eva':
      return typeof searchEbiEva === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI EVA indisponível' };

    case 'ext_search_ebi_intact':
      return typeof searchEbiIntact === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI IntAct indisponível' };

    case 'ext_search_uniprot_subcell':
      return typeof searchUniprotSubcell === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UniProt Locations indisponível' };

    case 'ext_search_uniprot_databases':
      return typeof searchUniprotDatabases === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UniProt Databases indisponível' };

    case 'ext_search_gbif_orgs':
      return typeof searchGbifOrgs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GBIF Organizations indisponível' };

    case 'ext_search_openfda_food_recalls':
      return typeof searchOpenfdaFoodRecalls === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Food Safety indisponível' };

    case 'ext_search_artic_artworks':
      return typeof searchArticArtworks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Art Institute of Chicago indisponível' };

    case 'ext_search_wellcome_works':
      return typeof searchWellcomeWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Wellcome Collection indisponível' };

    case 'ext_search_smithsonian_open':
      return typeof searchSmithsonianOpen === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Smithsonian Open Access indisponível' };

    case 'ext_search_cleveland_art':
      return typeof searchClevelandArt === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Cleveland Museum of Art indisponível' };

    case 'ext_search_usda_fdc':
      return typeof searchUsdaFdc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USDA FoodData Central indisponível' };

    case 'ext_search_ebi_omim':
      return typeof searchEbiOmim === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OMIM indisponível' };

    case 'ext_search_ebi_chebi':
      return typeof searchEbiChebi === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI ChEBI indisponível' };

    case 'ext_search_ebi_go':
      return typeof searchEbiGo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Gene Ontology indisponível' };

    case 'ext_search_ebi_emdb':
      return typeof searchEbiEmdb === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI EMDB indisponível' };

    case 'ext_search_ebi_efo':
      return typeof searchEbiEfo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI EFO indisponível' };

    case 'ext_search_ebi_pdbe':
      return typeof searchEbiPdbe === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PDBe indisponível' };

    case 'ext_search_openfda_drug_recalls':
      return typeof searchOpenfdaDrugRecalls === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Drug Enforcement indisponível' };

    case 'ext_search_openfda_device_510k':
      return typeof searchOpenfdaDevice510k === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA 510(k) indisponível' };

    case 'ext_search_federal_register':
      return typeof searchFederalRegister === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo U.S. Federal Register indisponível' };

    case 'ext_search_ebi_mesh':
      return typeof searchEbiMesh === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MeSH (EMBL-EBI) indisponível' };

    case 'ext_search_ebi_pfam':
      return typeof searchEbiPfam === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI Pfam indisponível' };

    case 'ext_search_ebi_rfam':
      return typeof searchEbiRfam === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI Rfam indisponível' };

    case 'ext_search_ebi_metabolomics_wb':
      return typeof searchEbiMetabolomicsWb === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Metabolomics Workbench indisponível' };

    case 'ext_search_ebi_ensembl_genomes':
      return typeof searchEbiEnsemblGenomes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Ensembl Genomes indisponível' };

    case 'ext_search_ebi_taxonomy':
      return typeof searchEbiTaxonomy === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI Taxonomy indisponível' };

    case 'ext_search_gbif_collections':
      return typeof searchGbifCollections === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GBIF GRSciColl Collections indisponível' };

    case 'ext_search_gbif_institutions':
      return typeof searchGbifInstitutions === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GBIF GRSciColl Institutions indisponível' };

    case 'ext_search_openlibrary_subjects':
      return typeof searchOpenlibrarySubjects === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Open Library Subjects indisponível' };

    case 'ext_search_openfda_drug_ndc':
      return typeof searchOpenfdaDrugNdc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Drug NDC indisponível' };

    case 'ext_search_openfda_device_recalls':
      return typeof searchOpenfdaDeviceRecalls === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Device Enforcement indisponível' };

    case 'ext_search_openfda_drug_events':
      return typeof searchOpenfdaDrugEvents === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA FAERS indisponível' };

    case 'ext_search_openfda_animal_events':
      return typeof searchOpenfdaAnimalEvents === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Animal Events indisponível' };

    case 'ext_search_openfda_device_pma':
      return typeof searchOpenfdaDevicePma === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Device PMA indisponível' };

    case 'ext_search_openfda_food_event':
      return typeof searchOpenfdaFoodEvent === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA CAERS indisponível' };

    case 'ext_search_openfda_device_udi':
      return typeof searchOpenfdaDeviceUdi === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Device UDI indisponível' };

    case 'ext_search_openfda_cosmetic_event':
      return typeof searchOpenfdaCosmeticEvent === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Cosmetic Events indisponível' };

    case 'ext_search_nasa_neo':
      return typeof searchNasaNeo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA NeoWs indisponível' };

    case 'ext_search_usgs_earthquakes':
      return typeof searchUsgsEarthquakes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USGS Earthquake Catalog indisponível' };

    case 'ext_search_worldbank_indicators':
      return typeof searchWorldbankIndicators === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo World Bank Indicators indisponível' };

    case 'ext_search_ebi_merops':
      return typeof searchEbiMerops === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI MEROPS indisponível' };

    case 'ext_search_ebi_uniref100':
      return typeof searchEbiUniref100 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI UniRef100 indisponível' };

    case 'ext_search_ebi_chembl_assay':
      return typeof searchEbiChemblAssay === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI ChEMBL Bioassays indisponível' };

    case 'ext_search_nobel_prizes':
      return typeof searchNobelPrizes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Nobel Prize Awards indisponível' };

    case 'ext_search_worldbank_countries':
      return typeof searchWorldbankCountries === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo World Bank Countries indisponível' };

    case 'ext_search_gbif_occurrences':
      return typeof searchGbifOccurrences === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GBIF Occurrences indisponível' };

    case 'ext_search_nasa_donki_cme':
      return typeof searchNasaDonkiCme === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA DONKI CME indisponível' };

    case 'ext_search_nasa_donki_gst':
      return typeof searchNasaDonkiGst === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA DONKI GST indisponível' };

    case 'ext_search_openfda_drugsfda':
      return typeof searchOpenfdaDrugsfda === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Drugs@FDA indisponível' };

    case 'ext_search_openfda_device_reg':
      return typeof searchOpenfdaDeviceReg === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Device Registrations indisponível' };

    case 'ext_search_ebi_sra_study':
      return typeof searchEbiSraStudy === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI SRA Study indisponível' };

    case 'ext_search_ebi_rhea':
      return typeof searchEbiRhea === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI Rhea indisponível' };

    case 'ext_search_ebi_uniref90':
      return typeof searchEbiUniref90 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI UniRef90 indisponível' };

    case 'ext_search_ebi_uniref50':
      return typeof searchEbiUniref50 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI UniRef50 indisponível' };

    case 'ext_search_ebi_chembl_target':
      return typeof searchEbiChemblTarget === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI ChEMBL Targets indisponível' };

    case 'ext_search_nlm_icd10':
      return typeof searchNlmIcd10 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM ICD-10-CM indisponível' };

    case 'ext_search_nlm_conditions':
      return typeof searchNlmConditions === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM Medical Conditions indisponível' };

    case 'ext_search_nlm_rxterms':
      return typeof searchNlmRxterms === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM RxTerms indisponível' };

    case 'ext_search_nlm_genes':
      return typeof searchNlmGenes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM NCBI Genes indisponível' };

    case 'ext_search_nlm_hpo':
      return typeof searchNlmHpo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM HPO indisponível' };

    case 'ext_search_nlm_loinc':
      return typeof searchNlmLoinc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM LOINC indisponível' };

    case 'ext_search_nasa_donki_flr':
      return typeof searchNasaDonkiFlr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA DONKI FLR indisponível' };

    case 'ext_search_nasa_donki_sep':
      return typeof searchNasaDonkiSep === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA DONKI SEP indisponível' };

    case 'ext_search_nasa_donki_ips':
      return typeof searchNasaDonkiIps === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA DONKI IPS indisponível' };

    case 'ext_search_noaa_swpc_alerts':
      return typeof searchNoaaSwpcAlerts === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA SWPC Alerts indisponível' };

    case 'ext_search_noaa_solar_cycle':
      return typeof searchNoaaSolarCycle === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA Solar Cycle indisponível' };

    case 'ext_search_ebi_alphafold':
      return typeof searchEbiAlphafold === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo AlphaFold DB indisponível' };

    case 'ext_search_openlibrary_books':
      return typeof searchOpenlibraryBooks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Open Library Books indisponível' };

    case 'ext_search_nasa_exoplanets':
      return typeof searchNasaExoplanets === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA Exoplanet Archive indisponível' };

    case 'ext_search_nasa_eonet':
      return typeof searchNasaEonet === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA EONET indisponível' };

    case 'ext_search_openfda_drug_shortages':
      return typeof searchOpenfdaDrugShortages === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Drug Shortages indisponível' };

    case 'ext_search_noaa_kp_index':
      return typeof searchNoaaKpIndex === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA Planetary K-index indisponível' };

    case 'ext_search_rxnav_drugs':
      return typeof searchRxnavDrugs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NIH RxNav indisponível' };

    case 'ext_search_nlm_icd11':
      return typeof searchNlmIcd11 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo WHO ICD-11 indisponível' };

    case 'ext_search_nlm_snps':
      return typeof searchNlmSnps === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NCBI dbSNP indisponível' };

    case 'ext_search_nlm_diseases':
      return typeof searchNlmDiseases === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM Genetic Disease Names indisponível' };

    case 'ext_search_nlm_icd9dx':
      return typeof searchNlmIcd9dx === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM ICD-9-CM Diagnoses indisponível' };

    case 'ext_search_nlm_icd9sg':
      return typeof searchNlmIcd9sg === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM ICD-9-CM Procedures indisponível' };

    case 'ext_search_nlm_ucum':
      return typeof searchNlmUcum === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM UCUM indisponível' };

    case 'ext_search_datacite_clients':
      return typeof searchDataciteClients === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataCite Repositories indisponível' };

    case 'ext_search_wb_sources':
      return typeof searchWbSources === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo World Bank Sources indisponível' };

    case 'ext_search_wb_topics':
      return typeof searchWbTopics === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo World Bank Topics indisponível' };

    case 'ext_search_nih_rxclass':
      return typeof searchNihRxclass === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NIH RxClass indisponível' };

    case 'ext_search_nlm_cosmic':
      return typeof searchNlmCosmic === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo COSMIC Mutations indisponível' };

    case 'ext_search_nlm_refseqs':
      return typeof searchNlmRefseqs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NCBI RefSeqs indisponível' };

    case 'ext_search_nlm_hcpcs':
      return typeof searchNlmHcpcs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM HCPCS indisponível' };

    case 'ext_search_nlm_procedures':
      return typeof searchNlmProcedures === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM Clinical Procedures indisponível' };

    case 'ext_search_nlm_cyto':
      return typeof searchNlmCyto === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM Cytogenetics indisponível' };

    case 'ext_search_openfda_tobacco_problem':
      return typeof searchOpenfdaTobaccoProblem === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Tobacco indisponível' };

    case 'ext_search_noaa_goes_xray':
      return typeof searchNoaaGoesXray === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA GOES X-ray indisponível' };

    case 'ext_search_nasa_donki_hss':
      return typeof searchNasaDonkiHss === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA DONKI HSS indisponível' };

    case 'ext_search_noaa_goes_protons':
      return typeof searchNoaaGoesProtons === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA GOES Protons indisponível' };

    case 'ext_search_gdc_projects':
      return typeof searchGdcProjects === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NCI GDC Projects indisponível' };

    case 'ext_search_cbioportal_studies':
      return typeof searchCbioportalStudies === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo cBioPortal Studies indisponível' };

    case 'ext_search_jpl_cad':
      return typeof searchJplCad === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA JPL CAD indisponível' };

    case 'ext_search_jpl_fireball':
      return typeof searchJplFireball === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA JPL Fireball indisponível' };

    case 'ext_search_jpl_sentry':
      return typeof searchJplSentry === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA JPL Sentry indisponível' };

    case 'ext_search_ll2_launches':
      return typeof searchLl2Launches === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Launch Library 2 indisponível' };

    case 'ext_search_vam_objects':
      return typeof searchVamObjects === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo V&A Museum indisponível' };

    case 'ext_search_openfda_dev_recall':
      return typeof searchOpenfdaDevRecall === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Device Recall indisponível' };

    case 'ext_search_openfda_nsde':
      return typeof searchOpenfdaNsde === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA NSDE indisponível' };

    case 'ext_search_openfda_historical':
      return typeof searchOpenfdaHistorical === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA Historical indisponível' };

    case 'ext_search_noaa_goes_flares':
      return typeof searchNoaaGoesFlares === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA GOES Flares indisponível' };

    case 'ext_search_nasa_donki_wsa':
      return typeof searchNasaDonkiWsa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA DONKI WSA-Enlil indisponível' };

    case 'ext_search_nasa_donki_notif':
      return typeof searchNasaDonkiNotif === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA DONKI Notifications indisponível' };

    case 'ext_search_openfda_device_event':
      return typeof searchOpenfdaDeviceEvent === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo openFDA MAUDE indisponível' };

    case 'ext_search_gdc_genes':
      return typeof searchGdcGenes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NCI GDC Genes indisponível' };

    case 'ext_search_cbioportal_cancertypes':
      return typeof searchCbioportalCancertypes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo cBioPortal Cancer Types indisponível' };

    case 'ext_search_nlm_npi_org':
      return typeof searchNlmNpiOrg === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM NPI Organizations indisponível' };

    case 'ext_search_nlm_npi_idv':
      return typeof searchNlmNpiIdv === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM NPI Providers indisponível' };

    case 'ext_search_wb_regions':
      return typeof searchWbRegions === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo World Bank Regions indisponível' };

    case 'ext_search_wb_income':
      return typeof searchWbIncome === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo World Bank Income Levels indisponível' };

    case 'ext_search_noaa_goes_mag':
      return typeof searchNoaaGoesMag === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA GOES Magnetometers indisponível' };

    case 'ext_search_noaa_goes_electrons':
      return typeof searchNoaaGoesElectrons === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA GOES Electrons indisponível' };

    case 'ext_search_noaa_swpc_kp1m':
      return typeof searchNoaaSwpcKp1m === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA SWPC Kp (1-Min) indisponível' };

    case 'ext_search_gdc_cases':
      return typeof searchGdcCases === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NCI GDC Cancer Cases indisponível' };

    case 'ext_search_gdc_files':
      return typeof searchGdcFiles === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NCI GDC Genomic Files indisponível' };

    case 'ext_search_cbioportal_gene_panels':
      return typeof searchCbioportalGenePanels === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo cBioPortal Gene Panels indisponível' };

    case 'ext_search_datacite_prefixes':
      return typeof searchDatacitePrefixes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataCite DOI Prefixes indisponível' };

    case 'ext_search_crossref_types':
      return typeof searchCrossrefTypes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Crossref Publication Types indisponível' };

    case 'ext_search_gbif_networks':
      return typeof searchGbifNetworks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GBIF Biodiversity Networks indisponível' };

    case 'ext_search_gbif_nodes':
      return typeof searchGbifNodes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GBIF Country & Regional Nodes indisponível' };

    case 'ext_search_obis_institutes':
      return typeof searchObisInstitutes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OBIS Marine Research Institutes indisponível' };

    case 'ext_search_obis_nodes':
      return typeof searchObisNodes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OBIS Regional Nodes indisponível' };

    case 'ext_search_noaa_swpc_dst':
      return typeof searchNoaaSwpcDst === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA SWPC Kyoto Dst Index indisponível' };

    case 'ext_search_noaa_swpc_f107':
      return typeof searchNoaaSwpcF107 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA SWPC Solar F10.7 cm Flux indisponível' };

    case 'ext_search_noaa_swpc_sunspots':
      return typeof searchNoaaSwpcSunspots === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA SWPC Sunspot Cycle History indisponível' };

    case 'ext_search_spaceflight_news_articles':
      return typeof searchSpaceflightNewsArticles === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Spaceflight News Science Articles indisponível' };

    case 'ext_search_spaceflight_news_reports':
      return typeof searchSpaceflightNewsReports === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Spaceflight News Mission Reports indisponível' };

    case 'ext_search_spaceflight_news_blogs':
      return typeof searchSpaceflightNewsBlogs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Spaceflight News Research Blogs indisponível' };

    case 'ext_search_reactome_top_pathways':
      return typeof searchReactomeTopPathways === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Reactome Human Top Pathways indisponível' };

    case 'ext_search_reactome_species':
      return typeof searchReactomeSpecies === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Reactome Model Species indisponível' };

    case 'ext_search_ensembl_species':
      return typeof searchEnsemblSpecies === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Ensembl Genome Species indisponível' };

    case 'ext_search_gdc_annotations':
      return typeof searchGdcAnnotations === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NCI GDC Genomic Annotations indisponível' };

    case 'ext_search_cbioportal_genes':
      return typeof searchCbioportalGenes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo cBioPortal Oncology Genes indisponível' };

    case 'ext_search_obis_countries':
      return typeof searchObisCountries === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OBIS Marine Biodiversity Countries indisponível' };

    case 'ext_search_obis_areas':
      return typeof searchObisAreas === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OBIS Marine Biodiversity Areas indisponível' };

    case 'ext_search_noaa_swpc_regions':
      return typeof searchNoaaSwpcRegions === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA SWPC Active Solar Regions indisponível' };

    case 'ext_search_noaa_swpc_kp_forecast':
      return typeof searchNoaaSwpcKpForecast === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA SWPC Planetary K-index Forecast indisponível' };

    case 'ext_search_nasa_osd':
      return typeof searchNasaOsd === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA OSDR indisponível' };

    case 'ext_search_ibge_pesquisas':
      return typeof searchIbgePesquisas === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IBGE Pesquisas Oficiais indisponível' };

    case 'ext_search_ibge_noticias':
      return typeof searchIbgeNoticias === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Agência IBGE de Notícias indisponível' };

    case 'ext_search_bdmep_stations':
      return typeof searchBdmepStations === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo INMET Estações Meteorológicas indisponível' };

    case 'ext_search_noaa_swpc_scales':
      return typeof searchNoaaSwpcScales === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA SWPC Scales indisponível' };

    case 'ext_search_nasa_donki_rbe':
      return typeof searchNasaDonkiRbe === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA DONKI RBE indisponível' };

    case 'ext_search_nasa_donki_mpc':
      return typeof searchNasaDonkiMpc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NASA DONKI MPC indisponível' };

    case 'ext_search_noaa_swpc_predicted_sc':
      return typeof searchNoaaSwpcPredictedSc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA SWPC Predicted Solar Cycle indisponível' };

    case 'ext_search_ensembl_compara':
      return typeof searchEnsemblCompara === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Ensembl Compara indisponível' };

    case 'ext_search_wb_lending':
      return typeof searchWbLending === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo World Bank Lending Types indisponível' };

    case 'ext_search_open_meteo_geo':
      return typeof searchOpenMeteoGeo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Open-Meteo Geocoding indisponível' };

    case 'ext_search_gbif_installations':
      return typeof searchGbifInstallations === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GBIF Hosting Installations indisponível' };

    case 'ext_search_ibge_metadados':
      return typeof searchIbgeMetadados === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IBGE Agregados indisponível' };

    case 'ext_search_ibge_paises':
      return typeof searchIbgePaises === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IBGE Países indisponível' };

    case 'ext_search_ibge_estados':
      return typeof searchIbgeEstados === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IBGE Estados indisponível' };

    case 'ext_search_camara_proposicoes':
      return typeof searchCamaraProposicoes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Câmara Proposições indisponível' };

    case 'ext_search_camara_eventos':
      return typeof searchCamaraEventos === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Câmara Eventos indisponível' };

    case 'ext_search_bcb_sgs_selic':
      return typeof searchBcbSgsSelic === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Banco Central Selic indisponível' };

    case 'ext_search_bcb_sgs_ipca':
      return typeof searchBcbSgsIpca === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Banco Central IPCA indisponível' };

    case 'ext_search_bcb_sgs_pib':
      return typeof searchBcbSgsPib === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Banco Central PIB indisponível' };

    case 'ext_search_bcb_sgs_cambio':
      return typeof searchBcbSgsCambio === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Banco Central Câmbio indisponível' };

    case 'ext_search_fiocruz_dengue':
      return typeof searchFiocruzDengue === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Fiocruz InfoDengue indisponível' };

    case 'ext_search_ebi_ols_ontologies':
      return typeof searchEbiOlsOntologies === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo EMBL-EBI OLS4 Ontologies indisponível' };

    case 'ext_search_usgs_m45_week':
      return typeof searchUsgsM45Week === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USGS Earthquakes M4.5+ indisponível' };

    case 'ext_search_usgs_significant_month':
      return typeof searchUsgsSignificantMonth === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USGS Significant Earthquakes indisponível' };

    case 'ext_search_usgs_all_day':
      return typeof searchUsgsAllDay === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USGS Earthquakes (24h) indisponível' };

    case 'ext_search_noaa_swpc_solar_prob':
      return typeof searchNoaaSwpcSolarProb === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NOAA SWPC Solar Probabilities indisponível' };

    case 'ext_search_inmet_estacoes_m':
      return typeof searchInmetEstacoesM === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo INMET Estações Convencionais indisponível' };

    case 'ext_search_clinicaltrials_fields':
      return typeof searchClinicaltrialsFields === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ClinicalTrials.gov Schema indisponível' };

    case 'ext_search_ibge_mesorregioes':
      return typeof searchIbgeMesorregioes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IBGE Mesorregiões indisponível' };

    case 'ext_search_ibge_municipios':
      return typeof searchIbgeMunicipios === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IBGE Municípios indisponível' };

    case 'ext_search_camara_orgaos':
      return typeof searchCamaraOrgaos === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Câmara Órgãos indisponível' };

    case 'ext_search_camara_frentes':
      return typeof searchCamaraFrentes === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Câmara Frentes indisponível' };

    case 'ext_search_bcb_sgs_cdi':
      return typeof searchBcbSgsCdi === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Banco Central CDI indisponível' };

    case 'ext_search_bcb_sgs_igpm':
      return typeof searchBcbSgsIgpm === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Banco Central IGP-M indisponível' };

    case 'ext_search_fiocruz_chikungunya':
      return typeof searchFiocruzChikungunya === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Fiocruz Chikungunya indisponível' };

    case 'ext_search_dicionario_aberto':
      return typeof searchDicionarioAberto === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Dicionário Aberto indisponível' };

    case 'ext_search_dicionario_aberto_prefix':
      return typeof searchDicionarioAbertoPrefix === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Dicionário Aberto (Prefixo) indisponível' };

    case 'ext_search_dicionario_aberto_infix':
      return typeof searchDicionarioAbertoInfix === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Dicionário Aberto (Termo Interno) indisponível' };

    case 'ext_search_dicionario_pt_free':
      return typeof searchDicionarioPtFree === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Free Dictionary API (PT) indisponível' };

    case 'ext_search_medlineplus_cid10':
      return typeof searchMedlineplusCid10 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MedlinePlus Connect CID-10 indisponível' };

    case 'ext_search_medlineplus_cid10_es':
      return typeof searchMedlineplusCid10Es === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MedlinePlus Connect ES CID-10 indisponível' };

    case 'ext_search_mydisease_info':
      return typeof searchMydiseaseInfo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MyDisease.info indisponível' };

    case 'ext_search_open_targets_diseases':
      return typeof searchOpenTargetsDiseases === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Open Targets Doenças indisponível' };

    case 'ext_search_ols4_doid':
      return typeof searchOls4Doid === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DOID indisponível' };

    case 'ext_search_ols4_mondo':
      return typeof searchOls4Mondo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MONDO indisponível' };

    case 'ext_search_ols4_ordo':
      return typeof searchOls4Ordo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ORDO indisponível' };

    case 'ext_search_orphadata_cid':
      return typeof searchOrphadataCid === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Orphadata indisponível' };

    case 'ext_search_opencitations_index':
      return typeof searchOpencitationsIndex === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenCitations Index v2 indisponível' };

    case 'ext_search_dicionario_aberto_suffix':
      return typeof searchDicionarioAbertoSuffix === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Dicionário Aberto (Sufixo) indisponível' };

    case 'ext_search_freedict_en':
      return typeof searchFreedictEn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Free Dictionary API (EN) indisponível' };

    case 'ext_search_freedict_es':
      return typeof searchFreedictEs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Free Dictionary API (ES) indisponível' };

    case 'ext_search_datamuse_lexicon':
      return typeof searchDatamuseLexicon === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Datamuse indisponível' };

    case 'ext_search_mygene_info':
      return typeof searchMygeneInfo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo MyGene.info indisponível' };

    case 'ext_search_open_targets_targets':
      return typeof searchOpenTargetsTargets === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Open Targets Genes indisponível' };

    case 'ext_search_open_targets_drugs':
      return typeof searchOpenTargetsDrugs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Open Targets Fármacos indisponível' };

    case 'ext_search_ols4_ncit':
      return typeof searchOls4Ncit === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NCIT indisponível' };

    case 'ext_search_ols4_hp':
      return typeof searchOls4Hp === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HPO indisponível' };

    case 'ext_search_ols4_so':
      return typeof searchOls4So === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo SO indisponível' };

    case 'ext_search_disease_sh_countries':
      return typeof searchDiseaseShCountries === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Disease.sh indisponível' };

    case 'ext_search_brasilapi_isbn':
      return typeof searchBrasilApiIsbn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo BrasilAPI ISBN indisponível' };

    case 'ext_search_openlibrary_isbn':
      return typeof searchOpenLibraryIsbn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Open Library ISBN indisponível' };

    case 'ext_search_crossref_isbn':
      return typeof searchCrossrefIsbn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Crossref ISBN indisponível' };

    case 'ext_search_hathitrust_isbn':
      return typeof searchHathiTrustIsbn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HathiTrust ISBN indisponível' };

    case 'ext_search_inventaire_isbn':
      return typeof searchInventaireIsbn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Inventaire ISBN indisponível' };

    case 'ext_search_openbd_isbn':
      return typeof searchOpenBdIsbn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenBD ISBN indisponível' };

    case 'ext_search_loc_books_isbn':
      return typeof searchLocBooksIsbn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Library of Congress ISBN indisponível' };

    case 'ext_search_crossref_issn':
      return typeof searchCrossrefIssn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Crossref ISSN indisponível' };

    case 'ext_search_crossref_issn_works':
      return typeof searchCrossrefIssnWorks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Crossref Works ISSN indisponível' };

    case 'ext_search_doaj_issn':
      return typeof searchDoajIssn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DOAJ ISSN indisponível' };

    case 'ext_search_doaj_articles_issn':
      return typeof searchDoajArticlesIssn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DOAJ Artigos ISSN indisponível' };

    case 'ext_search_hathitrust_issn':
      return typeof searchHathiTrustIssn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HathiTrust ISSN indisponível' };

    case 'ext_search_nlm_catalog_issn':
      return typeof searchNlmCatalogIssn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo NLM Catalog ISSN indisponível' };

    case 'ext_search_europepmc_issn':
      return typeof searchEuropePmcIssn === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC ISSN indisponível' };

    case 'ext_search_openaire_graph_v2':
      return typeof searchOpenAireGraphV2 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenAIRE Graph v2 indisponível' };

    case 'ext_search_joss_papers':
      return typeof searchJossPapers === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo JOSS indisponível' };

    case 'ext_search_scipost_pubs':
      return typeof searchSciPostPubs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo SciPost indisponível' };

    case 'ext_search_hal_theses':
      return typeof searchHalTheses === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Teses indisponível' };

    case 'ext_search_hal_comm':
      return typeof searchHalComm === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Conferências indisponível' };

    case 'ext_search_hal_report':
      return typeof searchHalReport === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Relatórios indisponível' };

    case 'ext_search_epmc_preprints':
      return typeof searchEpmcPreprints === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Preprints indisponível' };

    case 'ext_search_epmc_reviews':
      return typeof searchEpmcReviews === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Revisões indisponível' };

    case 'ext_search_epmc_clinical':
      return typeof searchEpmcClinical === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Ensaios Clínicos indisponível' };

    case 'ext_search_opencitations_refs':
      return typeof searchOpenCitationsRefs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenCitations Referências indisponível' };

    case 'ext_search_opencitations_meta':
      return typeof searchOpenCitationsMeta === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenCitations Meta indisponível' };

    case 'ext_search_orcid_public':
      return typeof searchOrcidPublic === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ORCID Public API indisponível' };

    case 'ext_search_datacite_dissertations':
      return typeof searchDataciteDissertations === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataCite Teses indisponível' };

    case 'ext_search_datacite_conference':
      return typeof searchDataciteConference === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo DataCite Conferências indisponível' };

    case 'ext_search_zenodo_software':
      return typeof searchZenodoSoftware === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Software indisponível' };

    case 'ext_search_zenodo_presentations':
      return typeof searchZenodoPresentations === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Apresentações indisponível' };

    case 'ext_search_zenodo_posters':
      return typeof searchZenodoPosters === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Pôsteres indisponível' };

    case 'ext_search_zenodo_datasets':
      return typeof searchZenodoDatasets === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Datasets indisponível' };

    case 'ext_search_hal_hdr':
      return typeof searchHalHdr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Teses HDR indisponível' };

    case 'ext_search_hal_book':
      return typeof searchHalBook === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Livros Acadêmicos indisponível' };

    case 'ext_search_hal_chapter':
      return typeof searchHalChapter === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Capítulos de Livros indisponível' };

    case 'ext_search_hal_preprint':
      return typeof searchHalPreprint === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Preprints indisponível' };

    case 'ext_search_epmc_meta':
      return typeof searchEpmcMeta === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Meta-Análises indisponível' };

    case 'ext_search_epmc_systematic':
      return typeof searchEpmcSystematic === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Revisões Sistemáticas indisponível' };

    case 'ext_search_epmc_cases':
      return typeof searchEpmcCases === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Relatos de Caso indisponível' };

    case 'ext_search_epmc_haspdf':
      return typeof searchEpmcHasPdf === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC PDF Aberto indisponível' };

    case 'ext_search_epmc_openaccess':
      return typeof searchEpmcOpenAccess === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Open Access indisponível' };

    case 'ext_search_cordis_projects':
      return typeof searchCordisProjects === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CORDIS Projetos indisponível' };

    case 'ext_search_cordis_results':
      return typeof searchCordisResults === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CORDIS Resultados indisponível' };

    case 'ext_search_loc_subjects':
      return typeof searchLocSubjects === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo LOC Subjects indisponível' };

    case 'ext_search_loc_names':
      return typeof searchLocNames === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo LOC Names indisponível' };

    case 'ext_search_viaf_authorities':
      return typeof searchViafAuthorities === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo VIAF indisponível' };

    case 'ext_search_openaire_datasets':
      return typeof searchOpenaireDatasets === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenAIRE Datasets indisponível' };

    case 'ext_search_openaire_software':
      return typeof searchOpenaireSoftware === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenAIRE Software indisponível' };

    case 'ext_search_openaire_other':
      return typeof searchOpenaireOther === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenAIRE Outros Produtos indisponível' };

    case 'ext_search_hal_software':
      return typeof searchHalSoftware === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Software indisponível' };

    case 'ext_search_hal_poster':
      return typeof searchHalPoster === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Pôsteres indisponível' };

    case 'ext_search_hal_lecture':
      return typeof searchHalLecture === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Aulas indisponível' };

    case 'ext_search_hal_mem':
      return typeof searchHalMem === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Dissertações indisponível' };

    case 'ext_search_hal_patent':
      return typeof searchHalPatent === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Patentes indisponível' };

    case 'ext_search_zenodo_images':
      return typeof searchZenodoImages === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Imagens indisponível' };

    case 'ext_search_zenodo_videos':
      return typeof searchZenodoVideos === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Vídeos indisponível' };

    case 'ext_search_zenodo_lessons':
      return typeof searchZenodoLessons === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Materiais Didáticos indisponível' };

    case 'ext_search_zenodo_workflow':
      return typeof searchZenodoWorkflow === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Workflows indisponível' };

    case 'ext_search_epmc_rct':
      return typeof searchEpmcRct === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC RCT indisponível' };

    case 'ext_search_epmc_guideline':
      return typeof searchEpmcGuideline === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Diretrizes indisponível' };

    case 'ext_search_epmc_comparative':
      return typeof searchEpmcComparative === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Comparativos indisponível' };

    case 'ext_search_epmc_multicenter':
      return typeof searchEpmcMulticenter === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Multicêntricos indisponível' };

    case 'ext_search_epmc_observational':
      return typeof searchEpmcObservational === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Observacionais indisponível' };

    case 'ext_search_epmc_validation':
      return typeof searchEpmcValidation === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Validação indisponível' };

    case 'ext_search_openaire_oa_pubs':
      return typeof searchOpenaireOaPubs === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenAIRE Publicações OA indisponível' };

    case 'ext_search_zenodo_article':
      return typeof searchZenodoArticle === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Artigos indisponível' };

    case 'ext_search_zenodo_preprint':
      return typeof searchZenodoPreprint === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Preprints indisponível' };

    case 'ext_search_zenodo_report':
      return typeof searchZenodoReport === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Relatórios indisponível' };

    case 'ext_search_zenodo_confpaper':
      return typeof searchZenodoConfpaper === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Conferências indisponível' };

    case 'ext_search_zenodo_workingpaper':
      return typeof searchZenodoWorkingpaper === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Working Papers indisponível' };

    case 'ext_search_hal_art':
      return typeof searchHalArt === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Artigos indisponível' };

    case 'ext_search_hal_proceedings':
      return typeof searchHalProceedings === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Anais indisponível' };

    case 'ext_search_hal_issue':
      return typeof searchHalIssue === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Números Especiais indisponível' };

    case 'ext_search_hal_blog':
      return typeof searchHalBlog === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Blogs indisponível' };

    case 'ext_search_hal_img':
      return typeof searchHalImg === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Imagens indisponível' };

    case 'ext_search_hal_map':
      return typeof searchHalMap === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Mapas indisponível' };

    case 'ext_search_hal_video':
      return typeof searchHalVideo === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Vídeos indisponível' };

    case 'ext_search_hal_son':
      return typeof searchHalSon === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Áudios indisponível' };

    case 'ext_search_epmc_editorial':
      return typeof searchEpmcEditorial === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Editoriais indisponível' };

    case 'ext_search_epmc_letter':
      return typeof searchEpmcLetter === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Cartas indisponível' };

    case 'ext_search_epmc_evaluation':
      return typeof searchEpmcEvaluation === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Avaliação indisponível' };

    case 'ext_search_epmc_pragmatic':
      return typeof searchEpmcPragmatic === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Pragmáticos indisponível' };

    case 'ext_search_epmc_phase1':
      return typeof searchEpmcPhase1 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Fase I indisponível' };

    case 'ext_search_epmc_phase2':
      return typeof searchEpmcPhase2 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Fase II indisponível' };

    case 'ext_search_epmc_phase3':
      return typeof searchEpmcPhase3 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Fase III indisponível' };

    case 'ext_search_epmc_historical':
      return typeof searchEpmcHistorical === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Históricos indisponível' };

    case 'ext_search_epmc_techreport':
      return typeof searchEpmcTechreport === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Relatórios Técnicos indisponível' };

    case 'ext_search_epmc_consensus':
      return typeof searchEpmcConsensus === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Consensos indisponível' };

    case 'ext_search_idref_sudoc':
      return typeof searchIdrefSudoc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IdRef / ABES indisponível' };

    case 'ext_search_data_gouv_fr':
      return typeof searchDataGouvFr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo data.gouv.fr indisponível' };

    case 'ext_search_uk_data_gov':
      return typeof searchUkDataGov === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo data.gov.uk indisponível' };

    case 'ext_search_ca_open_gov':
      return typeof searchCaOpenGov === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Open Government Canada indisponível' };

    case 'ext_search_zenodo_datamanagementplan':
      return typeof searchZenodoDatamanagementplan === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo DMP indisponível' };

    case 'ext_search_zenodo_proposal':
      return typeof searchZenodoProposal === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Propostas indisponível' };

    case 'ext_search_zenodo_softwaredoc':
      return typeof searchZenodoSoftwaredoc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Docs Software indisponível' };

    case 'ext_search_zenodo_taxonomictreatment':
      return typeof searchZenodoTaxonomictreatment === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Taxonomia indisponível' };

    case 'ext_search_zenodo_book_section':
      return typeof searchZenodoBookSection === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Capítulos indisponível' };

    case 'ext_search_zenodo_deliverable':
      return typeof searchZenodoDeliverable === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Entregáveis indisponível' };

    case 'ext_search_zenodo_annotation':
      return typeof searchZenodoAnnotation === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Anotações indisponível' };

    case 'ext_search_zenodo_diagram':
      return typeof searchZenodoDiagram === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Diagramas indisponível' };

    case 'ext_search_zenodo_photo':
      return typeof searchZenodoPhoto === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Fotografias indisponível' };

    case 'ext_search_zenodo_plot':
      return typeof searchZenodoPlot === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Gráficos indisponível' };

    case 'ext_search_zenodo_other':
      return typeof searchZenodoOther === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Zenodo Outros indisponível' };

    case 'ext_search_hal_notice':
      return typeof searchHalNotice === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Registros Bibliográficos indisponível' };

    case 'ext_search_hal_other':
      return typeof searchHalOther === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Outras Publicações indisponível' };

    case 'ext_search_hal_trad':
      return typeof searchHalTrad === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HAL Traduções indisponível' };

    case 'ext_search_epmc_comment':
      return typeof searchEpmcComment === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Comentários indisponível' };

    case 'ext_search_epmc_erratum':
      return typeof searchEpmcErratum === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Erratas indisponível' };

    case 'ext_search_epmc_phase4':
      return typeof searchEpmcPhase4 === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Fase IV indisponível' };

    case 'ext_search_epmc_controlled_trial':
      return typeof searchEpmcControlledTrial === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Ensaios Controlados indisponível' };

    case 'ext_search_epmc_biography':
      return typeof searchEpmcBiography === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Biografias indisponível' };

    case 'ext_search_epmc_retracted':
      return typeof searchEpmcRetracted === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Retratações indisponível' };

    case 'ext_search_epmc_meta_oa':
      return typeof searchEpmcMetaOa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Meta-Análises OA indisponível' };

    case 'ext_search_epmc_twin_study':
      return typeof searchEpmcTwinStudy === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Gêmeos indisponível' };

    case 'ext_search_epmc_equivalence_trial':
      return typeof searchEpmcEquivalenceTrial === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Equivalência indisponível' };

    case 'ext_search_epmc_clinical_study':
      return typeof searchEpmcClinicalStudy === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Estudos Clínicos indisponível' };

    case 'ext_search_epmc_dataset':
      return typeof searchEpmcDataset === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Datasets indisponível' };

    case 'ext_search_epmc_systematic_oa':
      return typeof searchEpmcSystematicOa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Revisões Sistemáticas OA indisponível' };

    case 'ext_search_epmc_case_oa':
      return typeof searchEpmcCaseOa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Relatos de Caso OA indisponível' };

    case 'ext_search_hf_datasets':
      return typeof searchHfDatasets === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hugging Face Datasets indisponível' };

    case 'ext_search_hf_models':
      return typeof searchHfModels === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hugging Face Models indisponível' };

    case 'ext_search_hf_spaces':
      return typeof searchHfSpaces === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hugging Face Spaces indisponível' };

    case 'ext_search_openml_datasets':
      return typeof searchOpenmlDatasets === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenML Datasets indisponível' };

    case 'ext_search_openml_tasks':
      return typeof searchOpenmlTasks === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenML Tarefas indisponível' };

    case 'ext_search_openml_flows':
      return typeof searchOpenmlFlows === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenML Flows indisponível' };

    case 'ext_search_github_sci_repos':
      return typeof searchGithubSciRepos === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo GitHub Computação Científica indisponível' };

    case 'ext_search_crates_sci':
      return typeof searchCratesSci === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo crates.io Bibliotecas Científicas Rust indisponível' };

    case 'ext_search_openaire_oa_datasets':
      return typeof searchOpenaireOaDatasets === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenAIRE Graph v2 Datasets OA indisponível' };

    case 'ext_search_openaire_oa_software':
      return typeof searchOpenaireOaSoftware === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo OpenAIRE Graph v2 Software OA indisponível' };

    case 'ext_search_plos_biology':
      return typeof searchPlosBiology === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PLOS Biology indisponível' };

    case 'ext_search_plos_medicine':
      return typeof searchPlosMedicine === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PLOS Medicine indisponível' };

    case 'ext_search_plos_genetics':
      return typeof searchPlosGenetics === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PLOS Genetics indisponível' };

    case 'ext_search_plos_pathogens':
      return typeof searchPlosPathogens === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PLOS Pathogens indisponível' };

    case 'ext_search_plos_compbiol':
      return typeof searchPlosCompbiol === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PLOS Computational Biology indisponível' };

    case 'ext_search_plos_ntd':
      return typeof searchPlosNtd === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PLOS NTD indisponível' };

    case 'ext_search_plos_one_oa':
      return typeof searchPlosOneOa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PLOS ONE OA indisponível' };

    case 'ext_search_plos_research_articles':
      return typeof searchPlosResearchArticles === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PLOS Artigos de Pesquisa indisponível' };

    case 'ext_search_plos_reviews':
      return typeof searchPlosReviews === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PLOS Artigos de Revisão indisponível' };

    case 'ext_search_epmc_clinical_conf':
      return typeof searchEpmcClinicalConf === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Conferências Clínicas indisponível' };

    case 'ext_search_epmc_guideline_oa':
      return typeof searchEpmcGuidelineOa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Diretrizes Clínicas OA indisponível' };

    case 'ext_search_epmc_rct_oa':
      return typeof searchEpmcRctOa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Ensaios Randomizados OA indisponível' };

    case 'ext_search_epmc_review_oa':
      return typeof searchEpmcReviewOa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Revisões OA indisponível' };

    case 'ext_search_epmc_clinical_oa':
      return typeof searchEpmcClinicalOa === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Ensaios Clínicos OA indisponível' };

    case 'ext_search_epmc_nonus_funded':
      return typeof searchEpmcNonusFunded === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Financiamento Internacional indisponível' };

    case 'ext_search_epmc_nih_funded':
      return typeof searchEpmcNihFunded === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Financiamento NIH indisponível' };

    case 'ext_search_epmc_news':
      return typeof searchEpmcNews === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Notícias Científicas indisponível' };

    case 'ext_search_epmc_lecture':
      return typeof searchEpmcLecture === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Aulas & Palestras indisponível' };

    case 'ext_search_epmc_intro_journal':
      return typeof searchEpmcIntroJournal === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Europe PMC Artigos Introdutórios indisponível' };

    case 'ext_search_fgv_sp_dspace':
      return typeof searchFgvSpDspace === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Repositório Digital FGV (SP) indisponível' };

    case 'ext_search_usp_oasisbr':
      return typeof searchUspOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP (via OASISBR) indisponível' };

    case 'ext_search_unicamp_oasisbr':
      return typeof searchUnicampOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNICAMP (via OASISBR) indisponível' };

    case 'ext_search_unesp_oasisbr':
      return typeof searchUnespOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP (via OASISBR) indisponível' };

    case 'ext_search_pucsp_oasisbr':
      return typeof searchPucspOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PUC-SP (via OASISBR) indisponível' };

    case 'ext_search_ufscar_oasisbr':
      return typeof searchUfscarOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFSCar (via OASISBR) indisponível' };

    case 'ext_search_ipen_sp_oasisbr':
      return typeof searchIpenSpOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IPEN/CNEN-SP (via OASISBR) indisponível' };

    case 'ext_search_ifsp_oasisbr':
      return typeof searchIfspOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP (via OASISBR) indisponível' };

    case 'ext_search_unoeste_sp_oasisbr':
      return typeof searchUnoesteSpOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNOESTE-SP (via OASISBR) indisponível' };

    case 'ext_search_unitau_sp_oasisbr':
      return typeof searchUnitauSpOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNITAU-SP (via OASISBR) indisponível' };

    case 'ext_search_famerp_sp_oasisbr':
      return typeof searchFamerpSpOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FAMERP-SP (via OASISBR) indisponível' };

    case 'ext_search_uniso_sp_oasisbr':
      return typeof searchUnisoSpOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNISO-SP (via OASISBR) indisponível' };

    case 'ext_search_unifesp_epmc':
      return typeof searchUnifespEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFESP (Europe PMC) indisponível' };

    case 'ext_search_ufabc_epmc':
      return typeof searchUfabcEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFABC (Europe PMC) indisponível' };

    case 'ext_search_butantan_epmc':
      return typeof searchButantanEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Instituto Butantan (Europe PMC) indisponível' };

    case 'ext_search_einstein_sp_epmc':
      return typeof searchEinsteinSpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hospital Albert Einstein (Europe PMC) indisponível' };

    case 'ext_search_ita_sp_crossref':
      return typeof searchItaSpCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ITA (Crossref) indisponível' };

    case 'ext_search_inpe_sp_crossref':
      return typeof searchInpeSpCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo INPE (Crossref) indisponível' };

    case 'ext_search_insper_sp_crossref':
      return typeof searchInsperSpCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Insper (Crossref) indisponível' };

    case 'ext_search_unip_sp_crossref':
      return typeof searchUnipSpCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIP (Crossref) indisponível' };

    case 'ext_search_unifafibe_nwsp_oasisbr':
      return typeof searchUnifafibeNwspOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFAFIBE Bebedouro (OASISBR) indisponível' };

    case 'ext_search_faceres_nwsp_oasisbr':
      return typeof searchFaceresNwspOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FACERES Medicina SJRP (OASISBR) indisponível' };

    case 'ext_search_fatec_nwsp_oasisbr':
      return typeof searchFatecNwspOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC / CPS (OASISBR) indisponível' };

    case 'ext_search_hospital_amor_barretos_epmc':
      return typeof searchHospitalAmorBarretosEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hospital de Amor Barretos (Europe PMC) indisponível' };

    case 'ext_search_unesp_ibilce_epmc':
      return typeof searchUnespIbilceEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP IBILCE SJRP (Europe PMC) indisponível' };

    case 'ext_search_unesp_ilha_solteira_epmc':
      return typeof searchUnespIlhaSolteiraEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira (Europe PMC) indisponível' };

    case 'ext_search_facisb_barretos_epmc':
      return typeof searchFacisbBarretosEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FACISB Barretos (Europe PMC) indisponível' };

    case 'ext_search_unifipa_catanduva_epmc':
      return typeof searchUnifipaCatanduvaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFIPA / FAMECA Catanduva (Europe PMC) indisponível' };

    case 'ext_search_unilago_sjrp_epmc':
      return typeof searchUnilagoSjrpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNILAGO SJRP (Europe PMC) indisponível' };

    case 'ext_search_unesp_aracatuba_crossref':
      return typeof searchUnespAracatubaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Araçatuba (Crossref) indisponível' };

    case 'ext_search_unirp_sjrp_crossref':
      return typeof searchUnirpSjrpCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIRP Rio Preto (Crossref) indisponível' };

    case 'ext_search_unifeb_barretos_crossref':
      return typeof searchUnifebBarretosCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFEB Barretos (Crossref) indisponível' };

    case 'ext_search_unisalesiano_aracatuba_crossref':
      return typeof searchUnisalesianoAracatubaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UniSALESIANO Araçatuba (Crossref) indisponível' };

    case 'ext_search_unitoledo_aracatuba_crossref':
      return typeof searchUnitoledoAracatubaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UniToledo Araçatuba (Crossref) indisponível' };

    case 'ext_search_univ_brasil_fernandopolis_crossref':
      return typeof searchUnivBrasilFernandopolisCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Universidade Brasil Fernandópolis (Crossref) indisponível' };

    case 'ext_search_unijales_nwsp_crossref':
      return typeof searchUnijalesNwspCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Polo Acadêmico de Jales (Crossref) indisponível' };

    case 'ext_search_catanduva_nwsp_crossref':
      return typeof searchCatanduvaNwspCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Polo Acadêmico de Catanduva (Crossref) indisponível' };

    case 'ext_search_birigui_nwsp_crossref':
      return typeof searchBiriguiNwspCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Polo Acadêmico de Birigui (Crossref) indisponível' };

    case 'ext_search_uniara_nwsp_oasisbr':
      return typeof searchUniaraNwspOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIARA Araraquara (OASISBR) indisponível' };

    case 'ext_search_unesp_jaboticabal_epmc':
      return typeof searchUnespJaboticabalEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FCAV Jaboticabal (Europe PMC) indisponível' };

    case 'ext_search_funfarme_hb_sjrp_epmc':
      return typeof searchFunfarmeHbSjrpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hospital de Base / FUNFARME SJRP (Europe PMC) indisponível' };

    case 'ext_search_santa_casa_sjrp_epmc':
      return typeof searchSantaCasaSjrpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Santa Casa SJRP (Europe PMC) indisponível' };

    case 'ext_search_santa_casa_barretos_epmc':
      return typeof searchSantaCasaBarretosEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Santa Casa Barretos (Europe PMC) indisponível' };

    case 'ext_search_adolfo_lutz_sjrp_epmc':
      return typeof searchAdolfoLutzSjrpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Instituto Adolfo Lutz SJRP (Europe PMC) indisponível' };

    case 'ext_search_apta_nwsp_epmc':
      return typeof searchAptaNwspEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo APTA Noroeste Paulista (Europe PMC) indisponível' };

    case 'ext_search_unorp_sjrp_epmc':
      return typeof searchUnorpSjrpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNORP SJRP (Europe PMC) indisponível' };

    case 'ext_search_unifunec_sfs_crossref':
      return typeof searchUnifunecSfsCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC Santa Fé do Sul (Crossref) indisponível' };

    case 'ext_search_funepe_penapolis_crossref':
      return typeof searchFunepePenapolisCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FUNEPE Penápolis (Crossref) indisponível' };

    case 'ext_search_andradina_fea_crossref':
      return typeof searchAndradinaFeaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Polo Acadêmico de Andradina (Crossref) indisponível' };

    case 'ext_search_taquaritinga_fatec_crossref':
      return typeof searchTaquaritingaFatecCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC / ITQ Taquaritinga (Crossref) indisponível' };

    case 'ext_search_ifsp_barretos_crossref':
      return typeof searchIfspBarretosCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Câmpus Barretos (Crossref) indisponível' };

    case 'ext_search_ifsp_votuporanga_crossref':
      return typeof searchIfspVotuporangaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Câmpus Votuporanga (Crossref) indisponível' };

    case 'ext_search_fatec_aracatuba_crossref':
      return typeof searchFatecAracatubaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Araçatuba (Crossref) indisponível' };

    case 'ext_search_fatec_jales_crossref':
      return typeof searchFatecJalesCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Jales (Crossref) indisponível' };

    case 'ext_search_fatec_rio_preto_epmc':
      return typeof searchFatecRioPretoEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC SJRP (Europe PMC) indisponível' };

    case 'ext_search_santa_casa_votuporanga_epmc':
      return typeof searchSantaCasaVotuporangaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Santa Casa Votuporanga (Europe PMC) indisponível' };

    case 'ext_search_santa_casa_catanduva_epmc':
      return typeof searchSantaCasaCatanduvaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Santa Casa Catanduva (Europe PMC) indisponível' };

    case 'ext_search_beneficencia_port_sjrp_epmc':
      return typeof searchBeneficenciaPortSjrpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Beneficência Portuguesa SJRP (Europe PMC) indisponível' };

    case 'ext_search_unesp_araraquara_epmc':
      return typeof searchUnespAraraquaraEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Araraquara (Europe PMC) indisponível' };

    case 'ext_search_imes_catanduva_crossref':
      return typeof searchImesCatanduvaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IMES Catanduva (Crossref) indisponível' };

    case 'ext_search_fatec_catanduva_crossref':
      return typeof searchFatecCatanduvaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Catanduva (Crossref) indisponível' };

    case 'ext_search_fatec_bebedouro_crossref':
      return typeof searchFatecBebedouroCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Bebedouro (Crossref) indisponível' };

    case 'ext_search_fatec_jaboticabal_crossref':
      return typeof searchFatecJaboticabalCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Jaboticabal (Crossref) indisponível' };

    case 'ext_search_fatec_matao_crossref':
      return typeof searchFatecMataoCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Matão (Crossref) indisponível' };

    case 'ext_search_ifsp_catanduva_crossref':
      return typeof searchIfspCatanduvaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Câmpus Catanduva (Crossref) indisponível' };

    case 'ext_search_ifsp_birigui_crossref':
      return typeof searchIfspBiriguiCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Câmpus Birigui (Crossref) indisponível' };

    case 'ext_search_apta_colina_crossref':
      return typeof searchAptaColinaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo APTA Colina (Crossref) indisponível' };

    case 'ext_search_apta_pindorama_crossref':
      return typeof searchAptaPindoramaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo APTA Pindorama (Crossref) indisponível' };

    case 'ext_search_fafram_ituverava_crossref':
      return typeof searchFaframItuveravaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FAFRAM Ituverava (Crossref) indisponível' };

    case 'ext_search_bebedouro_polo_crossref':
      return typeof searchBebedouroPoloCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Polo Acadêmico de Bebedouro (Crossref) indisponível' };

    case 'ext_search_unesp_bauru_epmc':
      return typeof searchUnespBauruEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Bauru (Europe PMC) indisponível' };

    case 'ext_search_unesp_prudente_epmc':
      return typeof searchUnespPrudenteEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Presidente Prudente (Europe PMC) indisponível' };

    case 'ext_search_unaerp_rp_epmc':
      return typeof searchUnaerpRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNAERP Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_unesp_assis_epmc':
      return typeof searchUnespAssisEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Assis (Europe PMC) indisponível' };

    case 'ext_search_lauro_souza_lima_epmc':
      return typeof searchLauroSouzaLimaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Instituto Lauro de Souza Lima (Europe PMC) indisponível' };

    case 'ext_search_famema_marilia_epmc':
      return typeof searchFamemaMariliaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FAMEMA Marília (Europe PMC) indisponível' };

    case 'ext_search_unesp_dracena_epmc':
      return typeof searchUnespDracenaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Dracena (Europe PMC) indisponível' };

    case 'ext_search_unesp_marilia_epmc':
      return typeof searchUnespMariliaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Marília (Europe PMC) indisponível' };

    case 'ext_search_unesp_franca_epmc':
      return typeof searchUnespFrancaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Franca (Europe PMC) indisponível' };

    case 'ext_search_unicep_sao_carlos_epmc':
      return typeof searchUnicepSaoCarlosEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNICEP São Carlos (Europe PMC) indisponível' };

    case 'ext_search_unifai_adamantina_epmc':
      return typeof searchUnifaiAdamantinaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFAI Adamantina (Europe PMC) indisponível' };

    case 'ext_search_fema_assis_epmc':
      return typeof searchFemaAssisEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FEMA Assis (Europe PMC) indisponível' };

    case 'ext_search_fatec_lins_crossref':
      return typeof searchFatecLinsCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Lins (Crossref) indisponível' };

    case 'ext_search_fatec_bauru_crossref':
      return typeof searchFatecBauruCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Bauru (Crossref) indisponível' };

    case 'ext_search_fatec_marilia_crossref':
      return typeof searchFatecMariliaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Marília (Crossref) indisponível' };

    case 'ext_search_fatec_sertaozinho_crossref':
      return typeof searchFatecSertaozinhoCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Sertãozinho (Crossref) indisponível' };

    case 'ext_search_ifsp_araraquara_crossref':
      return typeof searchIfspAraraquaraCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Câmpus Araraquara (Crossref) indisponível' };

    case 'ext_search_ifsp_matao_crossref':
      return typeof searchIfspMataoCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Câmpus Matão (Crossref) indisponível' };

    case 'ext_search_fib_bauru_crossref':
      return typeof searchFibBauruCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FIB Bauru (Crossref) indisponível' };

    case 'ext_search_moura_lacerda_rp_crossref':
      return typeof searchMouraLacerdaRpCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Moura Lacerda Ribeirão Preto (Crossref) indisponível' };

    case 'ext_search_unesp_botucatu_epmc':
      return typeof searchUnespBotucatuEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Botucatu (Europe PMC) indisponível' };

    case 'ext_search_usp_fob_bauru_epmc':
      return typeof searchUspFobBauruEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP FOB Bauru (Europe PMC) indisponível' };

    case 'ext_search_unesp_rio_claro_epmc':
      return typeof searchUnespRioClaroEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Rio Claro (Europe PMC) indisponível' };

    case 'ext_search_usp_ffclrp_rp_epmc':
      return typeof searchUspFfclrpRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP FFCLRP Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_usp_fcfrp_rp_epmc':
      return typeof searchUspFcfrpRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP FCFRP Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_usp_fmrp_rp_epmc':
      return typeof searchUspFmrpRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP FMRP Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_usp_hrac_bauru_epmc':
      return typeof searchUspHracBauruEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP HRAC Bauru (Europe PMC) indisponível' };

    case 'ext_search_unisagrado_bauru_epmc':
      return typeof searchUnisagradoBauruEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNISAGRADO Bauru (Europe PMC) indisponível' };

    case 'ext_search_unifio_ourinhos_epmc':
      return typeof searchUnifioOurinhosEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFIO Ourinhos (Europe PMC) indisponível' };

    case 'ext_search_usp_ifsc_sao_carlos_epmc':
      return typeof searchUspIfscSaoCarlosEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP IFSC São Carlos (Europe PMC) indisponível' };

    case 'ext_search_usp_forp_rp_epmc':
      return typeof searchUspForpRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP FORP Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_usp_iqsc_sao_carlos_epmc':
      return typeof searchUspIqscSaoCarlosEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP IQSC São Carlos (Europe PMC) indisponível' };

    case 'ext_search_unesp_rosana_epmc':
      return typeof searchUnespRosanaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Rosana (Europe PMC) indisponível' };

    case 'ext_search_unifacef_franca_epmc':
      return typeof searchUnifacefFrancaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Uni-FACEF Franca (Europe PMC) indisponível' };

    case 'ext_search_fatec_garca_crossref':
      return typeof searchFatecGarcaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Garça (Crossref) indisponível' };

    case 'ext_search_fatec_adamantina_crossref':
      return typeof searchFatecAdamantinaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Adamantina (Crossref) indisponível' };

    case 'ext_search_fatec_jahu_crossref':
      return typeof searchFatecJahuCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Jahu (Crossref) indisponível' };

    case 'ext_search_ifsp_sertaozinho_crossref':
      return typeof searchIfspSertaozinhoCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Câmpus Sertãozinho (Crossref) indisponível' };

    case 'ext_search_faccat_tupa_crossref':
      return typeof searchFaccatTupaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FACCAT Tupã (Crossref) indisponível' };

    case 'ext_search_univem_marilia_crossref':
      return typeof searchUnivemMariliaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIVEM Marília (Crossref) indisponível' };

    case 'ext_search_unifev_votuporanga_epmc':
      return typeof searchUnifevVotuporangaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFEV Votuporanga (Europe PMC) indisponível' };

    case 'ext_search_santa_casa_jales_epmc':
      return typeof searchSantaCasaJalesEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Santa Casa de Jales (Europe PMC) indisponível' };

    case 'ext_search_unimar_marilia_epmc':
      return typeof searchUnimarMariliaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIMAR Marília (Europe PMC) indisponível' };

    case 'ext_search_unifran_franca_epmc':
      return typeof searchUnifranFrancaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFRAN Franca (Europe PMC) indisponível' };

    case 'ext_search_barao_maua_rp_epmc':
      return typeof searchBaraoMauaRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Barão de Mauá Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_hospital_amaral_carvalho_epmc':
      return typeof searchHospitalAmaralCarvalhoEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hospital Amaral Carvalho Jaú (Europe PMC) indisponível' };

    case 'ext_search_santa_casa_araraquara_epmc':
      return typeof searchSantaCasaAraraquaraEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Santa Casa de Araraquara (Europe PMC) indisponível' };

    case 'ext_search_santa_casa_bauru_epmc':
      return typeof searchSantaCasaBauruEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Santa Casa de Bauru (Europe PMC) indisponível' };

    case 'ext_search_he_bauru_epmc':
      return typeof searchHeBauruEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hospital Estadual de Bauru (Europe PMC) indisponível' };

    case 'ext_search_santa_casa_marilia_epmc':
      return typeof searchSantaCasaMariliaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Santa Casa de Marília (Europe PMC) indisponível' };

    case 'ext_search_santa_casa_rp_epmc':
      return typeof searchSantaCasaRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Santa Casa de Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_hcrp_usp_epmc':
      return typeof searchHcrpUspEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HC-FMRP-USP Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_unesp_ourinhos_epmc':
      return typeof searchUnespOurinhosEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ourinhos (Europe PMC) indisponível' };

    case 'ext_search_unip_araraquara_epmc':
      return typeof searchUnipAraraquaraEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIP Araraquara (Europe PMC) indisponível' };

    case 'ext_search_fatec_barretos_crossref':
      return typeof searchFatecBarretosCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Barretos (Crossref) indisponível' };

    case 'ext_search_fatec_araraquara_crossref':
      return typeof searchFatecAraraquaraCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Araraquara (Crossref) indisponível' };

    case 'ext_search_ifsp_ilha_solteira_crossref':
      return typeof searchIfspIlhaSolteiraCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Ilha Solteira (Crossref) indisponível' };

    case 'ext_search_ifsp_epitacio_crossref':
      return typeof searchIfspEpitacioCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Presidente Epitácio (Crossref) indisponível' };

    case 'ext_search_ifsp_botucatu_crossref':
      return typeof searchIfspBotucatuCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Botucatu (Crossref) indisponível' };

    case 'ext_search_unesp_tupa_crossref':
      return typeof searchUnespTupaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Tupã (Crossref) indisponível' };

    case 'ext_search_usp_eerp_rp_epmc':
      return typeof searchUspEerpRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP EERP Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_usp_fearp_rp_epmc':
      return typeof searchUspFearpRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP FEA-RP Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_hemocentro_rp_epmc':
      return typeof searchHemocentroRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hemocentro de Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_usp_eesc_sao_carlos_epmc':
      return typeof searchUspEescSaoCarlosEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP EESC São Carlos (Europe PMC) indisponível' };

    case 'ext_search_embrapa_pec_sudeste_epmc':
      return typeof searchEmbrapaPecSudesteEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Embrapa Pecuária Sudeste (Europe PMC) indisponível' };

    case 'ext_search_santa_casa_franca_epmc':
      return typeof searchSantaCasaFrancaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Santa Casa de Franca (Europe PMC) indisponível' };

    case 'ext_search_anhanguera_rp_epmc':
      return typeof searchAnhangueraRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Anhanguera Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_estacio_rp_epmc':
      return typeof searchEstacioRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Estácio Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_hc_botucatu_epmc':
      return typeof searchHcBotucatuEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HC Botucatu (Europe PMC) indisponível' };

    case 'ext_search_hc_marilia_epmc':
      return typeof searchHcMariliaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HC Marília (Europe PMC) indisponível' };

    case 'ext_search_hb_bauru_epmc':
      return typeof searchHbBauruEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hospital de Base de Bauru (Europe PMC) indisponível' };

    case 'ext_search_famesp_botucatu_epmc':
      return typeof searchFamespBotucatuEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FAMESP Botucatu (Europe PMC) indisponível' };

    case 'ext_search_unesp_sorocaba_epmc':
      return typeof searchUnespSorocabaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Sorocaba (Europe PMC) indisponível' };

    case 'ext_search_unesp_sjc_epmc':
      return typeof searchUnespSjcEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP São José dos Campos (Europe PMC) indisponível' };

    case 'ext_search_unesp_registro_epmc':
      return typeof searchUnespRegistroEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Registro (Europe PMC) indisponível' };

    case 'ext_search_unesp_itapeva_epmc':
      return typeof searchUnespItapevaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Itapeva (Europe PMC) indisponível' };

    case 'ext_search_unesp_guaratingueta_epmc':
      return typeof searchUnespGuaratinguetaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Guaratinguetá (Europe PMC) indisponível' };

    case 'ext_search_unifeob_sjbg_epmc':
      return typeof searchUnifeobSjbgEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFEOB São João da Boa Vista (Europe PMC) indisponível' };

    case 'ext_search_ifsp_piracicaba_crossref':
      return typeof searchIfspPiracicabaCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Piracicaba (Crossref) indisponível' };

    case 'ext_search_ifsp_registro_crossref':
      return typeof searchIfspRegistroCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Registro (Crossref) indisponível' };

    case 'ext_search_ha_barretos_irc_epmc':
      return typeof searchHaBarretosIrcEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CPOM Barretos (Europe PMC) indisponível' };

    case 'ext_search_unesp_feis_epmc':
      return typeof searchUnespFeisEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FEIS Ilha Solteira (Europe PMC) indisponível' };

    case 'ext_search_unesp_fcav_epmc':
      return typeof searchUnespFcavEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FCAV Jaboticabal (Europe PMC) indisponível' };

    case 'ext_search_unesp_fcl_araraquara_epmc':
      return typeof searchUnespFclAraraquaraEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FCLAr Araraquara (Europe PMC) indisponível' };

    case 'ext_search_unesp_bauru_fc_epmc':
      return typeof searchUnespBauruFcEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FC Bauru (Europe PMC) indisponível' };

    case 'ext_search_unesp_fmvz_botucatu_epmc':
      return typeof searchUnespFmvzBotucatuEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FMVZ Botucatu (Europe PMC) indisponível' };

    case 'ext_search_unesp_ibb_botucatu_epmc':
      return typeof searchUnespIbbBotucatuEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP IBB Botucatu (Europe PMC) indisponível' };

    case 'ext_search_unesp_fca_botucatu_epmc':
      return typeof searchUnespFcaBotucatuEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FCA Botucatu (Europe PMC) indisponível' };

    case 'ext_search_unesp_fct_epmc':
      return typeof searchUnespFctEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FCT Presidente Prudente (Europe PMC) indisponível' };

    case 'ext_search_fatec_botucatu_epmc':
      return typeof searchFatecBotucatuEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Botucatu (Europe PMC) indisponível' };

    case 'ext_search_usp_esalq_piracicaba_epmc':
      return typeof searchUspEsalqPiracicabaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP ESALQ Piracicaba (Europe PMC) indisponível' };

    case 'ext_search_usp_cena_piracicaba_epmc':
      return typeof searchUspCenaPiracicabaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USP CENA Piracicaba (Europe PMC) indisponível' };

    case 'ext_search_fop_unicamp_epmc':
      return typeof searchFopUnicampEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNICAMP FOP Piracicaba (Europe PMC) indisponível' };

    case 'ext_search_puccamp_epmc':
      return typeof searchPuccampEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo PUC-Campinas (Europe PMC) indisponível' };

    case 'ext_search_unimep_piracicaba_epmc':
      return typeof searchUnimepPiracicabaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIMEP Piracicaba (Europe PMC) indisponível' };

    case 'ext_search_slmandic_campinas_epmc':
      return typeof searchSlmandicCampinasEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo São Leopoldo Mandic (Europe PMC) indisponível' };

    case 'ext_search_ital_campinas_epmc':
      return typeof searchItalCampinasEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo ITAL Campinas (Europe PMC) indisponível' };

    case 'ext_search_embrapa_meio_amb_epmc':
      return typeof searchEmbrapaMeioAmbEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Embrapa Meio Ambiente (Europe PMC) indisponível' };

    case 'ext_search_usf_oasisbr':
      return typeof searchUsfOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo USF São Francisco (OASISBR) indisponível' };

    case 'ext_search_unisantos_oasisbr':
      return typeof searchUnisantosOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNISANTOS (OASISBR) indisponível' };

    case 'ext_search_unesp_fcfar_epmc':
      return typeof searchUnespFcfarEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FCFAr Araraquara (Europe PMC) indisponível' };

    case 'ext_search_unesp_foar_epmc':
      return typeof searchUnespFoarEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FOAr Araraquara (Europe PMC) indisponível' };

    case 'ext_search_unesp_iq_araraquara_epmc':
      return typeof searchUnespIqAraraquaraEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP IQ Araraquara (Europe PMC) indisponível' };

    case 'ext_search_unesp_araraquara_bio_epmc':
      return typeof searchUnespAraraquaraBioEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Araraquara Bioquímica (Europe PMC) indisponível' };

    case 'ext_search_unesp_fmb_botucatu_epmc':
      return typeof searchUnespFmbBotucatuEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FMB Botucatu (Europe PMC) indisponível' };

    case 'ext_search_unesp_feb_bauru_epmc':
      return typeof searchUnespFebBauruEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FEB Bauru (Europe PMC) indisponível' };

    case 'ext_search_unesp_fcl_assis_epmc':
      return typeof searchUnespFclAssisEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FCL Assis (Europe PMC) indisponível' };

    case 'ext_search_unesp_ib_rc_epmc':
      return typeof searchUnespIbRcEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP IB Rio Claro (Europe PMC) indisponível' };

    case 'ext_search_unesp_igce_rc_epmc':
      return typeof searchUnespIgceRcEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP IGCE Rio Claro (Europe PMC) indisponível' };

    case 'ext_search_famerp_epmc':
      return typeof searchFamerpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FAMERP SJRP (Europe PMC) indisponível' };

    case 'ext_search_faceres_epmc':
      return typeof searchFaceresEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FACERES SJRP (Europe PMC) indisponível' };

    case 'ext_search_unirp_epmc':
      return typeof searchUnirpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIRP SJRP (Europe PMC) indisponível' };

    case 'ext_search_unifeb_epmc':
      return typeof searchUnifebEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFEB Barretos (Europe PMC) indisponível' };

    case 'ext_search_uniara_epmc':
      return typeof searchUniaraEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIARA Araraquara (Europe PMC) indisponível' };

    case 'ext_search_unifafibe_beb_epmc':
      return typeof searchUnifafibeBebEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFAFIBE Bebedouro (Europe PMC) indisponível' };

    case 'ext_search_centro_onco_rp_epmc':
      return typeof searchCentroOncoRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Oncologia Ribeirão Preto (Europe PMC) indisponível' };

    case 'ext_search_cnpem_campinas_epmc':
      return typeof searchCnpemCampinasEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo CNPEM Campinas (Europe PMC) indisponível' };

    case 'ext_search_iac_campinas_epmc':
      return typeof searchIacCampinasEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IAC Campinas (Europe PMC) indisponível' };

    case 'ext_search_fmj_jundiai_epmc':
      return typeof searchFmjJundiaiEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FMJ Jundiaí (Europe PMC) indisponível' };

    case 'ext_search_ifsp_campinas_epmc':
      return typeof searchIfspCampinasEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IFSP Campinas (Europe PMC) indisponível' };

    case 'ext_search_hr_prudente_epmc':
      return typeof searchHrPrudenteEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HRPP Presidente Prudente (Europe PMC) indisponível' };

    case 'ext_search_unip_bauru_epmc':
      return typeof searchUnipBauruEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIP Bauru (Europe PMC) indisponível' };

    case 'ext_search_unip_campinas_epmc':
      return typeof searchUnipCampinasEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIP Campinas (Europe PMC) indisponível' };

    case 'ext_search_unip_sorocaba_epmc':
      return typeof searchUnipSorocabaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIP Sorocaba (Europe PMC) indisponível' };

    case 'ext_search_imes_catanduva_epmc':
      return typeof searchImesCatanduvaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo IMES Catanduva (Europe PMC) indisponível' };

    case 'ext_search_beneficencia_rp_epmc':
      return typeof searchBeneficenciaRpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Beneficência Portuguesa RP (Europe PMC) indisponível' };

    case 'ext_search_unesp_foa_aracatuba_epmc':
      return typeof searchUnespFoaAracatubaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FOA Araçatuba (Europe PMC) indisponível' };

    case 'ext_search_unesp_fmva_aracatuba_epmc':
      return typeof searchUnespFmvaAracatubaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FMVA Araçatuba (Europe PMC) indisponível' };

    case 'ext_search_unesp_fc_bauru_ef_epmc':
      return typeof searchUnespFcBauruEfEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FC Educação Física Bauru (Europe PMC) indisponível' };

    case 'ext_search_unesp_marilia_ffc_epmc':
      return typeof searchUnespMariliaFfcEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP FFC Marília (Europe PMC) indisponível' };

    case 'ext_search_unesp_ict_sjc_epmc':
      return typeof searchUnespIctSjcEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP ICT SJC (Europe PMC) indisponível' };

    case 'ext_search_unesp_icts_sorocaba_epmc':
      return typeof searchUnespIctsSorocabaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP ICTS Sorocaba (Europe PMC) indisponível' };

    case 'ext_search_unimed_piracicaba_epmc':
      return typeof searchUnimedPiracicabaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Unimed Piracicaba (Europe PMC) indisponível' };

    case 'ext_search_fatec_jaboticabal_epmc':
      return typeof searchFatecJaboticabalEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FATEC Jaboticabal (Europe PMC) indisponível' };

    case 'ext_search_ufscar_sorocaba_epmc':
      return typeof searchUfscarSorocabaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFSCar Sorocaba (Europe PMC) indisponível' };

    case 'ext_search_ufscar_araras_epmc':
      return typeof searchUfscarArarasEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UFSCar Araras (Europe PMC) indisponível' };

    case 'ext_search_hemocentro_unicamp_epmc':
      return typeof searchHemocentroUnicampEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hemocentro UNICAMP (Europe PMC) indisponível' };

    case 'ext_search_hc_unicamp_epmc':
      return typeof searchHcUnicampEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo HC UNICAMP (Europe PMC) indisponível' };

    case 'ext_search_huc_puc_campinas_epmc':
      return typeof searchHucPucCampinasEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo Hospital PUC-Campinas (Europe PMC) indisponível' };

    case 'ext_search_unasp_sp_epmc':
      return typeof searchUnaspSpEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNASP SP (Europe PMC) indisponível' };

    case 'ext_search_feis_oasisbr':
      return typeof searchFeisOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira (OASISBR) indisponível' };

    case 'ext_search_feis_crossref':
      return typeof searchFeisCrossref === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira FEIS (Crossref) indisponível' };

    case 'ext_search_feis_fitossanidade_epmc':
      return typeof searchFeisFitossanidadeEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Fitossanidade indisponível' };

    case 'ext_search_feis_fitotecnia_epmc':
      return typeof searchFeisFitotecniaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Fitotecnia indisponível' };

    case 'ext_search_feis_zootecnia_epmc':
      return typeof searchFeisZootecniaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Zootecnia indisponível' };

    case 'ext_search_feis_biologia_epmc':
      return typeof searchFeisBiologiaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Biologia indisponível' };

    case 'ext_search_feis_eng_civil_epmc':
      return typeof searchFeisEngCivilEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Eng. Civil indisponível' };

    case 'ext_search_feis_eng_eletrica_epmc':
      return typeof searchFeisEngEletricaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Eng. Elétrica indisponível' };

    case 'ext_search_feis_eng_mecanica_epmc':
      return typeof searchFeisEngMecanicaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Eng. Mecânica indisponível' };

    case 'ext_search_feis_fisica_quimica_epmc':
      return typeof searchFeisFisicaQuimicaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Física e Química indisponível' };

    case 'ext_search_feis_matematica_epmc':
      return typeof searchFeisMatematicaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Matemática indisponível' };

    case 'ext_search_feis_solos_epmc':
      return typeof searchFeisSolosEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Solos indisponível' };

    case 'ext_search_feis_quimica_epmc':
      return typeof searchFeisQuimicaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Química indisponível' };

    case 'ext_search_feis_agro_epmc':
      return typeof searchFeisAgroEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Agronomia indisponível' };

    case 'ext_search_feis_energia_epmc':
      return typeof searchFeisEnergiaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Energia indisponível' };

    case 'ext_search_feis_ambiente_epmc':
      return typeof searchFeisAmbienteEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Ciências Ambientais indisponível' };

    case 'ext_search_feis_alimentos_epmc':
      return typeof searchFeisAlimentosEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Alimentos indisponível' };

    case 'ext_search_feis_ecologia_epmc':
      return typeof searchFeisEcologiaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Ecologia indisponível' };

    case 'ext_search_feis_biotecnologia_epmc':
      return typeof searchFeisBiotecnologiaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Biotecnologia indisponível' };

    case 'ext_search_feis_eng_agricola_epmc':
      return typeof searchFeisEngAgricolaEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNESP Ilha Solteira Eng. Agrícola indisponível' };

    case 'ext_search_unifunec_rfc_oai':
      return typeof searchUnifunecRfcOai === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC Científica Multidisciplinar indisponível' };

    case 'ext_search_unifunec_rfce_oai':
      return typeof searchUnifunecRfceOai === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC Ciências da Saúde e Biológicas indisponível' };

    case 'ext_search_unifunec_forum_oai':
      return typeof searchUnifunecForumOai === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC Fórum de Iniciação Científica indisponível' };

    case 'ext_search_unifunec_sempex_oai':
      return typeof searchUnifunecSempexOai === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC SEMPEX Direito indisponível' };

    case 'ext_search_unifunec_educ_oai':
      return typeof searchUnifunecEducOai === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FUNEC Científica Educação indisponível' };

    case 'ext_search_unifunec_rfco_oai':
      return typeof searchUnifunecRfcoOai === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FUNEC Científica Odontologia indisponível' };

    case 'ext_search_unifunec_rfcn_oai':
      return typeof searchUnifunecRfcnOai === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo FUNEC Científica Nutrição indisponível' };

    case 'ext_search_unifunec_asae_oai':
      return typeof searchUnifunecAsaeOai === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC Anais de Enfermagem indisponível' };

    case 'ext_search_unifunec_ajof_oai':
      return typeof searchUnifunecAjofOai === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC Anais de Odontologia indisponível' };

    case 'ext_search_unifunec_asp_oai':
      return typeof searchUnifunecAspOai === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC Anais de Psicologia indisponível' };

    case 'ext_search_unifunec_openalex':
      return typeof searchUnifunecOpenalex === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC OpenAlex indisponível' };

    case 'ext_search_unifunec_saude_openalex':
      return typeof searchUnifunecSaudeOpenalex === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC Ciências da Saúde indisponível' };

    case 'ext_search_unifunec_sociais_openalex':
      return typeof searchUnifunecSociaisOpenalex === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC Sociais e Humanas indisponível' };

    case 'ext_search_unifunec_vida_openalex':
      return typeof searchUnifunecVidaOpenalex === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC Ciências da Vida indisponível' };

    case 'ext_search_unifunec_fisicas_openalex':
      return typeof searchUnifunecFisicasOpenalex === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC Exatas e Engenharias indisponível' };

    case 'ext_search_unifunec_oasisbr':
      return typeof searchUnifunecOasisbr === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC / FUNEC OASISBR indisponível' };

    case 'ext_search_unifunec_epmc':
      return typeof searchUnifunecEpmc === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Módulo UNIFUNEC / FUNEC Europe PMC indisponível' };

    case 'ext_realtime_unified':
      if (typeof searchAllActiveReposStreaming !== 'function') {
        return { ok: false, errorDetail: 'Motor de busca unificada não carregado' };
      }
      if (!enabled || settings.extensionStates.ext_realtime_unified === false) {
        return { ok: false, errorDetail: 'Extensão obrigatória inativa' };
      }
      return { ok: true };

    case 'ext_duplicate_bots':
      return typeof runDuplicateBotsOverArticles === 'function' &&
        typeof scanFirestoreForDuplicates === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Robôs anti-duplicatas não carregados' };

    case 'ext_scholar_importer':
      return typeof detectGoogleScholarInput === 'function' &&
        typeof parseBibtexEntries === 'function' &&
        typeof resolveArticleByDoi === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Importador bibliográfico incompleto' };

    case 'ext_citations_abnt':
      return typeof buildCitations === 'function' && typeof buildBulkLatex === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Gerador de citações (ABNT/LaTeX) indisponível' };

    case 'ext_link_guard': {
      if (typeof syncLinkGuardRuntime !== 'function' || typeof formatExternalUrl !== 'function') {
        return { ok: false, errorDetail: 'Módulo de proteção de links não carregado' };
      }
      const runtime = getRuntimeLinkGuardConfig();
      if (runtime.enabled !== enabled) {
        return { ok: false, errorDetail: 'Estado do Link Guard não sincronizado no runtime' };
      }
      if (enabled && !normalizeRedirectPrefix(runtime.prefix)) {
        return { ok: false, errorDetail: 'Prefixo do Link Guard inválido ou ausente' };
      }
      return { ok: true };
    }

    case 'ext_robots_txt':
      return typeof window !== 'undefined' && typeof formatExternalUrl === 'function'
        ? { ok: true }
        : { ok: false, errorDetail: 'Verificador robots.txt não inicializado' };

    case 'ext_theme_switcher':
      return Array.isArray(ALL_THEME_OPTIONS) &&
        ALL_THEME_OPTIONS.length >= 10 &&
        isValidAppearanceTheme(settings.defaultTheme)
        ? { ok: true }
        : { ok: false, errorDetail: 'Catálogo de temas incompleto ou inválido' };

    case 'ext_archive_ai_shield': {
      if (
        typeof syncContentProtectionRuntime !== 'function' ||
        typeof isArchiveProxyEnvironment !== 'function'
      ) {
        return { ok: false, errorDetail: 'Escudo Anti-Wayback não carregado' };
      }
      const protectionState = getContentProtectionState();
      if (protectionState.archiveAiShieldEnabled !== enabled) {
        return { ok: false, errorDetail: 'Escudo Anti-Wayback dessincronizado' };
      }
      return { ok: true };
    }

    case 'ext_wikimedia_anti_copy': {
      if (
        typeof syncContentProtectionRuntime !== 'function' ||
        typeof isWikimediaEnvironment !== 'function'
      ) {
        return { ok: false, errorDetail: 'Escudo Anti-Wikimedia não carregado' };
      }
      const protectionState = getContentProtectionState();
      if (protectionState.wikimediaAntiCopyEnabled !== enabled) {
        return { ok: false, errorDetail: 'Escudo Anti-Wikimedia dessincronizado' };
      }
      return { ok: true };
    }

    default:
      return { ok: false, errorDetail: 'Extensão desconhecida no manifesto' };
  }
}

export function buildAndVerifyExtensionDiagnostics(
  settings: AdminSystemSettings,
  simulateIncompleteIds: Set<ExtensionId> = new Set(),
): {
  diagnostics: ExtensionLoadDiagnostic[];
  check: ExtensionCompletenessCheck;
} {
  if (!Array.isArray(EXTENSION_REGISTRY) || EXTENSION_REGISTRY.length === 0) {
    return {
      diagnostics: [],
      check: {
        complete: false,
        verifiedCount: 0,
        expectedCount: 0,
        failedIds: [],
        reason: 'Registro central de extensões vazio ou corrompido.',
      },
    };
  }

  // Ensure uniqueness of registered extension IDs
  const seenIds = new Set<ExtensionId>();
  const diagnostics: ExtensionLoadDiagnostic[] = [];
  const failedIds: ExtensionId[] = [];
  let firstError: string | null = null;

  for (const ext of EXTENSION_REGISTRY) {
    if (seenIds.has(ext.id)) {
      return {
        diagnostics,
        check: {
          complete: false,
          verifiedCount: diagnostics.filter((d) => d.loaded).length,
          expectedCount: EXTENSION_REGISTRY.length,
          failedIds: [ext.id],
          reason: `ID de extensão duplicado no registro (${ext.id}).`,
        },
      };
    }
    seenIds.add(ext.id);

    const rawState = settings.extensionStates?.[ext.id];
    const hasValidBooleanState = typeof rawState === 'boolean';
    const enabled = ext.required ? rawState === true : rawState !== false;

    if (!hasValidBooleanState || simulateIncompleteIds.has(ext.id)) {
      const errorMsg = simulateIncompleteIds.has(ext.id)
        ? 'Falha simulada no carregamento completo do módulo'
        : 'Estado da extensão ausente ou inválido no manifesto';
      diagnostics.push({
        id: ext.id,
        name: ext.name,
        enabled: false,
        loaded: false,
        statusText: errorMsg,
      });
      failedIds.push(ext.id);
      if (!firstError) {
        firstError = `Extensão "${ext.name}" não foi carregada corretamente: ${errorMsg}.`;
      }
      continue;
    }

    const runtimeCheck = verifySingleExtensionRuntime(ext, settings, enabled);
    if (!runtimeCheck.ok) {
      const errorMsg = runtimeCheck.errorDetail || 'Falha na verificação de integridade';
      diagnostics.push({
        id: ext.id,
        name: ext.name,
        enabled,
        loaded: false,
        statusText: errorMsg,
      });
      failedIds.push(ext.id);
      if (!firstError) {
        firstError = `Extensão "${ext.name}" não foi carregada corretamente: ${errorMsg}.`;
      }
      continue;
    }

    diagnostics.push({
      id: ext.id,
      name: ext.name,
      enabled,
      loaded: true,
      statusText: enabled ? `Ativa (${ext.version})` : 'Desativada pelo Administrador',
    });
  }

  const verifiedCount = diagnostics.filter((d) => d.loaded).length;
  const complete =
    failedIds.length === 0 &&
    diagnostics.length === EXTENSION_REGISTRY.length &&
    verifiedCount === EXTENSION_REGISTRY.length;

  return {
    diagnostics,
    check: {
      complete,
      verifiedCount,
      expectedCount: EXTENSION_REGISTRY.length,
      failedIds,
      reason: complete
        ? null
        : firstError ||
          `Apenas ${verifiedCount} de ${EXTENSION_REGISTRY.length} extensões foram carregadas por completo.`,
    },
  };
}

export function isExtensionBootVerified(
  bootStatus: string,
  diagnostics: ExtensionLoadDiagnostic[],
): boolean {
  if (bootStatus !== 'ready') return false;
  if (!Array.isArray(EXTENSION_REGISTRY) || EXTENSION_REGISTRY.length === 0) return false;
  if (diagnostics.length !== EXTENSION_REGISTRY.length) return false;

  const diagMap = new Map<ExtensionId, ExtensionLoadDiagnostic>();
  for (const diag of diagnostics) {
    diagMap.set(diag.id, diag);
  }
  if (diagMap.size !== EXTENSION_REGISTRY.length) return false;

  for (const ext of EXTENSION_REGISTRY) {
    const diag = diagMap.get(ext.id);
    if (!diag || !diag.loaded) return false;
    if (ext.required && !diag.enabled) return false;
  }

  return true;
}
