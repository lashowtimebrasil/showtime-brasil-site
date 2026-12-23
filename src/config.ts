// Tudo que o Pedro pode precisar trocar fica aqui. Campo vazio = item some do site.

export const SITE = {
  nome: 'Showtime Brasil',
  slogan: 'A casa da Lakernation no Brasil',
  descricao:
    'Notícias, agenda em horário de Brasília, placar ao vivo e a história do Los Angeles Lakers, em português. A casa da Lakernation no Brasil.',
  // Endereço final do site. Também em astro.config.mjs (variável SITE_URL).
  url: String(import.meta.env.SITE || 'https://www.showtimebrasil.com').replace(/\/$/, ''),
  idioma: 'pt-BR',
  fuso: 'America/Sao_Paulo',
  autorPadrao: 'Showtime Brasil',
  // E-mail de contato (privacidade, mídia kit). Grátis pelo Cloudflare Email Routing, que repassa para o seu Gmail
  // (README, passo 3). Só deixe preenchido depois de ligar o encaminhamento.
  email: 'contato@showtimebrasil.com',

  // @ das redes, confirmados pelo Pedro em 21/12/2026, depois da troca de nomes.
  xUsuario: 'showtime_brasil',
  redes: {
    youtube: 'https://www.youtube.com/@Showtime_Brasil',
    instagram: 'https://www.instagram.com/showtimebrasil.ofc/',
    x: 'https://x.com/showtime_brasil',
    tiktok: 'https://www.tiktok.com/@showtimebrasil.ofc',
    // Spotify: cole entre as crases o link do programa ou o código "Incorporar" do Spotify.
    spotify: `https://open.spotify.com/show/7601jmOIZRFvdJZEtOckDg`,
    // Canal do WhatsApp: não usamos (decisão de 20/12). Só os grupos abaixo.
  },

  // Canal do YouTube: a Action descobre sozinha o canal pelo link "youtube" acima e busca os
  // últimos vídeos (feed público do YouTube, sem chave nem custo). Só preencha aqui o código
  // "UC..." do canal se a descoberta falhar (YouTube Studio → Configurações → Canal → Configurações avançadas).
  youtubeCanalId: 'UCyQXb220abh1MZ09AT_gbMg', // canal @Showtime_Brasil (21/12/2026)

  // Grupos do WhatsApp (o Pedro vai mandar os links). Vazio = some do site.
  whatsappGrupo: 'https://chat.whatsapp.com/IYGaN6ZDmFFGrOiy620uWX', // grupo do Showtime Brasil
  laBrazucasWhatsapp: 'https://chat.whatsapp.com/I8DuR7QDvuCBiWUJ8GMU3S', // a "portinha" do LA Brazucas: link discreto no rodapé e em /links

  // Google AdSense. Enquanto 'cliente' estiver vazio, nenhum anúncio nem script é carregado
  // (em modo de desenvolvimento aparecem caixas tracejadas mostrando onde os anúncios entram).
  // Cole entre as crases o código que o AdSense mostrar (o <script> inteiro serve) ou só o "ca-pub-...".
  // O site monta sozinho o script em todas as páginas, a meta tag de verificação e o ads.txt.
  adsense: {
    cliente: ``,
    // Blocos de anúncio (opcional, depois da aprovação): cole o código de cada bloco ou só o número.
    // Com os "Anúncios automáticos" ligados no AdSense, pode deixar todos vazios.
    slots: {
      topo: ``,
      meioDaPagina: ``,
      artigo: ``,
      lateral: ``,
      rodape: ``,
    },
  },

  // Google Analytics: cole entre as crases o código que começa com "G-" (ou o <script> inteiro que o Google mostrar).
  // Vazio = sem Analytics e sem aviso de cookies. Com o código, o aviso aparece e o Analytics só liga para quem aceitar.
  analytics: `G-LLTHJGYRDL`,

  // Google Search Console: cole entre as crases a meta tag (opção "Tag HTML") ou só o código.
  // Se verificar pelo DNS do Cloudflare (opção "Domínio"), deixe vazio.
  googleVerificacao: ``,

  // Transmissão no Brasil quando não houver nada em src/data/tv-brasil.json.
  tvPadrao: 'NBA League Pass',
};

// ---------- Colar sem medo ----------
// Os campos abaixo aceitam o código do jeito que o Google, o Spotify ou o YouTube entregam:
// o site tira dele só o que precisa.

// AdSense: aceita "ca-pub-123...", "pub-123..." ou o <script> inteiro que o AdSense mostra.
const pub = SITE.adsense.cliente.match(/pub-\d{10,20}/)?.[0];
SITE.adsense.cliente = pub ? `ca-${pub}` : '';
// Blocos de anúncio: aceita o número do bloco ou o código inteiro do bloco (o data-ad-slot).
for (const k of Object.keys(SITE.adsense.slots) as (keyof typeof SITE.adsense.slots)[]) {
  const v = SITE.adsense.slots[k];
  SITE.adsense.slots[k] = v.match(/data-ad-slot="(\d+)"/)?.[1] || v.match(/^\s*(\d{6,})\s*$/)?.[1] || '';
}
// Spotify: aceita o link do programa, o link de compartilhar ou o código "Incorporar" (iframe).
const idSpotify = SITE.redes.spotify.match(/spotify\.com\/(?:intl-[a-z-]+\/)?(?:embed\/)?show\/([A-Za-z0-9]+)/)?.[1];
if (idSpotify) SITE.redes.spotify = `https://open.spotify.com/show/${idSpotify}`;
// Analytics: aceita só o código "G-..." ou o <script> inteiro.
SITE.analytics = SITE.analytics.match(/\bG-[A-Z0-9]{6,}\b/)?.[0] || '';
// Search Console: aceita só o código ou a meta tag inteira.
SITE.googleVerificacao = SITE.googleVerificacao.match(/content="([^"]+)"/)?.[1] || SITE.googleVerificacao.trim();

export const NAV = [
  { href: '/', texto: 'Início' },
  { href: '/noticias/', texto: 'Notícias' },
  { href: '/analises/', texto: 'Análises' },
  { href: '/artigos/', texto: 'Artigos' },
  { href: '/jogos/', texto: 'Jogos' },
  { href: '/ao-vivo/', texto: 'Ao vivo' },
  // Almanaque e Episódios só entram no menu quando houver episódio publicado (rascunho: false).
  { href: '/almanaque/', texto: 'Almanaque', soComEpisodios: true },
  { href: '/episodios/', texto: 'Episódios', soComEpisodios: true },
  { href: '/sobre/', texto: 'Sobre' },
];
