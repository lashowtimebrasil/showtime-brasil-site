// Peças comuns do Worker: endereços, listas e o formato da pauta que vira issue no GitHub.
import autores from '../src/data/autores.json';

export const REPO = 'lashowtimebrasil/showtime-brasil-site';
export const SITE = 'https://www.showtimebrasil.com';
export const TIPOS = ['Notícia', 'Análise', 'Artigo', 'Notícia e análise'];
export const AUTORES = autores;
export const REMETENTES = autores.filter((a) => a !== 'Showtime Brasil');
/** O que o robô posta sozinho no Instagram: 'destaques' (manchetes, análises e colunas), 'todas' ou 'nada'. */
export const INSTAGRAM_POSTA = 'destaques';
/** Dia de jogo (pre) e pós-jogo (pos) automáticos (worker/jogos.js): em quais redes sai cada um. Tire uma rede da lista para parar nela. */
export const JOGOS_NAS_REDES = {
  pre: ['x', 'instagram', 'whatsapp'],
  pos: ['x', 'instagram', 'whatsapp'],
};
export const EDITOR = 'Pedro Xerebeu'; // quem aprova as matérias no Telegram

export const json = (status, dados) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export async function sha256hex(texto) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function achaLink(texto) {
  const m = (texto || '').match(/https?:\/\/[^\s<>"]+/);
  return m ? m[0].replace(/[).,;!?]+$/, '') : '';
}

/** Sites que barram a leitura automática: só o link não basta, o robô pede o PDF ou o texto. */
const SITES_FECHADOS = { 'nytimes.com': 'The New York Times / The Athletic', 'theathletic.com': 'The Athletic' };
export function siteFechado(link) {
  try {
    const host = new URL(link).hostname;
    return Object.entries(SITES_FECHADOS).find(([d]) => host === d || host.endsWith(`.${d}`))?.[1] || '';
  } catch {
    return '';
  }
}

/** Título da issue. "resumo" é o link ou, sem link, o começo da observação ou o nome do documento. */
export function tituloDaPauta(tipo, remetente, resumo) {
  let fonte = String(resumo || 'sem link').replace(/\s+/g, ' ').trim();
  try {
    const u = new URL(fonte);
    fonte = (u.hostname.replace(/^www\./, '') + u.pathname).replace(/\/$/, '');
  } catch {}
  return `[Pauta] ${tipo} (${remetente}): ${fonte.length > 60 ? fonte.slice(0, 59) + '…' : fonte}`;
}

/** Fonte da foto escrita por quem mandou: "fonte: ESPN", "crédito da foto: Getty / ESPN" ou "fonte: https://...". Devolve a fonte e o texto sem ela. */
export function achaFonteDaFoto(texto) {
  const m = (texto || '').match(/(?:^|[\s(])(?:fonte|cr[ée]ditos?)(?: d[ae] (?:foto|imagem))?\s*:\s*([^\n]+)/i);
  if (!m) return { fonte: '', resto: texto || '' };
  return { fonte: m[1].trim().replace(/[.;)]+$/, '').slice(0, 200), resto: texto.replace(m[0], '').trim() };
}

/** Fontes das fotos, na mesma ordem delas, num comentário HTML que a automação lê ("-" = não informada). */
export const marcaFontes = (fontes) => `<!-- telegram-fontes: ${fontes.map((f) => (f ? encodeURIComponent(f) : '-')).join(',')} -->`;

/** Documentos (Word, PDF...) enviados pelo Telegram, num comentário HTML que a automação lê. */
export const marcaDocs = (docs) => `<!-- telegram-docs: ${docs.map((d) => `${d.id}|${encodeURIComponent(d.nome)}`).join(',')} -->`;

/** Corpo da issue: o mesmo formato do formulário do GitHub, mais os anexos do Telegram em comentários HTML. */
export function corpoDaPauta({ link, tipo, autor, observacao, remetente, origem, fotos = [], fontes = [], docs = [], chat }) {
  return [
    '### Link', '', link || '_Sem link: a pauta está na observação e nos documentos._', '',
    ...(docs.length ? ['### Documentos', '', ...docs.map((d) => `- ${d.nome}`), '', 'A automação baixa em anexos/ (Word vira também .txt).', ''] : []),
    '### Tipo', '', tipo, '',
    '### Autor', '', autor, '',
    '### Observação (opcional)', '', observacao || '_No response_', '',
    '### Foto da manchete', '',
    fotos.length ? `Enviada por ${remetente} (${fotos.length} imagem${fotos.length > 1 ? 's' : ''}; a automação baixa em anexos/).` : 'Não enviada: escolha pela regra do manual.',
    '',
    '### Enviado por', '', `${remetente} (${origem})`, '',
    fotos.length ? `<!-- telegram-fotos: ${fotos.join(',')} -->` : '',
    fotos.length ? marcaFontes(fotos.map((_, i) => fontes[i] || '')) : '',
    docs.length ? marcaDocs(docs) : '',
    chat ? `<!-- telegram-chat: ${chat} -->` : '',
  ].join('\n');
}
