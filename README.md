# Biblioteca Científica — WazzimaGiygg Acadêmico
 
Portal científico de acesso livre e gratuito do ecossistema **WazzimaGiygg** ([cientifico.wazzimagiygg.com](https://cientifico.wazzimagiygg.com)) para busca federada, leitura, publicação, importação bibliográfica e geração de citações acadêmicas em múltiplos formatos.
 
---
 
## Principais Funcionalidades
 
### 1. Busca Unificada em Tempo Real (`WAD.08.1AY.01`)
Pesquise no acervo local (Firestore) e em fontes científicas externas em uma única consulta, com os resultados exibidos conforme cada fonte responde. Há **1008 extensões de busca** (**1010 modos de busca** no total, somando *Pesquisa Unificada* e *Acervo local*), que o administrador pode ativar ou desativar individualmente. As fontes reúnem APIs científicas abertas, agregadores **VuFind**, repositórios **DSpace 7/8**, **InvenioRDM** e portais **Dataverse** da América Latina, América do Norte, Europa, Ásia, África e Oceania — cobrindo artigos, preprints, revisões sistemáticas, meta-análises, relatos de caso, editoriais, cartas e comentários científicos, erratas, retratações, biografias, ensaios clínicos (fases I–IV, randomizados, controlados, de equivalência e pragmáticos), estudos com gêmeos, estudos de avaliação, conferências clínicas e de consenso, diretrizes clínicas, estudos comparativos, multicêntricos, observacionais e de validação, pesquisas financiadas (NIH e internacionais), notícias científicas, artigos introdutórios, teses (incluindo HDR e memórias), working papers, anais e números especiais, blogs científicos, livros e capítulos, planos de gestão de dados (DMP), propostas, entregáveis, tratamentos taxonômicos, traduções, apresentações, pôsteres, aulas, conferências, relatórios técnicos, **software, modelos e demos de IA (Hugging Face, OpenML, GitHub e crates.io)**, documentação e fluxos de trabalho científicos, figuras, diagramas, fotografias, gráficos, mapas, áudios e vídeos acadêmicos, **consulta direta por ID ISBN e ISSN**, **citações, referências e metadados por DOI**, **perfis ORCID e autoridades (VIAF, LCNAF, LCSH, IdRef/ABES)**, **projetos europeus CORDIS**, patentes, compostos químicos, ontologias, projetos financiados, conjuntos de dados (incluindo **data.gouv.fr**, **data.gov.uk** e **Open Canada**), **dicionários em português** e **bases de CID e doenças** (pode haver sobreposição entre bases). Parte das consultas depende do servidor (`server.ts`).

- **Seletor recolhível de fontes**: inicia recolhido exibindo apenas a fonte ativa e o botão de alternância com a contagem de fontes disponíveis; ao expandir, oferece **filtro rápido por nome**, lista rolável compacta e recolhimento automático após a escolha para manter a página organizada.
 
<details>
<summary>Lista das 1008 fontes</summary>
 
| Fonte | Extensão |
| --- | --- |
| Google Acadêmico | `ext_search_scholar` |
| SciELO Oficial | `ext_search_scielo` |
| OpenAlex (250M+) | `ext_search_openalex` |
| Europe PMC / PubMed | `ext_search_epmc` |
| DOAJ Open Access | `ext_search_doaj` |
| Crossref DOI | `ext_search_crossref` |
| arXiv Pre-prints | `ext_search_arxiv` |
| Zenodo / CERN OpenAIRE | `ext_search_zenodo` |
| PLOS Open Science | `ext_search_plos` |
| HAL Science Ouverte | `ext_search_hal` |
| PubMed / NCBI | `ext_search_pubmed` |
| BDTD Brasil (Teses & Dissertações) | `ext_search_bdtd` |
| OpenAIRE (Ciência Aberta EU) | `ext_search_openaire` |
| ERIC (Educação & Pedagogia) | `ext_search_eric` |
| DataCite Commons (DOI Global) | `ext_search_datacite` |
| OSF Preprints (PsyArXiv / SocArXiv) | `ext_search_osf` |
| LA Referencia (América Latina) | `ext_search_lareferencia` |
| bioRxiv / medRxiv Pre-prints | `ext_search_biorxiv` |
| eLife Sciences | `ext_search_elife` |
| ClinicalTrials.gov (NIH) | `ext_search_clinicaltrials` |
| NASA NTRS (Aeroespacial) | `ext_search_nasa` |
| Banco Mundial (Economia) | `ext_search_worldbank` |
| Dryad (Dados Científicos) | `ext_search_dryad` |
| PubMed Central (Texto Integral OA) | `ext_search_pmc` |
| NCBI Bookshelf (Livros & Manuais) | `ext_search_ncbibooks` |
| Harvard Dataverse | `ext_search_harvard` |
| GBIF Literature (Biodiversidade) | `ext_search_gbif` |
| ChEMBL / EMBL-EBI (Química) | `ext_search_chembl` |
| Biblioteca Digital da ONU | `ext_search_undl` |
| MIT DSpace (Artigos & Teses) | `ext_search_mitdspace` |
| OSTI.gov (Energia, Física & Eng.) | `ext_search_osti` |
| USGS (Geociências & Terra) | `ext_search_usgs` |
| BioStudies / EMBL-EBI | `ext_search_biostudies` |
| MedlinePlus / NLM (Saúde) | `ext_search_medlineplus` |
| Crossref Livros & Monografias | `ext_search_crossrefbooks` |
| INSPIRE-HEP (Física CERN/DESY) | `ext_search_inspirehep` |
| CiNii Research (Japão / NII) | `ext_search_cinii` |
| J-STAGE (Periódicos do Japão) | `ext_search_jstage` |
| CEPAL / ONU (América Latina) | `ext_search_cepal` |
| UNESP Repositório (Brasil) | `ext_search_unesp` |
| NBER Working Papers (Economia) | `ext_search_nber` |
| CaltechDATA (Caltech) | `ext_search_caltechdata` |
| EUDAT B2SHARE (Dados EU) | `ext_search_b2share` |
| UFMG Repositório (Brasil) | `ext_search_ufmg` |
| UFBA Repositório (Brasil) | `ext_search_ufba` |
| IPEA (Economia & Políticas Públicas) | `ext_search_ipea` |
| CONICET Digital (Argentina) | `ext_search_conicet` |
| Borealis (Dataverse Canadá) | `ext_search_borealis` |
| DataverseNL (Holanda) | `ext_search_dataversenl` |
| heiDATA (Heidelberg / Alemanha) | `ext_search_heidata` |
| TU Wien Research Data (Áustria) | `ext_search_tuwien` |
| UPorto Repositório Aberto (Portugal) | `ext_search_uporto` |
| CERN Open Data (LHC / Física) | `ext_search_cernopendata` |
| UFRJ Pantheon (Brasil) | `ext_search_ufrj` |
| UFU Repositório (Brasil) | `ext_search_ufu` |
| UFLA Repositório (Agronomia & Bio) | `ext_search_ufla` |
| UFES Repositório (Brasil) | `ext_search_ufes` |
| Uniandes Séneca (Colômbia) | `ext_search_uniandes` |
| PUCP Repositório (Peru) | `ext_search_pucp` |
| Northwestern Prism (EUA) | `ext_search_northwestern` |
| NYU UltraViolet (New York Univ.) | `ext_search_nyu` |
| ULisboa Repositório (Portugal) | `ext_search_ulisboa` |
| UPV RiuNet (Espanha) | `ext_search_upv` |
| ISCTE-IUL Repositório (Portugal) | `ext_search_iscte` |
| UFSCar Repositório (Brasil) | `ext_search_ufscar` |
| UFJF Repositório (Brasil) | `ext_search_ufjf` |
| UdelaR Colibrí (Uruguai) | `ext_search_udelar` |
| CORA / CSUC (Catalunha) | `ext_search_csuc` |
| QDR Syracuse (Ciências Sociais) | `ext_search_qdr` |
| TU Graz Repository (Áustria) | `ext_search_tugraz` |
| FAU OPEN (Alemanha) | `ext_search_fau` |
| UFAM TEDE (Amazonas / Brasil) | `ext_search_ufam` |
| UFMS Repositório (Brasil) | `ext_search_ufms` |
| UFPA Repositório (Brasil / Amazônia) | `ext_search_ufpa` |
| FURG Repositório (Oceanografia / Brasil) | `ext_search_furg` |
| DaRUS (Stuttgart / Alemanha) | `ext_search_darus` |
| DataverseNO (Noruega) | `ext_search_dataverseno` |
| UniMi Dataverse (Milão / Itália) | `ext_search_unimi` |
| UFV Locus (Brasil) | `ext_search_ufv` |
| RCAAP Comum (Portugal) | `ext_search_rcaap` |
| UAc Repositório (Açores / Portugal) | `ext_search_uac` |
| UTAD Repositório (Portugal) | `ext_search_utad` |
| Ohio State Knowledge Bank (EUA) | `ext_search_osu` |
| UVA LibraData (EUA) | `ext_search_uva` |
| AUSSDA (Áustria) | `ext_search_aussda` |
| Jülich DATA (Alemanha) | `ext_search_fzjuelich` |
| CROSSDA (Croácia) | `ext_search_crossda` |
| PKU Open Data (Pequim / China) | `ext_search_pku` |
| IFMG Repositório (Brasil) | `ext_search_ifmg` |
| IPL Repositório (Lisboa / Portugal) | `ext_search_ipl` |
| IPB Biblioteca Digital (Portugal) | `ext_search_ipb` |
| Open Knowledge Repository (Banco Mundial) | `ext_search_okr` |
| uO Research (Ottawa / Canadá) | `ext_search_uottawa` |
| ResearchSpace Auckland (Nova Zelândia) | `ext_search_auckland` |
| Dipòsit UB (Barcelona / Espanha) | `ext_search_ub` |
| idUS Sevilla (Espanha) | `ext_search_us` |
| ASU Dataverse (Arizona / EUA) | `ext_search_asu` |
| FIU Dataverse (Florida / EUA) | `ext_search_fiu` |
| Penn ScholarlyCommons (EUA) | `ext_search_penn` |
| VTechWorks (Virginia Tech / EUA) | `ext_search_vt` |
| UD Dataverse (Delaware / EUA) | `ext_search_udel` |
| ScholarBank@NUS (Singapura) | `ext_search_nus` |
| UPSpace (Pretória / África do Sul) | `ext_search_upza` |
| OpenScholar DUT (África do Sul) | `ext_search_dut` |
| UI Repository (Ibadan / Nigéria) | `ext_search_uibadan` |
| IFBA Repositório (Brasil) | `ext_search_ifba` |
| UFCA Repositório (Brasil) | `ext_search_ufca` |
| ISMT Repositório (Coimbra / Portugal) | `ext_search_ismt` |
| Yale Dataverse (EUA) | `ext_search_yale` |
| Dartmouth Dataverse (EUA) | `ext_search_dartmouth` |
| Scholars' Bank (Oregon / EUA) | `ext_search_uoregon` |
| UNB Dataverse (Canadá) | `ext_search_unbca` |
| GUPEA (Gotemburgo / Suécia) | `ext_search_gupea` |
| UCP Repositório (Portugal) | `ext_search_ucp` |
| Sapientia UAlg (Algarve / Portugal) | `ext_search_ualg` |
| RIDDA2 UTP (Panamá) | `ext_search_utppa` |
| UNIPAMPA Repositório (Brasil) | `ext_search_unipampa` |
| UNILA DSpace (Brasil / LATAM) | `ext_search_unila` |
| Adelaide Digital Library (Austrália) | `ext_search_adelaide` |
| ScholarWorks@UMass (EUA) | `ext_search_umass` |
| MINDS@UW (Wisconsin / EUA) | `ext_search_wisc` |
| UCD Research Repository (Dublin / Irlanda) | `ext_search_ucd` |
| CORA Cork (Irlanda) | `ext_search_ucc` |
| MSpace Manitoba (Canadá) | `ext_search_manitoba` |
| UWC ETD (África do Sul) | `ext_search_uwc` |
| DigitUMa (Madeira / Portugal) | `ext_search_uma` |
| IPCB Repositório (Portugal) | `ext_search_ipcb` |
| IFB Repositório (Brasília / Brasil) | `ext_search_ifb` |
| Digital Conservancy (Minnesota / EUA) | `ext_search_umn` |
| IU Indianapolis ScholarWorks (EUA) | `ext_search_iuindy` |
| Comillas Repositório (Madri / Espanha) | `ext_search_comillas` |
| UDSpace (Delaware / EUA) | `ext_search_udspace` |
| Temple ScholarShare (EUA) | `ext_search_temple` |
| Eldorado TU Dortmund (Alemanha) | `ext_search_tudortmund` |
| Mason Dataverse (George Mason / EUA) | `ext_search_gmu` |
| IPBeja Repositório (Portugal) | `ext_search_ipbeja` |
| UFERSA Repositório (Brasil) | `ext_search_ufersa` |
| RI UEPG (Paraná / Brasil) | `ext_search_uepg` |
| IFSC Repositório (Brasil) | `ext_search_ifsc` |
| IFCE Repositório (Ceará / Brasil) | `ext_search_ifce` |
| DANS Archaeology (Holanda) | `ext_search_dansarch` |
| DANS Social Sciences (Holanda) | `ext_search_dansssh` |
| DANS Life Sciences (Holanda) | `ext_search_danslife` |
| DANS Physical & Tech (Holanda) | `ext_search_dansphys` |
| Gutenberg Open Science (Mainz / Alemanha) | `ext_search_mainz` |
| JLUpub Giessen (Alemanha) | `ext_search_giessen` |
| IPV Repositório (Viseu / Portugal) | `ext_search_ipv` |
| PUCP Datos (Lima / Peru) | `ext_search_pucpdatos` |
| IFAP Repositório (Amapá / Brasil) | `ext_search_ifap` |
| IFMS Repositório (MS / Brasil) | `ext_search_ifms` |
| edoc.unibas.ch (Basel / Suíça) | `ext_search_unibas` |
| UPCommons UPC (Barcelona / Espanha) | `ext_search_upc` |
| PRISM UCalgary (Canadá) | `ext_search_ucalgary` |
| WIReDSpace Wits (África do Sul) | `ext_search_wits` |
| DalSpace Dalhousie (Canadá) | `ext_search_dalhousie` |
| Javeriana Repositório (Colômbia) | `ext_search_javeriana` |
| e-Repositori UPF (Barcelona / Espanha) | `ext_search_upf` |
| RODERIC Valencia (Espanha) | `ext_search_uv` |
| Tuwhera AUT (Nova Zelândia) | `ext_search_aut` |
| MakIR Makerere (Uganda) | `ext_search_mak` |
| RepOD ICM (Polônia) | `ext_search_repod` |
| Arca Dados Fiocruz (Brasil) | `ext_search_fiocruz` |
| Biblioteca Digital UdeA (Colômbia) | `ext_search_udea` |
| Repositorio USIL (Peru) | `ext_search_usil` |
| Repositori UdL (Lleida / Espanha) | `ext_search_udl` |
| Academica-e UPNA (Navarra / Espanha) | `ext_search_upna` |
| Repositorio UAL (Almería / Espanha) | `ext_search_ual` |
| RUJA Jaén (Espanha) | `ext_search_ujaen` |
| IFRO Repositório (Rondônia / Brasil) | `ext_search_ifro` |
| RIUBU Burgos (Espanha) | `ext_search_ubu` |
| IFPE Repositório (Pernambuco / Brasil) | `ext_search_ifpe` |
| UCLA Dataverse (EUA) | `ext_search_ucla` |
| REDU Unicamp (Brasil) | `ext_search_redu` |
| CGIAR MEL Data (Global) | `ext_search_icarda` |
| RUJ Jagiellonian (Cracóvia / Polônia) | `ext_search_jagiellonian` |
| UCE DSpace (Quito / Equador) | `ext_search_uce` |
| OpenBU Boston Univ. (EUA) | `ext_search_bu` |
| UCuenca DSpace (Equador) | `ext_search_ucuenca` |
| ESPOL DSpace (Guayaquil / Equador) | `ext_search_espol` |
| Bilkent Repository (Ancara / Turquia) | `ext_search_bilkent` |
| KOPS Konstanz (Alemanha) | `ext_search_konstanz` |
| QSpace Qatar Univ. (Catar) | `ext_search_quqa` |
| edoc HU-Berlin (Alemanha) | `ext_search_huberlin` |
| ELTE EDIT (Budapeste / Hungria) | `ext_search_elte` |
| Hannover Repo (Alemanha) | `ext_search_hannover` |
| Nemertes Patras (Grécia) | `ext_search_upatras` |
| UA Repository (Arizona / EUA) | `ext_search_arizona` |
| UPC Repositório (Peru) | `ext_search_upc_pe` |
| POLEN ITU (Istambul / Turquia) | `ext_search_itu` |
| RDU UNC (Córdoba / Argentina) | `ext_search_unc_ar` |
| KU ScholarWorks (Kansas / EUA) | `ext_search_ku_us` |
| ScholarWorks AUB (Beirute / Líbano) | `ext_search_aub` |
| RepHip UNR (Rosário / Argentina) | `ext_search_unr_ar` |
| ResearchSpace UKZN (África do Sul) | `ext_search_ukzn` |
| Hacettepe Open Access (Turquia) | `ext_search_hacettepe` |
| KNUSTSpace (Gana) | `ext_search_knust` |
| UNSAAC Repositório (Cusco / Peru) | `ext_search_unsaac` |
| UPCH Cayetano Heredia (Peru) | `ext_search_upch` |
| SU+ Strathmore (Quênia) | `ext_search_strathke` |
| IFRR Repositório (Roraima / Brasil) | `ext_search_ifrr` |
| DR-NTU (Singapura) | `ext_search_ntu_dr` |
| Kyoto KURENAI (Japão) | `ext_search_kyoto` |
| Ankara Open Access (Turquia) | `ext_search_ankara` |
| ESPE Repositório (Equador) | `ext_search_espe` |
| SUNScholar (África do Sul) | `ext_search_sun_za` |
| UNNE Repositório (Argentina) | `ext_search_unne` |
| Utrecht Theses (Países Baixos) | `ext_search_uu_nl` |
| RUA Alicante (Espanha) | `ext_search_ua_es` |
| UIB Repositório (Espanha) | `ext_search_uib_es` |
| UVaDOC Valladolid (Espanha) | `ext_search_uva_es` |
| AMUR Poznań (Polônia) | `ext_search_amu_pl` |
| UNI Repositório (Peru) | `ext_search_uni_pe` |
| NTU Scholars (Taiwan) | `ext_search_ntu_tw` |
| MacSphere (McMaster / Canadá) | `ext_search_mcmaster` |
| UW ResearchWorks (Washington / EUA) | `ext_search_uw_edu` |
| Lincoln Archive (Nova Zelândia) | `ext_search_lincoln_nz` |
| Istanbul Open Access (Turquia) | `ext_search_istanbul_tr` |
| Marmara Open Access (Turquia) | `ext_search_marmara_tr` |
| UL Limerick (Irlanda) | `ext_search_ul_ie` |
| Selçuk Open Access (Turquia) | `ext_search_selcuk_tr` |
| Galway Repository (Irlanda) | `ext_search_nuig_ie` |
| UCCSpace (Gana) | `ext_search_ucc_gh` |
| TUT Vital (África do Sul) | `ext_search_tut_za` |
| CUT Repository (África do Sul) | `ext_search_cut_za` |
| Zaloamati UAM (México) | `ext_search_uam_mx` |
| UVicSpace (Victoria / Canadá) | `ext_search_uvic_ca` |
| Noesis UIS (Colômbia) | `ext_search_uis_co` |
| RIUD Distrital (Colômbia) | `ext_search_udistrital` |
| RIA UTN (Argentina) | `ext_search_utn_ar` |
| PUCP Tesis (Peru) | `ext_search_pucp_tesis` |
| USM Repositório (Chile) | `ext_search_usm_cl` |
| BUAP Repositório (México) | `ext_search_buap_mx` |
| Re-UNIR (Espanha) | `ext_search_reunir` |
| TEC Repositório (Costa Rica) | `ext_search_tec_cr` |
| PUCE Repositório (Equador) | `ext_search_puce_ec` |
| UTP Pereira (Colômbia) | `ext_search_utp_co` |
| TSpace Toronto (Canadá) | `ext_search_tspace_ca` |
| QSpace Queen’s (Canadá) | `ext_search_qspace_ca` |
| eRepo UEF (Finlândia) | `ext_search_erepo_uef` |
| YorkSpace (Canadá) | `ext_search_york_ca` |
| CPUT ETD (África do Sul) | `ext_search_cput_za` |
| UNZA Repository (Zâmbia) | `ext_search_unza_zm` |
| UDP Repositório (Chile) | `ext_search_udp_cl` |
| Unilibre Repositório (Colômbia) | `ext_search_unilibre` |
| UNIMINUTO (Colômbia) | `ext_search_uniminuto` |
| UNALM La Molina (Peru) | `ext_search_unalm_pe` |
| UCSM Santa María (Peru) | `ext_search_ucsm_pe` |
| O2 UOC (Espanha) | `ext_search_uoc` |
| ELIB Stuttgart (Alemanha) | `ext_search_uni_stuttgart` |
| Dione Piraeus (Grécia) | `ext_search_unipi_gr` |
| UNED Costa Rica | `ext_search_uned_cr` |
| GRO.data Göttingen (Alemanha) | `ext_search_goettingen_dv` |
| UNAB Bucaramanga (Colômbia) | `ext_search_unab_co` |
| UNAD Colômbia | `ext_search_unad_co` |
| PYXIDA AUEB (Grécia) | `ext_search_aueb_gr` |
| UNCP Huancayo (Peru) | `ext_search_uncp_pe` |
| bonndata Bonn (Alemanha) | `ext_search_bonn_dv` |
| Ciencia Unisalle (Colômbia) | `ext_search_lasalle_co` |
| RDI UNComa (Argentina) | `ext_search_unco_ar` |
| Icesi Repositório (Colômbia) | `ext_search_icesi` |
| VUT Brno (Rep. Tcheca) | `ext_search_vut_cz` |
| CEFET-MG (Brasil) | `ext_search_cefetmg` |
| Nottingham Repository (Reino Unido) | `ext_search_nottingham` |
| UAndes Repositório (Chile) | `ext_search_uandes_cl` |
| TEDE PUCRS (Brasil) | `ext_search_pucrs` |
| Kérwá UCR (Costa Rica) | `ext_search_ucr_cr` |
| RODBUK Cracóvia (Polônia) | `ext_search_rodbuk` |
| UBA FFyL (Argentina) | `ext_search_uba_ar` |
| e-CienciaDatos (Espanha) | `ext_search_eciencia_dv` |
| ESAN Repositório (Peru) | `ext_search_esan` |
| Sciences Po Data (França) | `ext_search_sciencespo` |
| CUHK Research Data (Hong Kong) | `ext_search_cuhk_dv` |
| CIP Dataverse (Peru / CGIAR) | `ext_search_cip_dv` |
| IFAL Repositório (Brasil) | `ext_search_ifal_br` |
| UFCSPA Repositório (Brasil) | `ext_search_ufcspa_br` |
| CIFOR Data (Indonésia / Global) | `ext_search_cifor_dv` |
| UMK Repozytorium (Polônia) | `ext_search_umk_pl` |
| BRIN Dataverse (Indonésia) | `ext_search_brin_dv` |
| ENAP Repositório (Brasil) | `ext_search_enap_br` |
| NYCU Dataverse (Taiwan) | `ext_search_nycu_dv` |
| LiDA Dataverse (Lituânia) | `ext_search_lida_dv` |
| AccedaCRIS ULPGC (Espanha) | `ext_search_ulpgc_es` |
| UW Repozytorium (Varsóvia / Polônia) | `ext_search_uw_warsaw` |
| ODISSEI Portal (Holanda) | `ext_search_odissei_dv` |
| VSB-TUO Ostrava (Rep. Tcheca) | `ext_search_vsb_cz` |
| UPCE Pardubice (Rep. Tcheca) | `ext_search_up_cz` |
| TUL Liberec (Rep. Tcheca) | `ext_search_tul_cz` |
| IYTE Izmir Tech (Turquia) | `ext_search_iyte_tr` |
| Bursa Uludağ (Turquia) | `ext_search_uludag_tr` |
| Mackenzie Adelpha (Brasil) | `ext_search_mackenzie_br` |
| Bahçeşehir Univ. (Turquia) | `ext_search_bau_tr` |
| Balıkesir Univ. (Turquia) | `ext_search_balikesir_tr` |
| UR Rzeszów (Polônia) | `ext_search_ur_pl` |
| KUL Lublin (Polônia) | `ext_search_kul_pl` |
| Łódź Univ. of Tech. (Polônia) | `ext_search_p_lodz` |
| NIE Data Repository (Singapura) | `ext_search_nie_dv` |
| UNESC Repositório (Brasil) | `ext_search_unesc_br` |
| RECIPP Porto (Portugal) | `ext_search_ipp_pt` |
| Beykoz Univ. (Turquia) | `ext_search_beykoz_tr` |
| Lirias KU Leuven (Bélgica) | `ext_search_kuleuven_be` |
| Utrecht Univ. Repo (Países Baixos) | `ext_search_uu_repo_nl` |
| GTU Gebze Tech (Turquia) | `ext_search_gtu_tr` |
| Dicle Univ. (Turquia) | `ext_search_dicle_tr` |
| OMU Samsun (Turquia) | `ext_search_omu_tr` |
| COMU Çanakkale (Turquia) | `ext_search_comu_tr` |
| PAU Pamukkale (Turquia) | `ext_search_pau_tr` |
| IZU Istanbul (Turquia) | `ext_search_izu_tr` |
| IHU Ibn Haldun (Turquia) | `ext_search_ihu_tr` |
| IPSantarém Repositório (Portugal) | `ext_search_ipsantarem_pt` |
| Ktisis CUT (Chipre) | `ext_search_cut_cy` |
| RI UNLu Luján (Argentina) | `ext_search_unlu_ar` |
| Bursa Tech Univ. (Turquia) | `ext_search_btu_tr` |
| Bartın Univ. (Turquia) | `ext_search_bartin_tr` |
| Üsküdar Univ. (Turquia) | `ext_search_uskudar_tr` |
| Uşak Univ. (Turquia) | `ext_search_usak_tr` |
| Sinop Univ. (Turquia) | `ext_search_sinop_tr` |
| Erzurum Tech Univ. (Turquia) | `ext_search_erzurum_tr` |
| Ömer Halisdemir Univ. (Turquia) | `ext_search_ohu_tr` |
| Aydın Adnan Menderes (Turquia) | `ext_search_adnan_tr` |
| Çankırı Karatekin (Turquia) | `ext_search_cankiri_tr` |
| TRACE Tennessee (EUA) | `ext_search_utk_us` |
| Minerva Access Melbourne (Austrália) | `ext_search_unimelb_au` |
| UCS Repositório (Brasil) | `ext_search_ucs_br` |
| RIDI IBICT (Brasil) | `ext_search_ibict_br` |
| IFRJ Repositório (Brasil) | `ext_search_ifrj_br` |
| Uniube Repositório (Brasil) | `ext_search_uniube_br` |
| Adattár Debrecen (Hungria) | `ext_search_adattar_hu` |
| EMU DSpace (Estônia) | `ext_search_emu_ee` |
| An-Najah Repo (Palestina) | `ext_search_najah_ps` |
| BRAC Univ. Repo (Bangladesh) | `ext_search_bracu_bd` |
| North South Univ. (Bangladesh) | `ext_search_nsu_bd` |
| UniVen DSpace (África do Sul) | `ext_search_univen_za` |
| NASA JPL Open Repository (EUA) | `ext_search_jpl_dv` |
| MBLWHOI Library Dataverse (EUA) | `ext_search_whoi_dv` |
| CSDA Dataverse (Rep. Tcheca) | `ext_search_csda_dv` |
| ADP Dataverse (Eslovênia) | `ext_search_adp_dv` |
| DataverseLV (Letônia) | `ext_search_lv_dv` |
| CIDACS Dataverse (Brasil) | `ext_search_cidacs_dv` |
| Open Forest Data (Polônia) | `ext_search_ofd_dv` |
| ISSDA Dataverse (Irlanda) | `ext_search_issda_dv` |
| DATADOI (Estônia) | `ext_search_datadoi_dv` |
| DataverseUA (Ucrânia) | `ext_search_ua_dv` |
| DataSpace@HKUST (Hong Kong) | `ext_search_hkust_dv` |
| IIT Dataverse (Itália) | `ext_search_iit_dv` |
| VTTI Dataverse (EUA) | `ext_search_vtti_dv` |
| RSU Dataverse (Letônia) | `ext_search_rsu_dv` |
| Wyoming Data Repository (EUA) | `ext_search_uwyo_dv` |
| IPGP Research Collection (França) | `ext_search_ipgp_dv` |
| BSC Dataverse (Espanha) | `ext_search_bsc_dv` |
| RDA-UNR Dataverse (Argentina) | `ext_search_rda_unr_dv` |
| DARE Oldenburg (Alemanha) | `ext_search_dare_uol_dv` |
| SoilData MapBiomas (Brasil) | `ext_search_soildata_dv` |
| DATICE (Islândia) | `ext_search_datice_dv` |
| DataPB UFPB (Brasil) | `ext_search_datapb_dv` |
| POLEN DataHub FCCN (Portugal) | `ext_search_polen_fccn_dv` |
| Datos para Resiliencia (Chile) | `ext_search_resiliencia_cl_dv` |
| LORE LIST (Luxemburgo) | `ext_search_lore_list_dv` |
| Dane Badawcze UW (Polônia) | `ext_search_uw_dane_dv` |
| DatasetsUP (Peru) | `ext_search_datasets_up_dv` |
| PolyU Data (Hong Kong) | `ext_search_polyu_dv` |
| DADOS IPB (Portugal) | `ext_search_dados_ipb_dv` |
| FGV Dataverse (Brasil) | `ext_search_fgv_dv` |
| DeiC Dataverse (Dinamarca) | `ext_search_deic_dv` |
| IFDC Dataverse (EUA) | `ext_search_ifdc_dv` |
| MinCultura Artes (Colômbia) | `ext_search_mincultura_dv` |
| USACH Datos (Chile) | `ext_search_usach_dv` |
| RI UFF (Brasil) | `ext_search_uff_br` |
| Saber Aberto UNEB (Brasil) | `ext_search_uneb_br` |
| BDJur STJ (Brasil) | `ext_search_stj_br` |
| RI UniCEUB (Brasil) | `ext_search_uniceub_br` |
| RI UNIFRAN (Brasil) | `ext_search_unifran_br` |
| OpenRIT UNIT (Brasil) | `ext_search_unit_br` |
| RI IDP (Brasil) | `ext_search_idp_br` |
| RI Museu Goeldi MPEG (Brasil) | `ext_search_mpeg_br` |
| TEDE UNICAP (Brasil) | `ext_search_unicap_br` |
| Biblioteca Digital STF (Brasil) | `ext_search_stf_br` |
| RI UVV (Brasil) | `ext_search_uvv_br` |
| RI UERN (Brasil) | `ext_search_uern_br` |
| Redape Embrapa (Brasil) | `ext_search_embrapa_redape_dv` |
| RI IFPR (Brasil) | `ext_search_ifpr_br` |
| BD MPF (Brasil) | `ext_search_mpf_br` |
| RIGeo SGB/CPRM (Brasil) | `ext_search_sgb_br` |
| RI UEPB (Brasil) | `ext_search_uepb_br` |
| RI UniFOA (Brasil) | `ext_search_unifoa_br` |
| RI UERGS (Brasil) | `ext_search_uergs_br` |
| Mineralis CETEM (Brasil) | `ext_search_cetem_br` |
| RI IBICT (Brasil) | `ext_search_ibict_repo_br` |
| BD TJMG (Brasil) | `ext_search_tjmg_br` |
| RI CEFET-RJ (Brasil) | `ext_search_cefetrj_br` |
| RI UNESPAR (Brasil) | `ext_search_unespar_br` |
| RI UENP (Brasil) | `ext_search_uenp_br` |
| RI Unimontes (Brasil) | `ext_search_unimontes_br` |
| RI UCSAL (Brasil) | `ext_search_ucsal_br` |
| RI UFOPA (Brasil) | `ext_search_ufopa_br` |
| RI UNIALFA (Brasil) | `ext_search_unialfa_br` |
| RI CESUPA (Brasil) | `ext_search_cesupa_br` |
| RI CETESB (Brasil) | `ext_search_cetesb_br` |
| RI UNIFEV (Brasil) | `ext_search_unifev_br` |
| RI Metodista (Brasil) | `ext_search_metodista_br` |
| RI UNIVASF (Brasil) | `ext_search_univasf_br` |
| RI UNIMAR (Brasil) | `ext_search_unimar_br` |
| RI IZ-SP (Brasil) | `ext_search_iz_sp_br` |
| RI IAC (Brasil) | `ext_search_iac_br` |
| RI UEMG (Brasil) | `ext_search_uemg_br` |
| BD TRT-12 (Brasil) | `ext_search_trt12_br` |
| RI IFES (Brasil) | `ext_search_ifes_br` |
| RI USCS (Brasil) | `ext_search_uscs_br` |
| RI PUC-Campinas (Brasil) | `ext_search_puccamp_br` |
| RI Dom Helder (Brasil) | `ext_search_domhelder_br` |
| BD TJPA (Brasil) | `ext_search_tjpa_br` |
| Deposita Dados IBICT (Brasil) | `ext_search_depositadados_dv` |
| RI UNEMAT (Brasil) | `ext_search_unemat_br` |
| RDP UFG (Brasil) | `ext_search_ufg_rdp_dv` |
| LattesData CNPq (Brasil) | `ext_search_lattesdata_dv` |
| RI IFTO (Brasil) | `ext_search_ifto_br` |
| IRIS OPAS/OMS (Brasil/Américas) | `ext_search_iris_paho` |
| RI UDESC (Brasil) | `ext_search_udesc_br` |
| RIEP INEP (Brasil) | `ext_search_inep_riep_br` |
| BD USB (Colômbia) | `ext_search_usb_co` |
| RI Uniatlántico (Colômbia) | `ext_search_uniatlantico_co` |
| uBibliorum UBI (Portugal) | `ext_search_ubi_pt` |
| IC-Online IPLeiria (Portugal) | `ext_search_ipleiria_pt` |
| RI UP Maputo (Moçambique) | `ext_search_up_mz` |
| RI Univ. El Bosque (Colômbia) | `ext_search_unbosque_co` |
| RI Univ. de Córdoba (Colômbia) | `ext_search_unicordoba_co` |
| RI Univ. del Tolima (Colômbia) | `ext_search_ut_co` |
| RI UCN (Colômbia) | `ext_search_ucn_co` |
| RI Univ. de Caldas (Colômbia) | `ext_search_ucaldas_co` |
| Base de Conhecimento CGU (Brasil) | `ext_search_cgu_br` |
| RI ESP-MG (Brasil) | `ext_search_esp_mg_br` |
| RI UNFV (Peru) | `ext_search_unfv_pe` |
| RI UPeU (Peru) | `ext_search_upeu_pe` |
| RI UNAP Puno (Peru) | `ext_search_unap_pe` |
| RI UNJBG Tacna (Peru) | `ext_search_unjbg_pe` |
| RI UNC Cajamarca (Peru) | `ext_search_unc_pe` |
| RI USS (Chile) | `ext_search_uss_cl` |
| RI UNSCH Ayacucho (Peru) | `ext_search_unsch_pe` |
| RPSico UNMdP (Argentina) | `ext_search_rpsico_ar` |
| RI UNAMAD (Peru) | `ext_search_unamad_pe` |
| RI UNJ Jaén (Peru) | `ext_search_unj_pe` |
| BD TRT-3 (Brasil) | `ext_search_trt3_br` |
| BD Câmara dos Deputados (Brasil) | `ext_search_camara_br` |
| RI UMNG (Colômbia) | `ext_search_umng_co` |
| REI ITESO (México) | `ext_search_iteso_mx` |
| RI UTEM (Chile) | `ext_search_utem_cl` |
| RI UNICA Ica (Peru) | `ext_search_unica_pe` |
| RI El Poli (Colômbia) | `ext_search_elpoli_co` |
| RI U.D.C.A (Colômbia) | `ext_search_udca_co` |
| RI USCO (Colômbia) | `ext_search_usco_co` |
| RI UNAMBA Apurímac (Peru) | `ext_search_unamba_pe` |
| RI UDH Huánuco (Peru) | `ext_search_udh_pe` |
| RI UNJu Jujuy (Argentina) | `ext_search_unju_ar` |
| RIU UFAM (Brasil) | `ext_search_ufam_br` |
| RI UEA (Brasil) | `ext_search_uea_br` |
| RI UEMASUL (Brasil) | `ext_search_uemasul_br` |
| RI UCP Pereira (Colômbia) | `ext_search_ucp_co` |
| RI CES Medellín (Colômbia) | `ext_search_ces_co` |
| RI Univ. Mariana (Colômbia) | `ext_search_umariana_co` |
| RI Univ. EAN (Colômbia) | `ext_search_ean_co` |
| BD Uniquindío (Colômbia) | `ext_search_uniquindio_co` |
| RI Unibagué (Colômbia) | `ext_search_unibague_co` |
| RI UNTumbes (Peru) | `ext_search_untumbes_pe` |
| RI UCundinamarca (Colômbia) | `ext_search_ucundinamarca_co` |
| RI Univ. Wiener (Peru) | `ext_search_uwiener_pe` |
| DSpace PMGO (Brasil) | `ext_search_pmgo_br` |
| RI CMMG (Brasil) | `ext_search_cmmg_br` |
| RI UCACUE (Equador) | `ext_search_ucacue_ec` |
| RI UAH (Chile) | `ext_search_uah_cl` |
| RI UABC (México) | `ext_search_uabc_mx` |
| Scripta UP (México) | `ext_search_up_mx` |
| RI UARM (Peru) | `ext_search_uarm_pe` |
| CDigital UV (México) | `ext_search_uv_mx` |
| RI UDEM (México) | `ext_search_udem_mx` |
| RI IBERO (México) | `ext_search_ibero_mx` |
| RI UTN (Costa Rica) | `ext_search_utn_cr` |
| RI Uniclaretiana (Colômbia) | `ext_search_uniclaretiana_co` |
| RI UFSJ (Brasil) | `ext_search_ufsj_br` |
| RI UNIFAL-MG (Brasil) | `ext_search_unifal_br` |
| RI Univ. del Rosario (Colômbia) | `ext_search_urosario_co` |
| RI UdeC (Chile) | `ext_search_udec_cl` |
| RI UNAS (Peru) | `ext_search_unas_pe` |
| RI UJAT (México) | `ext_search_ujat_mx` |
| RI UFT (Chile) | `ext_search_uft_cl` |
| RI UVM (Chile) | `ext_search_uvm_cl` |
| RI UNLZ (Argentina) | `ext_search_unlz_ar` |
| RI UNAH (Peru) | `ext_search_unah_pe` |
| RI UNSE (Argentina) | `ext_search_unse_ar` |
| RI UCentral (Chile) | `ext_search_ucentral_cl` |
| Repositori UJI (Espanha) | `ext_search_uji_es` |
| RI UPCT (Espanha) | `ext_search_upct_es` |
| BULERIA ULE (Espanha) | `ext_search_unileon_es` |
| RI UCT (Peru) | `ext_search_uct_pe` |
| RI UMH (Espanha) | `ext_search_umh_es` |
| BD Zamorano (Honduras) | `ext_search_zamorano_hn` |
| RI UNAE (Equador) | `ext_search_unae_ec` |
| RI UEES (Equador) | `ext_search_uees_ec` |
| RAD ORT (Uruguai) | `ext_search_ort_uy` |
| RI UCJC (Espanha) | `ext_search_ucjc_es` |
| RI UPEC (Equador) | `ext_search_upec_ec` |
| RI UNAJ (Peru) | `ext_search_unaj_pe` |
| ALICIA CONCYTEC (Peru — VuFind Nacional) | `ext_search_alicia_pe` |
| RRAAE CEDIA (Equador — VuFind Nacional) | `ext_search_rraae_ec` |
| Düzce Open Access (Turquia) | `ext_search_duzce_tr` |
| HELDA Helsinki (Finlândia) | `ext_search_helsinki_fi` |
| SMARTech Georgia Tech (EUA) | `ext_search_gatech_us` |
| SOAR SUNY (EUA) | `ext_search_suny_us` |
| Savoirs UdeS (Canadá) | `ext_search_usherbrooke_ca` |
| Kastamonu Open Access (Turquia) | `ext_search_kastamonu_tr` |
| SUAIRE (Tanzânia) | `ext_search_sua_tz` |
| Ege Open Access (Turquia) | `ext_search_ege_tr` |
| Başkent Open Access (Turquia) | `ext_search_baskent_tr` |
| Karabük Open Access (Turquia) | `ext_search_karabuk_tr` |
| RI Universidade Positivo (Brasil) | `ext_search_up_br` |
| CGSpace CGIAR (Internacional) | `ext_search_cgspace_global` |
| Necmettin Erbakan Open Access (Turquia) | `ext_search_necmettin_tr` |
| RI UNE La Cantuta (Peru) | `ext_search_une_pe` |
| KovsieScholar UFS (África do Sul) | `ext_search_ufs_za` |
| Expeditio UTadeo (Colômbia) | `ext_search_utadeo_co` |
| RI UAN (Colômbia) | `ext_search_uan_co` |
| RI UGC (Colômbia) | `ext_search_ugc_co` |
| Alejandría PoliGran (Colômbia) | `ext_search_poligran_co` |
| İstanbul Kent Open Access (Turquia) | `ext_search_kent_tr` |
| RI Unimayor Cauca (Colômbia) | `ext_search_unimayor_co` |
| RI UCN (Chile) | `ext_search_ucn_cl` |
| LOCUS UFV (Brasil) | `ext_search_ufv_locus_br` |
| SIBDI UCR (Costa Rica) | `ext_search_sibdi_ucr_cr` |
| CREA UJA (Espanha) | `ext_search_uja_es` |
| NUR Nazarbayev Univ. (Cazaquistão) | `ext_search_nu_kz` |
| İstanbul Gelişim Open Access (Turquia) | `ext_search_gelisim_tr` |
| RI UMECIT (Panamá) | `ext_search_umecit_pa` |
| RI ULACIT (Costa Rica) | `ext_search_ulacit_cr` |
| RI Unilasallista (Colômbia) | `ext_search_lasallista_co` |
| RD UDB (El Salvador) | `ext_search_udb_sv` |
| Fenerbahçe Univ. Open Access (Turquia) | `ext_search_fenerbahce_tr` |
| RI UNAC (Colômbia) | `ext_search_unac_co` |
| RI UAmérica (Colômbia) | `ext_search_uamerica_co` |
| MOspace Univ. of Missouri (EUA) | `ext_search_missouri_us` |
| ACU Research Bank (Austrália) | `ext_search_acu_au` |
| RI IICA (Américas) | `ext_search_iica_org` |
| TUprints TU Darmstadt (Alemanha) | `ext_search_tu_darmstadt_de` |
| Radboud Univ. Theses (Países Baixos) | `ext_search_radboud_theses_nl` |
| CIMMYT Repository (Internacional) | `ext_search_cimmyt_org` |
| VIURRSpace (Canadá) | `ext_search_viu_ca` |
| Kypseli OUC (Chipre) | `ext_search_ouc_cy` |
| Knowledge Commons Lakehead (Canadá) | `ext_search_lakehead_ca` |
| Amitos UoP (Grécia) | `ext_search_uop_gr` |
| RI Unimeta (Colômbia) | `ext_search_unimeta_co` |
| Kapadokya Open Access (Turquia) | `ext_search_kapadokya_tr` |
| İstanbul Ticaret Open Access (Turquia) | `ext_search_ticaret_tr` |
| DataRepositorium UMinho (Portugal) | `ext_search_uminho_pt_dv` |
| Infoscience EPFL (Suíça) | `ext_search_epfl_ch` |
| Aaltodoc Aalto (Finlândia) | `ext_search_aalto_fi` |
| DSpace UTB (Equador) | `ext_search_utb_ec` |
| RI UTC (Equador) | `ext_search_utc_ec` |
| RI UPSE (Equador) | `ext_search_upse_ec` |
| DSpace UCLV (Cuba) | `ext_search_uclv_cu` |
| DSpace UEB (Equador) | `ext_search_ueb_ec` |
| RI UNITEC (Honduras) | `ext_search_unitec_hn` |
| RI FUCS (Colômbia) | `ext_search_fuc_co` |
| OpenHSU (Alemanha) | `ext_search_hsu_de` |
| IBICT Repositório de Pesquisas (Brasil) | `ext_search_ibict_pesq_br_dv` |
| RedCol Minciencias (Colômbia) | `ext_search_redcol_co_vf` |
| ARP Research Data (Hungria) | `ext_search_arp_hu_dv` |
| CaltechAUTHORS (EUA) | `ext_search_caltech_authors_us_inv` |
| Knowledge@UChicago (EUA) | `ext_search_uchicago_us_inv` |
| TUDOdata TU Dortmund (Alemanha) | `ext_search_tudodata_de_dv` |
| UC Berkeley Library Dataverse (EUA) | `ext_search_berkeley_us_dv` |
| TRR170-DB Planetary Data (Alemanha) | `ext_search_trr170_de_dv` |
| ULiège Open Data (Bélgica) | `ext_search_uliege_be_dv` |
| DataStore Münster (Alemanha) | `ext_search_muenster_de_inv` |
| Ca’ Foscari Venezia Datarepository (Itália) | `ext_search_unive_it_dv` |
| CESA Datos Académicos (Colômbia) | `ext_search_cesa_co_dv` |
| Oasisbr IBICT (Brasil) | `ext_search_oasisbr_vf` |
| Rogue Scholar (Internacional) | `ext_search_rogue_scholar_inv` |
| CERN Scientific Repository (Suíça) | `ext_search_cern_repo_inv` |
| HIMALDOC ICIMOD (Internacional) | `ext_search_icimod_himaldoc_inv` |
| Knowledge Commons Works (Internacional) | `ext_search_hcommons_works_inv` |
| UNESCO Open Science (Internacional) | `ext_search_unesco_openscience_inv` |
| Materials Cloud Archive (Suíça) | `ext_search_materialscloud_ch_inv` |
| TalTech Data Repository (Estônia) | `ext_search_taltech_ee_inv` |
| Museum Bollandianum (Bélgica) | `ext_search_bollandianum_be_inv` |
| MSD-LIVE DOE (EUA) | `ext_search_msdlive_us_inv` |
| FD-Repo Uni Bamberg (Alemanha) | `ext_search_bamberg_de_inv` |
| KTH Data Repository (Suécia) | `ext_search_kth_se_inv` |
| Griffith Research Repository (Austrália) | `ext_search_griffith_au` |
| Aperta Turkey Open Archive (Turquia) | `ext_search_aperta_tr_inv` |
| LOAR Royal Danish Library (Dinamarca) | `ext_search_loar_dk` |
| ioChem-BD (Espanha) | `ext_search_iochem_es` |
| BERD@NFDI Data Portal (Alemanha) | `ext_search_berd_nfdi_de_inv` |
| e-Biblioteka Prawnicza PAN (Polônia) | `ext_search_ebp_inp_pl` |
| EOSC CZ Data Repository (Tchéquia) | `ext_search_eosc_cz_inv` |
| Universität Innsbruck Research Data (Áustria) | `ext_search_uibk_at_inv` |
| OpenData@USM (Malásia) | `ext_search_usm_data_my` |
| CLARIN-PL (Polônia) | `ext_search_clarin_pl_ds` |
| UVCI Côte d’Ivoire (Costa do Marfim) | `ext_search_uvci_ci_inv` |
| UIST Digital Repository (Macedônia do Norte) | `ext_search_uist_mk_ds` |
| ILC-CNR CLARIN-IT (Itália) | `ext_search_clarin_it_ds` |
| HHU ResearchData (Alemanha) | `ext_search_hhu_data_de_ds` |
| OEDataRep INGV (Itália) | `ext_search_oedatarep_it_inv` |
| FreiData Uni Freiburg (Alemanha) | `ext_search_freidata_de_inv` |
| CLARIN-LT (Lituânia) | `ext_search_clarin_lt_ds` |
| NU Research Data Repository (Cazaquistão) | `ext_search_nurdata_kz_ds` |
| ARChive NFDI4Plants (Alemanha) | `ext_search_nfdi4plants_de_inv` |
| UdeC Datos Investigación (Chile) | `ext_search_udec_cl_dv` |
| USC Dataverse (EUA) | `ext_search_usc_us_dv` |
| Javeriana Datos Investigación (Colômbia) | `ext_search_javeriana_co_dv` |
| CLARIN-DK-UCPH (Dinamarca) | `ext_search_clarin_dk_ds` |
| UDistrital Datos Investigación (Colômbia) | `ext_search_udistrital_co_dv` |
| ISTEX CNRS (França) | `ext_search_istex_fr` |
| OBIS Ocean Biodiversity (UNESCO/IOC) | `ext_search_obis_marine` |
| NIH RePORTER (EUA) | `ext_search_nih_reporter_us` |
| Reactome Pathway Database | `ext_search_reactome_pw` |
| Europe PMC Preprints (Europa) | `ext_search_europe_pmc_ppr` |
| data.europa.eu (União Europeia) | `ext_search_data_europa_eu` |
| OpenReview (IA / ML) | `ext_search_openreview_ml` |
| Hugging Face Papers (IA) | `ext_search_hf_papers_ai` |
| NSF Awards (EUA) | `ext_search_nsf_awards_us` |
| UniProt Literature (EMBL-EBI / SIB) | `ext_search_uniprot_lit_eu` |
| RCSB Protein Data Bank | `ext_search_rcsb_pdb` |
| Project Gutenberg (Gutendex) | `ext_search_gutendex_books` |
| PRIDE Proteomics Archive (EMBL-EBI) | `ext_search_ebi_pride` |
| EMBL-EBI Ontology Lookup Service (OLS4) | `ext_search_ebi_ols4` |
| InterPro Protein Families (EMBL-EBI) | `ext_search_ebi_interpro` |
| Europe PMC Patents (EPO / USPTO) | `ext_search_europe_pmc_pat` |
| UniProtKB Swiss-Prot / TrEMBL | `ext_search_uniprot_kb` |
| DOAJ Open Access Journals | `ext_search_doaj_journals` |
| ROR Research Organization Registry | `ext_search_ror_orgs` |
| PubChem Compounds (NCBI / NIH) | `ext_search_pubchem_ncbi` |
| Catalogue of Life (ChecklistBank) | `ext_search_checklistbank_col` |
| iNaturalist Biodiversity Taxa | `ext_search_inaturalist_taxa` |
| WoRMS Marine Species | `ext_search_worms_marine` |
| re3data.org Data Repositories | `ext_search_re3data_repos` |
| ORCID Researcher Registry | `ext_search_orcid_researchers` |
| Crossref Journals Directory | `ext_search_crossref_journals` |
| Crossref Funder Registry | `ext_search_crossref_funders` |
| OSF Preregistrations | `ext_search_osf_registrations` |
| OSF Research Projects | `ext_search_osf_projects` |
| GBIF Biodiversity Datasets | `ext_search_gbif_datasets` |
| NASA Earthdata CMR | `ext_search_nasa_cmr` |
| NASA Image & Video Library | `ext_search_nasa_images` |
| Europe PMC Agricola (USDA / NAL) | `ext_search_europe_pmc_agr` |
| openFDA Drug Labels (FDA / EUA) | `ext_search_openfda_drugs` |
| WHO Global Health Observatory (OMS) | `ext_search_who_gho` |
| UniProt Human Diseases | `ext_search_uniprot_diseases` |
| Europe PMC Theses (EThOS) | `ext_search_europe_pmc_eth` |
| Nobel Prize Laureates | `ext_search_nobel_laureates` |
| EMBL-EBI BioStudies | `ext_search_ebi_biostudies` |
| EMBL-EBI MetaboLights | `ext_search_ebi_metabolights` |
| EMBL-EBI RNAcentral | `ext_search_ebi_rnacentral` |
| EMBL-EBI BioSamples | `ext_search_ebi_biosamples` |
| UniProt Proteomes | `ext_search_uniprot_proteomes` |
| UniProt Taxonomy | `ext_search_uniprot_taxonomy` |
| UniProt Keywords Ontology | `ext_search_uniprot_keywords` |
| GBIF Species Backbone | `ext_search_gbif_species` |
| Open Library Authors | `ext_search_openlibrary_authors` |
| openFDA Device Classification | `ext_search_openfda_devices` |
| European Nucleotide Archive (ENA) | `ext_search_ena_portal_studies` |
| Europe PMC CiteXplore | `ext_search_europe_pmc_ctx` |
| Europe PMC NHS Evidence | `ext_search_europe_pmc_hir` |
| EMBL-EBI BioModels | `ext_search_ebi_biomodels` |
| EMBL-EBI Expression Atlas | `ext_search_ebi_atlas` |
| EMBL-EBI European Variation Archive | `ext_search_ebi_eva` |
| EMBL-EBI IntAct | `ext_search_ebi_intact` |
| UniProt Subcellular Locations | `ext_search_uniprot_subcell` |
| UniProt Databases | `ext_search_uniprot_databases` |
| GBIF Research Organizations | `ext_search_gbif_orgs` |
| openFDA Food Safety Recalls | `ext_search_openfda_food_recalls` |
| Art Institute of Chicago | `ext_search_artic_artworks` |
| Wellcome Collection | `ext_search_wellcome_works` |
| Smithsonian Open Access | `ext_search_smithsonian_open` |
| Cleveland Museum of Art | `ext_search_cleveland_art` |
| USDA FoodData Central | `ext_search_usda_fdc` |
| OMIM (via EMBL-EBI) | `ext_search_ebi_omim` |
| EMBL-EBI ChEBI | `ext_search_ebi_chebi` |
| EMBL-EBI Gene Ontology (GO) | `ext_search_ebi_go` |
| EMBL-EBI EMDB (Cryo-EM) | `ext_search_ebi_emdb` |
| EMBL-EBI EFO Ontology | `ext_search_ebi_efo` |
| Protein Data Bank in Europe (PDBe) | `ext_search_ebi_pdbe` |
| openFDA Drug Enforcement | `ext_search_openfda_drug_recalls` |
| openFDA 510(k) Clearances | `ext_search_openfda_device_510k` |
| U.S. Federal Register | `ext_search_federal_register` |
| MeSH Medical Subject Headings | `ext_search_ebi_mesh` |
| EMBL-EBI Pfam Protein Families | `ext_search_ebi_pfam` |
| EMBL-EBI Rfam RNA Families | `ext_search_ebi_rfam` |
| Metabolomics Workbench (EMBL-EBI) | `ext_search_ebi_metabolomics_wb` |
| Ensembl Genomes (EMBL-EBI) | `ext_search_ebi_ensembl_genomes` |
| EMBL-EBI Taxonomy | `ext_search_ebi_taxonomy` |
| GBIF GRSciColl Collections | `ext_search_gbif_collections` |
| GBIF GRSciColl Institutions | `ext_search_gbif_institutions` |
| Open Library Academic Subjects | `ext_search_openlibrary_subjects` |
| openFDA Drug NDC Directory | `ext_search_openfda_drug_ndc` |
| openFDA Device Enforcement | `ext_search_openfda_device_recalls` |
| openFDA Drug Adverse Events (FAERS) | `ext_search_openfda_drug_events` |
| openFDA Animal & Veterinary Events | `ext_search_openfda_animal_events` |
| openFDA Device PMA Approvals | `ext_search_openfda_device_pma` |
| openFDA Food Adverse Events (CAERS) | `ext_search_openfda_food_event` |
| openFDA Device UDI (GUDID) | `ext_search_openfda_device_udi` |
| openFDA Cosmetic Adverse Events | `ext_search_openfda_cosmetic_event` |
| NASA Near-Earth Objects (NeoWs) | `ext_search_nasa_neo` |
| USGS Earthquake Catalog | `ext_search_usgs_earthquakes` |
| World Bank Open Data Indicators | `ext_search_worldbank_indicators` |
| EMBL-EBI MEROPS Peptidases | `ext_search_ebi_merops` |
| EMBL-EBI UniRef100 Protein Clusters | `ext_search_ebi_uniref100` |
| EMBL-EBI ChEMBL Bioassays | `ext_search_ebi_chembl_assay` |
| Nobel Prize Awards | `ext_search_nobel_prizes` |
| World Bank Countries & Economies | `ext_search_worldbank_countries` |
| GBIF Biodiversity Occurrences | `ext_search_gbif_occurrences` |
| NASA DONKI Coronal Mass Ejections | `ext_search_nasa_donki_cme` |
| NASA DONKI Geomagnetic Storms | `ext_search_nasa_donki_gst` |
| openFDA Drugs@FDA Approvals | `ext_search_openfda_drugsfda` |
| openFDA Device Registrations | `ext_search_openfda_device_reg` |
| EMBL-EBI SRA Sequencing Studies | `ext_search_ebi_sra_study` |
| EMBL-EBI Rhea Biochemical Reactions | `ext_search_ebi_rhea` |
| EMBL-EBI UniRef90 Protein Clusters | `ext_search_ebi_uniref90` |
| EMBL-EBI UniRef50 Protein Clusters | `ext_search_ebi_uniref50` |
| EMBL-EBI ChEMBL Drug Targets | `ext_search_ebi_chembl_target` |
| NLM ICD-10-CM Diagnoses | `ext_search_nlm_icd10` |
| NLM Medical Conditions | `ext_search_nlm_conditions` |
| NLM RxTerms Medications | `ext_search_nlm_rxterms` |
| NLM NCBI Genes | `ext_search_nlm_genes` |
| NLM Human Phenotype Ontology (HPO) | `ext_search_nlm_hpo` |
| NLM LOINC Clinical Tests | `ext_search_nlm_loinc` |
| NASA DONKI Solar Flares | `ext_search_nasa_donki_flr` |
| NASA DONKI Solar Energetic Particles | `ext_search_nasa_donki_sep` |
| NASA DONKI Interplanetary Shocks | `ext_search_nasa_donki_ips` |
| NOAA SWPC Space Weather Alerts | `ext_search_noaa_swpc_alerts` |
| NOAA Solar Cycle Indices | `ext_search_noaa_solar_cycle` |
| AlphaFold Protein Structures (EMBL-EBI) | `ext_search_ebi_alphafold` |
| Open Library Books | `ext_search_openlibrary_books` |
| NASA Exoplanet Archive | `ext_search_nasa_exoplanets` |
| NASA EONET Natural Events | `ext_search_nasa_eonet` |
| openFDA Drug Shortages | `ext_search_openfda_drug_shortages` |
| NOAA Planetary K-index (Kp) | `ext_search_noaa_kp_index` |
| NIH RxNav / RxNorm Drugs | `ext_search_rxnav_drugs` |
| WHO ICD-11 Codes (NLM) | `ext_search_nlm_icd11` |
| NCBI dbSNP Variants (NLM) | `ext_search_nlm_snps` |
| NLM Genetic Disease Names | `ext_search_nlm_diseases` |
| NLM ICD-9-CM Diagnoses | `ext_search_nlm_icd9dx` |
| NLM ICD-9-CM Procedures | `ext_search_nlm_icd9sg` |
| NLM UCUM Scientific Units | `ext_search_nlm_ucum` |
| DataCite Repositories & Clients | `ext_search_datacite_clients` |
| World Bank Data Sources | `ext_search_wb_sources` |
| World Bank Research Topics | `ext_search_wb_topics` |
| NIH RxClass Drug Classifications | `ext_search_nih_rxclass` |
| COSMIC Cancer Mutations (NLM) | `ext_search_nlm_cosmic` |
| NCBI RefSeq Transcripts (NLM) | `ext_search_nlm_refseqs` |
| NLM HCPCS Medical Codes | `ext_search_nlm_hcpcs` |
| NLM Clinical Procedures | `ext_search_nlm_procedures` |
| NLM Cytogenetic Locations | `ext_search_nlm_cyto` |
| openFDA Tobacco Problem Reports | `ext_search_openfda_tobacco_problem` |
| NOAA GOES Solar X-ray Flux | `ext_search_noaa_goes_xray` |
| NASA DONKI High-Speed Streams | `ext_search_nasa_donki_hss` |
| NOAA GOES Integral Protons Flux | `ext_search_noaa_goes_protons` |
| NCI GDC Cancer Projects | `ext_search_gdc_projects` |
| cBioPortal Cancer Genomics Studies | `ext_search_cbioportal_studies` |
| NASA JPL Close-Approach Data | `ext_search_jpl_cad` |
| NASA JPL Fireball & Bolide Data | `ext_search_jpl_fireball` |
| NASA JPL Sentry Impact Risk | `ext_search_jpl_sentry` |
| Spaceflight Launch Library 2 | `ext_search_ll2_launches` |
| V&A Museum Collections | `ext_search_vam_objects` |
| openFDA Medical Device Recalls | `ext_search_openfda_dev_recall` |
| openFDA NDC SPL Data Elements | `ext_search_openfda_nsde` |
| openFDA Historical Documents | `ext_search_openfda_historical` |
| NOAA GOES Solar X-ray Flares | `ext_search_noaa_goes_flares` |
| NASA DONKI WSA-Enlil Simulations | `ext_search_nasa_donki_wsa` |
| NASA DONKI Space Weather Notifications | `ext_search_nasa_donki_notif` |
| openFDA Device Adverse Events (MAUDE) | `ext_search_openfda_device_event` |
| NCI GDC Cancer Genes | `ext_search_gdc_genes` |
| cBioPortal Cancer Types | `ext_search_cbioportal_cancertypes` |
| NLM NPI Healthcare Organizations | `ext_search_nlm_npi_org` |
| NLM NPI Healthcare Providers | `ext_search_nlm_npi_idv` |
| World Bank Regions | `ext_search_wb_regions` |
| World Bank Income Levels | `ext_search_wb_income` |
| NOAA GOES Magnetometers | `ext_search_noaa_goes_mag` |
| NOAA GOES Integral Electrons Flux | `ext_search_noaa_goes_electrons` |
| NOAA SWPC Planetary K-index (1-Min) | `ext_search_noaa_swpc_kp1m` |
| NCI GDC Cancer Cases | `ext_search_gdc_cases` |
| NCI GDC Genomic Files | `ext_search_gdc_files` |
| cBioPortal Gene Panels | `ext_search_cbioportal_gene_panels` |
| DataCite DOI Prefixes | `ext_search_datacite_prefixes` |
| Crossref Publication Types | `ext_search_crossref_types` |
| GBIF Biodiversity Networks | `ext_search_gbif_networks` |
| GBIF Country & Regional Nodes | `ext_search_gbif_nodes` |
| OBIS Marine Research Institutes | `ext_search_obis_institutes` |
| OBIS Regional Nodes (UNESCO/IOC) | `ext_search_obis_nodes` |
| NOAA SWPC Kyoto Dst Index | `ext_search_noaa_swpc_dst` |
| NOAA SWPC Solar F10.7 cm Flux | `ext_search_noaa_swpc_f107` |
| NOAA SWPC Sunspot Cycle History | `ext_search_noaa_swpc_sunspots` |
| Spaceflight News Science Articles | `ext_search_spaceflight_news_articles` |
| Spaceflight News Mission Reports | `ext_search_spaceflight_news_reports` |
| Spaceflight News Research Blogs | `ext_search_spaceflight_news_blogs` |
| Reactome Human Top Pathways | `ext_search_reactome_top_pathways` |
| Reactome Model Species | `ext_search_reactome_species` |
| Ensembl Genome Species | `ext_search_ensembl_species` |
| NCI GDC Genomic Annotations | `ext_search_gdc_annotations` |
| cBioPortal Oncology Genes | `ext_search_cbioportal_genes` |
| OBIS Marine Biodiversity Countries | `ext_search_obis_countries` |
| OBIS Marine Biodiversity Areas | `ext_search_obis_areas` |
| NOAA SWPC Active Solar Regions | `ext_search_noaa_swpc_regions` |
| NOAA SWPC Planetary K-index Forecast | `ext_search_noaa_swpc_kp_forecast` |
| NASA Open Science Data Repository (OSDR) | `ext_search_nasa_osd` |
| IBGE Pesquisas Oficiais (Brasil) | `ext_search_ibge_pesquisas` |
| Agência IBGE de Notícias & Estudos | `ext_search_ibge_noticias` |
| INMET Estações Meteorológicas (Brasil) | `ext_search_bdmep_stations` |
| NOAA SWPC Space Weather Scales (R/S/G) | `ext_search_noaa_swpc_scales` |
| NASA DONKI Radiation Belt Enhancements | `ext_search_nasa_donki_rbe` |
| NASA DONKI Magnetopause Crossings | `ext_search_nasa_donki_mpc` |
| NOAA SWPC Predicted Solar Cycle | `ext_search_noaa_swpc_predicted_sc` |
| Ensembl Compara Species Trees | `ext_search_ensembl_compara` |
| World Bank Lending Types | `ext_search_wb_lending` |
| Open-Meteo Scientific Geocoding | `ext_search_open_meteo_geo` |
| GBIF Hosting Installations | `ext_search_gbif_installations` |
| IBGE Agregados & Séries Estatísticas | `ext_search_ibge_metadados` |
| IBGE Países & Indicadores | `ext_search_ibge_paises` |
| IBGE Estados do Brasil (UFs) | `ext_search_ibge_estados` |
| Câmara dos Deputados — Proposições | `ext_search_camara_proposicoes` |
| Câmara dos Deputados — Eventos & Audiências | `ext_search_camara_eventos` |
| Banco Central (SGS) — Taxa Selic Diária | `ext_search_bcb_sgs_selic` |
| Banco Central (SGS) — Inflação IPCA Mensal | `ext_search_bcb_sgs_ipca` |
| Banco Central (SGS) — PIB Mensal Estimado | `ext_search_bcb_sgs_pib` |
| Banco Central (SGS) — Câmbio USD/BRL (PTAX) | `ext_search_bcb_sgs_cambio` |
| Fiocruz InfoDengue — Alertas Epidemiológicos | `ext_search_fiocruz_dengue` |
| EMBL-EBI OLS4 Ontologies Directory | `ext_search_ebi_ols_ontologies` |
| USGS Earthquakes M4.5+ (Últimos 7 dias) | `ext_search_usgs_m45_week` |
| USGS Significant Earthquakes (30 Dias) | `ext_search_usgs_significant_month` |
| USGS Earthquakes All Magnitudes (24h) | `ext_search_usgs_all_day` |
| NOAA SWPC Solar Flare Probabilities | `ext_search_noaa_swpc_solar_prob` |
| INMET Estações Convencionais (Brasil) | `ext_search_inmet_estacoes_m` |
| ClinicalTrials.gov Schema & Fields | `ext_search_clinicaltrials_fields` |
| IBGE Mesorregiões do Brasil | `ext_search_ibge_mesorregioes` |
| IBGE Municípios do Brasil (5.571) | `ext_search_ibge_municipios` |
| Câmara dos Deputados — Comissões & Órgãos | `ext_search_camara_orgaos` |
| Câmara dos Deputados — Frentes Parlamentares | `ext_search_camara_frentes` |
| Banco Central (SGS) — Taxa CDI Diária | `ext_search_bcb_sgs_cdi` |
| Banco Central (SGS) — Índice IGP-M Mensal | `ext_search_bcb_sgs_igpm` |
| Fiocruz InfoDengue — Alertas Chikungunya | `ext_search_fiocruz_chikungunya` |
| Dicionário Aberto (PT) — Definições & Etimologia | `ext_search_dicionario_aberto` |
| Dicionário Aberto (PT) — Busca por Prefixo | `ext_search_dicionario_aberto_prefix` |
| Dicionário Aberto (PT) — Busca por Termo Interno | `ext_search_dicionario_aberto_infix` |
| Free Dictionary API (Português — Pronúncia & Sentidos) | `ext_search_dicionario_pt_free` |
| MedlinePlus Connect (NLM) — Doenças por CID-10 | `ext_search_medlineplus_cid10` |
| MedlinePlus Connect (ES) — Doenças por CID-10 | `ext_search_medlineplus_cid10_es` |
| MyDisease.info — Enciclopédia de Doenças & CID | `ext_search_mydisease_info` |
| Open Targets Platform — Doenças & Alvos Terapêuticos | `ext_search_open_targets_diseases` |
| Human Disease Ontology (DOID / EMBL-EBI) | `ext_search_ols4_doid` |
| Mondo Disease Ontology (Monarch / EMBL-EBI) | `ext_search_ols4_mondo` |
| Orphanet Rare Disease Ontology (ORDO / EMBL-EBI) | `ext_search_ols4_ordo` |
| Orphadata — Doenças Raras & Referências CID | `ext_search_orphadata_cid` |
| OpenCitations Index v2 — Citações por DOI | `ext_search_opencitations_index` |
| Dicionário Aberto (PT) — Busca por Sufixo | `ext_search_dicionario_aberto_suffix` |
| Free Dictionary API (Inglês Acadêmico) | `ext_search_freedict_en` |
| Free Dictionary API (Espanhol Acadêmico) | `ext_search_freedict_es` |
| Datamuse — Léxico & Termos Relacionados | `ext_search_datamuse_lexicon` |
| MyGene.info — Anotação Integrada de Genes | `ext_search_mygene_info` |
| Open Targets Platform — Genes & Alvos Biológicos | `ext_search_open_targets_targets` |
| Open Targets Platform — Fármacos & Moléculas | `ext_search_open_targets_drugs` |
| NCI Thesaurus Oncology Ontology (NCIT / EMBL-EBI) | `ext_search_ols4_ncit` |
| Human Phenotype Ontology (HPO / EMBL-EBI) | `ext_search_ols4_hp` |
| Sequence Ontology (SO / EMBL-EBI) | `ext_search_ols4_so` |
| Disease.sh — Vigilância Global COVID-19 por País | `ext_search_disease_sh_countries` |
| BrasilAPI / CBL — Livros por ISBN | `ext_search_brasilapi_isbn` |
| Open Library — Livros por ISBN | `ext_search_openlibrary_isbn` |
| Crossref Works — Livros & Capítulos por ISBN | `ext_search_crossref_isbn` |
| HathiTrust — Acervo Bibliográfico por ISBN | `ext_search_hathitrust_isbn` |
| Inventaire — Livros & Edições por ISBN | `ext_search_inventaire_isbn` |
| OpenBD (ONIX) — Livros por ISBN | `ext_search_openbd_isbn` |
| Library of Congress — Livros por ISBN | `ext_search_loc_books_isbn` |
| Crossref Journals — Periódicos por ISSN | `ext_search_crossref_issn` |
| Crossref Works — Artigos por ISSN | `ext_search_crossref_issn_works` |
| DOAJ — Periódicos Abertos por ISSN | `ext_search_doaj_issn` |
| DOAJ — Artigos por ISSN | `ext_search_doaj_articles_issn` |
| HathiTrust — Periódicos & Séries por ISSN | `ext_search_hathitrust_issn` |
| NLM Catalog (NCBI) — Periódicos por ISSN | `ext_search_nlm_catalog_issn` |
| Europe PMC — Artigos por ISSN | `ext_search_europepmc_issn` |
| OpenAIRE Graph v2 — Produtos de Pesquisa | `ext_search_openaire_graph_v2` |
| JOSS — Artigos de Software Científico | `ext_search_joss_papers` |
| SciPost — Publicações Diamond OA | `ext_search_scipost_pubs` |
| HAL Science Ouverte — Teses | `ext_search_hal_theses` |
| HAL Science Ouverte — Conferências | `ext_search_hal_comm` |
| HAL Science Ouverte — Relatórios Técnicos | `ext_search_hal_report` |
| Europe PMC — Preprints (bioRxiv / medRxiv) | `ext_search_epmc_preprints` |
| Europe PMC — Artigos de Revisão | `ext_search_epmc_reviews` |
| Europe PMC — Ensaios Clínicos | `ext_search_epmc_clinical` |
| OpenCitations v2 — Referências por DOI | `ext_search_opencitations_refs` |
| OpenCitations Meta v1 — Metadados por DOI | `ext_search_opencitations_meta` |
| ORCID Public API — Pesquisadores | `ext_search_orcid_public` |
| DataCite Commons — Teses & Dissertações | `ext_search_datacite_dissertations` |
| DataCite Commons — Artigos de Conferência | `ext_search_datacite_conference` |
| Zenodo — Software Científico | `ext_search_zenodo_software` |
| Zenodo — Apresentações Científicas | `ext_search_zenodo_presentations` |
| Zenodo — Pôsteres Científicos | `ext_search_zenodo_posters` |
| Zenodo — Datasets Abertos | `ext_search_zenodo_datasets` |
| HAL Science Ouverte — Teses HDR | `ext_search_hal_hdr` |
| HAL Science Ouverte — Livros Acadêmicos | `ext_search_hal_book` |
| HAL Science Ouverte — Capítulos de Livros | `ext_search_hal_chapter` |
| HAL Science Ouverte — Preprints | `ext_search_hal_preprint` |
| Europe PMC — Meta-Análises | `ext_search_epmc_meta` |
| Europe PMC — Revisões Sistemáticas | `ext_search_epmc_systematic` |
| Europe PMC — Relatos de Caso Clínico | `ext_search_epmc_cases` |
| Europe PMC — Acesso Aberto com PDF | `ext_search_epmc_haspdf` |
| Europe PMC — Artigos Open Access | `ext_search_epmc_openaccess` |
| CORDIS / UE — Projetos Científicos | `ext_search_cordis_projects` |
| CORDIS / UE — Resultados & Entregáveis | `ext_search_cordis_results` |
| Library of Congress — Assuntos (LCSH) | `ext_search_loc_subjects` |
| Library of Congress — Autoridades (LCNAF) | `ext_search_loc_names` |
| VIAF — Arquivo Virtual de Autoridades | `ext_search_viaf_authorities` |
| OpenAIRE Graph v2 — Datasets Científicos | `ext_search_openaire_datasets` |
| OpenAIRE Graph v2 — Software Científico | `ext_search_openaire_software` |
| OpenAIRE Graph v2 — Outros Produtos | `ext_search_openaire_other` |
| HAL Science Ouverte — Software Científico | `ext_search_hal_software` |
| HAL Science Ouverte — Pôsteres Científicos | `ext_search_hal_poster` |
| HAL Science Ouverte — Aulas & Cursos | `ext_search_hal_lecture` |
| HAL Science Ouverte — Dissertações & Memórias | `ext_search_hal_mem` |
| HAL Science Ouverte — Patentes | `ext_search_hal_patent` |
| Zenodo — Figuras & Imagens Científicas | `ext_search_zenodo_images` |
| Zenodo — Vídeos & Palestras | `ext_search_zenodo_videos` |
| Zenodo — Materiais Didáticos & Lições | `ext_search_zenodo_lessons` |
| Zenodo — Fluxos de Trabalho Científicos | `ext_search_zenodo_workflow` |
| Europe PMC — Ensaios Randomizados (RCT) | `ext_search_epmc_rct` |
| Europe PMC — Diretrizes Clínicas | `ext_search_epmc_guideline` |
| Europe PMC — Estudos Comparativos | `ext_search_epmc_comparative` |
| Europe PMC — Estudos Multicêntricos | `ext_search_epmc_multicenter` |
| Europe PMC — Estudos Observacionais | `ext_search_epmc_observational` |
| Europe PMC — Estudos de Validação | `ext_search_epmc_validation` |
| OpenAIRE Graph v2 — Publicações Open Access | `ext_search_openaire_oa_pubs` |
| Zenodo — Artigos Científicos | `ext_search_zenodo_article` |
| Zenodo — Preprints Científicos | `ext_search_zenodo_preprint` |
| Zenodo — Relatórios Técnicos | `ext_search_zenodo_report` |
| Zenodo — Artigos de Conferência | `ext_search_zenodo_confpaper` |
| Zenodo — Working Papers | `ext_search_zenodo_workingpaper` |
| HAL Science Ouverte — Artigos de Periódicos | `ext_search_hal_art` |
| HAL Science Ouverte — Anais de Conferência | `ext_search_hal_proceedings` |
| HAL Science Ouverte — Números Especiais | `ext_search_hal_issue` |
| HAL Science Ouverte — Blogs Científicos | `ext_search_hal_blog` |
| HAL Science Ouverte — Imagens Científicas | `ext_search_hal_img` |
| HAL Science Ouverte — Mapas Cartográficos | `ext_search_hal_map` |
| HAL Science Ouverte — Vídeos Científicos | `ext_search_hal_video` |
| HAL Science Ouverte — Registros em Áudio | `ext_search_hal_son` |
| Europe PMC — Editoriais Científicos | `ext_search_epmc_editorial` |
| Europe PMC — Cartas Científicas | `ext_search_epmc_letter` |
| Europe PMC — Estudos de Avaliação | `ext_search_epmc_evaluation` |
| Europe PMC — Ensaios Clínicos Pragmáticos | `ext_search_epmc_pragmatic` |
| Europe PMC — Ensaios Clínicos Fase I | `ext_search_epmc_phase1` |
| Europe PMC — Ensaios Clínicos Fase II | `ext_search_epmc_phase2` |
| Europe PMC — Ensaios Clínicos Fase III | `ext_search_epmc_phase3` |
| Europe PMC — Artigos Históricos | `ext_search_epmc_historical` |
| Europe PMC — Relatórios Técnicos | `ext_search_epmc_techreport` |
| Europe PMC — Conferências de Consenso | `ext_search_epmc_consensus` |
| IdRef / ABES — Autoridades Acadêmicas (França) | `ext_search_idref_sudoc` |
| data.gouv.fr — Datasets Científicos & Públicos | `ext_search_data_gouv_fr` |
| data.gov.uk — Dados Abertos (Reino Unido) | `ext_search_uk_data_gov` |
| Open Government Canada — Dados Científicos | `ext_search_ca_open_gov` |
| Zenodo — Planos de Gestão de Dados (DMP) | `ext_search_zenodo_datamanagementplan` |
| Zenodo — Propostas de Pesquisa | `ext_search_zenodo_proposal` |
| Zenodo — Documentação de Software | `ext_search_zenodo_softwaredoc` |
| Zenodo — Tratamentos Taxonômicos | `ext_search_zenodo_taxonomictreatment` |
| Zenodo — Capítulos de Livro | `ext_search_zenodo_book_section` |
| Zenodo — Entregáveis de Projeto | `ext_search_zenodo_deliverable` |
| Zenodo — Coleções de Anotações | `ext_search_zenodo_annotation` |
| Zenodo — Diagramas Científicos | `ext_search_zenodo_diagram` |
| Zenodo — Fotografias Científicas | `ext_search_zenodo_photo` |
| Zenodo — Gráficos & Plots | `ext_search_zenodo_plot` |
| Zenodo — Outros Recursos Científicos | `ext_search_zenodo_other` |
| HAL Science Ouverte — Registros Bibliográficos | `ext_search_hal_notice` |
| HAL Science Ouverte — Outras Publicações | `ext_search_hal_other` |
| HAL Science Ouverte — Traduções Acadêmicas | `ext_search_hal_trad` |
| Europe PMC — Comentários Científicos | `ext_search_epmc_comment` |
| Europe PMC — Erratas Publicadas | `ext_search_epmc_erratum` |
| Europe PMC — Ensaios Clínicos Fase IV | `ext_search_epmc_phase4` |
| Europe PMC — Ensaios Clínicos Controlados | `ext_search_epmc_controlled_trial` |
| Europe PMC — Biografias Científicas | `ext_search_epmc_biography` |
| Europe PMC — Publicações Retratadas | `ext_search_epmc_retracted` |
| Europe PMC — Meta-Análises Open Access | `ext_search_epmc_meta_oa` |
| Europe PMC — Estudos com Gêmeos | `ext_search_epmc_twin_study` |
| Europe PMC — Ensaios de Equivalência | `ext_search_epmc_equivalence_trial` |
| Europe PMC — Estudos Clínicos | `ext_search_epmc_clinical_study` |
| Europe PMC — Conjuntos de Dados | `ext_search_epmc_dataset` |
| Europe PMC — Revisões Sistemáticas OA | `ext_search_epmc_systematic_oa` |
| Europe PMC — Relatos de Caso Open Access | `ext_search_epmc_case_oa` |
| Hugging Face — Datasets Científicos & IA | `ext_search_hf_datasets` |
| Hugging Face — Modelos Científicos & Biomédicos | `ext_search_hf_models` |
| Hugging Face — Spaces & Demos Científicas | `ext_search_hf_spaces` |
| OpenML — Datasets de Machine Learning | `ext_search_openml_datasets` |
| OpenML — Tarefas & Benchmarks ML | `ext_search_openml_tasks` |
| OpenML — Algoritmos & Pipelines (Flows) | `ext_search_openml_flows` |
| GitHub — Repositórios de Computação Científica | `ext_search_github_sci_repos` |
| crates.io — Bibliotecas Científicas Rust | `ext_search_crates_sci` |
| OpenAIRE Graph v2 — Datasets Open Access | `ext_search_openaire_oa_datasets` |
| OpenAIRE Graph v2 — Software Open Access | `ext_search_openaire_oa_software` |
| PLOS Biology | `ext_search_plos_biology` |
| PLOS Medicine | `ext_search_plos_medicine` |
| PLOS Genetics | `ext_search_plos_genetics` |
| PLOS Pathogens | `ext_search_plos_pathogens` |
| PLOS Computational Biology | `ext_search_plos_compbiol` |
| PLOS Neglected Tropical Diseases | `ext_search_plos_ntd` |
| PLOS ONE (Acesso Aberto) | `ext_search_plos_one_oa` |
| PLOS — Artigos de Pesquisa | `ext_search_plos_research_articles` |
| PLOS — Artigos de Revisão | `ext_search_plos_reviews` |
| Europe PMC — Conferências Clínicas | `ext_search_epmc_clinical_conf` |
| Europe PMC — Diretrizes Clínicas OA | `ext_search_epmc_guideline_oa` |
| Europe PMC — Ensaios Randomizados OA | `ext_search_epmc_rct_oa` |
| Europe PMC — Revisões Open Access | `ext_search_epmc_review_oa` |
| Europe PMC — Ensaios Clínicos OA | `ext_search_epmc_clinical_oa` |
| Europe PMC — Financiamento Internacional | `ext_search_epmc_nonus_funded` |
| Europe PMC — Financiamento NIH Extramural | `ext_search_epmc_nih_funded` |
| Europe PMC — Notícias Científicas | `ext_search_epmc_news` |
| Europe PMC — Aulas & Palestras | `ext_search_epmc_lecture` |
| Europe PMC — Artigos Introdutórios | `ext_search_epmc_intro_journal` |
 
</details>
 
### 2. Importação Bibliográfica & Detecção de Duplicatas (`WAD.08.HM.01`)
- Detecção automática a partir de links do Google Acadêmico, URLs científicas com metatags `citation_*`, DOIs, BibTeX, RIS e CSV.
- Verificação prévia contra duplicatas por **DOI**, **OpenAlex ID**, **PMID**, **UID**, **URL** e **similaridade de título**.
- **Robôs anti-duplicatas no Firestore**: varredura sob demanda ou automática ao abrir o painel administrativo, com cálculo de completude de metadados e opções de arquivamento ou exclusão segura.
 
### 3. Citações e Referências (incluindo LaTeX)
Geração instantânea com cópia em 1 clique e download de arquivos para:
- **ABNT (NBR 6023)**, **APA (7ª ed.)**, **Vancouver (ICMJE)**, **MLA (9ª ed.)**, **Chicago (17ª ed.)**, **IEEE** e **Harvard**
- **LaTeX (`\bibitem`)** com escapamento automático de caracteres especiais, chave `\cite{...}` e exportação individual ou em lote (`\begin{thebibliography} ... \end{thebibliography}`) em arquivo `.tex`
- **BibTeX (`.bib`)**, **RIS (`.ris`)** e **CSV (`.csv`)**
 
### 4. Sistema Modular de Extensões & Regra de Boot (`WAD.08.PY.01` / `WAD.08.GJ.01`)
- Registro modular com **1017 extensões** (1008 de busca + 9 funcionais e de proteção), ativáveis e desativáveis pelo administrador.
- **Gate de Inicialização Estrita**: quando ativo, o portal valida o carregamento das extensões essenciais antes de liberar a interface.
- **Buscador `robots.txt` (`ext_robots_txt`)**: consulta regras de rastreamento, *sitemaps* e políticas de indexação de domínios acadêmicos e do próprio portal (`/robots.txt` e `/sitemap.xml`).
- **Proteção de Links Externos (`ext_link_guard`)**: prefixa links externos com URL de saída configurável (padrão `https://wazzimagiygg.com/rv/?uid=`) ou permite desativar o redirecionamento no painel admin.
- **Escudos de Conteúdo (`ext_archive_ai_shield` / `ext_wikimedia_anti_copy`)**: proteção ativa contra proxies/arquivos de terceiros e ambientes não autorizados, mantendo o acervo livre dessas fontes.
 
### 5. Aparência & Temas Globais (`ext_theme_switcher`)
Temas completos aplicáveis na hora — e salvos globalmente na nuvem pelo administrador para todos os visitantes ao entrar no site:
- **Modos padrão**: Modo Claro, Modo Escuro e Modo Sépia Editorial
- **Sistemas retrô**: Windows 95, Windows XP e Windows ME
- **Temáticos**: Google, Wikidiota — Wikiomite Foundation (tema sátira/paródia) e Stardew Valley
- **Operacional**: Modo Manutenção
 
### 6. Painel do Administrador Centralizado (`WAD.08.H0.01`)
Visível apenas para contas administradoras autenticadas. Centraliza no mesmo painel:
- Controle de todas as extensões e diagnóstico de boot
- **Navegador de Arquivos estilo Sistema Operacional** (exclusivo para administradores): apresenta coleções como pastas, documentos JSON como arquivos de texto, a **Gestão de Usuários** como `/sistema/gestao_usuarios.app` (**Arquivo de Aplicação Editável** diretamente na pasta principal `/sistema`) e todas as extensões classificadas como **Arquivos de Aplicação Editáveis** (`.app`) dentro de `/sistema/extensoes/extensoes/` — com barra de endereços, histórico (voltar/avançar/subir), visualização em detalhes ou ícones, editor em painel lateral e bloco de **Navegação Admin**
- **Gerenciamento de Usuários (`/users`)**: listagem, busca e filtros (*Todos*, *Admins*, *Ativos*, *Banidos*), promoção/rebaixamento de administrador, banimento/desbloqueio com motivo, edição de nome, envio de notificações, cadastro de novos registros e atalho direto para abrir `/users/<uid>.json` no navegador de arquivos. A aba também incorpora o navegador de arquivos posicionado em `/sistema/gestao_usuarios.app`, com configurações editáveis aplicadas em tempo real (limite de usuários por consulta, motivo obrigatório de banimento e permissão para novos registros)
- Execução dos robôs anti-duplicatas e saneamento do banco de dados
- Importadores do Google Acadêmico e repositórios externos
- Configuração global de tema padrão, fonte inicial de busca, URL de saída e limites por repositório
- Histórico de atualizações do ciclo `WAD.08` (`WAD.08.6S.01` / `WAD.08.6S.02`)

### 7. Experiência de Pesquisa, Privacidade & Outros Recursos
- **Busca Avançada e Visualização Rápida**: filtros por campo, ano/escopo e pré-visualização instantânea dos metadados antes de abrir o leitor completo.
- **Métricas Acadêmicas e Alertas de Pesquisa**: painel de indicadores do acervo e cadastro de alertas personalizados por tema.
- **Privacidade e LGPD (`WAD.08.R9.02`)**: página dedicada de privacidade, banner de consentimento de cookies e escudos de conteúdo (`WAD.08.B9.02` / `WAD.08.NM.02`).
- **Modo Manutenção (`WAD.08.T2.02`)**: tela dedicada exibida quando o administrador ativa o modo de manutenção global.
- **Navegação Responsiva**: barra inferior dedicada para dispositivos móveis e suporte ao fluxo de apoio à leitura.
- **Pesquisa de Satisfação Opcional Pós-Busca**: após concluir uma busca, o usuário pode responder opcionalmente uma avaliação (1 a 5 estrelas, se encontrou o que procurava, velocidade e comentário) com **identificação opcional** (anônima por padrão — nenhum nome, e-mail ou conta é gravado sem consentimento explícito). As respostas são restritas ao painel de **Moderação e Burocratas**.
- **Expansão Recente de Fontes (1008 repositórios externos)**: além dos portais globais já integrados, foram adicionados recentemente DANS (Arqueologia, Ciências Sociais, Ciências da Vida e Física/Tech), Gutenberg Open Science (Mainz), JLUpub (Giessen), IPV (Viseu), PUCP Datos, IFAP, IFMS, edoc.unibas.ch (Basel), UPCommons (UPC), PRISM (UCalgary), WIReDSpace (Wits), DalSpace (Dalhousie), Javeriana, e-Repositori (UPF), RODERIC (Valencia), Tuwhera (AUT), MakIR (Makerere), RepOD (ICM Polônia), Arca Dados (Fiocruz), Biblioteca Digital UdeA, USIL, UdL, UPNA, UAL, RUJA (Jaén), IFRO, RIUBU (Burgos), IFPE, UCLA Dataverse, REDU (Unicamp), CGIAR MEL Data, RUJ Jagiellonian (Cracóvia), UCE (Equador), OpenBU (Boston Univ.), UCuenca, ESPOL, Bilkent Repository, KOPS Konstanz, QSpace (Qatar Univ.), edoc HU-Berlin, ELTE EDIT (Budapeste), Hannover Repo, Nemertes (Patras), UA Repository (Arizona), UPC (Peru), POLEN ITU (Istambul), RDU UNC (Córdoba), KU ScholarWorks (Kansas), ScholarWorks AUB (Beirute), RepHip UNR (Rosário), ResearchSpace UKZN (África do Sul), Hacettepe Open Access, KNUSTSpace (Gana), UNSAAC (Cusco), UPCH Cayetano Heredia, SU+ Strathmore (Quênia), IFRR (Roraima), DR-NTU (Singapura), Kyoto KURENAI (Japão), Ankara Open Access (Turquia), ESPE (Equador), SUNScholar (Stellenbosch / África do Sul), UNNE (Argentina), Utrecht Theses (Países Baixos), RUA Alicante (Espanha), UIB (Espanha), UVaDOC Valladolid (Espanha), AMUR Poznań (Polônia), UNI (Peru), NTU Scholars (Taiwan), MacSphere (McMaster / Canadá), UW ResearchWorks (Washington / EUA), Lincoln Archive (Nova Zelândia), Istanbul Open Access (Turquia), Marmara Open Access (Turquia), UL Limerick (Irlanda), Selçuk Open Access (Turquia), Galway Repository (Irlanda), UCCSpace (Gana), TUT Vital (África do Sul), CUT Repository (África do Sul), Zaloamati UAM (México), UVicSpace (Canadá), Noesis UIS (Colômbia), RIUD Distrital (Colômbia), RIA UTN (Argentina), PUCP Tesis (Peru), USM (Chile), BUAP (México), Re-UNIR (Espanha), TEC (Costa Rica), PUCE (Equador), UTP Pereira (Colômbia), TSpace Toronto (Canadá), QSpace Queen’s (Canadá), eRepo UEF (Finlândia), YorkSpace (Canadá), CPUT ETD (África do Sul), UNZA Repository (Zâmbia), UDP Repositório (Chile), Unilibre (Colômbia), UNIMINUTO (Colômbia), UNALM La Molina (Peru), UCSM Santa María (Peru), O2 UOC (Espanha), ELIB Stuttgart (Alemanha), Dione Piraeus (Grécia), UNED Costa Rica, GRO.data Göttingen (Alemanha), UNAB Bucaramanga (Colômbia), UNAD Colômbia, PYXIDA AUEB (Grécia), UNCP Huancayo (Peru), bonndata Bonn (Alemanha), Ciencia Unisalle (Colômbia), RDI UNComa (Argentina), Icesi Repositório (Colômbia), VUT Brno (Rep. Tcheca), CEFET-MG (Brasil), Nottingham Repository (Reino Unido), UAndes Repositório (Chile), TEDE PUCRS (Brasil), Kérwá UCR (Costa Rica), RODBUK Cracóvia (Polônia), UBA FFyL (Argentina), e-CienciaDatos (Espanha), ESAN Repositório (Peru), Sciences Po Data (França), CUHK Research Data (Hong Kong), CIP Dataverse (Peru / CGIAR), IFAL Repositório (Brasil), UFCSPA Repositório (Brasil), CIFOR Data (Indonésia / Global), UMK Repozytorium (Polônia), BRIN Dataverse (Indonésia), ENAP Repositório (Brasil), NYCU Dataverse (Taiwan), LiDA Dataverse (Lituânia), AccedaCRIS ULPGC (Espanha), UW Repozytorium (Varsóvia / Polônia), ODISSEI Portal (Holanda), VSB-TUO Ostrava (Rep. Tcheca), UPCE Pardubice (Rep. Tcheca), TUL Liberec (Rep. Tcheca), IYTE Izmir Tech (Turquia), Bursa Uludağ (Turquia), Mackenzie Adelpha (Brasil), Bahçeşehir Univ. (Turquia), Balıkesir Univ. (Turquia), UR Rzeszów (Polônia), KUL Lublin (Polônia), Łódź Univ. of Tech. (Polônia), NIE Data Repository (Singapura), UNESC Repositório (Brasil), RECIPP Porto (Portugal), Beykoz Univ. (Turquia), Lirias KU Leuven (Bélgica), Utrecht Univ. Repo (Países Baixos), GTU Gebze Tech (Turquia), Dicle Univ. (Turquia), OMU Samsun (Turquia), COMU Çanakkale (Turquia), PAU Pamukkale (Turquia), IZU Istanbul (Turquia), IHU Ibn Haldun (Turquia), IPSantarém Repositório (Portugal), Ktisis CUT (Chipre), RI UNLu Luján (Argentina), Bursa Tech Univ. (Turquia), Bartın Univ. (Turquia), Üsküdar Univ. (Turquia), Uşak Univ. (Turquia), Sinop Univ. (Turquia), Erzurum Tech Univ. (Turquia), Ömer Halisdemir Univ. (Turquia), Aydın Adnan Menderes (Turquia), Çankırı Karatekin (Turquia), TRACE Tennessee (EUA), Minerva Access Melbourne (Austrália), UCS Repositório (Brasil), RIDI IBICT (Brasil), IFRJ Repositório (Brasil), Uniube Repositório (Brasil), Adattár Debrecen (Hungria), EMU DSpace (Estônia), An-Najah Repo (Palestina), BRAC Univ. Repo (Bangladesh), North South Univ. (Bangladesh), UniVen DSpace (África do Sul), NASA JPL Open Repository (EUA), MBLWHOI Library Dataverse (EUA), CSDA Dataverse (Rep. Tcheca), ADP Dataverse (Eslovênia), DataverseLV (Letônia), CIDACS Dataverse (Brasil), Open Forest Data (Polônia), ISSDA Dataverse (Irlanda), DATADOI (Estônia), DataverseUA (Ucrânia), DataSpace@HKUST (Hong Kong), IIT Dataverse (Itália), VTTI Dataverse (EUA), RSU Dataverse (Letônia), Wyoming Data Repository (EUA), IPGP Research Collection (França), BSC Dataverse (Espanha), RDA-UNR Dataverse (Argentina), DARE Oldenburg (Alemanha), SoilData MapBiomas (Brasil), DATICE (Islândia), DataPB UFPB (Brasil), POLEN DataHub FCCN (Portugal), Datos para Resiliencia (Chile), LORE LIST (Luxemburgo), Dane Badawcze UW (Polônia), DatasetsUP (Peru), PolyU Data (Hong Kong), DADOS IPB (Portugal), FGV Dataverse (Brasil), DeiC Dataverse (Dinamarca), IFDC Dataverse (EUA), MinCultura Artes (Colômbia), USACH Datos (Chile), RI UFF (Brasil), Saber Aberto UNEB (Brasil), BDJur STJ (Brasil), RI UniCEUB (Brasil), RI UNIFRAN (Brasil), OpenRIT UNIT (Brasil), RI IDP (Brasil), RI Museu Goeldi MPEG (Brasil), TEDE UNICAP (Brasil), Biblioteca Digital STF (Brasil), RI UVV (Brasil), RI UERN (Brasil), Redape Embrapa (Brasil), RI IFPR (Brasil), BD MPF (Brasil), RIGeo SGB/CPRM (Brasil), RI UEPB (Brasil), RI UniFOA (Brasil), RI UERGS (Brasil), Mineralis CETEM (Brasil), RI IBICT (Brasil), BD TJMG (Brasil), RI CEFET-RJ (Brasil), RI UNESPAR (Brasil), RI UENP (Brasil), RI Unimontes (Brasil), RI UCSAL (Brasil), RI UFOPA (Brasil), RI UNIALFA (Brasil), RI CESUPA (Brasil), RI CETESB (Brasil), RI UNIFEV (Brasil), RI Metodista (Brasil), RI UNIVASF (Brasil), RI UNIMAR (Brasil), RI IZ-SP (Brasil), RI IAC (Brasil), RI UEMG (Brasil), BD TRT-12 (Brasil), RI IFES (Brasil), RI USCS (Brasil), RI PUC-Campinas (Brasil), RI Dom Helder (Brasil), BD TJPA (Brasil), Deposita Dados IBICT (Brasil), RI UNEMAT (Brasil), RDP UFG (Brasil), LattesData CNPq (Brasil), RI IFTO (Brasil), IRIS OPAS/OMS (Brasil/Américas), RI UDESC (Brasil), RIEP INEP (Brasil), BD USB (Colômbia), RI Uniatlántico (Colômbia), uBibliorum UBI (Portugal), IC-Online IPLeiria (Portugal), RI UP Maputo (Moçambique), RI Univ. El Bosque (Colômbia), RI Univ. de Córdoba (Colômbia), RI Univ. del Tolima (Colômbia), RI UCN (Colômbia), RI Univ. de Caldas (Colômbia), Base de Conhecimento CGU (Brasil), RI ESP-MG (Brasil), RI UNFV (Peru), RI UPeU (Peru), RI UNAP Puno (Peru), RI UNJBG Tacna (Peru), RI UNC Cajamarca (Peru), RI USS (Chile), RI UNSCH Ayacucho (Peru), RPSico UNMdP (Argentina), RI UNAMAD (Peru), RI UNJ Jaén (Peru), BD TRT-3 (Brasil), BD Câmara dos Deputados (Brasil), RI UMNG (Colômbia), REI ITESO (México), RI UTEM (Chile), RI UNICA Ica (Peru), RI El Poli (Colômbia), RI U.D.C.A (Colômbia), RI USCO (Colômbia), RI UNAMBA Apurímac (Peru), RI UDH Huánuco (Peru), RI UNJu Jujuy (Argentina), RIU UFAM (Brasil), RI UEA (Brasil), RI UEMASUL (Brasil), RI UCP Pereira (Colômbia), RI CES Medellín (Colômbia), RI Univ. Mariana (Colômbia), RI Univ. EAN (Colômbia), BD Uniquindío (Colômbia), RI Unibagué (Colômbia), RI UNTumbes (Peru), RI UCundinamarca (Colômbia), RI Univ. Wiener (Peru), DSpace PMGO (Brasil), RI CMMG (Brasil), RI UCACUE (Equador), RI UAH (Chile), RI UABC (México), Scripta UP (México), RI UARM (Peru), CDigital UV (México), RI UDEM (México), RI IBERO (México), RI UTN (Costa Rica), RI Uniclaretiana (Colômbia), RI UFSJ (Brasil), RI UNIFAL-MG (Brasil), RI Univ. del Rosario (Colômbia), RI UdeC (Chile), RI UNAS (Peru), RI UJAT (México), RI UFT (Chile), RI UVM (Chile), RI UNLZ (Argentina), RI UNAH (Peru), RI UNSE (Argentina), RI UCentral (Chile), Repositori UJI (Espanha), RI UPCT (Espanha), BULERIA ULE (Espanha), RI UCT (Peru), RI UMH (Espanha), BD Zamorano (Honduras), RI UNAE (Equador), RI UEES (Equador), RAD ORT (Uruguai), RI UCJC (Espanha), RI UPEC (Equador), RI UNAJ (Peru), ALICIA CONCYTEC (Peru — VuFind Nacional), RRAAE CEDIA (Equador — VuFind Nacional), Düzce Open Access (Turquia), HELDA Helsinki (Finlândia), SMARTech Georgia Tech (EUA), SOAR SUNY (EUA), Savoirs UdeS (Canadá), Kastamonu Open Access (Turquia), SUAIRE (Tanzânia), Ege Open Access (Turquia), Başkent Open Access (Turquia), Karabük Open Access (Turquia), RI Universidade Positivo (Brasil), CGSpace CGIAR (Internacional), Necmettin Erbakan Open Access (Turquia), RI UNE La Cantuta (Peru), KovsieScholar UFS (África do Sul), Expeditio UTadeo (Colômbia), RI UAN (Colômbia), RI UGC (Colômbia), Alejandría PoliGran (Colômbia), İstanbul Kent Open Access (Turquia), RI Unimayor Cauca (Colômbia), RI UCN (Chile), LOCUS UFV (Brasil), SIBDI UCR (Costa Rica), CREA UJA (Espanha), NUR Nazarbayev Univ. (Cazaquistão), İstanbul Gelişim Open Access (Turquia), RI UMECIT (Panamá), RI ULACIT (Costa Rica), RI Unilasallista (Colômbia), RD UDB (El Salvador), Fenerbahçe Univ. Open Access (Turquia), RI UNAC (Colômbia), RI UAmérica (Colômbia), MOspace Univ. of Missouri (EUA), ACU Research Bank (Austrália), RI IICA (Américas), TUprints TU Darmstadt (Alemanha), Radboud Univ. Theses (Países Baixos), CIMMYT Repository (Internacional), VIURRSpace (Canadá), Kypseli OUC (Chipre), Knowledge Commons Lakehead (Canadá), Amitos UoP (Grécia), RI Unimeta (Colômbia), Kapadokya Open Access (Turquia), İstanbul Ticaret Open Access (Turquia), DataRepositorium UMinho (Portugal), Infoscience EPFL (Suíça), Aaltodoc Aalto (Finlândia), DSpace UTB (Equador), RI UTC (Equador), RI UPSE (Equador), DSpace UCLV (Cuba), DSpace UEB (Equador), RI UNITEC (Honduras), RI FUCS (Colômbia), OpenHSU (Alemanha), IBICT Repositório de Pesquisas (Brasil), RedCol Minciencias (Colômbia), ARP Research Data (Hungria), CaltechAUTHORS (EUA), Knowledge@UChicago (EUA), TUDOdata TU Dortmund (Alemanha), UC Berkeley Library Dataverse (EUA), TRR170-DB Planetary Data (Alemanha), ULiège Open Data (Bélgica), DataStore Münster (Alemanha), Ca’ Foscari Venezia Datarepository (Itália), CESA Datos Académicos (Colômbia), Oasisbr IBICT (Brasil), Rogue Scholar (Internacional), CERN Scientific Repository (Suíça), HIMALDOC ICIMOD (Internacional), Knowledge Commons Works (Internacional), UNESCO Open Science (Internacional), Materials Cloud Archive (Suíça), TalTech Data Repository (Estônia), Museum Bollandianum (Bélgica), MSD-LIVE DOE (EUA), FD-Repo Uni Bamberg (Alemanha) e KTH Data Repository (Suécia), além de Griffith Research Repository (Austrália), Aperta Turkey Open Archive (Turquia), LOAR Royal Danish Library (Dinamarca), ioChem-BD (Espanha), BERD@NFDI Data Portal (Alemanha), e-Biblioteka Prawnicza PAN (Polônia), EOSC CZ Data Repository (Tchéquia), Universität Innsbruck Research Data (Áustria), OpenData@USM (Malásia), CLARIN-PL (Polônia), UVCI Côte d’Ivoire (Costa do Marfim) e UIST Digital Repository (Macedônia do Norte), além de ILC-CNR CLARIN-IT (Itália), HHU ResearchData (Alemanha), OEDataRep INGV (Itália), FreiData Uni Freiburg (Alemanha), CLARIN-LT (Lituânia), NU Research Data Repository (Cazaquistão), ARChive NFDI4Plants (Alemanha), UdeC Datos Investigación (Chile), USC Dataverse (EUA), Javeriana Datos Investigación (Colômbia), CLARIN-DK-UCPH (Dinamarca) e UDistrital Datos Investigación (Colômbia), além de ISTEX CNRS (França), OBIS Ocean Biodiversity (UNESCO/IOC), NIH RePORTER (EUA), Reactome Pathway Database, Europe PMC Preprints (Europa), data.europa.eu (União Europeia), OpenReview (IA / ML), Hugging Face Papers (IA), NSF Awards (EUA), UniProt Literature (EMBL-EBI / SIB), RCSB Protein Data Bank e Project Gutenberg (Gutendex), além de PRIDE Proteomics Archive (EMBL-EBI), EMBL-EBI Ontology Lookup Service (OLS4), InterPro Protein Families (EMBL-EBI), Europe PMC Patents (EPO / USPTO), UniProtKB Swiss-Prot / TrEMBL, DOAJ Open Access Journals, ROR Research Organization Registry, PubChem Compounds (NCBI / NIH), Catalogue of Life (ChecklistBank), iNaturalist Biodiversity Taxa, WoRMS Marine Species e re3data.org Data Repositories, além de ORCID Researcher Registry, Crossref Journals Directory, Crossref Funder Registry, OSF Preregistrations, OSF Research Projects, GBIF Biodiversity Datasets, NASA Earthdata CMR, NASA Image & Video Library, Europe PMC Agricola (USDA / NAL), openFDA Drug Labels (FDA / EUA), WHO Global Health Observatory (OMS) e UniProt Human Diseases, além de Europe PMC Theses (EThOS), Nobel Prize Laureates, EMBL-EBI BioStudies, EMBL-EBI MetaboLights, EMBL-EBI RNAcentral, EMBL-EBI BioSamples, UniProt Proteomes, UniProt Taxonomy, UniProt Keywords Ontology, GBIF Species Backbone, Open Library Authors e openFDA Device Classification, além de European Nucleotide Archive (ENA), Europe PMC CiteXplore, Europe PMC NHS Evidence, EMBL-EBI BioModels, EMBL-EBI Expression Atlas, EMBL-EBI European Variation Archive, EMBL-EBI IntAct, UniProt Subcellular Locations, UniProt Databases, GBIF Research Organizations, openFDA Food Safety Recalls e Art Institute of Chicago, além de Wellcome Collection, Smithsonian Open Access, Cleveland Museum of Art, USDA FoodData Central, OMIM (via EMBL-EBI), EMBL-EBI ChEBI, EMBL-EBI Gene Ontology (GO), EMBL-EBI EMDB (Cryo-EM), EMBL-EBI EFO Ontology, Protein Data Bank in Europe (PDBe), openFDA Drug Enforcement e openFDA 510(k) Clearances, além de U.S. Federal Register, MeSH Medical Subject Headings, EMBL-EBI Pfam Protein Families, EMBL-EBI Rfam RNA Families, Metabolomics Workbench (EMBL-EBI), Ensembl Genomes (EMBL-EBI), EMBL-EBI Taxonomy, GBIF GRSciColl Collections, GBIF GRSciColl Institutions, Open Library Academic Subjects, openFDA Drug NDC Directory e openFDA Device Enforcement, além de openFDA Drug Adverse Events (FAERS), openFDA Animal & Veterinary Events, openFDA Device PMA Approvals, openFDA Food Adverse Events (CAERS), openFDA Device UDI (GUDID), openFDA Cosmetic Adverse Events, NASA Near-Earth Objects (NeoWs), USGS Earthquake Catalog, World Bank Open Data Indicators, EMBL-EBI MEROPS Peptidases, EMBL-EBI UniRef100 Protein Clusters e EMBL-EBI ChEMBL Bioassays, além de Nobel Prize Awards, World Bank Countries & Economies, GBIF Biodiversity Occurrences, NASA DONKI Coronal Mass Ejections, NASA DONKI Geomagnetic Storms, openFDA Drugs@FDA Approvals, openFDA Device Registrations, EMBL-EBI SRA Sequencing Studies, EMBL-EBI Rhea Biochemical Reactions, EMBL-EBI UniRef90 Protein Clusters, EMBL-EBI UniRef50 Protein Clusters e EMBL-EBI ChEMBL Drug Targets, além de NLM ICD-10-CM Diagnoses, NLM Medical Conditions, NLM RxTerms Medications, NLM NCBI Genes, NLM Human Phenotype Ontology (HPO), NLM LOINC Clinical Tests, NASA DONKI Solar Flares, NASA DONKI Solar Energetic Particles, NASA DONKI Interplanetary Shocks, NOAA SWPC Space Weather Alerts, NOAA Solar Cycle Indices e AlphaFold Protein Structures (EMBL-EBI), além de Open Library Books, NASA Exoplanet Archive, NASA EONET Natural Events, openFDA Drug Shortages, NOAA Planetary K-index (Kp), NIH RxNav / RxNorm Drugs, WHO ICD-11 Codes (NLM), NCBI dbSNP Variants (NLM), NLM Genetic Disease Names, NLM ICD-9-CM Diagnoses, NLM ICD-9-CM Procedures e NLM UCUM Scientific Units, além de DataCite Repositories & Clients, World Bank Data Sources, World Bank Research Topics, NIH RxClass Drug Classifications, COSMIC Cancer Mutations (NLM), NCBI RefSeq Transcripts (NLM), NLM HCPCS Medical Codes, NLM Clinical Procedures, NLM Cytogenetic Locations, openFDA Tobacco Problem Reports, NOAA GOES Solar X-ray Flux e NASA DONKI High-Speed Streams, além de NOAA GOES Integral Protons Flux, NCI GDC Cancer Projects, cBioPortal Cancer Genomics Studies, NASA JPL Close-Approach Data, NASA JPL Fireball & Bolide Data, NASA JPL Sentry Impact Risk, Spaceflight Launch Library 2, V&A Museum Collections, openFDA Medical Device Recalls, openFDA NDC SPL Data Elements, openFDA Historical Documents e NOAA GOES Solar X-ray Flares, além de NASA DONKI WSA-Enlil Simulations, NASA DONKI Space Weather Notifications, openFDA Device Adverse Events (MAUDE), NCI GDC Cancer Genes, cBioPortal Cancer Types, NLM NPI Healthcare Organizations, NLM NPI Healthcare Providers, World Bank Regions, World Bank Income Levels, NOAA GOES Magnetometers, NOAA GOES Integral Electrons Flux e NOAA SWPC Planetary K-index (1-Min), além de NCI GDC Cancer Cases, NCI GDC Genomic Files, cBioPortal Gene Panels, DataCite DOI Prefixes, Crossref Publication Types, GBIF Biodiversity Networks, GBIF Country & Regional Nodes, OBIS Marine Research Institutes, OBIS Regional Nodes (UNESCO/IOC), NOAA SWPC Kyoto Dst Index, NOAA SWPC Solar F10.7 cm Flux e NOAA SWPC Sunspot Cycle History, além de Spaceflight News Science Articles, Spaceflight News Mission Reports, Spaceflight News Research Blogs, Reactome Human Top Pathways, Reactome Model Species, Ensembl Genome Species, NCI GDC Genomic Annotations, cBioPortal Oncology Genes, OBIS Marine Biodiversity Countries, OBIS Marine Biodiversity Areas, NOAA SWPC Active Solar Regions e NOAA SWPC Planetary K-index Forecast, além de NASA Open Science Data Repository (OSDR), IBGE Pesquisas Oficiais (Brasil), Agência IBGE de Notícias & Estudos, INMET Estações Meteorológicas (Brasil), NOAA SWPC Space Weather Scales (R/S/G), NASA DONKI Radiation Belt Enhancements, NASA DONKI Magnetopause Crossings, NOAA SWPC Predicted Solar Cycle, Ensembl Compara Species Trees, World Bank Lending Types, Open-Meteo Scientific Geocoding e GBIF Hosting Installations, além de IBGE Agregados & Séries Estatísticas, IBGE Países & Indicadores, IBGE Estados do Brasil (UFs), Câmara dos Deputados — Proposições, Câmara dos Deputados — Eventos & Audiências, Banco Central (SGS) — Taxa Selic Diária, Banco Central (SGS) — Inflação IPCA Mensal, Banco Central (SGS) — PIB Mensal Estimado, Banco Central (SGS) — Câmbio USD/BRL (PTAX), Fiocruz InfoDengue — Alertas Epidemiológicos, EMBL-EBI OLS4 Ontologies Directory e USGS Earthquakes M4.5+ (Últimos 7 dias), além de USGS Significant Earthquakes (30 Dias), USGS Earthquakes All Magnitudes (24h), NOAA SWPC Solar Flare Probabilities, INMET Estações Convencionais (Brasil), ClinicalTrials.gov Schema & Fields, IBGE Mesorregiões do Brasil, IBGE Municípios do Brasil (5.571), Câmara dos Deputados — Comissões & Órgãos, Câmara dos Deputados — Frentes Parlamentares, Banco Central (SGS) — Taxa CDI Diária, Banco Central (SGS) — Índice IGP-M Mensal e Fiocruz InfoDengue — Alertas Chikungunya, além de Dicionário Aberto (PT) — Definições & Etimologia (com busca aproximada sem acentos), Dicionário Aberto (PT) — Busca por Prefixo, Dicionário Aberto (PT) — Busca por Termo Interno, Free Dictionary API (Português — Pronúncia & Sentidos), MedlinePlus Connect (NLM) — Doenças por CID-10 (com resolução automática de nomes de doenças em português para CID-10), MedlinePlus Connect (ES) — Doenças por CID-10, MyDisease.info — Enciclopédia de Doenças & CID, Open Targets Platform — Doenças & Alvos Terapêuticos, Human Disease Ontology (DOID / EMBL-EBI), Mondo Disease Ontology (Monarch / EMBL-EBI), Orphanet Rare Disease Ontology (ORDO / EMBL-EBI) e Orphadata — Doenças Raras & Referências CID, além de OpenCitations Index v2 — Citações por DOI, Dicionário Aberto (PT) — Busca por Sufixo, Free Dictionary API (Inglês Acadêmico), Free Dictionary API (Espanhol Acadêmico), Datamuse — Léxico & Termos Relacionados, MyGene.info — Anotação Integrada de Genes, Open Targets Platform — Genes & Alvos Biológicos, Open Targets Platform — Fármacos & Moléculas, NCI Thesaurus Oncology Ontology (NCIT / EMBL-EBI), Human Phenotype Ontology (HPO / EMBL-EBI), Sequence Ontology (SO / EMBL-EBI) e Disease.sh — Vigilância Global COVID-19 por País, além de BrasilAPI / CBL — Livros por ISBN, Open Library — Livros por ISBN, Crossref Works — Livros & Capítulos por ISBN, HathiTrust — Acervo Bibliográfico por ISBN, Inventaire — Livros & Edições por ISBN, OpenBD (ONIX) — Livros por ISBN, Library of Congress — Livros por ISBN, Crossref Journals — Periódicos por ISSN, Crossref Works — Artigos por ISSN, DOAJ — Periódicos Abertos por ISSN, DOAJ — Artigos por ISSN, HathiTrust — Periódicos & Séries por ISSN, NLM Catalog (NCBI) — Periódicos por ISSN e Europe PMC — Artigos por ISSN, além de **OpenAIRE Graph v2 — Produtos de Pesquisa e Publicações Open Access**, **JOSS — Artigos de Software Científico**, **SciPost — Publicações Diamond OA**, **HAL Science Ouverte (Artigos, Teses, Conferências, Anais, Números Especiais, Relatórios Técnicos, Teses HDR, Livros, Capítulos, Preprints, Software, Pôsteres, Aulas, Memórias, Patentes, Blogs, Imagens, Mapas, Vídeos e Áudios)**, **Europe PMC (Preprints bioRxiv/medRxiv, Artigos de Revisão, Ensaios Clínicos, Fases I/II/III, Pragmáticos, Meta-Análises, Revisões Sistemáticas, Relatos de Caso, Editoriais, Cartas, Estudos de Avaliação, Históricos, Relatórios Técnicos, Conferências de Consenso, Acesso Aberto com PDF e Open Access)**, **OpenCitations v2 — Referências por DOI**, **OpenCitations Meta v1 — Metadados por DOI**, **ORCID Public API — Pesquisadores**, **DataCite Commons (Teses/Dissertações e Artigos de Conferência)**, **Zenodo (Artigos, Preprints, Relatórios, Artigos de Conferência, Working Papers, Software, Apresentações, Pôsteres, Datasets, Figuras, Vídeos, Materiais Didáticos e Workflows)**, **CORDIS / UE (Projetos e Resultados)**, **Library of Congress (LCSH e LCNAF)**, **VIAF (Autoridades Internacionais)**, **OpenAIRE Graph v2 (Datasets, Software e Outros Produtos)** e **Europe PMC (RCT, Diretrizes Clínicas, Comparativos, Multicêntricos, Observacionais, Validação, Comentários, Erratas, Fase IV, Controlados, Biografias, Retratações, Meta-Análises OA, Gêmeos, Equivalência, Estudos Clínicos, Datasets, Revisões Sistemáticas OA e Relatos de Caso OA)**, além de **IdRef / ABES (Autoridades, França)**, **data.gouv.fr**, **data.gov.uk**, **Open Government Canada**, **Zenodo (DMP, Propostas, Documentação de Software, Tratamentos Taxonômicos, Capítulos, Entregáveis, Anotações, Diagramas, Fotografias, Gráficos e Outros)** e **HAL (Registros Bibliográficos, Outras Publicações e Traduções)**, e agora ultrapassando **1.000 fontes de busca** com **Hugging Face (Datasets, Modelos e Spaces Científicos)**, **OpenML (Datasets, Tarefas e Flows)**, **GitHub (Repositórios de Computação Científica)**, **crates.io (Bibliotecas Científicas Rust)**, **OpenAIRE Graph v2 (Datasets OA e Software OA)**, **PLOS (Biology, Medicine, Genetics, Pathogens, Computational Biology, Neglected Tropical Diseases, PLOS ONE OA, Artigos de Pesquisa e Artigos de Revisão)** e **Europe PMC (Conferências Clínicas, Diretrizes Clínicas OA, Ensaios Randomizados OA, Revisões OA, Ensaios Clínicos OA, Financiamento Internacional, Financiamento NIH Extramural, Notícias Científicas, Aulas & Palestras e Artigos Introdutórios)**.
- **Resiliência em Hospedagem Estática, CORS e Timeouts**:
  - **Detecção automática de backend (`/api/health`)**: em domínios estáticos sem o servidor Express (como `cientifico.wazzimagiygg.com`), o portal evita disparar requisições `404` para `/api/repos/*`, `/api/repo-errors/report`, `/api/system/settings`, `/api/scholar/detect-url` e `/api/robots/search`. Caso o backend seja publicado separadamente, basta definir `VITE_API_BASE_URL` (ou `VITE_ENABLE_BACKEND_PROXY=true`).
  - **Consultas diretas CORS-nativas no navegador (fallback estático)**: mesmo sem o backend `server.ts`, **14 bases prioritárias** continuam respondendo diretamente pelo navegador — **BrasilAPI ISBN**, **Open Library ISBN**, **HathiTrust (ISBN e ISSN)**, **NLM Catalog (ISSN)**, **Europe PMC (ISSN)**, **OpenCitations v2**, **MedlinePlus Connect (PT/ES — CID-10)**, **MyDisease.info**, **Orphadata**, **DOID**, **MONDO** e **ORDO**.
  - **Proxies anti-CORS no servidor (`/api/proxy/*`) e proteção contra rajadas**: quando o servidor está ativo, **Harvard Dataverse**, **LA Referencia** e **Crossref Works** são encaminhados pelo backend para eliminar bloqueios de CORS; em modo estático, requisições diretas ao **Crossref** são enfileiradas para evitar erros `429`, **HAL** e **LA Referencia** aplicam timeout rápido (`8s`) e **Harvard Dataverse** é ignorado silenciosamente (pois bloqueia CORS diretamente).
- **Melhoria no Proxy DSpace 7**: fallback automático para o metadado `dc.title` quando o campo `name` vem nulo, ampliando a cobertura de resultados em repositórios como RUJ Jagiellonian e outros portais DSpace 7.
 
---

## Como Usar a Busca

### Passo a Passo Rápido
1. **Escolha o modo ou fonte de busca**: clique no seletor recolhível ao lado da barra de pesquisa para alternar entre **Pesquisa Unificada** (consulta simultânea no acervo local e nas fontes externas ativas), **Acervo local** (somente documentos do Firestore) ou uma fonte específica. Quando o seletor estiver aberto, use o **filtro rápido por nome** para localizar qualquer uma das **1008 fontes** — após escolher, a lista se recolhe automaticamente.
2. **Digite o termo ou identificador**: insira palavras-chave, nome de autor, título ou use os **atalhos de padrão por ID** (`ISBN:`, `ISSN:`, `DOI:` e `CID:`) logo abaixo da barra de pesquisa. Na **Pesquisa Unificada**, os resultados aparecem em tempo real conforme cada base responde.
3. **Refine com campos e filtros**: ajuste o **escopo de busca** (*Todos os campos*, *Título*, *Autor* ou *Resumo*), a **ordenação** (*Relevância*, *Mais recentes*, *Mais antigos*, *Título*, *Visualizações* ou *Citações*) e, se desejar, ative o filtro de **itens salvos**.
4. **Explore e cite os resultados**: os resultados são exibidos com paginação de **10 itens por página**. Use a pré-visualização rápida para conferir os metadados antes de abrir o leitor completo, navegue por trabalhos **citados por** ou **relacionados** quando disponível e gere citações em 1 clique (**ABNT**, **APA**, **Vancouver**, **MLA**, **Chicago**, **IEEE**, **Harvard**, **LaTeX `.tex`**, **BibTeX `.bib`**, **RIS `.ris`** ou **CSV `.csv`**).

### Padrão Unificado de Identificadores (`ISBN:`, `ISSN:`, `DOI:`, `CID:`)
- **Barra de atalhos rápidos**: clique em `ISBN:`, `ISSN:`, `DOI:` ou `CID:` abaixo do campo de busca para inserir ou trocar o prefixo padrão e ver um **exemplo clicável** do formato esperado.
- **Detecção e normalização automática**: ao colar ou digitar um código (com ou sem prefixo, hífens, pontos ou link `https://doi.org/...`), o portal reconhece o identificador (**ISBN-10**, **ISBN-13**, **ISSN**, **DOI**, **CID-10** ou **CID-11**), valida o dígito verificador de ISBN/ISSN, oferece o botão **Padronizar** e normaliza o valor antes de consultar tanto o frontend quanto o servidor (`server.ts`).
- **Acesso direto em 1 clique às fontes ideais**: a barra de detecção exibe atalhos para pesquisar aquele código diretamente nas fontes recomendadas que estejam ativas (ex.: BrasilAPI/CBL, Open Library, Crossref, HathiTrust e Library of Congress para **ISBN**; Crossref Journals, DOAJ, NLM Catalog e Europe PMC para **ISSN**; OpenCitations Citações/Referências/Meta, Crossref DOI e OpenAlex para **DOI**; MedlinePlus Connect, MyDisease.info e Orphadata para **CID**).

### Tipos de Consulta e Exemplos

| Tipo de Busca | Exemplo de Entrada | Onde Usar / Comportamento |
| --- | --- | --- |
| **Tema ou palavra-chave** | `mudanças climáticas`, `inteligência artificial` | Pesquisa Unificada, Acervo local, SciELO, OpenAlex, OpenAIRE Graph v2, eLife Sciences, ISTEX/CNRS, INSPIRE-HEP, JOSS, SciPost, arXiv, Europe PMC, DOAJ e demais repositórios acadêmicos |
| **Preprints, revisões, ensaios, teses e livros** | `diabetes`, `dengue`, `climate` | **Europe PMC** (Preprints, Revisões, Ensaios Clínicos, Fases I/II/III, Pragmáticos, Meta-Análises, Revisões Sistemáticas, Relatos de Caso, Editoriais, Cartas, Avaliação, Históricos, Relatórios Técnicos, Consenso, PDF OA e Open Access), **HAL Science Ouverte** (Artigos, Teses, HDR, Livros, Capítulos, Preprints, Conferências, Anais, Números Especiais, Relatórios, Blogs, Imagens, Mapas, Vídeos e Áudios), **Zenodo** (Artigos, Preprints, Relatórios, Conferências, Working Papers, Software, Apresentações, Pôsteres, Datasets e Multimídia) e **DataCite Commons** (Teses & Dissertações e Artigos de Conferência) |
| **Livros por ISBN (10 ou 13 dígitos)** | `978-85-457-0287-0`, `ISBN: 9780140328721`, `0-201-63361-2` | Aceita com ou sem hífens, pontos, espaços ou prefixo `ISBN:`. Disponível em **BrasilAPI / CBL**, **Open Library**, **Crossref Works**, **HathiTrust**, **Inventaire**, **OpenBD (ONIX)** e **Library of Congress (SRU)** |
| **Periódicos e artigos por ISSN** | `0028-0836`, `ISSN 1545-7885`, `00280836` | Aceita com ou sem hífen ou prefixo `ISSN:`. Disponível em **Crossref Journals**, **Crossref Works**, **DOAJ Periódicos**, **DOAJ Artigos**, **HathiTrust**, **NLM Catalog (NCBI)** e **Europe PMC** |
| **Citações, referências e metadados por DOI** | `10.1038/nature12373`, `DOI: 10.1186/1756-8722-6-59` | **OpenCitations v2 (Citações e Referências)**, **OpenCitations Meta v1**, **Crossref DOI** e importador bibliográfico |
| **Pesquisadores por nome ou ORCID** | `Yoshua Bengio` | **ORCID Public API — Pesquisadores**, além da busca por escopo *Autor* |
| **Dicionários (PT, EN, ES)** | `ciencia`, `logia` (sufixo), `science` | **Dicionário Aberto (PT)** (palavra, prefixo, termo interno e sufixo, com aproximação sem acentos), **Free Dictionary API (PT/EN/ES)** e **Datamuse** |
| **Doenças, CID e ontologias** | `dengue`, `E11`, `melanoma`, `fever` | **MedlinePlus Connect (PT/ES — CID-10)**, **MyDisease.info**, **Open Targets**, **DOID**, **MONDO**, **ORDO**, **Orphadata**, **NCIT**, **HPO** e **SO** |
| **Genes e fármacos** | `BRCA1`, `aspirin` | **MyGene.info** e **Open Targets Platform (Targets / Drugs)** |
| **Dados públicos e indicadores** | `selic`, `ipca`, `BR`, `brazil` | **IBGE**, **Banco Central (SGS)**, **Câmara dos Deputados**, **INMET**, **Fiocruz InfoDengue**, **USGS**, **NOAA** e **Disease.sh** |
| **Políticas de indexação (`robots.txt`)** | `scielo.br`, `arxiv.org` | Buscador **`robots.txt`** (`ext_robots_txt`) para verificar regras e *sitemaps* de domínios científicos |

### Dicas e Comportamento Esperado
- **Busca Unificada com textos comuns**: consultas por palavras-chave ignoram automaticamente as rotas estritas de **ISBN** e **ISSN**, evitando resultados irrelevantes ou erros de requisição; para consultar livros ou periódicos pelo código, basta digitar o ISBN ou ISSN diretamente.
- **Consulta vazia para exploração**: ao selecionar diversas fontes específicas (como ISBN, ISSN, CID-10, ontologias, OpenCitations ou indicadores públicos) com o campo em branco, o servidor exibe automaticamente um registro de exemplo para demonstrar o formato retornado.
- **Tempo de resposta e servidor local**: algumas bases abertas externas (como DOAJ e Crossref em consultas por ISSN) podem levar vários segundos para responder e dependem do backend `server.ts` em execução (`npm run dev` ou `npm run start`).
- **Controle de fontes pelo administrador**: o administrador pode ativar ou desativar buscadores individualmente, definir a fonte inicial padrão e ajustar o limite de resultados por repositório na Pesquisa Unificada pelo Painel Admin.

---
 
## Stack Tecnológica
 
- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons, Quill, DOMPurify
- **Backend / Dev Server**: Node.js, Express, `tsx` (proxies para Google Acadêmico, arXiv, verificação `robots.txt` e sincronização opcional local)
- **Banco de Dados & Autenticação**: Firebase Authentication + Cloud Firestore
- **Internacionalização**: Português (`pt-BR`), Inglês (`en-US`) e Espanhol (`es-ES`)
 
---
 
## Estrutura do Projeto
 
```text
├── public/                 # Ativos estáticos e favicon
├── server.ts               # Servidor Express + Vite (proxies científicos, robots.txt, sitemap.xml)
├── src/
│   ├── components/         # Páginas (Biblioteca, Leitor, Editor, Métricas, Admin, Privacidade) e modais
│   ├── context/            # AuthContext e ExtensionContext (boot gate, extensões, tema global)
│   ├── firebase/           # Configuração do Firebase Auth e Firestore
│   ├── i18n/               # Árvore de traduções (pt-BR, en-US, es-ES)
│   ├── services/           # Integrações Firestore, buscadores científicos e configurações globais
│   ├── types/              # Definições TypeScript de artigos, extensões e temas
│   └── utils/              # Formatadores de citação (ABNT, BibTeX, LaTeX, RIS), deduplicação e links
├── index.html
├── metadata.json
├── package.json
└── vite.config.ts
```
 
---
 
## Como Executar Localmente
 
### Pré-requisitos
- **Node.js** 22.18 ou superior (necessário para `npm run start` executar o `server.ts`) e **npm**
 
### Instalação e Desenvolvimento
```bash
# 1. Instalar dependências
npm install
 
# 2. (Opcional) Configurar variáveis de ambiente com base no .env.example
cp .env.example .env

# 3. Iniciar servidor de desenvolvimento (Express + Vite na porta 3000)
npm run dev
```
 
### Scripts Disponíveis
| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor completo (`server.ts`) com Express e Vite em modo desenvolvimento (porta 3000) |
| `npm run build` | Gera o bundle de produção do frontend em `dist/` |
| `npm run start` | Executa o `server.ts`. Para servir os arquivos compilados, defina `NODE_ENV=production` |
| `npm run preview` | Pré-visualiza o build estático gerado pelo Vite |
| `npm run lint` | Executa verificação estática de tipos TypeScript (`tsc --noEmit`) |
 
---
 
## Rotas de API do Servidor (`server.ts`)
 
| Método | Rota | Finalidade |
| --- | --- | --- |
| `GET` | `/api/health` | Verifica se o backend Express está ativo (`{ ok: true }`) para evitar requisições `404` em hospedagem estática |
| `POST` | `/api/scholar/detect-url` | Extrai metadados acadêmicos (`citation_*`) a partir de uma URL científica |
| `POST` | `/api/scholar/search` | Consulta resultados do Google Acadêmico com proteção contra bloqueios |
| `POST` | `/api/repos/arxiv` | Consulta pre-prints no feed Atom do arXiv |
| `POST` | `/api/repos/{fonte}` | Proxies para outros repositórios (**980 rotas além do arXiv**, totalizando 981 rotas `/api/repos/*`) |
| `POST` | `/api/proxy/harvard_dataverse` | Proxy anti-CORS para consultas no Harvard Dataverse |
| `POST` | `/api/proxy/lareferencia` | Proxy anti-CORS para consultas no LA Referencia (VuFind) |
| `POST` | `/api/proxy/crossref_works` | Proxy anti-CORS e anti-rajada para Crossref Works (artigos, SciELO e referências por DOI) |
| `GET` | `/robots.txt` | Regras de indexação do portal |
| `GET` | `/sitemap.xml` | Mapa de URLs públicas do portal |
| `POST` | `/api/robots/search` | Consulta e analisa arquivos `robots.txt` e *sitemaps* de sites científicos |
| `GET` / `POST` | `/api/system/settings` | Persistência auxiliar local de configurações administrativas (autenticada) |
| `POST` | `/api/repo-errors/report` | Registro limitado por taxa de erros de consultas diretas do navegador |
| `GET` / `DELETE` | `/api/admin/repo-errors` | Consulta e limpeza de logs de erros de repositórios (restrito a administradores) |
| `POST` | `/api/satisfaction-survey` | Envio opcional de pesquisa de satisfação pós-busca (rate-limited, anônimo por padrão) |
| `GET` / `DELETE` | `/api/admin/satisfaction-surveys` | Leitura e gestão das pesquisas de satisfação (restrito à moderação e burocratas) |
 
> Em implantações estáticas (como `cientifico.wazzimagiygg.com`), as configurações globais de tema e extensões utilizam diretamente o Firestore (`articlesdoc/wad08-system-config`), o portal detecta automaticamente a ausência do servidor Express para evitar erros `404` e mantém consultas diretas CORS-nativas nas 14 bases compatíveis de ISBN, ISSN, DOI, CID-10 e doenças. Para habilitar todas as **981 rotas `/api/repos/*`** em um domínio externo, hospede o `server.ts` e configure `VITE_API_BASE_URL` apontando para ele (ou defina `VITE_ENABLE_BACKEND_PROXY=true` se estiver no mesmo domínio).
 
