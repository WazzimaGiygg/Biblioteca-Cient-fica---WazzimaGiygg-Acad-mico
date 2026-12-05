import type { Locale } from '../types/academico';

export interface TranslationTree {
  header: {
    title: string;
    subtitle: string;
    home: string;
    articles: string;
    privacy: string;
  };
  nav: {
    login: string;
    logout: string;
    profile: string;
    visitor: string;
  };
  banner: {
    title: string;
    subtitle: string;
  };
  stats: {
    articles: string;
    authors: string;
    views: string;
    lastUpdate: string;
  };
  search: {
    placeholder: string;
    button: string;
    types: Record<string, string>;
    languages: Record<string, string>;
    sort: Record<string, string>;
    applyFilters: string;
  };
  filters: {
    title: string;
    year: string;
    yearFrom: string;
    yearTo: string;
    status: string;
    statusPublished: string;
    statusDraft: string;
    keywords: string;
    apply: string;
    clear: string;
  };
  articles: {
    noResults: string;
    loading: string;
    error: string;
    count: string;
    notFound: string;
    authors: string;
    students: string;
    unknownAuthor: string;
    views: string;
    abstract: string;
    content: string;
    status: string;
    draft: string;
  };
  actions: {
    view: string;
    cite: string;
    edit: string;
    readMore: string;
    copy: string;
    close: string;
    share: string;
    print: string;
    backToLibrary: string;
  };
  modals: {
    citation: {
      title: string;
      abnt: string;
      apa: string;
      vancouver: string;
      mla: string;
      chicago: string;
      ieee: string;
      harvard: string;
      bibtex: string;
      ris: string;
      downloadBibtex: string;
      downloadRis: string;
      allFormats: string;
      copySuccess: string;
    };
    login: {
      title: string;
      registerTitle: string;
      google: string;
      or: string;
      email: string;
      password: string;
      submit: string;
      registerSubmit: string;
      register: string;
      backToLogin: string;
      error: string;
      passwordMin: string;
      registerSuccess: string;
    };
    quickview: {
      title: string;
    };
  };
  notifications: {
    title: string;
    empty: string;
    markAllRead: string;
    new: string;
  };
  cookie: {
    title: string;
    message: string;
    privacy: string;
    essential: string;
    analytics: string;
    advertising: string;
    acceptAll: string;
    rejectAll: string;
    customize: string;
    saved: string;
    accepted: string;
    rejected: string;
  };
  banned: {
    title: string;
    message: string;
    reason: string;
    defaultReason: string;
    logout: string;
  };
  admin: {
    newArticle: string;
    adminBadge: string;
    bannedBadge: string;
  };
  footer: {
    donation: string;
    desktop: string;
    lgpd: string;
    marcoCivil: string;
    ticket: string;
    products: string;
    account: string;
    copyright: string;
  };
  reader: {
    docInfo: string;
    doiUid: string;
    type: string;
    language: string;
    publishedAt: string;
    originalUrl: string;
    access: string;
    sources: string;
    keywords: string;
    notFoundTitle: string;
    notFoundDesc: string;
    notSpecifiedTitle: string;
    notSpecifiedDesc: string;
    shareCopied: string;
  };
  editor: {
    addTitle: string;
    editTitle: string;
    statusLabel: string;
    publishedOption: string;
    draftOption: string;
    titleLabel: string;
    titlePlaceholder: string;
    languageLabel: string;
    typeLabel: string;
    selectPlaceholder: string;
    urlLabel: string;
    urlHelp: string;
    abstractLabel: string;
    abstractPlaceholder: string;
    authorsSection: string;
    authorPlaceholder: string;
    addAuthor: string;
    studentsSection: string;
    studentPlaceholder: string;
    addStudent: string;
    contentLabel: string;
    contentPlaceholder: string;
    sourcesLabel: string;
    sourcesPlaceholder: string;
    sourcesHelp: string;
    citationLabel: string;
    citationPlaceholder: string;
    citationHelp: string;
    linksTitle: string;
    uidLabel: string;
    publicLinkLabel: string;
    copyLink: string;
    openLink: string;
    preview: string;
    cancel: string;
    save: string;
    saving: string;
    loadingArticle: string;
    unauthorized: string;
    loginRequired: string;
    confirmCancel: string;
  };
  status: {
    published: string;
    draft: string;
  };
}

export const translations: Record<Locale, TranslationTree> = {
  'pt-BR': {
    header: {
      title: 'WazzimaGiygg',
      subtitle: 'Acadêmico · Biblioteca Científica',
      home: 'Início',
      articles: 'Artigos',
      privacy: 'Privacidade e LGPD',
    },
    nav: {
      login: 'Entrar',
      logout: 'Sair',
      profile: 'Perfil',
      visitor: 'Visitante',
    },
    banner: {
      title: 'Biblioteca Científica WazzimaGiygg',
      subtitle: 'Artigos científicos, revisões, monografias, dissertações e teses — Acesso livre e gratuito',
    },
    stats: {
      articles: 'Artigos Publicados',
      authors: 'Pesquisadores',
      views: 'Visualizações',
      lastUpdate: 'Última atualização',
    },
    search: {
      placeholder: 'Pesquisar por título, autor, palavras-chave...',
      button: 'Buscar',
      types: {
        all: 'Todos os tipos',
        cientifico: 'Artigo Científico',
        revisao: 'Revisão Bibliográfica',
        monografia: 'Monografia',
        dissertacao: 'Dissertação',
        tese: 'Tese',
        noticia: 'Notícia',
        tutorial: 'Tutorial',
        editorial: 'Editorial',
        opiniao: 'Opinião',
        entrevista: 'Entrevista',
      },
      languages: {
        all: 'Todos os idiomas',
        'pt-BR': 'Português',
        'en-US': 'English',
        'es-ES': 'Español',
      },
      sort: {
        recent: 'Mais recentes primeiro',
        oldest: 'Mais antigos primeiro',
        title: 'Título (A-Z)',
        views: 'Mais visualizados',
      },
      applyFilters: 'Aplicar Filtros',
    },
    filters: {
      title: 'Filtros Avançados',
      year: 'Ano de publicação',
      yearFrom: 'De',
      yearTo: 'Até',
      status: 'Status',
      statusPublished: 'Publicados',
      statusDraft: 'Rascunhos',
      keywords: 'Palavras-chave populares',
      apply: 'Aplicar Filtros',
      clear: 'Limpar filtros',
    },
    articles: {
      noResults: 'Nenhum artigo encontrado',
      loading: 'Carregando artigos...',
      error: 'Erro ao carregar artigos',
      count: '{{count}} artigo(s) encontrado(s)',
      notFound: 'Tente ajustar seus filtros ou buscar por outros termos.',
      authors: 'Autores',
      students: 'Orientandos',
      unknownAuthor: 'Autor não informado',
      views: 'visualizações',
      abstract: 'Resumo',
      content: 'Conteúdo',
      status: 'Status',
      draft: 'Rascunho',
    },
    actions: {
      view: 'Visualizar',
      cite: 'Como Citar',
      edit: 'Editar',
      readMore: 'Ler Artigo Completo',
      copy: 'Copiar Citação',
      close: 'Fechar',
      share: 'Compartilhar',
      print: 'Imprimir',
      backToLibrary: 'Voltar para a biblioteca',
    },
    modals: {
      citation: {
        title: 'Como Citar este Artigo',
        abnt: 'ABNT (NBR 6023)',
        apa: 'APA (7ª edição)',
        vancouver: 'Vancouver (ICMJE)',
        mla: 'MLA (9ª edição)',
        chicago: 'Chicago (17ª edição)',
        ieee: 'IEEE',
        harvard: 'Harvard',
        bibtex: 'BibTeX (.bib)',
        ris: 'RIS (Zotero / Mendeley / EndNote)',
        downloadBibtex: 'Baixar .bib',
        downloadRis: 'Baixar .ris',
        allFormats: 'Ver todos os formatos',
        copySuccess: 'Citação copiada para a área de transferência!',
      },
      login: {
        title: 'Entrar na sua conta',
        registerTitle: 'Criar nova conta',
        google: 'Continuar com Google',
        or: 'ou',
        email: 'E-mail',
        password: 'Senha',
        submit: 'Entrar com e-mail',
        registerSubmit: 'Criar conta',
        register: 'Criar nova conta',
        backToLogin: 'Já tenho uma conta',
        error: 'Erro ao fazer login',
        passwordMin: 'A senha deve ter pelo menos 6 caracteres.',
        registerSuccess: 'Conta criada com sucesso!',
      },
      quickview: {
        title: 'Artigo',
      },
    },
    notifications: {
      title: 'Notificações',
      empty: 'Nenhuma notificação',
      markAllRead: 'Marcar todas como lidas',
      new: 'Notificação',
    },
    cookie: {
      title: 'Nós usamos cookies',
      message:
        'Este site utiliza cookies para melhorar sua experiência, analisar tráfego e exibir anúncios personalizados. Ao continuar navegando, você concorda com nossa ',
      privacy: 'Política de Privacidade',
      essential: 'Essenciais (obrigatórios)',
      analytics: 'Análise de dados',
      advertising: 'Publicidade personalizada',
      acceptAll: 'Aceitar Todos',
      rejectAll: 'Recusar Todos',
      customize: 'Personalizar',
      saved: 'Suas preferências foram salvas!',
      accepted: 'Todos os cookies foram aceitos!',
      rejected: 'Cookies não essenciais foram recusados.',
    },
    banned: {
      title: 'Conta Banida',
      message: 'Sua conta foi banida permanentemente do sistema.',
      reason: 'Motivo:',
      defaultReason: 'Violação das políticas de uso',
      logout: 'Sair da conta',
    },
    admin: {
      newArticle: 'Novo Artigo',
      adminBadge: 'Admin',
      bannedBadge: 'Banido',
    },
    footer: {
      donation: 'Doação',
      desktop: 'Desktop',
      lgpd: 'LGPD',
      marcoCivil: 'Marco Civil',
      ticket: 'Ticket',
      products: 'Produtos',
      account: 'Sua conta',
      copyright: '© 2026 WazzimaGiygg Acadêmico - Biblioteca Científica Livre e Gratuita',
    },
    reader: {
      docInfo: 'Informações do Documento',
      doiUid: 'DOI/UID',
      type: 'Tipo',
      language: 'Idioma',
      publishedAt: 'Publicado em',
      originalUrl: 'URL Original',
      access: 'Acessar',
      sources: 'Fontes',
      keywords: 'Palavras-chave',
      notFoundTitle: 'Artigo não encontrado',
      notFoundDesc: 'O artigo que você está procurando pode ter sido removido ou o link pode estar incorreto.',
      notSpecifiedTitle: 'Artigo não especificado',
      notSpecifiedDesc: 'Nenhum identificador de artigo foi fornecido na URL.',
      shareCopied: 'Link copiado para compartilhar!',
    },
    editor: {
      addTitle: 'Adicionar Novo Artigo',
      editTitle: 'Editar Artigo',
      statusLabel: 'Status do Artigo',
      publishedOption: 'Publicado',
      draftOption: 'Rascunho',
      titleLabel: 'Título do Artigo',
      titlePlaceholder: 'Digite o título completo do artigo',
      languageLabel: 'Idioma',
      typeLabel: 'Tipo de Artigo',
      selectPlaceholder: 'Selecione...',
      urlLabel: 'URL do Artigo Original',
      urlHelp: 'Link para o artigo completo em PDF ou HTML externo',
      abstractLabel: 'Resumo / Descrição Curta',
      abstractPlaceholder: 'Digite um resumo do artigo (até 300 caracteres)...',
      authorsSection: 'Autores',
      authorPlaceholder: 'Nome do autor',
      addAuthor: 'Adicionar Autor',
      studentsSection: 'Discentes / Orientandos',
      studentPlaceholder: 'Nome do discente/orientando',
      addStudent: 'Adicionar Discente',
      contentLabel: 'Conteúdo do Artigo',
      contentPlaceholder: 'Digite o conteúdo completo do artigo aqui...',
      sourcesLabel: 'Fontes (separadas por vírgula)',
      sourcesPlaceholder: 'Ex: Livro X, Artigo Y, Site Z',
      sourcesHelp: 'Cite as fontes utilizadas neste artigo',
      citationLabel: 'Citação (opcional)',
      citationPlaceholder: 'Digite o texto de citação no formato ABNT, APA, etc...',
      citationHelp: 'Se deixar em branco, uma citação será gerada automaticamente',
      linksTitle: 'Links do Artigo',
      uidLabel: 'UID do Artigo',
      publicLinkLabel: 'Link Público',
      copyLink: 'Copiar Link',
      openLink: 'Visualizar',
      preview: 'Pré-visualizar',
      cancel: 'Cancelar',
      save: 'Salvar Artigo',
      saving: 'Salvando artigo...',
      loadingArticle: 'Carregando artigo...',
      unauthorized: 'Você não tem permissão de administrador para acessar esta página.',
      loginRequired: 'Faça login com uma conta de administrador para publicar ou editar artigos.',
      confirmCancel: 'Descartar alterações não salvas e voltar para os artigos?',
    },
    status: {
      published: 'Publicado',
      draft: 'Rascunho',
    },
  },
  'en-US': {
    header: {
      title: 'WazzimaGiygg',
      subtitle: 'Academic · Scientific Library',
      home: 'Home',
      articles: 'Articles',
      privacy: 'Privacy & LGPD',
    },
    nav: {
      login: 'Sign in',
      logout: 'Sign out',
      profile: 'Profile',
      visitor: 'Visitor',
    },
    banner: {
      title: 'WazzimaGiygg Scientific Library',
      subtitle: 'Scientific articles, reviews, monographs, dissertations and theses — Free and open access',
    },
    stats: {
      articles: 'Published Articles',
      authors: 'Researchers',
      views: 'Views',
      lastUpdate: 'Last update',
    },
    search: {
      placeholder: 'Search by title, author, keywords...',
      button: 'Search',
      types: {
        all: 'All types',
        cientifico: 'Scientific Article',
        revisao: 'Literature Review',
        monografia: 'Monograph',
        dissertacao: 'Dissertation',
        tese: 'Thesis',
        noticia: 'News',
        tutorial: 'Tutorial',
        editorial: 'Editorial',
        opiniao: 'Opinion',
        entrevista: 'Interview',
      },
      languages: {
        all: 'All languages',
        'pt-BR': 'Portuguese',
        'en-US': 'English',
        'es-ES': 'Spanish',
      },
      sort: {
        recent: 'Most recent first',
        oldest: 'Oldest first',
        title: 'Title (A-Z)',
        views: 'Most viewed',
      },
      applyFilters: 'Apply Filters',
    },
    filters: {
      title: 'Advanced Filters',
      year: 'Publication year',
      yearFrom: 'From',
      yearTo: 'To',
      status: 'Status',
      statusPublished: 'Published',
      statusDraft: 'Drafts',
      keywords: 'Popular keywords',
      apply: 'Apply Filters',
      clear: 'Clear filters',
    },
    articles: {
      noResults: 'No articles found',
      loading: 'Loading articles...',
      error: 'Error loading articles',
      count: '{{count}} article(s) found',
      notFound: 'Try adjusting your filters or searching with different terms.',
      authors: 'Authors',
      students: 'Students',
      unknownAuthor: 'Unknown author',
      views: 'views',
      abstract: 'Abstract',
      content: 'Content',
      status: 'Status',
      draft: 'Draft',
    },
    actions: {
      view: 'Preview',
      cite: 'How to Cite',
      edit: 'Edit',
      readMore: 'Read Full Article',
      copy: 'Copy Citation',
      close: 'Close',
      share: 'Share',
      print: 'Print',
      backToLibrary: 'Back to library',
    },
    modals: {
      citation: {
        title: 'How to Cite this Article',
        abnt: 'ABNT (NBR 6023)',
        apa: 'APA (7th edition)',
        vancouver: 'Vancouver (ICMJE)',
        mla: 'MLA (9th edition)',
        chicago: 'Chicago (17th edition)',
        ieee: 'IEEE',
        harvard: 'Harvard',
        bibtex: 'BibTeX (.bib)',
        ris: 'RIS (Zotero / Mendeley / EndNote)',
        downloadBibtex: 'Download .bib',
        downloadRis: 'Download .ris',
        allFormats: 'View all formats',
        copySuccess: 'Citation copied to clipboard!',
      },
      login: {
        title: 'Sign in to your account',
        registerTitle: 'Create new account',
        google: 'Continue with Google',
        or: 'or',
        email: 'Email',
        password: 'Password',
        submit: 'Sign in with Email',
        registerSubmit: 'Create account',
        register: 'Create new account',
        backToLogin: 'Already have an account',
        error: 'Login error',
        passwordMin: 'Password must be at least 6 characters.',
        registerSuccess: 'Account created successfully!',
      },
      quickview: {
        title: 'Article',
      },
    },
    notifications: {
      title: 'Notifications',
      empty: 'No notifications',
      markAllRead: 'Mark all as read',
      new: 'Notification',
    },
    cookie: {
      title: 'We use cookies',
      message:
        'This site uses cookies to improve your experience, analyze traffic and display personalized ads. By continuing to browse, you agree to our ',
      privacy: 'Privacy Policy',
      essential: 'Essential (required)',
      analytics: 'Data analysis',
      advertising: 'Personalized advertising',
      acceptAll: 'Accept All',
      rejectAll: 'Reject All',
      customize: 'Customize',
      saved: 'Your preferences have been saved!',
      accepted: 'All cookies have been accepted!',
      rejected: 'Non-essential cookies have been rejected.',
    },
    banned: {
      title: 'Banned Account',
      message: 'Your account has been permanently banned from the system.',
      reason: 'Reason:',
      defaultReason: 'Violation of usage policies',
      logout: 'Log out',
    },
    admin: {
      newArticle: 'New Article',
      adminBadge: 'Admin',
      bannedBadge: 'Banned',
    },
    footer: {
      donation: 'Donation',
      desktop: 'Desktop',
      lgpd: 'Privacy Policy',
      marcoCivil: 'Civil Rights',
      ticket: 'Support Ticket',
      products: 'Products',
      account: 'Your Account',
      copyright: '© 2026 WazzimaGiygg Academic - Free and Open Scientific Library',
    },
    reader: {
      docInfo: 'Document Information',
      doiUid: 'DOI/UID',
      type: 'Type',
      language: 'Language',
      publishedAt: 'Published on',
      originalUrl: 'Original URL',
      access: 'Open link',
      sources: 'Sources',
      keywords: 'Keywords',
      notFoundTitle: 'Article not found',
      notFoundDesc: 'The article you are looking for may have been removed or the link may be incorrect.',
      notSpecifiedTitle: 'Article not specified',
      notSpecifiedDesc: 'No article identifier was provided in the URL.',
      shareCopied: 'Share link copied to clipboard!',
    },
    editor: {
      addTitle: 'Add New Article',
      editTitle: 'Edit Article',
      statusLabel: 'Article Status',
      publishedOption: 'Published',
      draftOption: 'Draft',
      titleLabel: 'Article Title',
      titlePlaceholder: 'Enter the full article title',
      languageLabel: 'Language',
      typeLabel: 'Article Type',
      selectPlaceholder: 'Select...',
      urlLabel: 'Original Article URL',
      urlHelp: 'Link to full article in external PDF or HTML',
      abstractLabel: 'Abstract / Short Description',
      abstractPlaceholder: 'Enter an article abstract (up to 300 characters)...',
      authorsSection: 'Authors',
      authorPlaceholder: 'Author name',
      addAuthor: 'Add Author',
      studentsSection: 'Students / Advisees',
      studentPlaceholder: 'Student name',
      addStudent: 'Add Student',
      contentLabel: 'Article Content',
      contentPlaceholder: 'Write the full article content here...',
      sourcesLabel: 'Sources (comma separated)',
      sourcesPlaceholder: 'Ex: Book X, Article Y, Website Z',
      sourcesHelp: 'Cite the sources used in this article',
      citationLabel: 'Citation (optional)',
      citationPlaceholder: 'Enter citation text in ABNT, APA, etc...',
      citationHelp: 'If left blank, a citation will be generated automatically',
      linksTitle: 'Article Links',
      uidLabel: 'Article UID',
      publicLinkLabel: 'Public Link',
      copyLink: 'Copy Link',
      openLink: 'Open',
      preview: 'Preview',
      cancel: 'Cancel',
      save: 'Save Article',
      saving: 'Saving article...',
      loadingArticle: 'Loading article...',
      unauthorized: 'You do not have administrator permission to access this page.',
      loginRequired: 'Sign in with an administrator account to publish or edit articles.',
      confirmCancel: 'Discard unsaved changes and return to articles?',
    },
    status: {
      published: 'Published',
      draft: 'Draft',
    },
  },
  'es-ES': {
    header: {
      title: 'WazzimaGiygg',
      subtitle: 'Académico · Biblioteca Científica',
      home: 'Inicio',
      articles: 'Artículos',
      privacy: 'Privacidad y LGPD',
    },
    nav: {
      login: 'Iniciar sesión',
      logout: 'Cerrar sesión',
      profile: 'Perfil',
      visitor: 'Visitante',
    },
    banner: {
      title: 'Biblioteca Científica WazzimaGiygg',
      subtitle: 'Artículos científicos, revisiones, monografías, disertaciones y tesis — Acceso libre y gratuito',
    },
    stats: {
      articles: 'Artículos Publicados',
      authors: 'Investigadores',
      views: 'Visualizaciones',
      lastUpdate: 'Última actualización',
    },
    search: {
      placeholder: 'Buscar por título, autor, palabras clave...',
      button: 'Buscar',
      types: {
        all: 'Todos los tipos',
        cientifico: 'Artículo Científico',
        revisao: 'Revisión Bibliográfica',
        monografia: 'Monografía',
        dissertacao: 'Disertación',
        tese: 'Tesis',
        noticia: 'Noticia',
        tutorial: 'Tutorial',
        editorial: 'Editorial',
        opiniao: 'Opinión',
        entrevista: 'Entrevista',
      },
      languages: {
        all: 'Todos los idiomas',
        'pt-BR': 'Portugués',
        'en-US': 'Inglés',
        'es-ES': 'Español',
      },
      sort: {
        recent: 'Más recientes primero',
        oldest: 'Más antiguos primero',
        title: 'Título (A-Z)',
        views: 'Más vistos',
      },
      applyFilters: 'Aplicar Filtros',
    },
    filters: {
      title: 'Filtros Avanzados',
      year: 'Año de publicación',
      yearFrom: 'Desde',
      yearTo: 'Hasta',
      status: 'Estado',
      statusPublished: 'Publicados',
      statusDraft: 'Borradores',
      keywords: 'Palabras clave populares',
      apply: 'Aplicar Filtros',
      clear: 'Limpiar filtros',
    },
    articles: {
      noResults: 'No se encontraron artículos',
      loading: 'Cargando artículos...',
      error: 'Error al cargar artículos',
      count: '{{count}} artículo(s) encontrado(s)',
      notFound: 'Intente ajustar sus filtros o buscar otros términos.',
      authors: 'Autores',
      students: 'Estudiantes',
      unknownAuthor: 'Autor no informado',
      views: 'visualizaciones',
      abstract: 'Resumen',
      content: 'Contenido',
      status: 'Estado',
      draft: 'Borrador',
    },
    actions: {
      view: 'Ver',
      cite: 'Cómo Citar',
      edit: 'Editar',
      readMore: 'Leer Artículo Completo',
      copy: 'Copiar Cita',
      close: 'Cerrar',
      share: 'Compartir',
      print: 'Imprimir',
      backToLibrary: 'Volver a la biblioteca',
    },
    modals: {
      citation: {
        title: 'Cómo Citar este Artículo',
        abnt: 'ABNT (NBR 6023)',
        apa: 'APA (7ª ed.)',
        vancouver: 'Vancouver (ICMJE)',
        mla: 'MLA (9ª ed.)',
        chicago: 'Chicago (17ª ed.)',
        ieee: 'IEEE',
        harvard: 'Harvard',
        bibtex: 'BibTeX (.bib)',
        ris: 'RIS (Zotero / Mendeley / EndNote)',
        downloadBibtex: 'Descargar .bib',
        downloadRis: 'Descargar .ris',
        allFormats: 'Ver todos los formatos',
        copySuccess: '¡Cita copiada al portapapeles!',
      },
      login: {
        title: 'Iniciar sesión en tu cuenta',
        registerTitle: 'Crear nueva cuenta',
        google: 'Continuar con Google',
        or: 'o',
        email: 'Correo electrónico',
        password: 'Contraseña',
        submit: 'Iniciar sesión con correo',
        registerSubmit: 'Crear cuenta',
        register: 'Crear nueva cuenta',
        backToLogin: 'Ya tengo una cuenta',
        error: 'Error al iniciar sesión',
        passwordMin: 'La contraseña debe tener al menos 6 caracteres.',
        registerSuccess: '¡Cuenta creada exitosamente!',
      },
      quickview: {
        title: 'Artículo',
      },
    },
    notifications: {
      title: 'Notificaciones',
      empty: 'Sin notificaciones',
      markAllRead: 'Marcar todas como leídas',
      new: 'Notificación',
    },
    cookie: {
      title: 'Usamos cookies',
      message:
        'Este sitio utiliza cookies para mejorar tu experiencia, analizar tráfico y mostrar anuncios personalizados. Al continuar navegando, aceptas nuestra ',
      privacy: 'Política de Privacidad',
      essential: 'Esenciales (obligatorios)',
      analytics: 'Análisis de datos',
      advertising: 'Publicidad personalizada',
      acceptAll: 'Aceptar Todas',
      rejectAll: 'Rechazar Todas',
      customize: 'Personalizar',
      saved: '¡Tus preferencias han sido guardadas!',
      accepted: '¡Todas las cookies han sido aceptadas!',
      rejected: 'Las cookies no esenciales han sido rechazadas.',
    },
    banned: {
      title: 'Cuenta Baneada',
      message: 'Tu cuenta ha sido baneada permanentemente del sistema.',
      reason: 'Motivo:',
      defaultReason: 'Violación de las políticas de uso',
      logout: 'Cerrar sesión',
    },
    admin: {
      newArticle: 'Nuevo Artículo',
      adminBadge: 'Admin',
      bannedBadge: 'Baneado',
    },
    footer: {
      donation: 'Donación',
      desktop: 'Escritorio',
      lgpd: 'Política de Privacidad',
      marcoCivil: 'Marco Civil',
      ticket: 'Ticket de Soporte',
      products: 'Productos',
      account: 'Tu Cuenta',
      copyright: '© 2026 WazzimaGiygg Académico - Biblioteca Científica Libre y Gratuita',
    },
    reader: {
      docInfo: 'Información del Documento',
      doiUid: 'DOI/UID',
      type: 'Tipo',
      language: 'Idioma',
      publishedAt: 'Publicado el',
      originalUrl: 'URL Original',
      access: 'Acceder',
      sources: 'Fuentes',
      keywords: 'Palabras clave',
      notFoundTitle: 'Artículo no encontrado',
      notFoundDesc: 'El artículo que buscas puede haber sido eliminado o el enlace puede ser incorrecto.',
      notSpecifiedTitle: 'Artículo no especificado',
      notSpecifiedDesc: 'No se proporcionó ningún identificador de artículo en la URL.',
      shareCopied: '¡Enlace copiado para compartir!',
    },
    editor: {
      addTitle: 'Agregar Nuevo Artículo',
      editTitle: 'Editar Artículo',
      statusLabel: 'Estado del Artículo',
      publishedOption: 'Publicado',
      draftOption: 'Borrador',
      titleLabel: 'Título del Artículo',
      titlePlaceholder: 'Ingresa el título completo del artículo',
      languageLabel: 'Idioma',
      typeLabel: 'Tipo de Artículo',
      selectPlaceholder: 'Seleccionar...',
      urlLabel: 'URL del Artículo Original',
      urlHelp: 'Enlace al artículo completo en PDF o HTML externo',
      abstractLabel: 'Resumen / Descripción Corta',
      abstractPlaceholder: 'Escribe un resumen del artículo (hasta 300 caracteres)...',
      authorsSection: 'Autores',
      authorPlaceholder: 'Nombre del autor',
      addAuthor: 'Agregar Autor',
      studentsSection: 'Estudiantes / Asesorados',
      studentPlaceholder: 'Nombre del estudiante',
      addStudent: 'Agregar Estudiante',
      contentLabel: 'Contenido del Artículo',
      contentPlaceholder: 'Escribe el contenido completo del artículo aquí...',
      sourcesLabel: 'Fuentes (separadas por coma)',
      sourcesPlaceholder: 'Ej: Libro X, Artículo Y, Sitio Z',
      sourcesHelp: 'Cita las fuentes utilizadas en este artículo',
      citationLabel: 'Cita (opcional)',
      citationPlaceholder: 'Escribe el texto de la cita en formato ABNT, APA, etc...',
      citationHelp: 'Si se deja en blanco, se generará una cita automáticamente',
      linksTitle: 'Enlaces del Artículo',
      uidLabel: 'UID del Artículo',
      publicLinkLabel: 'Enlace Público',
      copyLink: 'Copiar Enlace',
      openLink: 'Ver',
      preview: 'Vista previa',
      cancel: 'Cancelar',
      save: 'Guardar Artículo',
      saving: 'Guardando artículo...',
      loadingArticle: 'Cargando artículo...',
      unauthorized: 'No tienes permiso de administrador para acceder a esta página.',
      loginRequired: 'Inicia sesión con una cuenta de administrador para publicar o editar artículos.',
      confirmCancel: '¿Descartar cambios no guardados y volver a los artículos?',
    },
    status: {
      published: 'Publicado',
      draft: 'Borrador',
    },
  },
};
