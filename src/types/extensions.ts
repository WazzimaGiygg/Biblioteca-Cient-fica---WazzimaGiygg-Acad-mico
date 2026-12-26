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
  | 'ext_search_inspirehep'
  | 'ext_search_cinii'
  | 'ext_search_jstage'
  | 'ext_search_cepal'
  | 'ext_search_unesp'
  | 'ext_search_nber'
  | 'ext_search_caltechdata'
  | 'ext_search_b2share'
  | 'ext_search_ufmg'
  | 'ext_search_ufba'
  | 'ext_search_ipea'
  | 'ext_search_conicet'
  | 'ext_search_borealis'
  | 'ext_search_dataversenl'
  | 'ext_search_heidata'
  | 'ext_search_tuwien'
  | 'ext_search_uporto'
  | 'ext_search_cernopendata'
  | 'ext_search_ufrj'
  | 'ext_search_ufu'
  | 'ext_search_ufla'
  | 'ext_search_ufes'
  | 'ext_search_uniandes'
  | 'ext_search_pucp'
  | 'ext_search_northwestern'
  | 'ext_search_nyu'
  | 'ext_search_ulisboa'
  | 'ext_search_upv'
  | 'ext_search_iscte'
  | 'ext_search_ufscar'
  | 'ext_search_ufjf'
  | 'ext_search_udelar'
  | 'ext_search_csuc'
  | 'ext_search_qdr'
  | 'ext_search_tugraz'
  | 'ext_search_fau'
  | 'ext_search_ufam'
  | 'ext_search_ufms'
  | 'ext_search_ufpa'
  | 'ext_search_furg'
  | 'ext_search_darus'
  | 'ext_search_dataverseno'
  | 'ext_search_unimi'
  | 'ext_search_ufv'
  | 'ext_search_rcaap'
  | 'ext_search_uac'
  | 'ext_search_utad'
  | 'ext_search_osu'
  | 'ext_search_uva'
  | 'ext_search_aussda'
  | 'ext_search_fzjuelich'
  | 'ext_search_crossda'
  | 'ext_search_pku'
  | 'ext_search_ifmg'
  | 'ext_search_ipl'
  | 'ext_search_ipb'
  | 'ext_search_okr'
  | 'ext_search_uottawa'
  | 'ext_search_auckland'
  | 'ext_search_ub'
  | 'ext_search_us'
  | 'ext_search_asu'
  | 'ext_search_fiu'
  | 'ext_search_penn'
  | 'ext_search_vt'
  | 'ext_search_udel'
  | 'ext_search_nus'
  | 'ext_search_upza'
  | 'ext_search_dut'
  | 'ext_search_uibadan'
  | 'ext_search_ifba'
  | 'ext_search_ufca'
  | 'ext_search_ismt'
  | 'ext_search_yale'
  | 'ext_search_dartmouth'
  | 'ext_search_uoregon'
  | 'ext_search_unbca'
  | 'ext_search_gupea'
  | 'ext_search_ucp'
  | 'ext_search_ualg'
  | 'ext_search_utppa'
  | 'ext_search_unipampa'
  | 'ext_search_unila'
  | 'ext_search_adelaide'
  | 'ext_search_umass'
  | 'ext_search_wisc'
  | 'ext_search_ucd'
  | 'ext_search_ucc'
  | 'ext_search_manitoba'
  | 'ext_search_uwc'
  | 'ext_search_uma'
  | 'ext_search_ipcb'
  | 'ext_search_ifb'
  | 'ext_search_umn'
  | 'ext_search_iuindy'
  | 'ext_search_comillas'
  | 'ext_search_udspace'
  | 'ext_search_temple'
  | 'ext_search_tudortmund'
  | 'ext_search_gmu'
  | 'ext_search_ipbeja'
  | 'ext_search_ufersa'
  | 'ext_search_uepg'
  | 'ext_search_ifsc'
  | 'ext_search_ifce'
  | 'ext_search_dansarch'
  | 'ext_search_dansssh'
  | 'ext_search_danslife'
  | 'ext_search_dansphys'
  | 'ext_search_mainz'
  | 'ext_search_giessen'
  | 'ext_search_ipv'
  | 'ext_search_pucpdatos'
  | 'ext_search_ifap'
  | 'ext_search_ifms'
  | 'ext_search_unibas'
  | 'ext_search_upc'
  | 'ext_search_ucalgary'
  | 'ext_search_wits'
  | 'ext_search_dalhousie'
  | 'ext_search_javeriana'
  | 'ext_search_upf'
  | 'ext_search_uv'
  | 'ext_search_aut'
  | 'ext_search_mak'
  | 'ext_search_repod'
  | 'ext_search_fiocruz'
  | 'ext_search_udea'
  | 'ext_search_usil'
  | 'ext_search_udl'
  | 'ext_search_upna'
  | 'ext_search_ual'
  | 'ext_search_ujaen'
  | 'ext_search_ifro'
  | 'ext_search_ubu'
  | 'ext_search_ifpe'
  | 'ext_search_ucla'
  | 'ext_search_redu'
  | 'ext_search_icarda'
  | 'ext_search_jagiellonian'
  | 'ext_search_uce'
  | 'ext_search_bu'
  | 'ext_search_ucuenca'
  | 'ext_search_espol'
  | 'ext_search_bilkent'
  | 'ext_search_konstanz'
  | 'ext_search_quqa'
  | 'ext_search_huberlin'
  | 'ext_search_elte'
  | 'ext_search_hannover'
  | 'ext_search_upatras'
  | 'ext_search_arizona'
  | 'ext_search_upc_pe'
  | 'ext_search_itu'
  | 'ext_search_unc_ar'
  | 'ext_search_ku_us'
  | 'ext_search_aub'
  | 'ext_search_unr_ar'
  | 'ext_search_ukzn'
  | 'ext_search_hacettepe'
  | 'ext_search_knust'
  | 'ext_search_unsaac'
  | 'ext_search_upch'
  | 'ext_search_strathke'
  | 'ext_search_ifrr'
  | 'ext_search_ntu_dr'
  | 'ext_search_kyoto'
  | 'ext_search_ankara'
  | 'ext_search_espe'
  | 'ext_search_sun_za'
  | 'ext_search_unne'
  | 'ext_search_uu_nl'
  | 'ext_search_ua_es'
  | 'ext_search_uib_es'
  | 'ext_search_uva_es'
  | 'ext_search_amu_pl'
  | 'ext_search_uni_pe'
  | 'ext_search_ntu_tw'
  | 'ext_search_mcmaster'
  | 'ext_search_uw_edu'
  | 'ext_search_lincoln_nz'
  | 'ext_search_istanbul_tr'
  | 'ext_search_marmara_tr'
  | 'ext_search_ul_ie'
  | 'ext_search_selcuk_tr'
  | 'ext_search_nuig_ie'
  | 'ext_search_ucc_gh'
  | 'ext_search_tut_za'
  | 'ext_search_cut_za'
  | 'ext_search_uam_mx'
  | 'ext_search_uvic_ca'
  | 'ext_search_uis_co'
  | 'ext_search_udistrital'
  | 'ext_search_utn_ar'
  | 'ext_search_pucp_tesis'
  | 'ext_search_usm_cl'
  | 'ext_search_buap_mx'
  | 'ext_search_reunir'
  | 'ext_search_tec_cr'
  | 'ext_search_puce_ec'
  | 'ext_search_utp_co'
  | 'ext_search_tspace_ca'
  | 'ext_search_qspace_ca'
  | 'ext_search_erepo_uef'
  | 'ext_search_york_ca'
  | 'ext_search_cput_za'
  | 'ext_search_unza_zm'
  | 'ext_search_udp_cl'
  | 'ext_search_unilibre'
  | 'ext_search_uniminuto'
  | 'ext_search_unalm_pe'
  | 'ext_search_ucsm_pe'
  | 'ext_search_uoc'
  | 'ext_search_uni_stuttgart'
  | 'ext_search_unipi_gr'
  | 'ext_search_uned_cr'
  | 'ext_search_goettingen_dv'
  | 'ext_search_unab_co'
  | 'ext_search_unad_co'
  | 'ext_search_aueb_gr'
  | 'ext_search_uncp_pe'
  | 'ext_search_bonn_dv'
  | 'ext_search_lasalle_co'
  | 'ext_search_unco_ar'
  | 'ext_search_icesi'
  | 'ext_search_vut_cz'
  | 'ext_search_cefetmg'
  | 'ext_search_nottingham'
  | 'ext_search_uandes_cl'
  | 'ext_search_pucrs'
  | 'ext_search_ucr_cr'
  | 'ext_search_rodbuk'
  | 'ext_search_uba_ar'
  | 'ext_search_eciencia_dv'
  | 'ext_search_esan'
  | 'ext_search_sciencespo'
  | 'ext_search_cuhk_dv'
  | 'ext_search_cip_dv'
  | 'ext_search_ifal_br'
  | 'ext_search_ufcspa_br'
  | 'ext_search_cifor_dv'
  | 'ext_search_umk_pl'
  | 'ext_search_brin_dv'
  | 'ext_search_enap_br'
  | 'ext_search_nycu_dv'
  | 'ext_search_lida_dv'
  | 'ext_search_ulpgc_es'
  | 'ext_search_uw_warsaw'
  | 'ext_search_odissei_dv'
  | 'ext_search_vsb_cz'
  | 'ext_search_up_cz'
  | 'ext_search_tul_cz'
  | 'ext_search_iyte_tr'
  | 'ext_search_uludag_tr'
  | 'ext_search_mackenzie_br'
  | 'ext_search_bau_tr'
  | 'ext_search_balikesir_tr'
  | 'ext_search_ur_pl'
  | 'ext_search_kul_pl'
  | 'ext_search_p_lodz'
  | 'ext_search_nie_dv'
  | 'ext_search_unesc_br'
  | 'ext_search_ipp_pt'
  | 'ext_search_beykoz_tr'
  | 'ext_search_kuleuven_be'
  | 'ext_search_uu_repo_nl'
  | 'ext_search_gtu_tr'
  | 'ext_search_dicle_tr'
  | 'ext_search_omu_tr'
  | 'ext_search_comu_tr'
  | 'ext_search_pau_tr'
  | 'ext_search_izu_tr'
  | 'ext_search_ihu_tr'
  | 'ext_search_ipsantarem_pt'
  | 'ext_search_cut_cy'
  | 'ext_search_unlu_ar'
  | 'ext_search_btu_tr'
  | 'ext_search_bartin_tr'
  | 'ext_search_uskudar_tr'
  | 'ext_search_usak_tr'
  | 'ext_search_sinop_tr'
  | 'ext_search_erzurum_tr'
  | 'ext_search_ohu_tr'
  | 'ext_search_adnan_tr'
  | 'ext_search_cankiri_tr'
  | 'ext_search_utk_us'
  | 'ext_search_unimelb_au'
  | 'ext_search_ucs_br'
  | 'ext_search_ibict_br'
  | 'ext_search_ifrj_br'
  | 'ext_search_uniube_br'
  | 'ext_search_adattar_hu'
  | 'ext_search_emu_ee'
  | 'ext_search_najah_ps'
  | 'ext_search_bracu_bd'
  | 'ext_search_nsu_bd'
  | 'ext_search_univen_za'
  | 'ext_search_jpl_dv'
  | 'ext_search_whoi_dv'
  | 'ext_search_csda_dv'
  | 'ext_search_adp_dv'
  | 'ext_search_lv_dv'
  | 'ext_search_cidacs_dv'
  | 'ext_search_ofd_dv'
  | 'ext_search_issda_dv'
  | 'ext_search_datadoi_dv'
  | 'ext_search_ua_dv'
  | 'ext_search_hkust_dv'
  | 'ext_search_iit_dv'
  | 'ext_search_vtti_dv'
  | 'ext_search_rsu_dv'
  | 'ext_search_uwyo_dv'
  | 'ext_search_ipgp_dv'
  | 'ext_search_bsc_dv'
  | 'ext_search_rda_unr_dv'
  | 'ext_search_dare_uol_dv'
  | 'ext_search_soildata_dv'
  | 'ext_search_datice_dv'
  | 'ext_search_datapb_dv'
  | 'ext_search_polen_fccn_dv'
  | 'ext_search_resiliencia_cl_dv'
  | 'ext_search_lore_list_dv'
  | 'ext_search_uw_dane_dv'
  | 'ext_search_datasets_up_dv'
  | 'ext_search_polyu_dv'
  | 'ext_search_dados_ipb_dv'
  | 'ext_search_fgv_dv'
  | 'ext_search_deic_dv'
  | 'ext_search_ifdc_dv'
  | 'ext_search_mincultura_dv'
  | 'ext_search_usach_dv'
  | 'ext_search_uff_br'
  | 'ext_search_uneb_br'
  | 'ext_search_stj_br'
  | 'ext_search_uniceub_br'
  | 'ext_search_unifran_br'
  | 'ext_search_unit_br'
  | 'ext_search_idp_br'
  | 'ext_search_mpeg_br'
  | 'ext_search_unicap_br'
  | 'ext_search_stf_br'
  | 'ext_search_uvv_br'
  | 'ext_search_uern_br'
  | 'ext_search_embrapa_redape_dv'
  | 'ext_search_ifpr_br'
  | 'ext_search_mpf_br'
  | 'ext_search_sgb_br'
  | 'ext_search_uepb_br'
  | 'ext_search_unifoa_br'
  | 'ext_search_uergs_br'
  | 'ext_search_cetem_br'
  | 'ext_search_ibict_repo_br'
  | 'ext_search_tjmg_br'
  | 'ext_search_cefetrj_br'
  | 'ext_search_unespar_br'
  | 'ext_search_uenp_br'
  | 'ext_search_unimontes_br'
  | 'ext_search_ucsal_br'
  | 'ext_search_ufopa_br'
  | 'ext_search_unialfa_br'
  | 'ext_search_cesupa_br'
  | 'ext_search_cetesb_br'
  | 'ext_search_unifev_br'
  | 'ext_search_metodista_br'
  | 'ext_search_univasf_br'
  | 'ext_search_unimar_br'
  | 'ext_search_iz_sp_br'
  | 'ext_search_iac_br'
  | 'ext_search_uemg_br'
  | 'ext_search_trt12_br'
  | 'ext_search_ifes_br'
  | 'ext_search_uscs_br'
  | 'ext_search_puccamp_br'
  | 'ext_search_domhelder_br'
  | 'ext_search_tjpa_br'
  | 'ext_search_depositadados_dv'
  | 'ext_search_unemat_br'
  | 'ext_search_ufg_rdp_dv'
  | 'ext_search_lattesdata_dv'
  | 'ext_search_ifto_br'
  | 'ext_search_iris_paho'
  | 'ext_search_udesc_br'
  | 'ext_search_inep_riep_br'
  | 'ext_search_usb_co'
  | 'ext_search_uniatlantico_co'
  | 'ext_search_ubi_pt'
  | 'ext_search_ipleiria_pt'
  | 'ext_search_up_mz'
  | 'ext_search_unbosque_co'
  | 'ext_search_unicordoba_co'
  | 'ext_search_ut_co'
  | 'ext_search_ucn_co'
  | 'ext_search_ucaldas_co'
  | 'ext_search_cgu_br'
  | 'ext_search_esp_mg_br'
  | 'ext_search_unfv_pe'
  | 'ext_search_upeu_pe'
  | 'ext_search_unap_pe'
  | 'ext_search_unjbg_pe'
  | 'ext_search_unc_pe'
  | 'ext_search_uss_cl'
  | 'ext_search_unsch_pe'
  | 'ext_search_rpsico_ar'
  | 'ext_search_unamad_pe'
  | 'ext_search_unj_pe'
  | 'ext_search_trt3_br'
  | 'ext_search_camara_br'
  | 'ext_search_umng_co'
  | 'ext_search_iteso_mx'
  | 'ext_search_utem_cl'
  | 'ext_search_unica_pe'
  | 'ext_search_elpoli_co'
  | 'ext_search_udca_co'
  | 'ext_search_usco_co'
  | 'ext_search_unamba_pe'
  | 'ext_search_udh_pe'
  | 'ext_search_unju_ar'
  | 'ext_search_ufam_br'
  | 'ext_search_uea_br'
  | 'ext_search_uemasul_br'
  | 'ext_search_ucp_co'
  | 'ext_search_ces_co'
  | 'ext_search_umariana_co'
  | 'ext_search_ean_co'
  | 'ext_search_uniquindio_co'
  | 'ext_search_unibague_co'
  | 'ext_search_untumbes_pe'
  | 'ext_search_ucundinamarca_co'
  | 'ext_search_uwiener_pe'
  | 'ext_search_pmgo_br'
  | 'ext_search_cmmg_br'
  | 'ext_search_ucacue_ec'
  | 'ext_search_uah_cl'
  | 'ext_search_uabc_mx'
  | 'ext_search_up_mx'
  | 'ext_search_uarm_pe'
  | 'ext_search_uv_mx'
  | 'ext_search_udem_mx'
  | 'ext_search_ibero_mx'
  | 'ext_search_utn_cr'
  | 'ext_search_uniclaretiana_co'
  | 'ext_search_ufsj_br'
  | 'ext_search_unifal_br'
  | 'ext_search_urosario_co'
  | 'ext_search_udec_cl'
  | 'ext_search_unas_pe'
  | 'ext_search_ujat_mx'
  | 'ext_search_uft_cl'
  | 'ext_search_uvm_cl'
  | 'ext_search_unlz_ar'
  | 'ext_search_unah_pe'
  | 'ext_search_unse_ar'
  | 'ext_search_ucentral_cl'
  | 'ext_search_uji_es'
  | 'ext_search_upct_es'
  | 'ext_search_unileon_es'
  | 'ext_search_uct_pe'
  | 'ext_search_umh_es'
  | 'ext_search_zamorano_hn'
  | 'ext_search_unae_ec'
  | 'ext_search_uees_ec'
  | 'ext_search_ort_uy'
  | 'ext_search_ucjc_es'
  | 'ext_search_upec_ec'
  | 'ext_search_unaj_pe'
  | 'ext_search_alicia_pe'
  | 'ext_search_rraae_ec'
  | 'ext_search_duzce_tr'
  | 'ext_search_helsinki_fi'
  | 'ext_search_gatech_us'
  | 'ext_search_suny_us'
  | 'ext_search_usherbrooke_ca'
  | 'ext_search_kastamonu_tr'
  | 'ext_search_sua_tz'
  | 'ext_search_ege_tr'
  | 'ext_search_baskent_tr'
  | 'ext_search_karabuk_tr'
  | 'ext_search_up_br'
  | 'ext_search_cgspace_global'
  | 'ext_search_necmettin_tr'
  | 'ext_search_une_pe'
  | 'ext_search_ufs_za'
  | 'ext_search_utadeo_co'
  | 'ext_search_uan_co'
  | 'ext_search_ugc_co'
  | 'ext_search_poligran_co'
  | 'ext_search_kent_tr'
  | 'ext_search_unimayor_co'
  | 'ext_search_ucn_cl'
  | 'ext_search_ufv_locus_br'
  | 'ext_search_sibdi_ucr_cr'
  | 'ext_search_uja_es'
  | 'ext_search_nu_kz'
  | 'ext_search_gelisim_tr'
  | 'ext_search_umecit_pa'
  | 'ext_search_ulacit_cr'
  | 'ext_search_lasallista_co'
  | 'ext_search_udb_sv'
  | 'ext_search_fenerbahce_tr'
  | 'ext_search_unac_co'
  | 'ext_search_uamerica_co'
  | 'ext_search_missouri_us'
  | 'ext_search_acu_au'
  | 'ext_search_iica_org'
  | 'ext_search_tu_darmstadt_de'
  | 'ext_search_radboud_theses_nl'
  | 'ext_search_cimmyt_org'
  | 'ext_search_viu_ca'
  | 'ext_search_ouc_cy'
  | 'ext_search_lakehead_ca'
  | 'ext_search_uop_gr'
  | 'ext_search_unimeta_co'
  | 'ext_search_kapadokya_tr'
  | 'ext_search_ticaret_tr'
  | 'ext_search_uminho_pt_dv'
  | 'ext_search_epfl_ch'
  | 'ext_search_aalto_fi'
  | 'ext_search_utb_ec'
  | 'ext_search_utc_ec'
  | 'ext_search_upse_ec'
  | 'ext_search_uclv_cu'
  | 'ext_search_ueb_ec'
  | 'ext_search_unitec_hn'
  | 'ext_search_fuc_co'
  | 'ext_search_hsu_de'
  | 'ext_search_ibict_pesq_br_dv'
  | 'ext_search_redcol_co_vf'
  | 'ext_search_arp_hu_dv'
  | 'ext_search_caltech_authors_us_inv'
  | 'ext_search_uchicago_us_inv'
  | 'ext_search_tudodata_de_dv'
  | 'ext_search_berkeley_us_dv'
  | 'ext_search_trr170_de_dv'
  | 'ext_search_uliege_be_dv'
  | 'ext_search_muenster_de_inv'
  | 'ext_search_unive_it_dv'
  | 'ext_search_cesa_co_dv'
  | 'ext_search_oasisbr_vf'
  | 'ext_search_rogue_scholar_inv'
  | 'ext_search_cern_repo_inv'
  | 'ext_search_icimod_himaldoc_inv'
  | 'ext_search_hcommons_works_inv'
  | 'ext_search_unesco_openscience_inv'
  | 'ext_search_materialscloud_ch_inv'
  | 'ext_search_taltech_ee_inv'
  | 'ext_search_bollandianum_be_inv'
  | 'ext_search_msdlive_us_inv'
  | 'ext_search_bamberg_de_inv'
  | 'ext_search_kth_se_inv'
  | 'ext_search_griffith_au'
  | 'ext_search_aperta_tr_inv'
  | 'ext_search_loar_dk'
  | 'ext_search_iochem_es'
  | 'ext_search_berd_nfdi_de_inv'
  | 'ext_search_ebp_inp_pl'
  | 'ext_search_eosc_cz_inv'
  | 'ext_search_uibk_at_inv'
  | 'ext_search_usm_data_my'
  | 'ext_search_clarin_pl_ds'
  | 'ext_search_uvci_ci_inv'
  | 'ext_search_uist_mk_ds'
  | 'ext_search_clarin_it_ds'
  | 'ext_search_hhu_data_de_ds'
  | 'ext_search_oedatarep_it_inv'
  | 'ext_search_freidata_de_inv'
  | 'ext_search_clarin_lt_ds'
  | 'ext_search_nurdata_kz_ds'
  | 'ext_search_nfdi4plants_de_inv'
  | 'ext_search_udec_cl_dv'
  | 'ext_search_usc_us_dv'
  | 'ext_search_javeriana_co_dv'
  | 'ext_search_clarin_dk_ds'
  | 'ext_search_udistrital_co_dv'
  | 'ext_search_istex_fr'
  | 'ext_search_obis_marine'
  | 'ext_search_nih_reporter_us'
  | 'ext_search_reactome_pw'
  | 'ext_search_europe_pmc_ppr'
  | 'ext_search_data_europa_eu'
  | 'ext_search_openreview_ml'
  | 'ext_search_hf_papers_ai'
  | 'ext_search_nsf_awards_us'
  | 'ext_search_uniprot_lit_eu'
  | 'ext_search_rcsb_pdb'
  | 'ext_search_gutendex_books'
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

export interface UserManagementAppOverride {
  name?: string;
  description?: string;
  version?: string;
  requireBanReason?: boolean;
  allowNewUserRecords?: boolean;
  maxUsersPerQuery?: number;
  customConfig?: Record<string, unknown>;
}

export interface UntrustedArticleRecord {
  id: string;
  title: string;
  reason: string;
  sourceRepo?: string;
  doi?: string;
  openAlexId?: string;
  pmid?: string;
  originalUrl?: string;
  uid?: string;
  articleId?: string;
  authors?: string[];
  year?: string;
  flaggedAt: string;
  flaggedByEmail?: string;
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
  userManagementApp?: UserManagementAppOverride;
  untrustedArticles?: UntrustedArticleRecord[];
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
    id: 'ext_search_inspirehep',
    name: 'Buscador INSPIRE-HEP (Física CERN/DESY)',
    description: 'Base global de física de altas energias, física quântica e astrofísica mantida por CERN, DESY, Fermilab e SLAC.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'inspirehep',
  },
  {
    id: 'ext_search_cinii',
    name: 'Buscador CiNii Research (Japão / NII)',
    description: 'Plataforma do National Institute of Informatics do Japão indexando artigos, livros, teses e dados científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cinii',
  },
  {
    id: 'ext_search_jstage',
    name: 'Buscador J-STAGE (Periódicos do Japão)',
    description: 'Portal oficial da Agência de Ciência e Tecnologia do Japão com artigos revisados por pares, DOIs e resumos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'jstage',
  },
  {
    id: 'ext_search_cepal',
    name: 'Buscador CEPAL / ONU (América Latina)',
    description: 'Repositório da Comissão Econômica para a América Latina e o Caribe com estudos sociais, econômicos e ODS.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cepal',
  },
  {
    id: 'ext_search_unesp',
    name: 'Buscador UNESP Repositório (Brasil)',
    description: 'Acervo institucional aberto da Universidade Estadual Paulista com teses, dissertações e artigos em português.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unesp',
  },
  {
    id: 'ext_search_nber',
    name: 'Buscador NBER Working Papers (Economia)',
    description: 'Artigos de pesquisa econômica, finanças, políticas públicas e macroeconomia do National Bureau of Economic Research.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nber',
  },
  {
    id: 'ext_search_caltechdata',
    name: 'Buscador CaltechDATA (Caltech)',
    description: 'Repositório institucional do California Institute of Technology com publicações, código e dados de pesquisa com DOI.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'caltechdata',
  },
  {
    id: 'ext_search_b2share',
    name: 'Buscador EUDAT B2SHARE (Dados EU)',
    description: 'Infraestrutura europeia de compartilhamento aberto de dados científicos, coleções climáticas e estudos acadêmicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'b2share',
  },
  {
    id: 'ext_search_ufmg',
    name: 'Buscador UFMG Repositório (Brasil)',
    description: 'Acervo institucional aberto da Universidade Federal de Minas Gerais com teses, dissertações e artigos científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufmg',
  },
  {
    id: 'ext_search_ufba',
    name: 'Buscador UFBA Repositório (Brasil)',
    description: 'Produção acadêmica aberta da Universidade Federal da Bahia reunindo artigos, dissertações e teses em português.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufba',
  },
  {
    id: 'ext_search_ipea',
    name: 'Buscador IPEA (Economia & Políticas Públicas)',
    description: 'Textos para discussão, livros e estudos socioeconômicos do Instituto de Pesquisa Econômica Aplicada do Brasil.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ipea',
  },
  {
    id: 'ext_search_conicet',
    name: 'Buscador CONICET Digital (Argentina)',
    description: 'Repositório do Consejo Nacional de Investigaciones Científicas y Técnicas com artigos, teses e relatórios científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'conicet',
  },
  {
    id: 'ext_search_borealis',
    name: 'Buscador Borealis (Dataverse Canadá)',
    description: 'Repositório multidisciplinar de dados e pesquisas acadêmicas de universidades e institutos de pesquisa do Canadá.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'borealis',
  },
  {
    id: 'ext_search_dataversenl',
    name: 'Buscador DataverseNL (Holanda)',
    description: 'Consórcio aberto das universidades dos Países Baixos com conjuntos de dados científicos revisados e DOIs.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'dataversenl',
  },
  {
    id: 'ext_search_heidata',
    name: 'Buscador heiDATA (Heidelberg / Alemanha)',
    description: 'Repositório institucional de dados e estudos da Universidade de Heidelberg com metadados abertos e DOI.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'heidata',
  },
  {
    id: 'ext_search_tuwien',
    name: 'Buscador TU Wien Research Data (Áustria)',
    description: 'Repositório aberto da Universidade Tecnológica de Viena focado em física, computação, engenharia e ciência de dados.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'tuwien',
  },
  {
    id: 'ext_search_uporto',
    name: 'Buscador UPorto Repositório Aberto (Portugal)',
    description: 'Acervo aberto da Universidade do Porto com mais de 100 mil artigos científicos, teses e dissertações em acesso livre.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uporto',
  },
  {
    id: 'ext_search_cernopendata',
    name: 'Buscador CERN Open Data (LHC / Física)',
    description: 'Portal oficial de dados abertos e documentação de experimentos do CERN (CMS, ATLAS, ALICE, LHCb) e física de partículas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cernopendata',
  },
  {
    id: 'ext_search_ufrj',
    name: 'Buscador UFRJ Pantheon (Brasil)',
    description: 'Repositório institucional da Universidade Federal do Rio de Janeiro reunindo artigos, dissertações e teses.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufrj',
  },
  {
    id: 'ext_search_ufu',
    name: 'Buscador UFU Repositório (Brasil)',
    description: 'Produção científica aberta da Universidade Federal de Uberlândia em ciências, engenharia, saúde e humanas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufu',
  },
  {
    id: 'ext_search_ufla',
    name: 'Buscador UFLA Repositório (Agronomia & Bio)',
    description: 'Repositório da Universidade Federal de Lavras com destaque em agronomia, biologia, ecologia e ciências exatas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufla',
  },
  {
    id: 'ext_search_ufes',
    name: 'Buscador UFES Repositório (Brasil)',
    description: 'Acervo aberto da Universidade Federal do Espírito Santo reunindo artigos, teses e pesquisas acadêmicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufes',
  },
  {
    id: 'ext_search_uniandes',
    name: 'Buscador Uniandes Séneca (Colômbia)',
    description: 'Repositório da Universidad de los Andes (Colômbia) com artigos, teses e estudos latino-americanos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uniandes',
  },
  {
    id: 'ext_search_pucp',
    name: 'Buscador PUCP Repositório (Peru)',
    description: 'Acervo digital da Pontificia Universidad Católica del Perú com produção científica e acadêmica em espanhol.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'pucp',
  },
  {
    id: 'ext_search_northwestern',
    name: 'Buscador Northwestern Prism (EUA)',
    description: 'Repositório institucional da Northwestern University com dados, publicações e pesquisas multidisciplinares.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'northwestern',
  },
  {
    id: 'ext_search_nyu',
    name: 'Buscador NYU UltraViolet (New York Univ.)',
    description: 'Repositório científico aberto da New York University reunindo pesquisas, códigos e coleções acadêmicas com DOI.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nyu',
  },
  {
    id: 'ext_search_ulisboa',
    name: 'Buscador ULisboa Repositório (Portugal)',
    description: 'Acervo aberto da Universidade de Lisboa com mais de 57 mil teses, dissertações e artigos científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ulisboa',
  },
  {
    id: 'ext_search_upv',
    name: 'Buscador UPV RiuNet (Espanha)',
    description: 'Repositório institucional da Universitat Politècnica de València com mais de 41 mil artigos, teses e estudos técnicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'upv',
  },
  {
    id: 'ext_search_iscte',
    name: 'Buscador ISCTE-IUL Repositório (Portugal)',
    description: 'Produção acadêmica aberta do Instituto Universitário de Lisboa em economia, gestão, sociologia e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'iscte',
  },
  {
    id: 'ext_search_ufscar',
    name: 'Buscador UFSCar Repositório (Brasil)',
    description: 'Acervo institucional aberto da Universidade Federal de São Carlos reunindo teses, dissertações e artigos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufscar',
  },
  {
    id: 'ext_search_ufjf',
    name: 'Buscador UFJF Repositório (Brasil)',
    description: 'Repositório institucional da Universidade Federal de Juiz de Fora com produção científica em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufjf',
  },
  {
    id: 'ext_search_udelar',
    name: 'Buscador UdelaR Colibrí (Uruguai)',
    description: 'Repositório oficial da Universidad de la República (Uruguai) com teses, artigos e publicações acadêmicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udelar',
  },
  {
    id: 'ext_search_csuc',
    name: 'Buscador CORA / CSUC (Catalunha)',
    description: 'Repositório consorciado das universidades da Catalunha com conjuntos de dados científicos abertos e DOIs.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'csuc',
  },
  {
    id: 'ext_search_qdr',
    name: 'Buscador QDR Syracuse (Ciências Sociais)',
    description: 'Qualitative Data Repository da Syracuse University especializado em pesquisa qualitativa e políticas públicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'qdr',
  },
  {
    id: 'ext_search_tugraz',
    name: 'Buscador TU Graz Repository (Áustria)',
    description: 'Repositório institucional aberto da Graz University of Technology focado em engenharia, energia e computação.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'tugraz',
  },
  {
    id: 'ext_search_fau',
    name: 'Buscador FAU OPEN (Alemanha)',
    description: 'Repositório aberto da Friedrich-Alexander-Universität Erlangen-Nürnberg com mais de 11 mil artigos e teses.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'fau',
  },
  {
    id: 'ext_search_ufam',
    name: 'Buscador UFAM TEDE (Amazonas / Brasil)',
    description: 'Biblioteca digital de teses e dissertações da Universidade Federal do Amazonas com foco na Amazônia e ciência.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufam',
  },
  {
    id: 'ext_search_ufms',
    name: 'Buscador UFMS Repositório (Brasil)',
    description: 'Acervo institucional aberto da Universidade Federal de Mato Grosso do Sul com artigos, dissertações e teses.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufms',
  },
  {
    id: 'ext_search_ufpa',
    name: 'Buscador UFPA Repositório (Brasil / Amazônia)',
    description: 'Produção científica aberta da Universidade Federal do Pará com foco na Amazônia, educação, saúde e ciências.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufpa',
  },
  {
    id: 'ext_search_furg',
    name: 'Buscador FURG Repositório (Oceanografia / Brasil)',
    description: 'Repositório da Universidade Federal do Rio Grande com destaque em oceanografia, ciências marinhas e engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'furg',
  },
  {
    id: 'ext_search_darus',
    name: 'Buscador DaRUS (Stuttgart / Alemanha)',
    description: 'Repositório de dados científicos da Universidade de Stuttgart cobrindo engenharia, química, física e simulação.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'darus',
  },
  {
    id: 'ext_search_dataverseno',
    name: 'Buscador DataverseNO (Noruega)',
    description: 'Infraestrutura nacional norueguesa de dados abertos de pesquisa científica com metadados revisados e DOIs.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'dataverseno',
  },
  {
    id: 'ext_search_unimi',
    name: 'Buscador UniMi Dataverse (Milão / Itália)',
    description: 'Repositório aberto de dados e estudos da Università degli Studi di Milano (Itália) com DOIs oficiais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unimi',
  },
  {
    id: 'ext_search_ufv',
    name: 'Buscador UFV Locus (Brasil)',
    description: 'Repositório institucional Locus da Universidade Federal de Viçosa com teses, dissertações e artigos científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufv',
  },
  {
    id: 'ext_search_rcaap',
    name: 'Buscador RCAAP Comum (Portugal)',
    description: 'Repositório Comum do portal RCAAP reunindo produção científica de acesso aberto de instituições portuguesas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'rcaap',
  },
  {
    id: 'ext_search_uac',
    name: 'Buscador UAc Repositório (Açores / Portugal)',
    description: 'Repositório institucional da Universidade dos Açores com foco em ciências marinhas, vulcanologia e estudos atlânticos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uac',
  },
  {
    id: 'ext_search_utad',
    name: 'Buscador UTAD Repositório (Portugal)',
    description: 'Repositório científico da Universidade de Trás-os-Montes e Alto Douro com pesquisas em agronomia, veterinária e engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'utad',
  },
  {
    id: 'ext_search_osu',
    name: 'Buscador Ohio State Knowledge Bank (EUA)',
    description: 'Repositório institucional da Ohio State University com artigos, periódicos, dissertações e coleções digitais abertas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'osu',
  },
  {
    id: 'ext_search_uva',
    name: 'Buscador UVA LibraData (EUA)',
    description: 'Repositório Dataverse da University of Virginia com conjuntos de dados científicos revisados e DOIs persistentes.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uva',
  },
  {
    id: 'ext_search_aussda',
    name: 'Buscador AUSSDA (Áustria)',
    description: 'Arquivo austríaco de dados em ciências sociais (Austrian Social Science Data Archive) com acesso aberto e DOIs.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'aussda',
  },
  {
    id: 'ext_search_fzjuelich',
    name: 'Buscador Jülich DATA (Alemanha)',
    description: 'Repositório de dados de pesquisa do Forschungszentrum Jülich cobrindo energia, física, computação e meio ambiente.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'fzjuelich',
  },
  {
    id: 'ext_search_crossda',
    name: 'Buscador CROSSDA (Croácia)',
    description: 'Serviço nacional croata de dados em ciências sociais (Croatian Social Science Data Archive) em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'crossda',
  },
  {
    id: 'ext_search_pku',
    name: 'Buscador PKU Open Data (Pequim / China)',
    description: 'Plataforma aberta de dados de pesquisa da Universidade de Pequim (Peking University Open Research Data).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'pku',
  },
  {
    id: 'ext_search_ifmg',
    name: 'Buscador IFMG Repositório (Brasil)',
    description: 'Repositório institucional do Instituto Federal de Minas Gerais com artigos, TCCs, dissertações e projetos aplicados.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifmg',
  },
  {
    id: 'ext_search_ipl',
    name: 'Buscador IPL Repositório (Lisboa / Portugal)',
    description: 'Repositório científico do Instituto Politécnico de Lisboa reunindo publicações de engenharia, saúde, artes e educação.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ipl',
  },
  {
    id: 'ext_search_ipb',
    name: 'Buscador IPB Biblioteca Digital (Portugal)',
    description: 'Biblioteca digital do Instituto Politécnico de Bragança com produção científica em agronomia, tecnologia e saúde.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ipb',
  },
  {
    id: 'ext_search_okr',
    name: 'Buscador Open Knowledge Repository (Banco Mundial)',
    description: 'Repositório aberto DSpace 7 do Banco Mundial com livros, artigos revisados por pares e relatórios de desenvolvimento global.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'okr',
  },
  {
    id: 'ext_search_uottawa',
    name: 'Buscador uO Research (Ottawa / Canadá)',
    description: 'Repositório institucional aberto da University of Ottawa com teses, artigos e relatórios científicos bilíngues.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uottawa',
  },
  {
    id: 'ext_search_auckland',
    name: 'Buscador ResearchSpace Auckland (Nova Zelândia)',
    description: 'Repositório aberto da University of Auckland cobrindo ciências, saúde, engenharia e humanidades.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'auckland',
  },
  {
    id: 'ext_search_ub',
    name: 'Buscador Dipòsit UB (Barcelona / Espanha)',
    description: 'Repositório digital aberto da Universitat de Barcelona com artigos, teses doutorais e coleções científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ub',
  },
  {
    id: 'ext_search_us',
    name: 'Buscador idUS Sevilla (Espanha)',
    description: 'Depósito de investigação da Universidad de Sevilla com milhares de artigos, teses e livros em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'us',
  },
  {
    id: 'ext_search_asu',
    name: 'Buscador ASU Dataverse (Arizona / EUA)',
    description: 'Repositório de dados científicos da Arizona State University com metadados revisados e DOIs persistentes.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'asu',
  },
  {
    id: 'ext_search_fiu',
    name: 'Buscador FIU Dataverse (Florida / EUA)',
    description: 'Portal de dados de pesquisa da Florida International University com foco em clima, oceanografia e saúde.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'fiu',
  },
  {
    id: 'ext_search_penn',
    name: 'Buscador Penn ScholarlyCommons (EUA)',
    description: 'Repositório aberto da University of Pennsylvania reunindo artigos revisados, working papers e teses em todas as áreas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'penn',
  },
  {
    id: 'ext_search_vt',
    name: 'Buscador VTechWorks (Virginia Tech / EUA)',
    description: 'Repositório institucional da Virginia Tech com dissertações, pesquisas em engenharia, computação e ciências aplicadas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'vt',
  },
  {
    id: 'ext_search_udel',
    name: 'Buscador UD Dataverse (Delaware / EUA)',
    description: 'Repositório de dados científicos da University of Delaware com metadados revisados e identificadores DOI.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udel',
  },
  {
    id: 'ext_search_nus',
    name: 'Buscador ScholarBank@NUS (Singapura)',
    description: 'Repositório aberto da National University of Singapore com artigos, teses e publicações científicas da Ásia-Pacífico.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nus',
  },
  {
    id: 'ext_search_upza',
    name: 'Buscador UPSpace (Pretória / África do Sul)',
    description: 'Repositório institucional da University of Pretoria com pesquisas em saúde, agricultura, ecologia e engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'upza',
  },
  {
    id: 'ext_search_dut',
    name: 'Buscador OpenScholar DUT (África do Sul)',
    description: 'Repositório científico da Durban University of Technology em acesso aberto com teses, artigos e relatórios técnicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'dut',
  },
  {
    id: 'ext_search_uibadan',
    name: 'Buscador UI Repository (Ibadan / Nigéria)',
    description: 'Repositório institucional da University of Ibadan com produção científica em medicina, agricultura e ciências sociais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uibadan',
  },
  {
    id: 'ext_search_ifba',
    name: 'Buscador IFBA Repositório (Brasil)',
    description: 'Repositório institucional do Instituto Federal da Bahia reunindo artigos, dissertações e projetos científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifba',
  },
  {
    id: 'ext_search_ufca',
    name: 'Buscador UFCA Repositório (Brasil)',
    description: 'Repositório científico da Universidade Federal do Cariri com pesquisas interdisciplinares e produção regional.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufca',
  },
  {
    id: 'ext_search_ismt',
    name: 'Buscador ISMT Repositório (Coimbra / Portugal)',
    description: 'Repositório institucional do Instituto Superior Miguel Torga com dissertações em psicologia, saúde e comunicação.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ismt',
  },
  {
    id: 'ext_search_yale',
    name: 'Buscador Yale Dataverse (EUA)',
    description: 'Repositório de dados científicos da Yale University com metadados revisados e identificadores DOI persistentes.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'yale',
  },
  {
    id: 'ext_search_dartmouth',
    name: 'Buscador Dartmouth Dataverse (EUA)',
    description: 'Repositório aberto de conjuntos de dados científicos do Dartmouth College (Ivy League, EUA).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'dartmouth',
  },
  {
    id: 'ext_search_uoregon',
    name: 'Buscador Scholars\' Bank (Oregon / EUA)',
    description: 'Repositório institucional aberto da University of Oregon com teses, artigos e coleções científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uoregon',
  },
  {
    id: 'ext_search_unbca',
    name: 'Buscador UNB Dataverse (Canadá)',
    description: 'Repositório de dados de pesquisa da University of New Brunswick (Canadá) com acesso aberto e DOIs.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unbca',
  },
  {
    id: 'ext_search_gupea',
    name: 'Buscador GUPEA (Gotemburgo / Suécia)',
    description: 'Arquivo eletrônico aberto da University of Gothenburg com artigos, teses e publicações em saúde e ciências.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'gupea',
  },
  {
    id: 'ext_search_ucp',
    name: 'Buscador UCP Repositório (Portugal)',
    description: 'Repositório institucional da Universidade Católica Portuguesa com dezenas de milhares de artigos, dissertações e livros.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucp',
  },
  {
    id: 'ext_search_ualg',
    name: 'Buscador Sapientia UAlg (Algarve / Portugal)',
    description: 'Repositório científico da Universidade do Algarve cobrindo ciências do mar, ambiente, saúde e humanidades.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ualg',
  },
  {
    id: 'ext_search_utppa',
    name: 'Buscador RIDDA2 UTP (Panamá)',
    description: 'Repositório institucional digital aberto da Universidad Tecnológica de Panamá em engenharia e ciência aplicada.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'utppa',
  },
  {
    id: 'ext_search_unipampa',
    name: 'Buscador UNIPAMPA Repositório (Brasil)',
    description: 'Repositório institucional da Universidade Federal do Pampa reunindo artigos, dissertações e teses em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unipampa',
  },
  {
    id: 'ext_search_unila',
    name: 'Buscador UNILA DSpace (Brasil / LATAM)',
    description: 'Repositório aberto da Univ. Federal da Integração Latino-Americana com pesquisas bilíngues e interdisciplinares.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unila',
  },
  {
    id: 'ext_search_adelaide',
    name: 'Buscador Adelaide Digital Library (Austrália)',
    description: 'Repositório institucional aberto da University of Adelaide com dezenas de milhares de artigos, teses e coleções científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'adelaide',
  },
  {
    id: 'ext_search_umass',
    name: 'Buscador ScholarWorks@UMass (EUA)',
    description: 'Repositório aberto da University of Massachusetts Amherst reunindo artigos, dissertações e pesquisas multidisciplinares.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'umass',
  },
  {
    id: 'ext_search_wisc',
    name: 'Buscador MINDS@UW (Wisconsin / EUA)',
    description: 'Repositório digital da University of Wisconsin System com artigos, teses e estudos em ciência, saúde e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'wisc',
  },
  {
    id: 'ext_search_ucd',
    name: 'Buscador UCD Research Repository (Dublin / Irlanda)',
    description: 'Repositório institucional aberto do University College Dublin cobrindo ciências, medicina, engenharia e humanidades.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucd',
  },
  {
    id: 'ext_search_ucc',
    name: 'Buscador CORA Cork (Irlanda)',
    description: 'Cork Open Research Archive do University College Cork com publicações científicas revisadas e teses doutorais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucc',
  },
  {
    id: 'ext_search_manitoba',
    name: 'Buscador MSpace Manitoba (Canadá)',
    description: 'Repositório institucional aberto da University of Manitoba com artigos, teses e pesquisas em saúde e ciências.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'manitoba',
  },
  {
    id: 'ext_search_uwc',
    name: 'Buscador UWC ETD (África do Sul)',
    description: 'Repositório de teses e dissertações da University of the Western Cape focado em saúde pública, educação e ciências.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uwc',
  },
  {
    id: 'ext_search_uma',
    name: 'Buscador DigitUMa (Madeira / Portugal)',
    description: 'Repositório científico digital da Universidade da Madeira cobrindo biologia marinha, tecnologia e humanidades.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uma',
  },
  {
    id: 'ext_search_ipcb',
    name: 'Buscador IPCB Repositório (Portugal)',
    description: 'Repositório científico do Instituto Politécnico de Castelo Branco com pesquisas em agronomia, saúde e engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ipcb',
  },
  {
    id: 'ext_search_ifb',
    name: 'Buscador IFB Repositório (Brasília / Brasil)',
    description: 'Repositório institucional do Instituto Federal de Brasília reunindo artigos, dissertações e projetos científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifb',
  },
  {
    id: 'ext_search_umn',
    name: 'Buscador Digital Conservancy (Minnesota / EUA)',
    description: 'Repositório institucional aberto da University of Minnesota com mais de 85 mil artigos, teses e coleções científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'umn',
  },
  {
    id: 'ext_search_iuindy',
    name: 'Buscador IU Indianapolis ScholarWorks (EUA)',
    description: 'Repositório aberto da Indiana University Indianapolis reunindo pesquisas em medicina, saúde, ciência e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'iuindy',
  },
  {
    id: 'ext_search_comillas',
    name: 'Buscador Comillas Repositório (Madri / Espanha)',
    description: 'Repositório científico aberto da Universidad Pontificia Comillas com artigos, dissertações e teses em todas as áreas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'comillas',
  },
  {
    id: 'ext_search_udspace',
    name: 'Buscador UDSpace (Delaware / EUA)',
    description: 'Repositório institucional DSpace 7 da University of Delaware com artigos, teses e dissertações em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udspace',
  },
  {
    id: 'ext_search_temple',
    name: 'Buscador Temple ScholarShare (EUA)',
    description: 'Repositório institucional da Temple University com teses, artigos e publicações em saúde, ciências e humanidades.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'temple',
  },
  {
    id: 'ext_search_tudortmund',
    name: 'Buscador Eldorado TU Dortmund (Alemanha)',
    description: 'Repositório científico aberto da Technische Universität Dortmund cobrindo engenharia, física, estatística e computação.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'tudortmund',
  },
  {
    id: 'ext_search_gmu',
    name: 'Buscador Mason Dataverse (George Mason / EUA)',
    description: 'Repositório Dataverse de dados científicos da George Mason University com metadados revisados e DOIs persistentes.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'gmu',
  },
  {
    id: 'ext_search_ipbeja',
    name: 'Buscador IPBeja Repositório (Portugal)',
    description: 'Repositório institucional do Instituto Politécnico de Beja com pesquisas em agronomia, ambiente, saúde e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ipbeja',
  },
  {
    id: 'ext_search_ufersa',
    name: 'Buscador UFERSA Repositório (Brasil)',
    description: 'Repositório científico da Universidade Federal Rural do Semi-Árido com foco em ciências agrárias, ecologia e engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufersa',
  },
  {
    id: 'ext_search_uepg',
    name: 'Buscador RI UEPG (Paraná / Brasil)',
    description: 'Repositório institucional da Universidade Estadual de Ponta Grossa reunindo artigos, dissertações e teses abertas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uepg',
  },
  {
    id: 'ext_search_ifsc',
    name: 'Buscador IFSC Repositório (Brasil)',
    description: 'Repositório institucional do Instituto Federal de Santa Catarina com artigos, dissertações e produção tecnológica.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifsc',
  },
  {
    id: 'ext_search_ifce',
    name: 'Buscador IFCE Repositório (Ceará / Brasil)',
    description: 'Repositório institucional do Instituto Federal do Ceará reunindo artigos, TCCs e pesquisas aplicadas abertas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifce',
  },
  {
    id: 'ext_search_dansarch',
    name: 'Buscador DANS Archaeology (Holanda)',
    description: 'Estação nacional holandesa de dados arqueológicos e históricos com mais de 177 mil registros abertos e DOIs.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'dansarch',
  },
  {
    id: 'ext_search_dansssh',
    name: 'Buscador DANS Social Sciences (Holanda)',
    description: 'Repositório nacional holandês de dados em ciências sociais e humanidades (DANS-KNAW) com metadados revisados.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'dansssh',
  },
  {
    id: 'ext_search_danslife',
    name: 'Buscador DANS Life Sciences (Holanda)',
    description: 'Estação holandesa de dados científicos em ciências da vida, biologia, medicina e saúde pública.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'danslife',
  },
  {
    id: 'ext_search_dansphys',
    name: 'Buscador DANS Physical & Tech (Holanda)',
    description: 'Repositório aberto holandês de dados em física, química, engenharia e ciências tecnológicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'dansphys',
  },
  {
    id: 'ext_search_mainz',
    name: 'Buscador Gutenberg Open Science (Mainz / Alemanha)',
    description: 'Repositório institucional aberto da Johannes Gutenberg-Universität Mainz com artigos, teses e pesquisas científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'mainz',
  },
  {
    id: 'ext_search_giessen',
    name: 'Buscador JLUpub Giessen (Alemanha)',
    description: 'Repositório científico da Justus-Liebig-Universität Gießen com publicações em biologia, medicina e ciências agrárias.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'giessen',
  },
  {
    id: 'ext_search_ipv',
    name: 'Buscador IPV Repositório (Viseu / Portugal)',
    description: 'Repositório institucional do Instituto Politécnico de Viseu reunindo dissertações, artigos e produção científica.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ipv',
  },
  {
    id: 'ext_search_pucpdatos',
    name: 'Buscador PUCP Datos (Lima / Peru)',
    description: 'Repositório Dataverse de dados de pesquisa da Pontificia Universidad Católica del Perú com DOIs persistentes.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'pucpdatos',
  },
  {
    id: 'ext_search_ifap',
    name: 'Buscador IFAP Repositório (Amapá / Brasil)',
    description: 'Repositório institucional do Instituto Federal do Amapá com produção científica e estudos amazônicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifap',
  },
  {
    id: 'ext_search_ifms',
    name: 'Buscador IFMS Repositório (MS / Brasil)',
    description: 'Repositório institucional do Instituto Federal de Mato Grosso do Sul com artigos e pesquisas aplicadas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifms',
  },
  {
    id: 'ext_search_unibas',
    name: 'Buscador edoc.unibas.ch (Basel / Suíça)',
    description: 'Repositório institucional da Universidade de Basel com acesso aberto a artigos, livros e teses.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unibas',
  },
  {
    id: 'ext_search_upc',
    name: 'Buscador UPCommons UPC (Barcelona / Espanha)',
    description: 'Repositório aberto da Universitat Politècnica de Catalunya com produção em engenharia, arquitetura e ciências.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'upc',
  },
  {
    id: 'ext_search_ucalgary',
    name: 'Buscador PRISM UCalgary (Canadá)',
    description: 'Repositório institucional da University of Calgary com teses, relatórios e artigos científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucalgary',
  },
  {
    id: 'ext_search_wits',
    name: 'Buscador WIReDSpace Wits (África do Sul)',
    description: 'Repositório digital da University of the Witwatersrand com teses e publicações acadêmicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'wits',
  },
  {
    id: 'ext_search_dalhousie',
    name: 'Buscador DalSpace Dalhousie (Canadá)',
    description: 'Repositório institucional da Dalhousie University com pesquisas em saúde, oceanografia e ciências.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'dalhousie',
  },
  {
    id: 'ext_search_javeriana',
    name: 'Buscador Javeriana Repositório (Colômbia)',
    description: 'Repositório da Pontificia Universidad Javeriana com teses, artigos e livros em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'javeriana',
  },
  {
    id: 'ext_search_upf',
    name: 'Buscador e-Repositori UPF (Barcelona / Espanha)',
    description: 'Repositório digital da Universitat Pompeu Fabra em ciências sociais, economia, comunicação e biomedicina.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'upf',
  },
  {
    id: 'ext_search_uv',
    name: 'Buscador RODERIC Valencia (Espanha)',
    description: 'Repositório de objetos digitais de ensino, pesquisa e cultura da Universitat de València.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uv',
  },
  {
    id: 'ext_search_aut',
    name: 'Buscador Tuwhera AUT (Nova Zelândia)',
    description: 'Repositório aberto da Auckland University of Technology com artigos, teses e pesquisas multidisciplinares.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'aut',
  },
  {
    id: 'ext_search_mak',
    name: 'Buscador MakIR Makerere (Uganda)',
    description: 'Repositório institucional da Makerere University com pesquisas em saúde, agricultura e desenvolvimento africano.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'mak',
  },
  {
    id: 'ext_search_repod',
    name: 'Buscador RepOD ICM (Polônia)',
    description: 'Repositório polonês de dados abertos de pesquisa mantido pelo ICM da Universidade de Varsóvia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'repod',
  },
  {
    id: 'ext_search_fiocruz',
    name: 'Buscador Arca Dados Fiocruz (Brasil)',
    description: 'Repositório oficial de dados de pesquisa em saúde pública e biociências da Fundação Oswaldo Cruz.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'fiocruz',
  },
  {
    id: 'ext_search_udea',
    name: 'Buscador Biblioteca Digital UdeA (Colômbia)',
    description: 'Repositório institucional da Universidad de Antioquia com teses, artigos e livros em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udea',
  },
  {
    id: 'ext_search_usil',
    name: 'Buscador Repositorio USIL (Peru)',
    description: 'Repositório institucional da Universidad San Ignacio de Loyola com teses e produção acadêmica.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'usil',
  },
  {
    id: 'ext_search_udl',
    name: 'Buscador Repositori UdL (Lleida / Espanha)',
    description: 'Repositório aberto da Universitat de Lleida com pesquisas em ciências agrárias, saúde e humanidades.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udl',
  },
  {
    id: 'ext_search_upna',
    name: 'Buscador Academica-e UPNA (Navarra / Espanha)',
    description: 'Repositório institucional da Universidad Pública de Navarra com teses, artigos e dados científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'upna',
  },
  {
    id: 'ext_search_ual',
    name: 'Buscador Repositorio UAL (Almería / Espanha)',
    description: 'Repositório institucional da Universidad de Almería com produção em ciências ambientais e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ual',
  },
  {
    id: 'ext_search_ujaen',
    name: 'Buscador RUJA Jaén (Espanha)',
    description: 'Repositório institucional da Universidad de Jaén com artigos, teses e pesquisas multidisciplinares.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ujaen',
  },
  {
    id: 'ext_search_ifro',
    name: 'Buscador IFRO Repositório (Rondônia / Brasil)',
    description: 'Repositório institucional do Instituto Federal de Rondônia com artigos e trabalhos técnicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifro',
  },
  {
    id: 'ext_search_ubu',
    name: 'Buscador RIUBU Burgos (Espanha)',
    description: 'Repositório institucional da Universidad de Burgos com produção científica em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ubu',
  },
  {
    id: 'ext_search_ifpe',
    name: 'Buscador IFPE Repositório (Pernambuco / Brasil)',
    description: 'Repositório institucional do Instituto Federal de Pernambuco com teses, dissertações e artigos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifpe',
  },
  {
    id: 'ext_search_ucla',
    name: 'Buscador UCLA Dataverse (EUA)',
    description: 'Repositório de dados de pesquisa da University of California, Los Angeles em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucla',
  },
  {
    id: 'ext_search_redu',
    name: 'Buscador REDU Unicamp (Brasil)',
    description: 'Repositório de Dados de Pesquisa da Universidade Estadual de Campinas (Unicamp).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'redu',
  },
  {
    id: 'ext_search_icarda',
    name: 'Buscador CGIAR MEL Data (Global)',
    description: 'Plataforma aberta de dados de pesquisa agrícola e sustentabilidade ambiental do consórcio CGIAR.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'icarda',
  },
  {
    id: 'ext_search_jagiellonian',
    name: 'Buscador RUJ Jagiellonian (Cracóvia / Polônia)',
    description: 'Repositório institucional da Universidade Jaguelônica com artigos, livros e teses em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'jagiellonian',
  },
  {
    id: 'ext_search_uce',
    name: 'Buscador UCE DSpace (Quito / Equador)',
    description: 'Repositório institucional da Universidad Central del Ecuador com teses e pesquisas científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uce',
  },
  {
    id: 'ext_search_bu',
    name: 'Buscador OpenBU Boston Univ. (EUA)',
    description: 'Repositório aberto da Boston University reunindo dissertações, artigos e relatórios científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'bu',
  },
  {
    id: 'ext_search_ucuenca',
    name: 'Buscador UCuenca DSpace (Equador)',
    description: 'Repositório institucional da Universidad de Cuenca com produção científica e acadêmica em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucuenca',
  },
  {
    id: 'ext_search_espol',
    name: 'Buscador ESPOL DSpace (Guayaquil / Equador)',
    description: 'Repositório da Escuela Superior Politécnica del Litoral com foco em engenharia, ciências e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'espol',
  },
  {
    id: 'ext_search_bilkent',
    name: 'Buscador Bilkent Repository (Ancara / Turquia)',
    description: 'Repositório institucional da Bilkent University com teses, artigos e publicações acadêmicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'bilkent',
  },
  {
    id: 'ext_search_konstanz',
    name: 'Buscador KOPS Konstanz (Alemanha)',
    description: 'Plataforma institucional de publicações científicas da Universität Konstanz em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'konstanz',
  },
  {
    id: 'ext_search_quqa',
    name: 'Buscador QSpace Qatar Univ. (Catar)',
    description: 'Repositório institucional da Qatar University com artigos, teses e pesquisas multidisciplinares.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'quqa',
  },
  {
    id: 'ext_search_huberlin',
    name: 'Buscador edoc HU-Berlin (Alemanha)',
    description: 'Servidor institucional de publicações e dissertações da Humboldt-Universität zu Berlin.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'huberlin',
  },
  {
    id: 'ext_search_elte',
    name: 'Buscador ELTE EDIT (Budapeste / Hungria)',
    description: 'Repositório digital da Eötvös Loránd University com teses, livros e artigos em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'elte',
  },
  {
    id: 'ext_search_hannover',
    name: 'Buscador Hannover Repo (Alemanha)',
    description: 'Repositório institucional da Leibniz Universität Hannover com teses e publicações científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'hannover',
  },
  {
    id: 'ext_search_upatras',
    name: 'Buscador Nemertes Patras (Grécia)',
    description: 'Repositório institucional Nemertes da University of Patras com teses e artigos acadêmicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'upatras',
  },
  {
    id: 'ext_search_arizona',
    name: 'Buscador UA Repository (Arizona / EUA)',
    description: 'Repositório institucional da University of Arizona com teses, artigos e coleções científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'arizona',
  },
  {
    id: 'ext_search_upc_pe',
    name: 'Buscador UPC Repositório (Peru)',
    description: 'Repositório acadêmico da Universidad Peruana de Ciencias Aplicadas com teses e pesquisas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'upc_pe',
  },
  {
    id: 'ext_search_itu',
    name: 'Buscador POLEN ITU (Istambul / Turquia)',
    description: 'Repositório institucional da Istanbul Technical University com foco em engenharia, arquitetura e ciências.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'itu',
  },
  {
    id: 'ext_search_unc_ar',
    name: 'Buscador RDU UNC (Córdoba / Argentina)',
    description: 'Repositório digital da Universidad Nacional de Córdoba com artigos, teses e livros abertos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unc_ar',
  },
  {
    id: 'ext_search_ku_us',
    name: 'Buscador KU ScholarWorks (Kansas / EUA)',
    description: 'Repositório aberto da University of Kansas com pesquisas multidisciplinares e teses.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ku_us',
  },
  {
    id: 'ext_search_aub',
    name: 'Buscador ScholarWorks AUB (Beirute / Líbano)',
    description: 'Repositório institucional da American University of Beirut com teses e publicações científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'aub',
  },
  {
    id: 'ext_search_unr_ar',
    name: 'Buscador RepHip UNR (Rosário / Argentina)',
    description: 'Repositório hipermedial da Universidad Nacional de Rosario com produção acadêmica e científica.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unr_ar',
  },
  {
    id: 'ext_search_ukzn',
    name: 'Buscador ResearchSpace UKZN (África do Sul)',
    description: 'Repositório institucional da University of KwaZulu-Natal com teses e pesquisas africanas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ukzn',
  },
  {
    id: 'ext_search_hacettepe',
    name: 'Buscador Hacettepe Open Access (Turquia)',
    description: 'Repositório aberto da Hacettepe University com destaque em saúde, medicina e ciências básicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'hacettepe',
  },
  {
    id: 'ext_search_knust',
    name: 'Buscador KNUSTSpace (Gana)',
    description: 'Repositório institucional da Kwame Nkrumah University of Science and Technology em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'knust',
  },
  {
    id: 'ext_search_unsaac',
    name: 'Buscador UNSAAC Repositório (Cusco / Peru)',
    description: 'Repositório da Universidad Nacional de San Antonio Abad del Cusco com teses e estudos andinos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unsaac',
  },
  {
    id: 'ext_search_upch',
    name: 'Buscador UPCH Cayetano Heredia (Peru)',
    description: 'Repositório da Universidad Peruana Cayetano Heredia com foco em ciências biomédicas e saúde pública.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'upch',
  },
  {
    id: 'ext_search_strathke',
    name: 'Buscador SU+ Strathmore (Quênia)',
    description: 'Repositório aberto da Strathmore University com pesquisas em tecnologia, negócios e direito.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'strathke',
  },
  {
    id: 'ext_search_ifrr',
    name: 'Buscador IFRR Repositório (Roraima / Brasil)',
    description: 'Repositório institucional do Instituto Federal de Roraima com produção acadêmica e técnica.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifrr',
  },
  {
    id: 'ext_search_ntu_dr',
    name: 'Buscador DR-NTU (Singapura)',
    description: 'Repositório institucional da Nanyang Technological University com teses, artigos e pesquisas em engenharia e ciências.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ntu_dr',
  },
  {
    id: 'ext_search_kyoto',
    name: 'Buscador Kyoto KURENAI (Japão)',
    description: 'Repositório aberto da Universidade de Kyoto com produção multidisciplinar e revistas científicas japonesas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'kyoto',
  },
  {
    id: 'ext_search_ankara',
    name: 'Buscador Ankara Open Access (Turquia)',
    description: 'Repositório institucional da Universidade de Ankara com teses, livros e artigos científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ankara',
  },
  {
    id: 'ext_search_espe',
    name: 'Buscador ESPE Repositório (Equador)',
    description: 'Repositório digital da Universidad de las Fuerzas Armadas ESPE com pesquisas técnicas e acadêmicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'espe',
  },
  {
    id: 'ext_search_sun_za',
    name: 'Buscador SUNScholar (África do Sul)',
    description: 'Repositório aberto da Stellenbosch University com dissertações, teses e publicações científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'sun_za',
  },
  {
    id: 'ext_search_unne',
    name: 'Buscador UNNE Repositório (Argentina)',
    description: 'Repositório institucional da Universidad Nacional del Nordeste com artigos, teses e produção regional.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unne',
  },
  {
    id: 'ext_search_uu_nl',
    name: 'Buscador Utrecht Theses (Países Baixos)',
    description: 'Acervo aberto de teses e dissertações da Universidade de Utrecht em diversas áreas do conhecimento.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uu_nl',
  },
  {
    id: 'ext_search_ua_es',
    name: 'Buscador RUA Alicante (Espanha)',
    description: 'Repositório institucional da Universidad de Alicante com artigos, teses e materiais científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ua_es',
  },
  {
    id: 'ext_search_uib_es',
    name: 'Buscador UIB Repositório (Espanha)',
    description: 'Repositório aberto da Universitat de les Illes Balears com produção acadêmica e científica.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uib_es',
  },
  {
    id: 'ext_search_uva_es',
    name: 'Buscador UVaDOC Valladolid (Espanha)',
    description: 'Repositório documental da Universidad de Valladolid com teses, periódicos e pesquisas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uva_es',
  },
  {
    id: 'ext_search_amu_pl',
    name: 'Buscador AMUR Poznań (Polônia)',
    description: 'Repositório da Adam Mickiewicz University com publicações científicas em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'amu_pl',
  },
  {
    id: 'ext_search_uni_pe',
    name: 'Buscador UNI Repositório (Peru)',
    description: 'Repositório da Universidad Nacional de Ingeniería do Peru com pesquisas em engenharia, física e arquitetura.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uni_pe',
  },
  {
    id: 'ext_search_ntu_tw',
    name: 'Buscador NTU Scholars (Taiwan)',
    description: 'Repositório institucional da National Taiwan University com artigos, teses e pesquisas científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ntu_tw',
  },
  {
    id: 'ext_search_mcmaster',
    name: 'Buscador MacSphere (McMaster / Canadá)',
    description: 'Repositório aberto da McMaster University com dissertações, teses e publicações acadêmicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'mcmaster',
  },
  {
    id: 'ext_search_uw_edu',
    name: 'Buscador UW ResearchWorks (Washington / EUA)',
    description: 'Acervo digital aberto da University of Washington com pesquisas, teses e coleções científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uw_edu',
  },
  {
    id: 'ext_search_lincoln_nz',
    name: 'Buscador Lincoln Archive (Nova Zelândia)',
    description: 'Repositório institucional da Lincoln University com pesquisas agrícolas, ambientais e econômicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'lincoln_nz',
  },
  {
    id: 'ext_search_istanbul_tr',
    name: 'Buscador Istanbul Open Access (Turquia)',
    description: 'Repositório aberto da Istanbul University com teses, artigos e livros científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'istanbul_tr',
  },
  {
    id: 'ext_search_marmara_tr',
    name: 'Buscador Marmara Open Access (Turquia)',
    description: 'Repositório institucional da Marmara University com produção acadêmica multidisciplinar.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'marmara_tr',
  },
  {
    id: 'ext_search_ul_ie',
    name: 'Buscador UL Limerick (Irlanda)',
    description: 'Repositório aberto da University of Limerick com pesquisas em engenharia, saúde e ciências sociais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ul_ie',
  },
  {
    id: 'ext_search_selcuk_tr',
    name: 'Buscador Selçuk Open Access (Turquia)',
    description: 'Repositório institucional da Selçuk University com teses, dissertações e artigos científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'selcuk_tr',
  },
  {
    id: 'ext_search_nuig_ie',
    name: 'Buscador Galway Repository (Irlanda)',
    description: 'Repositório de pesquisa da University of Galway com publicações científicas em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nuig_ie',
  },
  {
    id: 'ext_search_ucc_gh',
    name: 'Buscador UCCSpace (Gana)',
    description: 'Repositório institucional da University of Cape Coast com pesquisas africanas e multidisciplinares.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucc_gh',
  },
  {
    id: 'ext_search_tut_za',
    name: 'Buscador TUT Vital (África do Sul)',
    description: 'Repositório digital aberto da Tshwane University of Technology com teses e pesquisas aplicadas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'tut_za',
  },
  {
    id: 'ext_search_cut_za',
    name: 'Buscador CUT Repository (África do Sul)',
    description: 'Repositório institucional da Central University of Technology com produção acadêmica e técnica.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cut_za',
  },
  {
    id: 'ext_search_uam_mx',
    name: 'Buscador Zaloamati UAM (México)',
    description: 'Repositório institucional aberto da Universidad Autónoma Metropolitana Azcapotzalco com artigos e teses.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uam_mx',
  },
  {
    id: 'ext_search_uvic_ca',
    name: 'Buscador UVicSpace (Victoria / Canadá)',
    description: 'Repositório aberto da University of Victoria com pesquisas, dissertações e relatórios científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uvic_ca',
  },
  {
    id: 'ext_search_uis_co',
    name: 'Buscador Noesis UIS (Colômbia)',
    description: 'Repositório institucional da Universidad Industrial de Santander com teses e produção em engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uis_co',
  },
  {
    id: 'ext_search_udistrital',
    name: 'Buscador RIUD Distrital (Colômbia)',
    description: 'Repositório da Universidad Distrital Francisco José de Caldas com artigos e pesquisas técnicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udistrital',
  },
  {
    id: 'ext_search_utn_ar',
    name: 'Buscador RIA UTN (Argentina)',
    description: 'Repositório institucional aberto da Universidad Tecnológica Nacional com pesquisas em engenharia e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'utn_ar',
  },
  {
    id: 'ext_search_pucp_tesis',
    name: 'Buscador PUCP Tesis (Peru)',
    description: 'Acervo aberto de teses e dissertações da Pontificia Universidad Católica del Perú.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'pucp_tesis',
  },
  {
    id: 'ext_search_usm_cl',
    name: 'Buscador USM Repositório (Chile)',
    description: 'Repositório da Universidad Técnica Federico Santa María com pesquisas em ciência e engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'usm_cl',
  },
  {
    id: 'ext_search_buap_mx',
    name: 'Buscador BUAP Repositório (México)',
    description: 'Repositório institucional da Benemérita Universidad Autónoma de Puebla com artigos e teses.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'buap_mx',
  },
  {
    id: 'ext_search_reunir',
    name: 'Buscador Re-UNIR (Espanha)',
    description: 'Repositório digital da Universidad Internacional de La Rioja com produção acadêmica e científica.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'reunir',
  },
  {
    id: 'ext_search_tec_cr',
    name: 'Buscador TEC Repositório (Costa Rica)',
    description: 'Repositório institucional do Tecnológico de Costa Rica com estudos em ciência, tecnologia e sustentabilidade.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'tec_cr',
  },
  {
    id: 'ext_search_puce_ec',
    name: 'Buscador PUCE Repositório (Equador)',
    description: 'Repositório aberto da Pontificia Universidad Católica del Ecuador com pesquisas multidisciplinares.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'puce_ec',
  },
  {
    id: 'ext_search_utp_co',
    name: 'Buscador UTP Pereira (Colômbia)',
    description: 'Repositório institucional da Universidad Tecnológica de Pereira com teses e pesquisas aplicadas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'utp_co',
  },
  {
    id: 'ext_search_tspace_ca',
    name: 'Buscador TSpace Toronto (Canadá)',
    description: 'Repositório institucional aberto da University of Toronto com artigos, teses e coleções científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'tspace_ca',
  },
  {
    id: 'ext_search_qspace_ca',
    name: 'Buscador QSpace Queen’s (Canadá)',
    description: 'Repositório aberto da Queen’s University com dissertações, teses e publicações de pesquisa.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'qspace_ca',
  },
  {
    id: 'ext_search_erepo_uef',
    name: 'Buscador eRepo UEF (Finlândia)',
    description: 'Repositório institucional da University of Eastern Finland com teses e artigos científicos abertos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'erepo_uef',
  },
  {
    id: 'ext_search_york_ca',
    name: 'Buscador YorkSpace (Canadá)',
    description: 'Acervo aberto da York University com pesquisas multidisciplinares, teses e relatórios técnicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'york_ca',
  },
  {
    id: 'ext_search_cput_za',
    name: 'Buscador CPUT ETD (África do Sul)',
    description: 'Repositório de teses e dissertações da Cape Peninsula University of Technology.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cput_za',
  },
  {
    id: 'ext_search_unza_zm',
    name: 'Buscador UNZA Repository (Zâmbia)',
    description: 'Repositório institucional aberto da University of Zambia com pesquisas regionais e científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unza_zm',
  },
  {
    id: 'ext_search_udp_cl',
    name: 'Buscador UDP Repositório (Chile)',
    description: 'Repositório aberto da Universidad Diego Portales com artigos, teses e livros acadêmicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udp_cl',
  },
  {
    id: 'ext_search_unilibre',
    name: 'Buscador Unilibre Repositório (Colômbia)',
    description: 'Repositório institucional da Universidad Libre com produção acadêmica em direito, saúde e engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unilibre',
  },
  {
    id: 'ext_search_uniminuto',
    name: 'Buscador UNIMINUTO (Colômbia)',
    description: 'Repositório aberto da Corporación Universitaria Minuto de Dios com pesquisas sociais e tecnológicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uniminuto',
  },
  {
    id: 'ext_search_unalm_pe',
    name: 'Buscador UNALM La Molina (Peru)',
    description: 'Repositório da Universidad Nacional Agraria La Molina com pesquisas em agronomia, ecologia e alimentos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unalm_pe',
  },
  {
    id: 'ext_search_ucsm_pe',
    name: 'Buscador UCSM Santa María (Peru)',
    description: 'Repositório institucional da Universidad Católica de Santa María com teses e estudos científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucsm_pe',
  },
  {
    id: 'ext_search_uoc',
    name: 'Buscador O2 UOC (Espanha)',
    description: 'Repositório institucional da Universitat Oberta de Catalunya com artigos, teses e recursos educacionais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uoc',
  },
  {
    id: 'ext_search_uni_stuttgart',
    name: 'Buscador ELIB Stuttgart (Alemanha)',
    description: 'Repositório institucional aberto da Universidade de Stuttgart com teses, artigos e publicações de engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uni_stuttgart',
  },
  {
    id: 'ext_search_unipi_gr',
    name: 'Buscador Dione Piraeus (Grécia)',
    description: 'Repositório digital aberto Dione da University of Piraeus com pesquisas em economia, energia e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unipi_gr',
  },
  {
    id: 'ext_search_uned_cr',
    name: 'Buscador UNED Costa Rica',
    description: 'Repositório institucional da Universidad Estatal a Distancia com estudos em educação, ciências sociais e ambiente.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uned_cr',
  },
  {
    id: 'ext_search_goettingen_dv',
    name: 'Buscador GRO.data Göttingen (Alemanha)',
    description: 'Portal Dataverse da Universidade de Göttingen com conjuntos de dados de pesquisa em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'goettingen_dv',
  },
  {
    id: 'ext_search_unab_co',
    name: 'Buscador UNAB Bucaramanga (Colômbia)',
    description: 'Repositório institucional da Universidad Autónoma de Bucaramanga com artigos, teses e estudos técnicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unab_co',
  },
  {
    id: 'ext_search_unad_co',
    name: 'Buscador UNAD Colômbia',
    description: 'Repositório aberto da Universidad Nacional Abierta y a Distancia com produção acadêmica multidisciplinar.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unad_co',
  },
  {
    id: 'ext_search_aueb_gr',
    name: 'Buscador PYXIDA AUEB (Grécia)',
    description: 'Repositório aberto da Athens University of Economics and Business com pesquisas econômicas e estatísticas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'aueb_gr',
  },
  {
    id: 'ext_search_uncp_pe',
    name: 'Buscador UNCP Huancayo (Peru)',
    description: 'Repositório da Universidad Nacional del Centro del Perú com teses e pesquisas regionais e científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uncp_pe',
  },
  {
    id: 'ext_search_bonn_dv',
    name: 'Buscador bonndata Bonn (Alemanha)',
    description: 'Portal Dataverse da Universidade de Bonn com conjuntos de dados científicos abertos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'bonn_dv',
  },
  {
    id: 'ext_search_lasalle_co',
    name: 'Buscador Ciencia Unisalle (Colômbia)',
    description: 'Repositório digital aberto da Universidad de La Salle com pesquisas em agronomia, educação e engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'lasalle_co',
  },
  {
    id: 'ext_search_unco_ar',
    name: 'Buscador RDI UNComa (Argentina)',
    description: 'Repositório digital da Universidad Nacional del Comahue com produção científica da Patagônia argentina.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unco_ar',
  },
  {
    id: 'ext_search_icesi',
    name: 'Buscador Icesi Repositório (Colômbia)',
    description: 'Repositório institucional da Universidad Icesi com estudos em negócios, engenharia, direito e ciências.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'icesi',
  },
  {
    id: 'ext_search_vut_cz',
    name: 'Buscador VUT Brno (Rep. Tcheca)',
    description: 'Repositório digital DSpace da Universidade de Tecnologia de Brno com teses e artigos de engenharia e ciências.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'vut_cz',
  },
  {
    id: 'ext_search_cefetmg',
    name: 'Buscador CEFET-MG (Brasil)',
    description: 'Repositório institucional do Centro Federal de Educação Tecnológica de Minas Gerais com teses e artigos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cefetmg',
  },
  {
    id: 'ext_search_nottingham',
    name: 'Buscador Nottingham Repository (Reino Unido)',
    description: 'Repositório institucional da Universidade de Nottingham com artigos, dissertações e pesquisas abertas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nottingham',
  },
  {
    id: 'ext_search_uandes_cl',
    name: 'Buscador UAndes Repositório (Chile)',
    description: 'Repositório institucional aberto da Universidad de los Andes (Chile) com pesquisas, artigos e teses.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uandes_cl',
  },
  {
    id: 'ext_search_pucrs',
    name: 'Buscador TEDE PUCRS (Brasil)',
    description: 'Biblioteca digital de teses e dissertações da Pontifícia Universidade Católica do Rio Grande do Sul.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'pucrs',
  },
  {
    id: 'ext_search_ucr_cr',
    name: 'Buscador Kérwá UCR (Costa Rica)',
    description: 'Repositório institucional Kérwá da Universidad de Costa Rica com pesquisas, artigos e teses abertas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucr_cr',
  },
  {
    id: 'ext_search_rodbuk',
    name: 'Buscador RODBUK Cracóvia (Polônia)',
    description: 'Portal Dataverse de dados abertos de pesquisa de universidades de Cracóvia na Polônia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'rodbuk',
  },
  {
    id: 'ext_search_uba_ar',
    name: 'Buscador UBA FFyL (Argentina)',
    description: 'Repositório digital da Facultad de Filosofía y Letras da Universidad de Buenos Aires.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uba_ar',
  },
  {
    id: 'ext_search_eciencia_dv',
    name: 'Buscador e-CienciaDatos (Espanha)',
    description: 'Repositório Dataverse multidisciplinar do Consorcio Madroño com conjuntos de dados científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'eciencia_dv',
  },
  {
    id: 'ext_search_esan',
    name: 'Buscador ESAN Repositório (Peru)',
    description: 'Repositório institucional da Universidad ESAN com pesquisas em gestão, economia, engenharia e energia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'esan',
  },
  {
    id: 'ext_search_sciencespo',
    name: 'Buscador Sciences Po Data (França)',
    description: 'Repositório Dataverse da Sciences Po com conjuntos de dados em ciências sociais, política e economia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'sciencespo',
  },
  {
    id: 'ext_search_cuhk_dv',
    name: 'Buscador CUHK Research Data (Hong Kong)',
    description: 'Repositório Dataverse da Chinese University of Hong Kong com dados abertos de pesquisa multidisciplinar.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cuhk_dv',
  },
  {
    id: 'ext_search_cip_dv',
    name: 'Buscador CIP Dataverse (Peru / CGIAR)',
    description: 'Repositório Dataverse do Centro Internacional de la Papa (CGIAR) com dados agrícolas, genéticos e de sustentabilidade.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cip_dv',
  },
  {
    id: 'ext_search_ifal_br',
    name: 'Buscador IFAL Repositório (Brasil)',
    description: 'Repositório institucional do Instituto Federal de Alagoas com artigos, TCCs e pesquisas em ciência e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifal_br',
  },
  {
    id: 'ext_search_ufcspa_br',
    name: 'Buscador UFCSPA Repositório (Brasil)',
    description: 'Repositório institucional da Universidade Federal de Ciências da Saúde de Porto Alegre (biomedicina, saúde e ciência).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufcspa_br',
  },
  {
    id: 'ext_search_cifor_dv',
    name: 'Buscador CIFOR Data (Indonésia / Global)',
    description: 'Repositório Dataverse do Center for International Forestry Research com dados globais de florestas, clima e meio ambiente.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cifor_dv',
  },
  {
    id: 'ext_search_umk_pl',
    name: 'Buscador UMK Repozytorium (Polônia)',
    description: 'Repositório institucional da Universidade Nicolau Copérnico (Toruń) com produção científica multidisciplinar.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'umk_pl',
  },
  {
    id: 'ext_search_brin_dv',
    name: 'Buscador BRIN Dataverse (Indonésia)',
    description: 'Repositório nacional de dados científicos da Agência Nacional de Pesquisa e Inovação da Indonésia (BRIN).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'brin_dv',
  },
  {
    id: 'ext_search_enap_br',
    name: 'Buscador ENAP Repositório (Brasil)',
    description: 'Repositório institucional da Escola Nacional de Administração Pública com estudos em políticas públicas, economia e energia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'enap_br',
  },
  {
    id: 'ext_search_nycu_dv',
    name: 'Buscador NYCU Dataverse (Taiwan)',
    description: 'Repositório Dataverse da National Yang Ming Chiao Tung University com dados de pesquisa em ciência e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nycu_dv',
  },
  {
    id: 'ext_search_lida_dv',
    name: 'Buscador LiDA Dataverse (Lituânia)',
    description: 'Arquivo de dados da Lituânia para ciências sociais e humanidades (LiDA) na plataforma Dataverse.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'lida_dv',
  },
  {
    id: 'ext_search_ulpgc_es',
    name: 'Buscador AccedaCRIS ULPGC (Espanha)',
    description: 'Repositório institucional aberto da Universidad de Las Palmas de Gran Canaria com artigos, teses e pesquisas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ulpgc_es',
  },
  {
    id: 'ext_search_uw_warsaw',
    name: 'Buscador UW Repozytorium (Varsóvia / Polônia)',
    description: 'Repositório institucional da Universidade de Varsóvia com ampla produção científica aberta em diversas áreas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uw_warsaw',
  },
  {
    id: 'ext_search_odissei_dv',
    name: 'Buscador ODISSEI Portal (Holanda)',
    description: 'Portal Dataverse neerlandês de infraestrutura de dados abertos para ciências sociais e inovação econômica.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'odissei_dv',
  },
  {
    id: 'ext_search_vsb_cz',
    name: 'Buscador VSB-TUO Ostrava (Rep. Tcheca)',
    description: 'Repositório institucional da VSB — Technical University of Ostrava com ampla produção em engenharia, energia e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'vsb_cz',
  },
  {
    id: 'ext_search_up_cz',
    name: 'Buscador UPCE Pardubice (Rep. Tcheca)',
    description: 'Biblioteca digital da Universidade de Pardubice com teses, artigos e pesquisas multidisciplinares abertas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'up_cz',
  },
  {
    id: 'ext_search_tul_cz',
    name: 'Buscador TUL Liberec (Rep. Tcheca)',
    description: 'Repositório institucional da Technical University of Liberec em engenharia, materiais, energia e ciências aplicadas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'tul_cz',
  },
  {
    id: 'ext_search_iyte_tr',
    name: 'Buscador IYTE Izmir Tech (Turquia)',
    description: 'Repositório de acesso aberto do İzmir Institute of Technology com foco em ciência, arquitetura e engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'iyte_tr',
  },
  {
    id: 'ext_search_uludag_tr',
    name: 'Buscador Bursa Uludağ (Turquia)',
    description: 'Repositório institucional aberto da Bursa Uludağ University com pesquisas em energia, saúde, economia e agrárias.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uludag_tr',
  },
  {
    id: 'ext_search_mackenzie_br',
    name: 'Buscador Mackenzie Adelpha (Brasil)',
    description: 'Repositório digital Adelpha da Universidade Presbiteriana Mackenzie com artigos, teses e dissertações.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'mackenzie_br',
  },
  {
    id: 'ext_search_bau_tr',
    name: 'Buscador Bahçeşehir Univ. (Turquia)',
    description: 'Repositório de acesso aberto da Bahçeşehir University (Istambul) com pesquisas multidisciplinares.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'bau_tr',
  },
  {
    id: 'ext_search_balikesir_tr',
    name: 'Buscador Balıkesir Univ. (Turquia)',
    description: 'Repositório institucional da Balıkesir University com artigos científicos, teses e pesquisas abertas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'balikesir_tr',
  },
  {
    id: 'ext_search_ur_pl',
    name: 'Buscador UR Rzeszów (Polônia)',
    description: 'Repositório institucional da Universidade de Rzeszów com produção científica em exatas, saúde e humanidades.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ur_pl',
  },
  {
    id: 'ext_search_kul_pl',
    name: 'Buscador KUL Lublin (Polônia)',
    description: 'Repositório da Universidade Católica de Lublin com pesquisas em ciências sociais, direito, humanidades e filosofia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'kul_pl',
  },
  {
    id: 'ext_search_p_lodz',
    name: 'Buscador Łódź Univ. of Tech. (Polônia)',
    description: 'Repositório institucional da Universidade Tecnológica de Łódź com pesquisas em engenharia, química e energia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'p_lodz',
  },
  {
    id: 'ext_search_nie_dv',
    name: 'Buscador NIE Data Repository (Singapura)',
    description: 'Repositório Dataverse do National Institute of Education (NTU Singapura) com dados abertos em educação e ciência.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nie_dv',
  },
  {
    id: 'ext_search_unesc_br',
    name: 'Buscador UNESC Repositório (Brasil)',
    description: 'Repositório institucional da Universidade do Extremo Sul Catarinense com teses, dissertações e artigos científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unesc_br',
  },
  {
    id: 'ext_search_ipp_pt',
    name: 'Buscador RECIPP Porto (Portugal)',
    description: 'Repositório Científico do Instituto Politécnico do Porto integrado à rede RCAAP com artigos e dissertações.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ipp_pt',
  },
  {
    id: 'ext_search_beykoz_tr',
    name: 'Buscador Beykoz Univ. (Turquia)',
    description: 'Repositório institucional de acesso aberto da Beykoz University com teses e artigos em engenharia, logística e gestão.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'beykoz_tr',
  },
  {
    id: 'ext_search_kuleuven_be',
    name: 'Buscador Lirias KU Leuven (Bélgica)',
    description: 'Repositório institucional da KU Leuven reunindo pesquisas multidisciplinares de alto impacto na Europa.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'kuleuven_be',
  },
  {
    id: 'ext_search_uu_repo_nl',
    name: 'Buscador Utrecht Univ. Repo (Países Baixos)',
    description: 'Repositório digital da Universidade de Utrecht com amplo acervo de artigos, relatórios e teses em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uu_repo_nl',
  },
  {
    id: 'ext_search_gtu_tr',
    name: 'Buscador GTU Gebze Tech (Turquia)',
    description: 'Repositório institucional da Gebze Technical University focado em engenharia, energia e ciências exatas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'gtu_tr',
  },
  {
    id: 'ext_search_dicle_tr',
    name: 'Buscador Dicle Univ. (Turquia)',
    description: 'Repositório aberto da Universidade Dicle com teses e artigos em medicina, agronomia e engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'dicle_tr',
  },
  {
    id: 'ext_search_omu_tr',
    name: 'Buscador OMU Samsun (Turquia)',
    description: 'Repositório institucional da Ondokuz Mayıs University com pesquisas em energia, saúde e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'omu_tr',
  },
  {
    id: 'ext_search_comu_tr',
    name: 'Buscador COMU Çanakkale (Turquia)',
    description: 'Repositório aberto da Çanakkale Onsekiz Mart University com produção científica em engenharias e ciências naturais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'comu_tr',
  },
  {
    id: 'ext_search_pau_tr',
    name: 'Buscador PAU Pamukkale (Turquia)',
    description: 'Repositório GCRIS da Pamukkale University com artigos, dissertações e projetos de pesquisa interdisciplinares.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'pau_tr',
  },
  {
    id: 'ext_search_izu_tr',
    name: 'Buscador IZU Istanbul (Turquia)',
    description: 'Repositório de acesso aberto da Istanbul Sabahattin Zaim University em ciências sociais, engenharia e economia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'izu_tr',
  },
  {
    id: 'ext_search_ihu_tr',
    name: 'Buscador IHU Ibn Haldun (Turquia)',
    description: 'Repositório aberto da Ibn Haldun University com publicações em humanidades, ciências sociais e estudos globais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ihu_tr',
  },
  {
    id: 'ext_search_ipsantarem_pt',
    name: 'Buscador IPSantarém Repositório (Portugal)',
    description: 'Repositório Científico do Instituto Politécnico de Santarém integrado à rede RCAAP com artigos e dissertações.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ipsantarem_pt',
  },
  {
    id: 'ext_search_cut_cy',
    name: 'Buscador Ktisis CUT (Chipre)',
    description: 'Repositório institucional da Cyprus University of Technology com artigos, teses e dados científicos abertos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cut_cy',
  },
  {
    id: 'ext_search_unlu_ar',
    name: 'Buscador RI UNLu Luján (Argentina)',
    description: 'Repositório institucional da Universidad Nacional de Luján com pesquisas em energia, agronomia e ciências sociais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unlu_ar',
  },
  {
    id: 'ext_search_btu_tr',
    name: 'Buscador Bursa Tech Univ. (Turquia)',
    description: 'Repositório aberto da Bursa Technical University focado em engenharias, energia renovável e ciências aplicadas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'btu_tr',
  },
  {
    id: 'ext_search_bartin_tr',
    name: 'Buscador Bartın Univ. (Turquia)',
    description: 'Repositório institucional da Bartın University reunindo teses e artigos em ciências naturais, energia e tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'bartin_tr',
  },
  {
    id: 'ext_search_uskudar_tr',
    name: 'Buscador Üsküdar Univ. (Turquia)',
    description: 'Repositório de acesso aberto da Üsküdar University com produção em saúde, neurociência, engenharia e gestão.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uskudar_tr',
  },
  {
    id: 'ext_search_usak_tr',
    name: 'Buscador Uşak Univ. (Turquia)',
    description: 'Repositório institucional da Uşak University com artigos e dissertações em física, química e engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'usak_tr',
  },
  {
    id: 'ext_search_sinop_tr',
    name: 'Buscador Sinop Univ. (Turquia)',
    description: 'Repositório aberto da Sinop University com publicações em engenharia elétrica, energia e ciências ambientais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'sinop_tr',
  },
  {
    id: 'ext_search_erzurum_tr',
    name: 'Buscador Erzurum Tech Univ. (Turquia)',
    description: 'Repositório institucional da Erzurum Technical University com pesquisas em tecnologia, saúde e engenharia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'erzurum_tr',
  },
  {
    id: 'ext_search_ohu_tr',
    name: 'Buscador Ömer Halisdemir Univ. (Turquia)',
    description: 'Repositório aberto da Niğde Ömer Halisdemir University com artigos em energia nuclear, renováveis e ciências agrárias.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ohu_tr',
  },
  {
    id: 'ext_search_adnan_tr',
    name: 'Buscador Aydın Adnan Menderes (Turquia)',
    description: 'Repositório institucional da Aydın Adnan Menderes University com teses em agronomia, medicina e ciências exatas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'adnan_tr',
  },
  {
    id: 'ext_search_cankiri_tr',
    name: 'Buscador Çankırı Karatekin (Turquia)',
    description: 'Repositório aberto da Çankırı Karatekin University com estudos em energia eólica, meio ambiente e economia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cankiri_tr',
  },
  {
    id: 'ext_search_utk_us',
    name: 'Buscador TRACE Tennessee (EUA)',
    description: 'Repositório digital TRACE da University of Tennessee com teses, artigos e publicações multidisciplinares.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'utk_us',
  },
  {
    id: 'ext_search_unimelb_au',
    name: 'Buscador Minerva Access Melbourne (Austrália)',
    description: 'Repositório institucional da University of Melbourne com amplo acervo de pesquisas científicas e teses abertas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unimelb_au',
  },
  {
    id: 'ext_search_ucs_br',
    name: 'Buscador UCS Repositório (Brasil)',
    description: 'Repositório institucional da Universidade de Caxias do Sul com dissertações, teses e artigos científicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucs_br',
  },
  {
    id: 'ext_search_ibict_br',
    name: 'Buscador RIDI IBICT (Brasil)',
    description: 'Repositório Institucional do Instituto Brasileiro de Informação em Ciência e Tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ibict_br',
  },
  {
    id: 'ext_search_ifrj_br',
    name: 'Buscador IFRJ Repositório (Brasil)',
    description: 'Repositório institucional do Instituto Federal do Rio de Janeiro com produção acadêmica e tecnológica.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifrj_br',
  },
  {
    id: 'ext_search_uniube_br',
    name: 'Buscador Uniube Repositório (Brasil)',
    description: 'Repositório digital da Universidade de Uberaba com teses, dissertações e trabalhos em educação e energia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uniube_br',
  },
  {
    id: 'ext_search_adattar_hu',
    name: 'Buscador Adattár Debrecen (Hungria)',
    description: 'Repositório Dataverse da Universidade de Debrecen com conjuntos de dados científicos de acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'adattar_hu',
  },
  {
    id: 'ext_search_emu_ee',
    name: 'Buscador EMU DSpace (Estônia)',
    description: 'Repositório institucional da Estonian University of Life Sciences em ciências agrárias, ambientais e energia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'emu_ee',
  },
  {
    id: 'ext_search_najah_ps',
    name: 'Buscador An-Najah Repo (Palestina)',
    description: 'Repositório aberto da An-Najah National University com artigos, teses e pesquisas em engenharia e saúde.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'najah_ps',
  },
  {
    id: 'ext_search_bracu_bd',
    name: 'Buscador BRAC Univ. Repo (Bangladesh)',
    description: 'Repositório institucional da BRAC University com estudos em energia, tecnologia, economia e saúde pública.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'bracu_bd',
  },
  {
    id: 'ext_search_nsu_bd',
    name: 'Buscador North South Univ. (Bangladesh)',
    description: 'Repositório aberto da North South University com publicações em computação, engenharia e gestão.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nsu_bd',
  },
  {
    id: 'ext_search_univen_za',
    name: 'Buscador UniVen DSpace (África do Sul)',
    description: 'Repositório institucional da University of Venda com teses e pesquisas em sustentabilidade, saúde e energia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'univen_za',
  },
  {
    id: 'ext_search_jpl_dv',
    name: 'Buscador NASA JPL Open Repository (EUA)',
    description: 'Repositório Dataverse do Jet Propulsion Laboratory (NASA) com dados espaciais, geofísicos e de observação da Terra.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'jpl_dv',
  },
  {
    id: 'ext_search_whoi_dv',
    name: 'Buscador MBLWHOI Library Dataverse (EUA)',
    description: 'Repositório de dados oceanográficos e biológicos do Woods Hole Oceanographic Institution e Marine Biological Laboratory.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'whoi_dv',
  },
  {
    id: 'ext_search_csda_dv',
    name: 'Buscador CSDA Dataverse (Rep. Tcheca)',
    description: 'Arquivo de Dados de Ciências Sociais da República Tcheca (Academia de Ciências) com conjuntos abertos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'csda_dv',
  },
  {
    id: 'ext_search_adp_dv',
    name: 'Buscador ADP Dataverse (Eslovênia)',
    description: 'Arquivo Esloveno de Dados em Ciências Sociais da Universidade de Ljubljana em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'adp_dv',
  },
  {
    id: 'ext_search_lv_dv',
    name: 'Buscador DataverseLV (Letônia)',
    description: 'Rede nacional Dataverse da Letônia reunindo conjuntos de dados científicos multidisciplinares.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'lv_dv',
  },
  {
    id: 'ext_search_cidacs_dv',
    name: 'Buscador CIDACS Dataverse (Brasil)',
    description: 'Centro de Integração de Dados e Conhecimentos para Saúde (Fiocruz Bahia) com bases epidemiológicas e climáticas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cidacs_dv',
  },
  {
    id: 'ext_search_ofd_dv',
    name: 'Buscador Open Forest Data (Polônia)',
    description: 'Repositório Dataverse polonês focado em dados ambientais, ecológicos, meteorológicos e florestais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ofd_dv',
  },
  {
    id: 'ext_search_issda_dv',
    name: 'Buscador ISSDA Dataverse (Irlanda)',
    description: 'Irish Social Science Data Archive (University College Dublin) com dados de pesquisa social e saúde pública.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'issda_dv',
  },
  {
    id: 'ext_search_datadoi_dv',
    name: 'Buscador DATADOI (Estônia)',
    description: 'Repositório nacional de dados de pesquisa da Estônia mantido pela Biblioteca da Universidade de Tartu.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'datadoi_dv',
  },
  {
    id: 'ext_search_ua_dv',
    name: 'Buscador DataverseUA (Ucrânia)',
    description: 'Repositório Dataverse da Academia Nacional de Ciências da Ucrânia com dados abertos em ciência e saúde.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ua_dv',
  },
  {
    id: 'ext_search_hkust_dv',
    name: 'Buscador DataSpace@HKUST (Hong Kong)',
    description: 'Repositório Dataverse da Hong Kong University of Science and Technology com conjuntos experimentais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'hkust_dv',
  },
  {
    id: 'ext_search_iit_dv',
    name: 'Buscador IIT Dataverse (Itália)',
    description: 'Repositório de dados científicos do Istituto Italiano di Tecnologia em robótica, materiais e neurociência.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'iit_dv',
  },
  {
    id: 'ext_search_vtti_dv',
    name: 'Buscador VTTI Dataverse (EUA)',
    description: 'Repositório Dataverse do Virginia Tech Transportation Institute com bases de mobilidade, segurança e telemetria.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'vtti_dv',
  },
  {
    id: 'ext_search_rsu_dv',
    name: 'Buscador RSU Dataverse (Letônia)',
    description: 'Repositório Dataverse da Rīga Stradiņš University com dados biomédicos, clínicos e de ciências sociais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'rsu_dv',
  },
  {
    id: 'ext_search_uwyo_dv',
    name: 'Buscador Wyoming Data Repository (EUA)',
    description: 'Repositório de dados abertos da University of Wyoming (ARCC) em física, ecologia, energia e geociências.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uwyo_dv',
  },
  {
    id: 'ext_search_ipgp_dv',
    name: 'Buscador IPGP Research Collection (França)',
    description: 'Coleção Dataverse do Institut de Physique du Globe de Paris com dados geofísicos, sísmicos e planetários.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ipgp_dv',
  },
  {
    id: 'ext_search_bsc_dv',
    name: 'Buscador BSC Dataverse (Espanha)',
    description: 'Repositório do Barcelona Supercomputing Center com conjuntos de dados em computação, clima e biologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'bsc_dv',
  },
  {
    id: 'ext_search_rda_unr_dv',
    name: 'Buscador RDA-UNR Dataverse (Argentina)',
    description: 'Repositório de dados acadêmicos da Universidad Nacional de Rosario em agronomia, saúde e humanidades.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'rda_unr_dv',
  },
  {
    id: 'ext_search_dare_uol_dv',
    name: 'Buscador DARE Oldenburg (Alemanha)',
    description: 'Repositório Dataverse da Universidade de Oldenburg com dados experimentais em física, acústica e energia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'dare_uol_dv',
  },
  {
    id: 'ext_search_soildata_dv',
    name: 'Buscador SoilData MapBiomas (Brasil)',
    description: 'Repositório aberto brasileiro de dados de solos, geociências e sustentabilidade da rede MapBiomas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'soildata_dv',
  },
  {
    id: 'ext_search_datice_dv',
    name: 'Buscador DATICE (Islândia)',
    description: 'Repositório nacional Dataverse da Islândia (Universidade da Islândia) com dados em saúde e ciências sociais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'datice_dv',
  },
  {
    id: 'ext_search_datapb_dv',
    name: 'Buscador DataPB UFPB (Brasil)',
    description: 'Repositório Dataverse da Universidade Federal da Paraíba com conjuntos de dados de pesquisa abertos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'datapb_dv',
  },
  {
    id: 'ext_search_polen_fccn_dv',
    name: 'Buscador POLEN DataHub FCCN (Portugal)',
    description: 'Hub nacional português de dados de investigação científica gerido pela FCCN em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'polen_fccn_dv',
  },
  {
    id: 'ext_search_resiliencia_cl_dv',
    name: 'Buscador Datos para Resiliencia (Chile)',
    description: 'Repositório Dataverse chileno focado em sismologia, resiliência territorial e desastres naturais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'resiliencia_cl_dv',
  },
  {
    id: 'ext_search_lore_list_dv',
    name: 'Buscador LORE LIST (Luxemburgo)',
    description: 'Repositório Dataverse aberto do Luxembourg Institute of Science and Technology (LIST).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'lore_list_dv',
  },
  {
    id: 'ext_search_uw_dane_dv',
    name: 'Buscador Dane Badawcze UW (Polônia)',
    description: 'Repositório institucional de dados de pesquisa da Universidade de Varsóvia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uw_dane_dv',
  },
  {
    id: 'ext_search_datasets_up_dv',
    name: 'Buscador DatasetsUP (Peru)',
    description: 'Repositório Dataverse de dados científicos da Universidad del Pacífico (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'datasets_up_dv',
  },
  {
    id: 'ext_search_polyu_dv',
    name: 'Buscador PolyU Research Data (Hong Kong)',
    description: 'Repositório de dados científicos da Hong Kong Polytechnic University.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'polyu_dv',
  },
  {
    id: 'ext_search_dados_ipb_dv',
    name: 'Buscador DADOS IPB (Portugal)',
    description: 'Repositório Dataverse de dados de pesquisa do Instituto Politécnico de Bragança.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'dados_ipb_dv',
  },
  {
    id: 'ext_search_fgv_dv',
    name: 'Buscador FGV Dataverse (Brasil)',
    description: 'Repositório de dados de pesquisa da Fundação Getulio Vargas em economia e ciências sociais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'fgv_dv',
  },
  {
    id: 'ext_search_deic_dv',
    name: 'Buscador DeiC Dataverse (Dinamarca)',
    description: 'Repositório nacional dinamarquês de dados científicos da infraestrutura DeiC.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'deic_dv',
  },
  {
    id: 'ext_search_ifdc_dv',
    name: 'Buscador IFDC Dataverse (EUA)',
    description: 'Repositório de dados agrícolas e de fertilidade do solo do International Fertilizer Development Center.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifdc_dv',
  },
  {
    id: 'ext_search_mincultura_dv',
    name: 'Buscador MinCultura Artes (Colômbia)',
    description: 'Repositório Dataverse do Ministerio de las Culturas, las Artes y los Saberes da Colômbia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'mincultura_dv',
  },
  {
    id: 'ext_search_usach_dv',
    name: 'Buscador USACH Datos (Chile)',
    description: 'Repositório de dados de pesquisa da Universidad de Santiago de Chile.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'usach_dv',
  },
  {
    id: 'ext_search_uff_br',
    name: 'Buscador RI UFF (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Federal Fluminense (artigos, teses e dissertações).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uff_br',
  },
  {
    id: 'ext_search_uneb_br',
    name: 'Buscador Saber Aberto UNEB (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade do Estado da Bahia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uneb_br',
  },
  {
    id: 'ext_search_stj_br',
    name: 'Buscador BDJur STJ (Brasil)',
    description: 'Biblioteca Digital Jurídica (DSpace 7) do Superior Tribunal de Justiça com doutrina, artigos e jurisprudência.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'stj_br',
  },
  {
    id: 'ext_search_uniceub_br',
    name: 'Buscador RI UniCEUB (Brasil)',
    description: 'Repositório institucional DSpace 7 do Centro Universitário de Brasília (UniCEUB).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uniceub_br',
  },
  {
    id: 'ext_search_unifran_br',
    name: 'Buscador RI UNIFRAN (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade de Franca (SP).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unifran_br',
  },
  {
    id: 'ext_search_unit_br',
    name: 'Buscador OpenRIT UNIT (Brasil)',
    description: 'Repositório institucional DSpace 7 do Grupo Tiradentes / Universidade Tiradentes (SE).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unit_br',
  },
  {
    id: 'ext_search_idp_br',
    name: 'Buscador RI IDP (Brasil)',
    description: 'Repositório institucional DSpace 7 do Instituto Brasileiro de Ensino, Desenvolvimento e Pesquisa (DF).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'idp_br',
  },
  {
    id: 'ext_search_mpeg_br',
    name: 'Buscador Museu Goeldi MPEG (Brasil)',
    description: 'Repositório institucional DSpace 7 do Museu Paraense Emílio Goeldi (biodiversidade e Amazônia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'mpeg_br',
  },
  {
    id: 'ext_search_unicap_br',
    name: 'Buscador TEDE UNICAP (Brasil)',
    description: 'Biblioteca digital de teses e dissertações (DSpace 7) da Universidade Católica de Pernambuco.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unicap_br',
  },
  {
    id: 'ext_search_stf_br',
    name: 'Buscador Biblioteca Digital STF (Brasil)',
    description: 'Repositório institucional DSpace 7 do Supremo Tribunal Federal com obras jurídicas e constitucionais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'stf_br',
  },
  {
    id: 'ext_search_uvv_br',
    name: 'Buscador RI UVV (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Vila Velha (ES).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uvv_br',
  },
  {
    id: 'ext_search_uern_br',
    name: 'Buscador RI UERN (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade do Estado do Rio Grande do Norte.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uern_br',
  },
  {
    id: 'ext_search_embrapa_redape_dv',
    name: 'Buscador Redape Embrapa (Brasil)',
    description: 'Repositório Dataverse de dados de pesquisa agropecuária da Embrapa.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'embrapa_redape_dv',
  },
  {
    id: 'ext_search_ifpr_br',
    name: 'Buscador RI IFPR (Brasil)',
    description: 'Repositório institucional DSpace 7 do Instituto Federal do Paraná.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifpr_br',
  },
  {
    id: 'ext_search_mpf_br',
    name: 'Buscador BD MPF (Brasil)',
    description: 'Biblioteca Digital (DSpace 7) do Ministério Público Federal com obras jurídicas, relatórios e produção intelectual.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'mpf_br',
  },
  {
    id: 'ext_search_sgb_br',
    name: 'Buscador RIGeo SGB/CPRM (Brasil)',
    description: 'Repositório Institucional de Geociências (DSpace 7) do Serviço Geológico do Brasil (CPRM).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'sgb_br',
  },
  {
    id: 'ext_search_uepb_br',
    name: 'Buscador RI UEPB (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Estadual da Paraíba.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uepb_br',
  },
  {
    id: 'ext_search_unifoa_br',
    name: 'Buscador RI UniFOA (Brasil)',
    description: 'Repositório institucional DSpace 7 do Centro Universitário de Volta Redonda (RJ).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unifoa_br',
  },
  {
    id: 'ext_search_uergs_br',
    name: 'Buscador RI UERGS (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Estadual do Rio Grande do Sul.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uergs_br',
  },
  {
    id: 'ext_search_cetem_br',
    name: 'Buscador Mineralis CETEM (Brasil)',
    description: 'Repositório institucional DSpace 7 do Centro de Tecnologia Mineral (MCTI).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cetem_br',
  },
  {
    id: 'ext_search_ibict_repo_br',
    name: 'Buscador RI IBICT (Brasil)',
    description: 'Repositório institucional DSpace 7 do Instituto Brasileiro de Informação em Ciência e Tecnologia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ibict_repo_br',
  },
  {
    id: 'ext_search_tjmg_br',
    name: 'Buscador BD TJMG (Brasil)',
    description: 'Biblioteca Digital (DSpace 7) do Tribunal de Justiça de Minas Gerais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'tjmg_br',
  },
  {
    id: 'ext_search_cefetrj_br',
    name: 'Buscador RI CEFET-RJ (Brasil)',
    description: 'Repositório institucional DSpace 7 do CEFET-RJ (engenharia, ciência e tecnologia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cefetrj_br',
  },
  {
    id: 'ext_search_unespar_br',
    name: 'Buscador RI UNESPAR (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Estadual do Paraná.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unespar_br',
  },
  {
    id: 'ext_search_uenp_br',
    name: 'Buscador RI UENP (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Estadual do Norte do Paraná.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uenp_br',
  },
  {
    id: 'ext_search_unimontes_br',
    name: 'Buscador RI Unimontes (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Estadual de Montes Claros (MG).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unimontes_br',
  },
  {
    id: 'ext_search_ucsal_br',
    name: 'Buscador RI UCSAL (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Católica do Salvador (BA).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucsal_br',
  },
  {
    id: 'ext_search_ufopa_br',
    name: 'Buscador RI UFOPA (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Federal do Oeste do Pará (Amazônia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufopa_br',
  },
  {
    id: 'ext_search_unialfa_br',
    name: 'Buscador RI UNIALFA (Brasil)',
    description: 'Repositório institucional DSpace 7 do Centro Universitário Alves Faria (GO).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unialfa_br',
  },
  {
    id: 'ext_search_cesupa_br',
    name: 'Buscador RI CESUPA (Brasil)',
    description: 'Repositório institucional DSpace 7 do Centro Universitário do Estado do Pará.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cesupa_br',
  },
  {
    id: 'ext_search_cetesb_br',
    name: 'Buscador RI CETESB (Brasil)',
    description: 'Repositório institucional DSpace 7 da Companhia Ambiental do Estado de São Paulo.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cetesb_br',
  },
  {
    id: 'ext_search_unifev_br',
    name: 'Buscador RI UNIFEV (Brasil)',
    description: 'Repositório institucional DSpace 7 do Centro Universitário de Votuporanga (SP).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unifev_br',
  },
  {
    id: 'ext_search_metodista_br',
    name: 'Buscador RI Metodista (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Metodista de São Paulo.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'metodista_br',
  },
  {
    id: 'ext_search_univasf_br',
    name: 'Buscador RI UNIVASF (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Federal do Vale do São Francisco.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'univasf_br',
  },
  {
    id: 'ext_search_unimar_br',
    name: 'Buscador RI UNIMAR (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade de Marília (SP).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unimar_br',
  },
  {
    id: 'ext_search_iz_sp_br',
    name: 'Buscador RI IZ-SP (Brasil)',
    description: 'Repositório institucional DSpace 7 do Instituto de Zootecnia de São Paulo.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'iz_sp_br',
  },
  {
    id: 'ext_search_iac_br',
    name: 'Buscador RI IAC (Brasil)',
    description: 'Repositório institucional DSpace 7 do Instituto Agronômico de Campinas (SP).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'iac_br',
  },
  {
    id: 'ext_search_uemg_br',
    name: 'Buscador RI UEMG (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade do Estado de Minas Gerais.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uemg_br',
  },
  {
    id: 'ext_search_trt12_br',
    name: 'Buscador BD TRT-12 (Brasil)',
    description: 'Biblioteca digital DSpace 7 do Tribunal Regional do Trabalho da 12ª Região (SC).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'trt12_br',
  },
  {
    id: 'ext_search_ifes_br',
    name: 'Buscador RI IFES (Brasil)',
    description: 'Repositório institucional DSpace 7 do Instituto Federal do Espírito Santo.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifes_br',
  },
  {
    id: 'ext_search_uscs_br',
    name: 'Buscador RI USCS (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Municipal de São Caetano do Sul.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uscs_br',
  },
  {
    id: 'ext_search_puccamp_br',
    name: 'Buscador RI PUC-Campinas (Brasil)',
    description: 'Repositório institucional DSpace 7 da Pontifícia Universidade Católica de Campinas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'puccamp_br',
  },
  {
    id: 'ext_search_domhelder_br',
    name: 'Buscador RI Dom Helder (Brasil)',
    description: 'Repositório institucional DSpace 7 da Escola Superior Dom Helder Câmara (Direito e sustentabilidade).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'domhelder_br',
  },
  {
    id: 'ext_search_tjpa_br',
    name: 'Buscador BD TJPA (Brasil)',
    description: 'Biblioteca digital DSpace 7 do Tribunal de Justiça do Estado do Pará.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'tjpa_br',
  },
  {
    id: 'ext_search_depositadados_dv',
    name: 'Buscador Deposita Dados IBICT (Brasil)',
    description: 'Repositório Dataverse de dados de pesquisa científica mantido pelo IBICT.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'depositadados_dv',
  },
  {
    id: 'ext_search_unemat_br',
    name: 'Buscador RI UNEMAT (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade do Estado de Mato Grosso.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unemat_br',
  },
  {
    id: 'ext_search_ufg_rdp_dv',
    name: 'Buscador RDP UFG (Brasil)',
    description: 'Repositório Dataverse de dados de pesquisa da Universidade Federal de Goiás.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufg_rdp_dv',
  },
  {
    id: 'ext_search_lattesdata_dv',
    name: 'Buscador LattesData CNPq (Brasil)',
    description: 'Repositório Dataverse oficial de dados científicos do CNPq (LattesData).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'lattesdata_dv',
  },
  {
    id: 'ext_search_ifto_br',
    name: 'Buscador RI IFTO (Brasil)',
    description: 'Repositório institucional DSpace 7 do Instituto Federal do Tocantins.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ifto_br',
  },
  {
    id: 'ext_search_iris_paho',
    name: 'Buscador IRIS OPAS/OMS (Brasil/Américas)',
    description: 'Repositório institucional DSpace 7 da Organização Pan-Americana da Saúde (OPAS/OMS).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'iris_paho',
  },
  {
    id: 'ext_search_udesc_br',
    name: 'Buscador RI UDESC (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade do Estado de Santa Catarina.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udesc_br',
  },
  {
    id: 'ext_search_inep_riep_br',
    name: 'Buscador RIEP INEP (Brasil)',
    description: 'Repositório Institucional de Estudos e Pesquisas Educacionais (DSpace 8) do INEP.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'inep_riep_br',
  },
  {
    id: 'ext_search_usb_co',
    name: 'Buscador BD USB (Colômbia)',
    description: 'Biblioteca digital DSpace 7 da Universidad de San Buenaventura (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'usb_co',
  },
  {
    id: 'ext_search_uniatlantico_co',
    name: 'Buscador RI Uniatlántico (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad del Atlántico (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uniatlantico_co',
  },
  {
    id: 'ext_search_ubi_pt',
    name: 'Buscador uBibliorum UBI (Portugal)',
    description: 'Repositório institucional DSpace 7 da Universidade da Beira Interior (Portugal).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ubi_pt',
  },
  {
    id: 'ext_search_ipleiria_pt',
    name: 'Buscador IC-Online IPLeiria (Portugal)',
    description: 'Repositório institucional DSpace 7 do Politécnico de Leiria (Portugal).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ipleiria_pt',
  },
  {
    id: 'ext_search_up_mz',
    name: 'Buscador RI UP Maputo (Moçambique)',
    description: 'Repositório institucional DSpace 7 da Universidade Pedagógica de Maputo (CPLP).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'up_mz',
  },
  {
    id: 'ext_search_unbosque_co',
    name: 'Buscador RI Univ. El Bosque (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad El Bosque (saúde e ciências).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unbosque_co',
  },
  {
    id: 'ext_search_unicordoba_co',
    name: 'Buscador RI Univ. de Córdoba (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad de Córdoba (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unicordoba_co',
  },
  {
    id: 'ext_search_ut_co',
    name: 'Buscador RI Univ. del Tolima (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad del Tolima (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ut_co',
  },
  {
    id: 'ext_search_ucn_co',
    name: 'Buscador RI UCN (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Fundación Universitaria Católica del Norte.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucn_co',
  },
  {
    id: 'ext_search_ucaldas_co',
    name: 'Buscador RI Univ. de Caldas (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad de Caldas (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucaldas_co',
  },
  {
    id: 'ext_search_cgu_br',
    name: 'Buscador Base de Conhecimento CGU (Brasil)',
    description: 'Base de conhecimento institucional DSpace 7 da Controladoria-Geral da União (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cgu_br',
  },
  {
    id: 'ext_search_esp_mg_br',
    name: 'Buscador RI ESP-MG (Brasil)',
    description: 'Repositório institucional DSpace 7 da Escola de Saúde Pública de Minas Gerais (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'esp_mg_br',
  },
  {
    id: 'ext_search_unfv_pe',
    name: 'Buscador RI UNFV (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional Federico Villarreal (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unfv_pe',
  },
  {
    id: 'ext_search_upeu_pe',
    name: 'Buscador RI UPeU (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Peruana Unión (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'upeu_pe',
  },
  {
    id: 'ext_search_unap_pe',
    name: 'Buscador RI UNAP Puno (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional del Altiplano (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unap_pe',
  },
  {
    id: 'ext_search_unjbg_pe',
    name: 'Buscador RI UNJBG Tacna (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional Jorge Basadre Grohmann (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unjbg_pe',
  },
  {
    id: 'ext_search_unc_pe',
    name: 'Buscador RI UNC Cajamarca (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional de Cajamarca (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unc_pe',
  },
  {
    id: 'ext_search_uss_cl',
    name: 'Buscador RI USS (Chile)',
    description: 'Repositório institucional DSpace 7 da Universidad San Sebastián (Chile).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uss_cl',
  },
  {
    id: 'ext_search_unsch_pe',
    name: 'Buscador RI UNSCH Ayacucho (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional de San Cristóbal de Huamanga (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unsch_pe',
  },
  {
    id: 'ext_search_rpsico_ar',
    name: 'Buscador RPSico UNMdP (Argentina)',
    description: 'Repositório temático DSpace 7 da Facultad de Psicología da Universidad Nacional de Mar del Plata (Argentina).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'rpsico_ar',
  },
  {
    id: 'ext_search_unamad_pe',
    name: 'Buscador RI UNAMAD (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional Amazónica de Madre de Dios (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unamad_pe',
  },
  {
    id: 'ext_search_unj_pe',
    name: 'Buscador RI UNJ Jaén (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional de Jaén (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unj_pe',
  },
  {
    id: 'ext_search_trt3_br',
    name: 'Buscador BD TRT-3 (Brasil)',
    description: 'Biblioteca digital DSpace 7 do Tribunal Regional do Trabalho da 3ª Região — Minas Gerais (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'trt3_br',
  },
  {
    id: 'ext_search_camara_br',
    name: 'Buscador BD Câmara dos Deputados (Brasil)',
    description: 'Biblioteca digital DSpace 7 da Câmara dos Deputados (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'camara_br',
  },
  {
    id: 'ext_search_umng_co',
    name: 'Buscador RI UMNG (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad Militar Nueva Granada (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'umng_co',
  },
  {
    id: 'ext_search_iteso_mx',
    name: 'Buscador REI ITESO (México)',
    description: 'Repositório institucional DSpace 7 do Instituto Tecnológico y de Estudios Superiores de Occidente (México).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'iteso_mx',
  },
  {
    id: 'ext_search_utem_cl',
    name: 'Buscador RI UTEM (Chile)',
    description: 'Repositório institucional DSpace 7 da Universidad Tecnológica Metropolitana (Chile).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'utem_cl',
  },
  {
    id: 'ext_search_unica_pe',
    name: 'Buscador RI UNICA Ica (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional San Luis Gonzaga (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unica_pe',
  },
  {
    id: 'ext_search_elpoli_co',
    name: 'Buscador RI El Poli (Colômbia)',
    description: 'Repositório institucional DSpace 7 do Politécnico Colombiano Jaime Isaza Cadavid (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'elpoli_co',
  },
  {
    id: 'ext_search_udca_co',
    name: 'Buscador RI U.D.C.A (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad de Ciencias Aplicadas y Ambientales (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udca_co',
  },
  {
    id: 'ext_search_usco_co',
    name: 'Buscador RI USCO (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad Surcolombiana (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'usco_co',
  },
  {
    id: 'ext_search_unamba_pe',
    name: 'Buscador RI UNAMBA Apurímac (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional Micaela Bastidas de Apurímac (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unamba_pe',
  },
  {
    id: 'ext_search_udh_pe',
    name: 'Buscador RI UDH Huánuco (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad de Huánuco (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udh_pe',
  },
  {
    id: 'ext_search_unju_ar',
    name: 'Buscador RI UNJu Jujuy (Argentina)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional de Jujuy (Argentina).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unju_ar',
  },
  {
    id: 'ext_search_ufam_br',
    name: 'Buscador RIU UFAM (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Federal do Amazonas (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufam_br',
  },
  {
    id: 'ext_search_uea_br',
    name: 'Buscador RI UEA (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade do Estado do Amazonas (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uea_br',
  },
  {
    id: 'ext_search_uemasul_br',
    name: 'Buscador RI UEMASUL (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Estadual da Região Tocantina do Maranhão (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uemasul_br',
  },
  {
    id: 'ext_search_ucp_co',
    name: 'Buscador RI UCP Pereira (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad Católica de Pereira (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucp_co',
  },
  {
    id: 'ext_search_ces_co',
    name: 'Buscador RI CES Medellín (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad CES (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ces_co',
  },
  {
    id: 'ext_search_umariana_co',
    name: 'Buscador RI Univ. Mariana (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad Mariana (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'umariana_co',
  },
  {
    id: 'ext_search_ean_co',
    name: 'Buscador RI Univ. EAN (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad EAN (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ean_co',
  },
  {
    id: 'ext_search_uniquindio_co',
    name: 'Buscador BD Uniquindío (Colômbia)',
    description: 'Biblioteca digital DSpace 7 da Universidad del Quindío (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uniquindio_co',
  },
  {
    id: 'ext_search_unibague_co',
    name: 'Buscador RI Unibagué (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad de Ibagué (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unibague_co',
  },
  {
    id: 'ext_search_untumbes_pe',
    name: 'Buscador RI UNTumbes (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional de Tumbes (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'untumbes_pe',
  },
  {
    id: 'ext_search_ucundinamarca_co',
    name: 'Buscador RI UCundinamarca (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad de Cundinamarca (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucundinamarca_co',
  },
  {
    id: 'ext_search_uwiener_pe',
    name: 'Buscador RI Univ. Wiener (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Privada Norbert Wiener (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uwiener_pe',
  },
  {
    id: 'ext_search_pmgo_br',
    name: 'Buscador DSpace PMGO (Brasil)',
    description: 'Repositório institucional DSpace 7 da Polícia Militar do Estado de Goiás (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'pmgo_br',
  },
  {
    id: 'ext_search_cmmg_br',
    name: 'Buscador RI CMMG (Brasil)',
    description: 'Repositório institucional DSpace 7 da Faculdade Ciências Médicas de Minas Gerais (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cmmg_br',
  },
  {
    id: 'ext_search_ucacue_ec',
    name: 'Buscador RI UCACUE (Equador)',
    description: 'Repositório institucional DSpace 7 da Universidad Católica de Cuenca (Equador).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucacue_ec',
  },
  {
    id: 'ext_search_uah_cl',
    name: 'Buscador RI UAH (Chile)',
    description: 'Repositório institucional DSpace 7 da Universidad Alberto Hurtado (Chile).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uah_cl',
  },
  {
    id: 'ext_search_uabc_mx',
    name: 'Buscador RI UABC (México)',
    description: 'Repositório institucional DSpace 7 da Universidad Autónoma de Baja California (México).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uabc_mx',
  },
  {
    id: 'ext_search_up_mx',
    name: 'Buscador Scripta UP (México)',
    description: 'Repositório institucional DSpace 7 da Universidad Panamericana (México).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'up_mx',
  },
  {
    id: 'ext_search_uarm_pe',
    name: 'Buscador RI UARM (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Antonio Ruiz de Montoya (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uarm_pe',
  },
  {
    id: 'ext_search_uv_mx',
    name: 'Buscador CDigital UV (México)',
    description: 'Coleção digital DSpace 7 da Universidad Veracruzana (México).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uv_mx',
  },
  {
    id: 'ext_search_udem_mx',
    name: 'Buscador RI UDEM (México)',
    description: 'Repositório institucional DSpace 7 da Universidad de Monterrey (México).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udem_mx',
  },
  {
    id: 'ext_search_ibero_mx',
    name: 'Buscador RI IBERO (México)',
    description: 'Repositório institucional DSpace 7 da Universidad Iberoamericana Ciudad de México.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ibero_mx',
  },
  {
    id: 'ext_search_utn_cr',
    name: 'Buscador RI UTN (Costa Rica)',
    description: 'Repositório institucional DSpace 7 da Universidad Técnica Nacional (Costa Rica).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'utn_cr',
  },
  {
    id: 'ext_search_uniclaretiana_co',
    name: 'Buscador RI Uniclaretiana (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Fundación Universitaria Claretiana (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uniclaretiana_co',
  },
  {
    id: 'ext_search_ufsj_br',
    name: 'Buscador RI UFSJ (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Federal de São João del-Rei (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufsj_br',
  },
  {
    id: 'ext_search_unifal_br',
    name: 'Buscador RI UNIFAL-MG (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Federal de Alfenas (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unifal_br',
  },
  {
    id: 'ext_search_urosario_co',
    name: 'Buscador RI Univ. del Rosario (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad del Rosario (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'urosario_co',
  },
  {
    id: 'ext_search_udec_cl',
    name: 'Buscador RI UdeC (Chile)',
    description: 'Repositório institucional DSpace 7 da Universidad de Concepción (Chile).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udec_cl',
  },
  {
    id: 'ext_search_unas_pe',
    name: 'Buscador RI UNAS (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional Agraria de la Selva (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unas_pe',
  },
  {
    id: 'ext_search_ujat_mx',
    name: 'Buscador RI UJAT (México)',
    description: 'Repositório institucional DSpace 7 da Universidad Juárez Autónoma de Tabasco (México).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ujat_mx',
  },
  {
    id: 'ext_search_uft_cl',
    name: 'Buscador RI UFT (Chile)',
    description: 'Repositório institucional DSpace 7 da Universidad Finis Terrae (Chile).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uft_cl',
  },
  {
    id: 'ext_search_uvm_cl',
    name: 'Buscador RI UVM (Chile)',
    description: 'Repositório institucional DSpace 7 da Universidad Viña del Mar (Chile).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uvm_cl',
  },
  {
    id: 'ext_search_unlz_ar',
    name: 'Buscador RI UNLZ (Argentina)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional de Lomas de Zamora (Argentina).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unlz_ar',
  },
  {
    id: 'ext_search_unah_pe',
    name: 'Buscador RI UNAH (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional Autónoma de Huanta (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unah_pe',
  },
  {
    id: 'ext_search_unse_ar',
    name: 'Buscador RI UNSE (Argentina)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional de Santiago del Estero (Argentina).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unse_ar',
  },
  {
    id: 'ext_search_ucentral_cl',
    name: 'Buscador RI UCentral (Chile)',
    description: 'Repositório institucional DSpace 7 da Universidad Central de Chile.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucentral_cl',
  },
  {
    id: 'ext_search_uji_es',
    name: 'Buscador Repositori UJI (Espanha)',
    description: 'Repositório institucional DSpace 7 da Universitat Jaume I (Espanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uji_es',
  },
  {
    id: 'ext_search_upct_es',
    name: 'Buscador RI UPCT (Espanha)',
    description: 'Repositório institucional DSpace 7 da Universidad Politécnica de Cartagena (Espanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'upct_es',
  },
  {
    id: 'ext_search_unileon_es',
    name: 'Buscador BULERIA ULE (Espanha)',
    description: 'Repositório institucional DSpace 7 da Universidad de León (Espanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unileon_es',
  },
  {
    id: 'ext_search_uct_pe',
    name: 'Buscador RI UCT (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Católica de Trujillo (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uct_pe',
  },
  {
    id: 'ext_search_umh_es',
    name: 'Buscador RI UMH (Espanha)',
    description: 'Repositório institucional DSpace 7 da Universidad Miguel Hernández de Elche (Espanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'umh_es',
  },
  {
    id: 'ext_search_zamorano_hn',
    name: 'Buscador BD Zamorano (Honduras)',
    description: 'Biblioteca digital DSpace 7 da Universidad Zamorano (Honduras).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'zamorano_hn',
  },
  {
    id: 'ext_search_unae_ec',
    name: 'Buscador RI UNAE (Equador)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional de Educación (Equador).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unae_ec',
  },
  {
    id: 'ext_search_uees_ec',
    name: 'Buscador RI UEES (Equador)',
    description: 'Repositório institucional DSpace 7 da Universidad Espíritu Santo (Equador).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uees_ec',
  },
  {
    id: 'ext_search_ort_uy',
    name: 'Buscador RAD ORT (Uruguai)',
    description: 'Repositório acadêmico DSpace 7 da Universidad ORT Uruguay (Uruguai).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ort_uy',
  },
  {
    id: 'ext_search_ucjc_es',
    name: 'Buscador RI UCJC (Espanha)',
    description: 'Repositório institucional DSpace 7 da Universidad Camilo José Cela (Espanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucjc_es',
  },
  {
    id: 'ext_search_upec_ec',
    name: 'Buscador RI UPEC (Equador)',
    description: 'Repositório institucional DSpace 7 da Universidad Politécnica Estatal del Carchi (Equador).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'upec_ec',
  },
  {
    id: 'ext_search_unaj_pe',
    name: 'Buscador RI UNAJ (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional de Juliaca (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unaj_pe',
  },
  {
    id: 'ext_search_alicia_pe',
    name: 'Buscador ALICIA CONCYTEC (Peru)',
    description: 'Agregador nacional VuFind de ciência aberta do Peru (CONCYTEC — mais de 210 mil registros).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'alicia_pe',
  },
  {
    id: 'ext_search_rraae_ec',
    name: 'Buscador RRAAE CEDIA (Equador)',
    description: 'Rede nacional VuFind de repositórios de acesso aberto do Equador (CEDIA — mais de 128 mil registros).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'rraae_ec',
  },
  {
    id: 'ext_search_duzce_tr',
    name: 'Buscador Düzce Open Access (Turquia)',
    description: 'Repositório institucional DSpace 7 da Düzce University (Turquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'duzce_tr',
  },
  {
    id: 'ext_search_helsinki_fi',
    name: 'Buscador HELDA Helsinki (Finlândia)',
    description: 'Repositório institucional DSpace 7 da Universidade de Helsinque (Finlândia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'helsinki_fi',
  },
  {
    id: 'ext_search_gatech_us',
    name: 'Buscador SMARTech Georgia Tech (EUA)',
    description: 'Repositório institucional DSpace 7 do Georgia Institute of Technology (EUA).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'gatech_us',
  },
  {
    id: 'ext_search_suny_us',
    name: 'Buscador SOAR SUNY (EUA)',
    description: 'Repositório institucional DSpace 7 da State University of New York (EUA).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'suny_us',
  },
  {
    id: 'ext_search_usherbrooke_ca',
    name: 'Buscador Savoirs UdeS (Canadá)',
    description: 'Repositório institucional DSpace 7 da Université de Sherbrooke (Canadá).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'usherbrooke_ca',
  },
  {
    id: 'ext_search_kastamonu_tr',
    name: 'Buscador Kastamonu Open Access (Turquia)',
    description: 'Repositório institucional DSpace 7 da Kastamonu University (Turquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'kastamonu_tr',
  },
  {
    id: 'ext_search_sua_tz',
    name: 'Buscador SUAIRE (Tanzânia)',
    description: 'Repositório institucional DSpace 7 da Sokoine University of Agriculture (Tanzânia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'sua_tz',
  },
  {
    id: 'ext_search_ege_tr',
    name: 'Buscador Ege Open Access (Turquia)',
    description: 'Repositório institucional DSpace 7 da Ege University (Turquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ege_tr',
  },
  {
    id: 'ext_search_baskent_tr',
    name: 'Buscador Başkent Open Access (Turquia)',
    description: 'Repositório institucional DSpace 7 da Başkent University (Turquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'baskent_tr',
  },
  {
    id: 'ext_search_karabuk_tr',
    name: 'Buscador Karabük Open Access (Turquia)',
    description: 'Repositório institucional DSpace 7 da Karabük University (Turquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'karabuk_tr',
  },
  {
    id: 'ext_search_up_br',
    name: 'Buscador RI Universidade Positivo (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Positivo (Curitiba, PR, Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'up_br',
  },
  {
    id: 'ext_search_cgspace_global',
    name: 'Buscador CGSpace CGIAR (Internacional)',
    description: 'Repositório científico global DSpace 7 do CGIAR para pesquisa agrícola e sustentabilidade (117 mil+ registros).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cgspace_global',
  },
  {
    id: 'ext_search_necmettin_tr',
    name: 'Buscador Necmettin Erbakan Open Access (Turquia)',
    description: 'Repositório institucional DSpace 7 da Necmettin Erbakan University (Turquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'necmettin_tr',
  },
  {
    id: 'ext_search_une_pe',
    name: 'Buscador RI UNE La Cantuta (Peru)',
    description: 'Repositório institucional DSpace 7 da Universidad Nacional de Educación Enrique Guzmán y Valle (Peru).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'une_pe',
  },
  {
    id: 'ext_search_ufs_za',
    name: 'Buscador KovsieScholar UFS (África do Sul)',
    description: 'Repositório institucional DSpace 7 da University of the Free State (África do Sul).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufs_za',
  },
  {
    id: 'ext_search_utadeo_co',
    name: 'Buscador Expeditio UTadeo (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad Jorge Tadeo Lozano (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'utadeo_co',
  },
  {
    id: 'ext_search_uan_co',
    name: 'Buscador RI UAN (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad Antonio Nariño (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uan_co',
  },
  {
    id: 'ext_search_ugc_co',
    name: 'Buscador RI UGC (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Universidad La Gran Colombia (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ugc_co',
  },
  {
    id: 'ext_search_poligran_co',
    name: 'Buscador Alejandría PoliGran (Colômbia)',
    description: 'Repositório institucional DSpace 7 do Politécnico Grancolombiano (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'poligran_co',
  },
  {
    id: 'ext_search_kent_tr',
    name: 'Buscador İstanbul Kent Open Access (Turquia)',
    description: 'Repositório institucional DSpace 7 da İstanbul Kent University (Turquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'kent_tr',
  },
  {
    id: 'ext_search_unimayor_co',
    name: 'Buscador RI Unimayor Cauca (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Institución Universitaria Colegio Mayor del Cauca (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unimayor_co',
  },
  {
    id: 'ext_search_ucn_cl',
    name: 'Buscador RI UCN (Chile)',
    description: 'Repositório institucional DSpace 7 da Universidad Católica del Norte (Chile).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ucn_cl',
  },
  {
    id: 'ext_search_ufv_locus_br',
    name: 'Buscador LOCUS UFV (Brasil)',
    description: 'Repositório institucional DSpace 7 da Universidade Federal de Viçosa (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ufv_locus_br',
  },
  {
    id: 'ext_search_sibdi_ucr_cr',
    name: 'Buscador SIBDI UCR (Costa Rica)',
    description: 'Repositório institucional DSpace 7 do Sistema de Bibliotecas da Universidad de Costa Rica (Costa Rica).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'sibdi_ucr_cr',
  },
  {
    id: 'ext_search_uja_es',
    name: 'Buscador CREA UJA (Espanha)',
    description: 'Repositório institucional DSpace 7 da Universidad de Jaén (Espanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uja_es',
  },
  {
    id: 'ext_search_nu_kz',
    name: 'Buscador NUR Nazarbayev Univ. (Cazaquistão)',
    description: 'Repositório institucional DSpace 7 da Nazarbayev University (Cazaquistão).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nu_kz',
  },
  {
    id: 'ext_search_gelisim_tr',
    name: 'Buscador İstanbul Gelişim Open Access (Turquia)',
    description: 'Repositório institucional DSpace 7 da İstanbul Gelişim Üniversitesi (Turquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'gelisim_tr',
  },
  {
    id: 'ext_search_umecit_pa',
    name: 'Buscador RI UMECIT (Panamá)',
    description: 'Repositório institucional DSpace 7 da Universidad Metropolitana de Educación, Ciencia y Tecnología (Panamá).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'umecit_pa',
  },
  {
    id: 'ext_search_ulacit_cr',
    name: 'Buscador RI ULACIT (Costa Rica)',
    description: 'Repositório institucional DSpace 7 da Universidad Latinoamericana de Ciencia y Tecnología (Costa Rica).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ulacit_cr',
  },
  {
    id: 'ext_search_lasallista_co',
    name: 'Buscador RI Unilasallista (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Corporación Universitaria Lasallista (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'lasallista_co',
  },
  {
    id: 'ext_search_udb_sv',
    name: 'Buscador RD UDB (El Salvador)',
    description: 'Repositório digital DSpace 7 da Universidad Don Bosco (El Salvador).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udb_sv',
  },
  {
    id: 'ext_search_fenerbahce_tr',
    name: 'Buscador Fenerbahçe Univ. Open Access (Turquia)',
    description: 'Repositório institucional DSpace 7 da Fenerbahçe Üniversitesi (Turquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'fenerbahce_tr',
  },
  {
    id: 'ext_search_unac_co',
    name: 'Buscador RI UNAC (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Corporación Universitaria Adventista (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unac_co',
  },
  {
    id: 'ext_search_uamerica_co',
    name: 'Buscador RI UAmérica (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Fundación Universidad de América (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uamerica_co',
  },
  {
    id: 'ext_search_missouri_us',
    name: 'Buscador MOspace Univ. of Missouri (EUA)',
    description: 'Repositório institucional DSpace 7 da University of Missouri System (EUA).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'missouri_us',
  },
  {
    id: 'ext_search_acu_au',
    name: 'Buscador ACU Research Bank (Austrália)',
    description: 'Repositório institucional DSpace 7 da Australian Catholic University (Austrália).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'acu_au',
  },
  {
    id: 'ext_search_iica_org',
    name: 'Buscador RI IICA (Américas)',
    description: 'Repositório institucional DSpace 7 do Instituto Interamericano de Cooperação para a Agricultura (Américas).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'iica_org',
  },
  {
    id: 'ext_search_tu_darmstadt_de',
    name: 'Buscador TUprints TU Darmstadt (Alemanha)',
    description: 'Repositório institucional DSpace 7 da Technische Universität Darmstadt (Alemanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'tu_darmstadt_de',
  },
  {
    id: 'ext_search_radboud_theses_nl',
    name: 'Buscador Radboud Univ. Theses (Países Baixos)',
    description: 'Repositório de teses e dissertações DSpace 7 da Radboud University (Países Baixos).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'radboud_theses_nl',
  },
  {
    id: 'ext_search_cimmyt_org',
    name: 'Buscador CIMMYT Repository (Internacional)',
    description: 'Repositório institucional DSpace 7 do International Maize and Wheat Improvement Center (CGIAR).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cimmyt_org',
  },
  {
    id: 'ext_search_viu_ca',
    name: 'Buscador VIURRSpace (Canadá)',
    description: 'Repositório institucional DSpace 7 da Vancouver Island University (Canadá).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'viu_ca',
  },
  {
    id: 'ext_search_ouc_cy',
    name: 'Buscador Kypseli OUC (Chipre)',
    description: 'Repositório institucional DSpace 7 da Open University of Cyprus (Chipre).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ouc_cy',
  },
  {
    id: 'ext_search_lakehead_ca',
    name: 'Buscador Knowledge Commons Lakehead (Canadá)',
    description: 'Repositório institucional DSpace 7 da Lakehead University (Canadá).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'lakehead_ca',
  },
  {
    id: 'ext_search_uop_gr',
    name: 'Buscador Amitos UoP (Grécia)',
    description: 'Repositório institucional DSpace 7 da University of Peloponnese (Grécia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uop_gr',
  },
  {
    id: 'ext_search_unimeta_co',
    name: 'Buscador RI Unimeta (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Corporación Universitaria del Meta (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unimeta_co',
  },
  {
    id: 'ext_search_kapadokya_tr',
    name: 'Buscador Kapadokya Open Access (Turquia)',
    description: 'Repositório institucional DSpace 7 da Kapadokya Üniversitesi (Turquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'kapadokya_tr',
  },
  {
    id: 'ext_search_ticaret_tr',
    name: 'Buscador İstanbul Ticaret Open Access (Turquia)',
    description: 'Repositório institucional DSpace 7 da İstanbul Ticaret Üniversitesi (Turquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ticaret_tr',
  },
  {
    id: 'ext_search_uminho_pt_dv',
    name: 'Buscador DataRepositorium UMinho (Portugal)',
    description: 'Repositório Dataverse de dados de pesquisa da Universidade do Minho (Portugal, lusófono).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uminho_pt_dv',
  },
  {
    id: 'ext_search_epfl_ch',
    name: 'Buscador Infoscience EPFL (Suíça)',
    description: 'Repositório institucional DSpace 7 da École Polytechnique Fédérale de Lausanne (Suíça).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'epfl_ch',
  },
  {
    id: 'ext_search_aalto_fi',
    name: 'Buscador Aaltodoc Aalto (Finlândia)',
    description: 'Repositório institucional DSpace 7 da Aalto University (Finlândia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'aalto_fi',
  },
  {
    id: 'ext_search_utb_ec',
    name: 'Buscador DSpace UTB (Equador)',
    description: 'Repositório institucional DSpace 7 da Universidad Técnica de Babahoyo (Equador).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'utb_ec',
  },
  {
    id: 'ext_search_utc_ec',
    name: 'Buscador RI UTC (Equador)',
    description: 'Repositório institucional DSpace 7 da Universidad Técnica de Cotopaxi (Equador).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'utc_ec',
  },
  {
    id: 'ext_search_upse_ec',
    name: 'Buscador RI UPSE (Equador)',
    description: 'Repositório institucional DSpace 7 da Universidad Estatal Península de Santa Elena (Equador).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'upse_ec',
  },
  {
    id: 'ext_search_uclv_cu',
    name: 'Buscador DSpace UCLV (Cuba)',
    description: 'Repositório institucional DSpace 7 da Universidad Central Marta Abreu de Las Villas (Cuba).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uclv_cu',
  },
  {
    id: 'ext_search_ueb_ec',
    name: 'Buscador DSpace UEB (Equador)',
    description: 'Repositório institucional DSpace 7 da Universidad Estatal de Bolívar (Equador).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ueb_ec',
  },
  {
    id: 'ext_search_unitec_hn',
    name: 'Buscador RI UNITEC (Honduras)',
    description: 'Repositório institucional DSpace 7 da Universidad Tecnológica Centroamericana (Honduras).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unitec_hn',
  },
  {
    id: 'ext_search_fuc_co',
    name: 'Buscador RI FUCS (Colômbia)',
    description: 'Repositório institucional DSpace 7 da Fundación Universitaria de Ciencias de la Salud (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'fuc_co',
  },
  {
    id: 'ext_search_hsu_de',
    name: 'Buscador OpenHSU (Alemanha)',
    description: 'Repositório institucional DSpace 7 da Helmut-Schmidt-Universität (Hamburgo, Alemanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'hsu_de',
  },
  {
    id: 'ext_search_ibict_pesq_br_dv',
    name: 'Buscador IBICT Repositório de Pesquisas (Brasil)',
    description: 'Repositório Dataverse de dados de pesquisas científicas do IBICT (Brasil).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ibict_pesq_br_dv',
  },
  {
    id: 'ext_search_redcol_co_vf',
    name: 'Buscador RedCol Minciencias (Colômbia)',
    description: 'Agregador nacional VuFind da Red Colombiana de Información Científica (Minciencias, Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'redcol_co_vf',
  },
  {
    id: 'ext_search_arp_hu_dv',
    name: 'Buscador ARP Research Data (Hungria)',
    description: 'Repositório Dataverse nacional ARP (HUN-REN / Hungria) com dezenas de milhares de conjuntos de dados.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'arp_hu_dv',
  },
  {
    id: 'ext_search_caltech_authors_us_inv',
    name: 'Buscador CaltechAUTHORS (EUA)',
    description: 'Repositório institucional InvenioRDM do California Institute of Technology (EUA).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'caltech_authors_us_inv',
  },
  {
    id: 'ext_search_uchicago_us_inv',
    name: 'Buscador Knowledge@UChicago (EUA)',
    description: 'Repositório institucional InvenioRDM da University of Chicago (EUA).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uchicago_us_inv',
  },
  {
    id: 'ext_search_tudodata_de_dv',
    name: 'Buscador TUDOdata TU Dortmund (Alemanha)',
    description: 'Repositório Dataverse de dados de pesquisa da Technische Universität Dortmund (Alemanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'tudodata_de_dv',
  },
  {
    id: 'ext_search_berkeley_us_dv',
    name: 'Buscador UC Berkeley Library Dataverse (EUA)',
    description: 'Repositório Dataverse de dados de pesquisa da University of California, Berkeley (EUA).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'berkeley_us_dv',
  },
  {
    id: 'ext_search_trr170_de_dv',
    name: 'Buscador TRR170-DB Planetary Data (Alemanha)',
    description: 'Repositório Dataverse de dados planetários e geofísicos TRR170-DB (Alemanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'trr170_de_dv',
  },
  {
    id: 'ext_search_uliege_be_dv',
    name: 'Buscador ULiège Open Data (Bélgica)',
    description: 'Repositório Dataverse de dados abertos da Université de Liège (Bélgica).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uliege_be_dv',
  },
  {
    id: 'ext_search_muenster_de_inv',
    name: 'Buscador DataStore Münster (Alemanha)',
    description: 'Repositório InvenioRDM de dados de pesquisa da Universität Münster (Alemanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'muenster_de_inv',
  },
  {
    id: 'ext_search_unive_it_dv',
    name: 'Buscador Ca’ Foscari Venezia Datarepository (Itália)',
    description: 'Repositório Dataverse da Università Ca’ Foscari Venezia (Itália).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unive_it_dv',
  },
  {
    id: 'ext_search_cesa_co_dv',
    name: 'Buscador CESA Datos Académicos (Colômbia)',
    description: 'Repositório Dataverse de dados acadêmicos do Colegio de Estudios Superiores de Administración (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cesa_co_dv',
  },
  {
    id: 'ext_search_oasisbr_vf',
    name: 'Buscador Oasisbr IBICT (Brasil)',
    description: 'Portal brasileiro de publicações e dados científicos em acesso aberto (VuFind nacional, IBICT) com centenas de milhares de registros.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'oasisbr_vf',
  },
  {
    id: 'ext_search_rogue_scholar_inv',
    name: 'Buscador Rogue Scholar (Internacional)',
    description: 'Arquivo científico InvenioRDM de blogs e comunicações acadêmicas em acesso aberto com DOI.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'rogue_scholar_inv',
  },
  {
    id: 'ext_search_cern_repo_inv',
    name: 'Buscador CERN Scientific Repository (Suíça)',
    description: 'Repositório institucional InvenioRDM do CERN com artigos, relatórios e publicações científicas.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'cern_repo_inv',
  },
  {
    id: 'ext_search_icimod_himaldoc_inv',
    name: 'Buscador HIMALDOC ICIMOD (Internacional)',
    description: 'Repositório InvenioRDM do International Centre for Integrated Mountain Development (clima e desenvolvimento sustentável).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'icimod_himaldoc_inv',
  },
  {
    id: 'ext_search_hcommons_works_inv',
    name: 'Buscador Knowledge Commons Works (Internacional)',
    description: 'Repositório multidisciplinar InvenioRDM de comunicação acadêmica aberta (Humanities & Knowledge Commons).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'hcommons_works_inv',
  },
  {
    id: 'ext_search_unesco_openscience_inv',
    name: 'Buscador UNESCO Open Science (Internacional)',
    description: 'Repositório InvenioRDM de publicações e recursos da iniciativa de Ciência Aberta da UNESCO.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'unesco_openscience_inv',
  },
  {
    id: 'ext_search_materialscloud_ch_inv',
    name: 'Buscador Materials Cloud Archive (Suíça)',
    description: 'Repositório InvenioRDM moderado de dados de ciência computacional dos materiais (Suíça).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'materialscloud_ch_inv',
  },
  {
    id: 'ext_search_taltech_ee_inv',
    name: 'Buscador TalTech Data Repository (Estônia)',
    description: 'Repositório InvenioRDM de dados de pesquisa da Tallinn University of Technology (Estônia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'taltech_ee_inv',
  },
  {
    id: 'ext_search_bollandianum_be_inv',
    name: 'Buscador Museum Bollandianum (Bélgica)',
    description: 'Repositório InvenioRDM de estudos históricos e humanidades do Museum Bollandianum (Bélgica).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'bollandianum_be_inv',
  },
  {
    id: 'ext_search_msdlive_us_inv',
    name: 'Buscador MSD-LIVE DOE (EUA)',
    description: 'Repositório InvenioRDM de dados multissetoriais e ambientais financiado pelo U.S. Department of Energy.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'msdlive_us_inv',
  },
  {
    id: 'ext_search_bamberg_de_inv',
    name: 'Buscador FD-Repo Uni Bamberg (Alemanha)',
    description: 'Repositório InvenioRDM de dados de pesquisa da Universität Bamberg (Alemanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'bamberg_de_inv',
  },
  {
    id: 'ext_search_kth_se_inv',
    name: 'Buscador KTH Data Repository (Suécia)',
    description: 'Repositório InvenioRDM de dados de pesquisa do KTH Royal Institute of Technology (Suécia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'kth_se_inv',
  },
  {
    id: 'ext_search_griffith_au',
    name: 'Buscador Griffith Research Repository (Austrália)',
    description: 'Repositório DSpace de artigos, teses e dados da Griffith University (Austrália).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'griffith_au',
  },
  {
    id: 'ext_search_aperta_tr_inv',
    name: 'Buscador Aperta Turkey Open Archive (Turquia)',
    description: 'Repositório nacional aberto InvenioRDM do TÜBİTAK ULAKBİM (Turquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'aperta_tr_inv',
  },
  {
    id: 'ext_search_loar_dk',
    name: 'Buscador LOAR Royal Danish Library (Dinamarca)',
    description: 'Arquivo aberto institucional DSpace da Biblioteca Real Dinamarquesa (Dinamarca).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'loar_dk',
  },
  {
    id: 'ext_search_iochem_es',
    name: 'Buscador ioChem-BD (Espanha)',
    description: 'Repositório DSpace de química computacional e dados moleculares (ICIQ/Espanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'iochem_es',
  },
  {
    id: 'ext_search_berd_nfdi_de_inv',
    name: 'Buscador BERD@NFDI Data Portal (Alemanha)',
    description: 'Portal InvenioRDM de dados em negócios, economia e ciências relacionadas (Alemanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'berd_nfdi_de_inv',
  },
  {
    id: 'ext_search_ebp_inp_pl',
    name: 'Buscador e-Biblioteka Prawnicza PAN (Polônia)',
    description: 'Biblioteca jurídica digital DSpace do Instituto de Ciências Jurídicas da PAN (Polônia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'ebp_inp_pl',
  },
  {
    id: 'ext_search_eosc_cz_inv',
    name: 'Buscador EOSC CZ Data Repository (Tchéquia)',
    description: 'Repositório nacional InvenioRDM de dados científicos da iniciativa EOSC CZ (Tchéquia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'eosc_cz_inv',
  },
  {
    id: 'ext_search_uibk_at_inv',
    name: 'Buscador Universität Innsbruck Research Data (Áustria)',
    description: 'Repositório InvenioRDM de dados de pesquisa da Universidade de Innsbruck (Áustria).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uibk_at_inv',
  },
  {
    id: 'ext_search_usm_data_my',
    name: 'Buscador OpenData@USM (Malásia)',
    description: 'Repositório DSpace de dados abertos de pesquisa da Universiti Sains Malaysia (Malásia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'usm_data_my',
  },
  {
    id: 'ext_search_clarin_pl_ds',
    name: 'Buscador CLARIN-PL (Polônia)',
    description: 'Repositório DSpace de recursos linguísticos e humanidades digitais da Polônia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'clarin_pl_ds',
  },
  {
    id: 'ext_search_uvci_ci_inv',
    name: 'Buscador UVCI Côte d’Ivoire (Costa do Marfim)',
    description: 'Biblioteca digital InvenioRDM da Université Virtuelle de Côte d’Ivoire.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uvci_ci_inv',
  },
  {
    id: 'ext_search_uist_mk_ds',
    name: 'Buscador UIST Digital Repository (Macedônia do Norte)',
    description: 'Repositório institucional DSpace da University of Information Science and Technology (Ohrid).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uist_mk_ds',
  },
  {
    id: 'ext_search_clarin_it_ds',
    name: 'Buscador ILC-CNR CLARIN-IT (Itália)',
    description: 'Repositório DSpace de recursos linguísticos e humanidades digitais do CNR-ILC (Itália).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'clarin_it_ds',
  },
  {
    id: 'ext_search_hhu_data_de_ds',
    name: 'Buscador HHU ResearchData (Alemanha)',
    description: 'Repositório DSpace de dados de pesquisa da Heinrich Heine University Düsseldorf (Alemanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'hhu_data_de_ds',
  },
  {
    id: 'ext_search_oedatarep_it_inv',
    name: 'Buscador OEDataRep INGV (Itália)',
    description: 'Repositório InvenioRDM de dados geofísicos e vulcanológicos do INGV Osservatorio Etneo (Itália).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'oedatarep_it_inv',
  },
  {
    id: 'ext_search_freidata_de_inv',
    name: 'Buscador FreiData Uni Freiburg (Alemanha)',
    description: 'Repositório InvenioRDM de dados científicos da Universidade de Freiburg (Alemanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'freidata_de_inv',
  },
  {
    id: 'ext_search_clarin_lt_ds',
    name: 'Buscador CLARIN-LT (Lituânia)',
    description: 'Repositório DSpace de recursos linguísticos e corpora digitais da Lituânia.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'clarin_lt_ds',
  },
  {
    id: 'ext_search_nurdata_kz_ds',
    name: 'Buscador NU Research Data Repository (Cazaquistão)',
    description: 'Repositório DSpace de dados de pesquisa da Nazarbayev University (Cazaquistão).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nurdata_kz_ds',
  },
  {
    id: 'ext_search_nfdi4plants_de_inv',
    name: 'Buscador ARChive NFDI4Plants (Alemanha)',
    description: 'Repositório InvenioRDM de dados de biologia vegetal do consórcio NFDI4Plants (Alemanha).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nfdi4plants_de_inv',
  },
  {
    id: 'ext_search_udec_cl_dv',
    name: 'Buscador UdeC Datos Investigación (Chile)',
    description: 'Portal Dataverse de dados científicos da Universidad de Concepción (Chile).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udec_cl_dv',
  },
  {
    id: 'ext_search_usc_us_dv',
    name: 'Buscador USC Dataverse (EUA)',
    description: 'Repositório Dataverse de dados de pesquisa da University of Southern California (EUA).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'usc_us_dv',
  },
  {
    id: 'ext_search_javeriana_co_dv',
    name: 'Buscador Javeriana Datos Investigación (Colômbia)',
    description: 'Portal Dataverse de dados de pesquisa da Pontificia Universidad Javeriana (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'javeriana_co_dv',
  },
  {
    id: 'ext_search_clarin_dk_ds',
    name: 'Buscador CLARIN-DK-UCPH (Dinamarca)',
    description: 'Repositório DSpace de recursos linguísticos da Universidade de Copenhague (Dinamarca).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'clarin_dk_ds',
  },
  {
    id: 'ext_search_udistrital_co_dv',
    name: 'Buscador UDistrital Datos Investigación (Colômbia)',
    description: 'Portal Dataverse de dados de pesquisa da Universidad Distrital Francisco José de Caldas (Colômbia).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'udistrital_co_dv',
  },
  {
    id: 'ext_search_istex_fr',
    name: 'Buscador ISTEX CNRS (França)',
    description: 'Acervo científico multidisciplinar do CNRS com dezenas de milhões de artigos e livros acadêmicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'istex_fr',
  },
  {
    id: 'ext_search_obis_marine',
    name: 'Buscador OBIS Ocean Biodiversity (UNESCO/IOC)',
    description: 'Sistema global de informações sobre biodiversidade marinha e conjuntos de dados oceânicos.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'obis_marine',
  },
  {
    id: 'ext_search_nih_reporter_us',
    name: 'Buscador NIH RePORTER (EUA)',
    description: 'Base oficial de projetos de pesquisa biomédica financiados pelo National Institutes of Health.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nih_reporter_us',
  },
  {
    id: 'ext_search_reactome_pw',
    name: 'Buscador Reactome Pathway Database',
    description: 'Base curada e revisada por pares de vias biológicas e moleculares (EMBL-EBI / OICR / NYU).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'reactome_pw',
  },
  {
    id: 'ext_search_europe_pmc_ppr',
    name: 'Buscador Europe PMC Preprints (Europa)',
    description: 'Preprints biomédicos e interdisciplinares indexados no Europe PMC (SRC:PPR).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'europe_pmc_ppr',
  },
  {
    id: 'ext_search_data_europa_eu',
    name: 'Buscador data.europa.eu (União Europeia)',
    description: 'Portal oficial europeu de dados abertos com títulos multilíngues incluindo português.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'data_europa_eu',
  },
  {
    id: 'ext_search_openreview_ml',
    name: 'Buscador OpenReview (IA / ML)',
    description: 'Artigos revisados por pares de conferências e periódicos de aprendizado de máquina e IA.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'openreview_ml',
  },
  {
    id: 'ext_search_hf_papers_ai',
    name: 'Buscador Hugging Face Papers (IA)',
    description: 'Artigos científicos recentes de inteligência artificial indexados no Hugging Face Papers.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'hf_papers_ai',
  },
  {
    id: 'ext_search_nsf_awards_us',
    name: 'Buscador NSF Awards (EUA)',
    description: 'Projetos e bolsas científicas financiadas pela National Science Foundation (EUA).',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'nsf_awards_us',
  },
  {
    id: 'ext_search_uniprot_lit_eu',
    name: 'Buscador UniProt Literature (EMBL-EBI / SIB)',
    description: 'Citações científicas curadas em biologia molecular e proteômica do UniProt.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'uniprot_lit_eu',
  },
  {
    id: 'ext_search_rcsb_pdb',
    name: 'Buscador RCSB Protein Data Bank',
    description: 'Publicações primárias e estruturas macromoleculares do Protein Data Bank.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'rcsb_pdb',
  },
  {
    id: 'ext_search_gutendex_books',
    name: 'Buscador Gutendex / Project Gutenberg',
    description: 'Obras científicas clássicas e livros de domínio público em acesso aberto.',
    version: '1.0.0',
    category: 'search-engine',
    required: false,
    defaultEnabled: true,
    repoMode: 'gutendex_books',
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
    userManagementApp: {},
    untrustedArticles: [],
    updatedAt: new Date().toISOString(),
  };
}
