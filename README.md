# Biblioteca Científica — WazzimaGiygg Acadêmico
 
Portal científico de acesso livre e gratuito do ecossistema **WazzimaGiygg** ([cientifico.wazzimagiygg.com](https://cientifico.wazzimagiygg.com)) para busca federada, leitura, publicação, importação bibliográfica e geração de citações acadêmicas em múltiplos formatos.
 
---
 
## Principais Funcionalidades
 
### 1. Busca Unificada em Tempo Real (`WAD.08.1AY.01`)
Pesquise no acervo local (Firestore) e em fontes científicas externas em uma única consulta, com os resultados exibidos conforme cada fonte responde. Há **108 extensões de busca**, que o administrador pode ativar ou desativar. As fontes incluem artigos, preprints, teses, livros, conjuntos de dados e ensaios clínicos, e pode haver sobreposição entre elas. Parte das consultas depende do servidor (`server.ts`).
 
<details>
<summary>Lista das 108 fontes</summary>
 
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
- Registro modular de extensões ativáveis e desativáveis pelo administrador.
- **Gate de Inicialização Estrita**: quando ativo, o portal valida o carregamento das extensões essenciais antes de liberar a interface.
- **Buscador `robots.txt` (`ext_robots_txt`)**: consulta regras de rastreamento, *sitemaps* e políticas de indexação de domínios acadêmicos e do próprio portal (`/robots.txt` e `/sitemap.xml`).
- **Proteção de Links Externos (`ext_link_guard`)**: prefixa links externos com URL de saída configurável (padrão `https://wazzimagiygg.com/rv/?uid=`) ou permite desativar o redirecionamento no painel admin.
 
### 5. Aparência & Temas Globais (`ext_theme_switcher`)
Temas completos aplicáveis na hora — e salvos globalmente na nuvem pelo administrador para todos os visitantes ao entrar no site:
- **Modos padrão**: Modo Claro, Modo Escuro e Modo Sépia Editorial
- **Sistemas retrô**: Windows 95, Windows XP e Windows ME
- **Temáticos**: Google, Wikidiota — Wikiomite Foundation (tema sátira/paródia) e Stardew Valley
 
### 6. Painel do Administrador Centralizado (`WAD.08.H0.01`)
Centraliza no mesmo painel:
- Controle de todas as extensões e diagnóstico de boot
- Execução dos robôs anti-duplicatas e saneamento do banco de dados
- Importadores do Google Acadêmico e repositórios externos
- Configuração global de tema padrão, fonte inicial de busca, URL de saída e limites por repositório
- Histórico de atualizações do ciclo `WAD.08`
 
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
| `POST` | `/api/scholar/detect-url` | Extrai metadados acadêmicos (`citation_*`) a partir de uma URL científica |
| `POST` | `/api/scholar/search` | Consulta resultados do Google Acadêmico com proteção contra bloqueios |
| `POST` | `/api/repos/arxiv` | Consulta pre-prints no feed Atom do arXiv |
| `POST` | `/api/repos/{fonte}` | Proxies para outros repositórios (50 rotas além do arXiv) |
| `GET` | `/robots.txt` | Regras de indexação do portal |
| `GET` | `/sitemap.xml` | Mapa de URLs públicas do portal |
| `POST` | `/api/robots/search` | Consulta e analisa arquivos `robots.txt` e *sitemaps* de sites científicos |
| `GET` / `POST` | `/api/system/settings` | Persistência auxiliar local de configurações administrativas (autenticada) |
 
> Em implantações estáticas (como `cientifico.wazzimagiygg.com`), as configurações globais de tema e extensões utilizam diretamente o Firestore (`articlesdoc/wad08-system-config`), mantendo o portal funcional mesmo sem o servidor Express.
 
