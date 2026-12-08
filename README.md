# Biblioteca Científica — WazzimaGiygg Acadêmico

Portal científico de acesso livre e gratuito do ecossistema **WazzimaGiygg** ([cientifico.wazzimagiygg.com](https://cientifico.wazzimagiygg.com)) para busca federada, leitura, publicação, importação bibliográfica e geração de citações acadêmicas em múltiplos formatos.

---

## Principais Funcionalidades

### 1. Busca Unificada em Tempo Real (`WAD.08.1AY.01`)
Pesquise simultaneamente em até **10 repositórios científicos externos** além do acervo local no Firestore, exibindo os resultados progressivamente conforme cada fonte responde:
- **Google Acadêmico** (`ext_search_scholar`)
- **SciELO** (`ext_search_scielo`)
- **OpenAlex — 250M+ trabalhos** (`ext_search_openalex`)
- **Europe PMC / PubMed** (`ext_search_epmc`)
- **DOAJ Open Access** (`ext_search_doaj`)
- **Crossref DOI** (`ext_search_crossref`)
- **arXiv Pre-prints** (`ext_search_arxiv`)
- **Zenodo / CERN OpenAIRE** (`ext_search_zenodo`)
- **PLOS Open Science** (`ext_search_plos`)
- **HAL Science Ouverte** (`ext_search_hal`)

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
- **Node.js** 20+ (ou superior) e **npm**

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
| `npm run start` | Executa o servidor de produção (`server.ts`) servindo os arquivos compilados |
| `npm run preview` | Pré-visualiza o build estático gerado pelo Vite |
| `npm run lint` | Executa verificação estática de tipos TypeScript (`tsc --noEmit`) |

---

## Rotas de API do Servidor (`server.ts`)

| Método | Rota | Finalidade |
| --- | --- | --- |
| `POST` | `/api/scholar/detect-url` | Extrai metadados acadêmicos (`citation_*`) a partir de uma URL científica |
| `POST` | `/api/scholar/search` | Consulta resultados do Google Acadêmico com proteção contra bloqueios |
| `POST` | `/api/repos/arxiv` | Consulta pre-prints no feed Atom do arXiv |
| `GET` | `/robots.txt` | Regras de indexação do portal |
| `GET` | `/sitemap.xml` | Mapa de URLs públicas do portal |
| `POST` | `/api/robots/search` | Consulta e analisa arquivos `robots.txt` e *sitemaps* de sites científicos |
| `GET` / `POST` | `/api/system/settings` | Persistência auxiliar local de configurações administrativas (autenticada) |

> Em implantações estáticas (como `cientifico.wazzimagiygg.com`), as configurações globais de tema e extensões utilizam diretamente o Firestore (`articlesdoc/wad08-system-config`), mantendo o portal funcional mesmo sem o servidor Express.
