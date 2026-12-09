export type AppearanceTheme =
  | 'light'
  | 'dark'
  | 'sepia'
  | 'win95'
  | 'winxp'
  | 'winme'
  | 'google'
  | 'wikidiota'
  | 'stardew'
  | 'maintenance';

export interface ThemeOptionMeta {
  id: AppearanceTheme;
  label: string;
  subtitle: string;
  desc: string;
  group: 'padrao' | 'retro' | 'tematico' | 'sistema';
  swatchBg: string;
  swatchHeader: string;
  swatchAccent: string;
  swatchText: string;
}

export const ALL_THEME_OPTIONS: ThemeOptionMeta[] = [
  {
    id: 'light',
    label: 'Modo Claro (Padrão)',
    subtitle: 'WazzimaGiygg Clássico',
    desc: 'Fundo claro de alto contraste para leitura científica diurna.',
    group: 'padrao',
    swatchBg: '#f8f9fa',
    swatchHeader: '#1a5f7a',
    swatchAccent: '#2c7da0',
    swatchText: '#1e293b',
  },
  {
    id: 'dark',
    label: 'Modo Escuro',
    subtitle: 'Leitura Noturna',
    desc: 'Superfícies escuras suaves para leitura confortável à noite.',
    group: 'padrao',
    swatchBg: '#0b0f17',
    swatchHeader: '#16213e',
    swatchAccent: '#61a5c2',
    swatchText: '#f1f5f9',
  },
  {
    id: 'sepia',
    label: 'Modo Sépia Editorial',
    subtitle: 'Papel Clássico',
    desc: 'Tom de papel clássico para leitura prolongada de artigos.',
    group: 'padrao',
    swatchBg: '#f4ecd8',
    swatchHeader: '#6e4e2e',
    swatchAccent: '#8c6239',
    swatchText: '#3b2f20',
  },
  {
    id: 'win95',
    label: 'Windows 95',
    subtitle: 'Desktop Clássico 1995',
    desc: 'Área de trabalho teal (#008080), janelas cinza 3D com bordas chanfradas e barra azul marinho.',
    group: 'retro',
    swatchBg: '#c0c0c0',
    swatchHeader: '#000080',
    swatchAccent: '#008080',
    swatchText: '#000000',
  },
  {
    id: 'winxp',
    label: 'Windows XP',
    subtitle: 'Luna Blue & Bliss',
    desc: 'Estilo Luna bege, barras em azul royal XP brilhante e botões em verde Iniciar.',
    group: 'retro',
    swatchBg: '#ece9d8',
    swatchHeader: '#0053ee',
    swatchAccent: '#3c9a2e',
    swatchText: '#0f172a',
  },
  {
    id: 'winme',
    label: 'Windows ME',
    subtitle: 'Millennium Edition 2000',
    desc: 'Cinza pedra metálico clássico dos anos 2000 com gradientes azul-aço e janelas nítidas.',
    group: 'retro',
    swatchBg: '#d4d0c8',
    swatchHeader: '#0a246a',
    swatchAccent: '#3a6ea5',
    swatchText: '#111827',
  },
  {
    id: 'google',
    label: 'Google',
    subtitle: 'Busca Limpa & Minimalista',
    desc: 'Branco puro, cartões nítidos com sombra leve, azul Google (#1a73e8) e faixa multicolorida.',
    group: 'tematico',
    swatchBg: '#ffffff',
    swatchHeader: '#1a73e8',
    swatchAccent: '#34a853',
    swatchText: '#202124',
  },
  {
    id: 'wikidiota',
    label: 'Wikidiota — Wikiomite Foundation',
    subtitle: 'Tema Sátira & Paródia',
    desc: 'Paródia satírica de enciclopédia livre da Wikiomite Foundation, com serifas clássicas e links azuis.',
    group: 'tematico',
    swatchBg: '#f6f6f6',
    swatchHeader: '#eaecf0',
    swatchAccent: '#0645ad',
    swatchText: '#202122',
  },
  {
    id: 'stardew',
    label: 'Stardew Valley',
    subtitle: 'Vila Pelicanos & Pergaminho',
    desc: 'Molduras de madeira dourada, pergaminho aconchegante, verde campestre e entalhes rústicos.',
    group: 'tematico',
    swatchBg: '#fff3d1',
    swatchHeader: '#8b4513',
    swatchAccent: '#4d8c3a',
    swatchText: '#3e1f0d',
  },
  {
    id: 'maintenance',
    label: 'Modo Manutenção',
    subtitle: 'Acesso Restrito ao Admin (Google)',
    desc: 'Coloca o portal em manutenção para visitantes e contas comuns; acesso liberado apenas ao Administrador via Login Google.',
    group: 'sistema',
    swatchBg: '#fef3c7',
    swatchHeader: '#1e293b',
    swatchAccent: '#d97706',
    swatchText: '#78350f',
  },
];

export function isValidAppearanceTheme(value: unknown): value is AppearanceTheme {
  return (
    value === 'light' ||
    value === 'dark' ||
    value === 'sepia' ||
    value === 'win95' ||
    value === 'winxp' ||
    value === 'winme' ||
    value === 'google' ||
    value === 'wikidiota' ||
    value === 'stardew' ||
    value === 'maintenance'
  );
}
