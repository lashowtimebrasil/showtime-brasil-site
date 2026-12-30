// Post automático no X (com a foto da manchete) e no Instagram (com o card da matéria), pelo Buffer (plano grátis, API
// oficial), e o texto pronto para o Canal do WhatsApp, que não tem postagem automática oficial.
//
// Por que o Buffer: a API do X passou a cobrar por post (US$ 0,20 por post com link, em 2026). O Buffer posta
// pela API oficial do X e libera a própria API no plano grátis (1 chave, 3.000 chamadas por mês).
//
// Como funciona: o Pedro aperta Publicar → o robô guarda o post numa fila (memória do robô) → a cada 45 s olha se a
// matéria já está no ar (o site leva 1 a 2 minutos para atualizar) → quando está, manda para o X pelo Buffer, com a
// foto que aparece no link (og:image) → avisa o Pedro no Telegram. Se der errado, manda o post pronto para postar na mão.
//
// O texto é sempre o título (pedido do Pedro, 23/12): notícia sai só com o título; análise sai "Análise: título" e artigo
// sai "Coluna: título". Cada rede é um item separado na fila: se uma falhar e tentar de novo, a outra não sai repetida.
//
// Instagram: basta conectar a conta (profissional) no Buffer. Enquanto não estiver conectada, o robô não faz nada.
//
// Segredo no Cloudflare: BUFFER_API_KEY (Buffer → Settings → API). Sem ele, o robô continua mandando o post para postar na mão.

import { INSTAGRAM_POSTA, SITE } from './comum.js';
import { esc, postParaPostarNaMao, tg } from './telegram.js';

const ROTULO = { analises: 'Análise', artigos: 'Coluna' };

/** "Análise: título", "Coluna: título" ou só o título (notícia). pagina: /analises/nome/ */
export function tituloNasRedes(titulo, pagina) {
  const t = String(titulo || '').trim();
  const rotulo = ROTULO[String(pagina || '').split('/')[1]];
  return !rotulo || !t || t.toLowerCase().startsWith(`${rotulo.toLowerCase()}:`) ? t : `${rotulo}: ${t}`;
}

/** Quais matérias vão para o Instagram (INSTAGRAM_POSTA, em worker/comum.js). */
export const vaiProInstagram = (pagina, manchete) =>
  INSTAGRAM_POSTA === 'todas' || (INSTAGRAM_POSTA === 'destaques' && (Boolean(manchete) || !String(pagina).startsWith('/noticias/')));

const API = (env) => env.BUFFER_API || 'https://api.buffer.com';
const UPLOADS = (env) => env.BUFFER_UPLOADS || 'https://uploads.buffer.com';
export const esperaDoX = (env) => Number(env.X_ESPERA_MS) || 45_000;
const TENTATIVAS = 24; // 24 x 45 s = 18 minutos esperando o site atualizar

/** Tamanho do texto do jeito que o X conta: link = 23, emoji e letras asiáticas = 2, o resto = 1. */
function tamanhoNoX(texto) {
  let n = 0;
  for (const parte of texto.split(/(https?:\/\/\S+)/)) {
    if (/^https?:\/\//.test(parte)) n += 23;
    else for (const c of parte) n += c.codePointAt(0) > 0x10ff ? 2 : 1;
  }
  return n;
}

/** Texto do post do X: o título + o link curto, cabendo nos 280 do X. */
export function textoDoPost(base, link) {
  let t = String(base || '').trim();
  while (t && tamanhoNoX(`${t} ${link}`) > 280) t = t.slice(0, -2).trimEnd() + '…';
  return `${t} ${link}`.trim();
}

/** Post de jogo já vem com o link e as hashtags no lugar. Se passar dos 280, saem as hashtags (o último bloco). */
const textoPronto = (t) => (tamanhoNoX(t) > 280 ? t.slice(0, t.lastIndexOf('\n\n')) : t);

async function buffer(env, query, variables = {}) {
  try {
    const r = await fetch(API(env), {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.BUFFER_API_KEY}` },
      body: JSON.stringify({ query, variables }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.errors) console.log('Buffer recusou', r.status, JSON.stringify(d).slice(0, 400));
    return { status: r.status, dados: d.data || null, erro: d.errors?.[0]?.message || (r.ok ? null : `HTTP ${r.status}`) };
  } catch (e) {
    return { status: 0, dados: null, erro: `o Buffer não respondeu (${String(e).slice(0, 80)})` };
  }
}

const NOME = { twitter: 'X', instagram: 'Instagram' };
const chaveCanal = (servico) => (servico === 'twitter' ? 'buffer:canal' : `buffer:canal:${servico}`);

/** Acha a rede conectada no Buffer (e guarda, para não gastar chamada toda vez). */
async function canalDe(env, memoria, servico) {
  const guardado = await memoria.get(chaveCanal(servico));
  if (guardado) return guardado;
  const orgs = await buffer(env, 'query { account { organizations { id } } }');
  if (!orgs.dados) return { erro: orgs.status === 401 ? 'a chave do Buffer não foi aceita' : orgs.erro };
  let caiu = false;
  for (const { id: org } of orgs.dados.account?.organizations || []) {
    const c = await buffer(env, 'query($org: OrganizationId!) { channels(input: { organizationId: $org }) { id service name isDisconnected } }', { org });
    if (!c.dados) return { erro: c.erro };
    const daRede = (c.dados.channels || []).filter((ch) => ch.service === servico);
    const x = daRede.find((ch) => !ch.isDisconnected);
    caiu ||= daRede.length > 0 && !x;
    if (x) {
      const canal = { org, id: x.id, nome: x.name };
      await memoria.put(chaveCanal(servico), canal);
      return canal;
    }
  }
  return { erro: caiu ? `o ${NOME[servico]} está desconectado no Buffer; conecte de novo` : `não achei o ${NOME[servico]} conectado no Buffer`, ausente: !caiu };
}

const CRIAR = `mutation($input: CreatePostInput!) {
  createPost(input: $input) {
    __typename
    ... on PostActionSuccess { post { id } }
    ... on MutationError { message }
  }
}`;

async function criarPost(env, canal, texto, imagem, metadata) {
  const r = await buffer(env, CRIAR, {
    input: { channelId: canal.id, text: texto, schedulingType: 'automatic', mode: 'shareNow', assets: [{ image: imagem }], ...(metadata ? { metadata } : {}) },
  });
  const c = r.dados?.createPost;
  if (c?.__typename === 'PostActionSuccess') return { ok: true, id: c.post?.id };
  return { ok: false, erro: c?.message || r.erro || 'resposta estranha do Buffer', status: r.status, tipo: c?.__typename };
}

/** Plano B para a foto: o Buffer baixa a imagem do site e devolve o código dela. */
async function subirFoto(env, canal, url) {
  try {
    const r = await fetch(`${UPLOADS(env)}/uploads/url`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.BUFFER_API_KEY}`, prefer: 'wait=30' },
      body: JSON.stringify({ url, metadata: { filename: url.split('/').pop().split('?')[0] || 'foto.jpg', organizationId: canal.org } }),
    });
    const d = await r.json().catch(() => ({}));
    return d.id && (!d.status || d.status === 'ready') ? d.id : null;
  } catch {
    return null;
  }
}

const desfazHtml = (s) => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** A matéria já está no ar? Devolve título, resumo, número do link curto, a foto do link (og:image) e a descrição dela. */
export async function materiaNoAr(env, pagina) {
  const url = SITE + pagina;
  const r = env.ASSETS ? await env.ASSETS.fetch(new Request(url)) : await fetch(url);
  if (r.status !== 200) return null;
  const html = await r.text();
  const meta = (prop) => html.match(new RegExp(`<meta property="${prop}" content="([^"]*)"`))?.[1];
  const imagem = meta('showtime:foto') || meta('og:image'); // a foto inteira; a og:image é o recorte horizontal do Google
  if (!imagem) return null;
  return {
    imagem: desfazHtml(imagem),
    alt: desfazHtml(meta('og:image:alt') || ''),
    linhaFina: desfazHtml(meta('og:description') || ''),
    titulo: desfazHtml(meta('og:title') || ''),
    numero: html.match(/(?:\/n\/|%2Fn%2F)(\d+)/)?.[1] || null, // vem dos botões de compartilhar
  };
}

/** Arte de dia de jogo ou de pós-jogo: já está no site? */
async function arteNoAr(env, item) {
  const r = env.ASSETS ? await env.ASSETS.fetch(new Request(item.imagem)) : await fetch(item.imagem);
  return r.status === 200 ? { imagem: item.imagem, alt: item.titulo, linhaFina: '' } : null;
}

async function postarUm(env, memoria, item) {
  // item.pronto: dia de jogo ou pós-jogo (worker/jogos.js), que já vem com texto e imagem. Sem isso, é matéria.
  const noAr = item.pronto ? await arteNoAr(env, item) : await materiaNoAr(env, item.pagina);
  if (!noAr) return item.tentativas + 1 >= TENTATIVAS ? { fim: true, ok: false, erro: 'o site não atualizou a tempo' } : { fim: false };

  const nome = tituloNasRedes(item.titulo, item.pagina);
  if (item.rede === 'whatsapp') return { fim: true, ok: true, texto: item.pronto ? item.texto : `*${nome}*\n\n${noAr.linhaFina}\n\n${item.link}` };

  const insta = item.rede === 'instagram';
  const servico = insta ? 'instagram' : 'twitter';
  // No Instagram o link do texto não é clicável: a legenda aponta para o link da bio.
  const texto = insta && !item.pronto
    ? `${nome}\n\n${noAr.linhaFina}\n\nLeia a matéria completa no nosso site: link na bio.\n\n#Lakers #LakersBrasil #NBA #NBABrasil #ShowtimeBrasil`
    : insta ? item.texto : item.pronto ? textoPronto(item.texto) : textoDoPost(item.texto, '');
  const imagem = item.pronto ? item.imagem : insta ? `${SITE}/insta/${item.link.split('/n/')[1]?.replace('/', '')}.jpg` : noAr.imagem;
  const metadata = insta ? { instagram: { type: 'post', shouldShareToFeed: true } } : null;
  const sobra = { texto, imagem };

  const canal = await canalDe(env, memoria, servico);
  if (insta && canal.ausente && !item.pedido) return { fim: true, ok: false, calado: true };
  if (canal.erro) return { fim: true, ok: false, erro: canal.erro, ...sobra };

  const alt = (insta && !item.pronto ? `Card da matéria: ${nome}` : noAr.alt || item.titulo || 'Showtime Brasil').slice(0, 1000);
  let r = await criarPost(env, canal, texto, { url: imagem, metadata: { altText: alt } }, metadata);
  if (!r.ok && r.status !== 429 && r.status < 500) {
    // A foto por link não passou: tenta subir a foto para o Buffer e mandar pelo código dela.
    const assetId = await subirFoto(env, canal, imagem);
    if (assetId) r = await criarPost(env, canal, texto, { id: assetId, metadata: { altText: alt } }, metadata);
  }
  if (r.ok) return { fim: true, ok: true };
  if (r.tipo === 'NotFoundError') await memoria.delete(chaveCanal(servico)); // a rede foi reconectada: procura de novo na próxima
  // Buffer fora do ar ou no limite: tenta de novo na próxima volta, até acabar o prazo.
  if ((r.status === 0 || r.status === 429 || r.status >= 500) && item.tentativas + 1 < TENTATIVAS) return { fim: false };
  return { fim: true, ok: false, erro: r.erro, ...sobra };
}

/** Instagram falhou: manda o card e a legenda para postar na mão. */
async function instagramNaMao(env, item, r, nome) {
  const cabeca = `⚠️ Não consegui postar ${nome} sozinho no Instagram: ${esc(r.erro || 'sem detalhes')}.`;
  const legenda = r.texto ? `${cabeca}\nPoste na mão: salve o card e toque na legenda para copiar.\n<code>${esc(r.texto)}</code>` : cabeca;
  const f = r.imagem ? await tg(env, 'sendPhoto', { chat_id: item.chat, photo: r.imagem, caption: legenda, parse_mode: 'HTML' }) : { ok: false };
  if (!f.ok) await tg(env, 'sendMessage', { chat_id: item.chat, text: legenda, parse_mode: 'HTML', disable_web_page_preview: true });
}

/** Sem API oficial para Canal: o Pedro copia com um toque (ou abre o WhatsApp com o texto pronto) e publica. */
const textoDoCanal = (env, item, r) =>
  tg(env, 'sendMessage', {
    chat_id: item.chat,
    text: `📲 <b>Canal do WhatsApp</b>\nToque no texto para copiar e cole no canal:\n<code>${esc(r.texto)}</code>`,
    parse_mode: 'HTML',
    disable_web_page_preview: true,
    reply_markup: { inline_keyboard: [[{ text: '📲 Abrir no WhatsApp', url: `https://wa.me/?text=${encodeURIComponent(r.texto)}` }]] },
  });

/** Roda no alarme da memória do robô. Devolve quantos posts ainda esperam. */
export async function rodarFilaDoX(env, memoria) {
  const fila = await memoria.list({ prefix: 'x:' });
  let restam = 0;
  for (const [chave, item] of fila) {
    let r;
    try {
      r = await postarUm(env, memoria, item);
    } catch (e) {
      r = { fim: item.tentativas + 1 >= TENTATIVAS, ok: false, erro: String(e).slice(0, 150) };
    }
    if (!r.fim) {
      await memoria.put(chave, { ...item, tentativas: item.tentativas + 1 });
      restam++;
      continue;
    }
    await memoria.delete(chave);
    if (r.calado) continue;
    const nome = item.titulo ? `«${esc(item.titulo)}»` : 'a matéria';
    if (item.rede === 'whatsapp') {
      if (r.ok) await textoDoCanal(env, item, r);
    } else if (item.rede === 'instagram') {
      if (r.ok) await tg(env, 'sendMessage', { chat_id: item.chat, text: `📸 <b>Enviado para o Instagram</b>, com o card: ${nome}`, parse_mode: 'HTML' });
      else await instagramNaMao(env, item, r, nome);
    } else if (r.ok) {
      await tg(env, 'sendMessage', { chat_id: item.chat, text: `🐦 <b>Postado no X</b>, com a foto: ${nome}\n${item.link}`, parse_mode: 'HTML', disable_web_page_preview: true });
    } else {
      await postParaPostarNaMao(env, item.chat, r.texto || item.texto, item.foto, `⚠️ Não consegui postar ${nome} sozinho no X: ${esc(r.erro || 'sem detalhes')}.\nPoste na mão:`);
    }
  }
  return restam;
}
