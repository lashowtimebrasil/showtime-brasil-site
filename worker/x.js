// Post automático no X, com a foto da manchete, pelo Buffer (plano grátis, API oficial).
//
// Por que o Buffer: a API do X passou a cobrar por post (US$ 0,20 por post com link, em 2026). O Buffer posta
// pela API oficial do X e libera a própria API no plano grátis (1 chave, 3.000 chamadas por mês).
//
// Como funciona: o Pedro aperta Publicar → o robô guarda o post numa fila (memória do robô) → a cada 45 s olha se a
// matéria já está no ar (o site leva 1 a 2 minutos para atualizar) → quando está, manda para o X pelo Buffer, com a
// foto que aparece no link (og:image) → avisa o Pedro no Telegram. Se der errado, manda o post pronto para postar na mão.
//
// Segredo no Cloudflare: BUFFER_API_KEY (Buffer → Settings → API). Sem ele, o robô continua mandando o post para postar na mão.

import { SITE } from './comum.js';
import { esc, postParaPostarNaMao, tg } from './telegram.js';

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

/** Texto do post: o post do X que o redator escreveu (ou o título) + o link curto, cabendo nos 280 do X. */
export function textoDoPost(base, link) {
  let t = String(base || '').trim();
  while (t && tamanhoNoX(`${t} ${link}`) > 280) t = t.slice(0, -2).trimEnd() + '…';
  return `${t} ${link}`.trim();
}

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

/** Acha o X conectado no Buffer (e guarda, para não gastar chamada toda vez). */
async function canalDoX(env, memoria) {
  const guardado = await memoria.get('buffer:canal');
  if (guardado) return guardado;
  const orgs = await buffer(env, 'query { account { organizations { id } } }');
  if (!orgs.dados) return { erro: orgs.status === 401 ? 'a chave do Buffer não foi aceita' : orgs.erro };
  for (const { id: org } of orgs.dados.account?.organizations || []) {
    const c = await buffer(env, 'query($org: OrganizationId!) { channels(input: { organizationId: $org }) { id service name isDisconnected } }', { org });
    const x = (c.dados?.channels || []).find((ch) => ch.service === 'twitter' && !ch.isDisconnected);
    if (x) {
      const canal = { org, id: x.id, nome: x.name };
      await memoria.put('buffer:canal', canal);
      return canal;
    }
  }
  return { erro: 'não achei o X conectado no Buffer' };
}

const CRIAR = `mutation($input: CreatePostInput!) {
  createPost(input: $input) {
    __typename
    ... on PostActionSuccess { post { id } }
    ... on MutationError { message }
  }
}`;

async function criarPost(env, canal, texto, imagem) {
  const r = await buffer(env, CRIAR, {
    input: { channelId: canal.id, text: texto, schedulingType: 'automatic', mode: 'shareNow', assets: [{ image: imagem }] },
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

/** A matéria já está no ar? Devolve a foto do link (og:image) e a descrição dela. */
async function materiaNoAr(env, pagina) {
  const url = SITE + pagina;
  const r = env.ASSETS ? await env.ASSETS.fetch(new Request(url)) : await fetch(url);
  if (r.status !== 200) return null;
  const html = await r.text();
  const meta = (prop) => html.match(new RegExp(`<meta property="${prop}" content="([^"]*)"`))?.[1];
  const imagem = meta('og:image');
  return imagem ? { imagem: desfazHtml(imagem), alt: desfazHtml(meta('og:image:alt') || '') } : null;
}

async function postarUm(env, memoria, item) {
  const noAr = await materiaNoAr(env, item.pagina);
  if (!noAr) return item.tentativas + 1 >= TENTATIVAS ? { fim: true, ok: false, erro: 'o site não atualizou a tempo' } : { fim: false };

  const canal = await canalDoX(env, memoria);
  if (canal.erro) return { fim: true, ok: false, erro: canal.erro };

  const alt = (noAr.alt || item.titulo || 'Showtime Brasil').slice(0, 1000);
  let r = await criarPost(env, canal, item.texto, { url: noAr.imagem, metadata: { altText: alt } });
  if (!r.ok && r.status !== 429 && r.status < 500) {
    // A foto por link não passou: tenta subir a foto para o Buffer e mandar pelo código dela.
    const assetId = await subirFoto(env, canal, noAr.imagem);
    if (assetId) r = await criarPost(env, canal, item.texto, { id: assetId, metadata: { altText: alt } });
  }
  if (r.ok) return { fim: true, ok: true };
  if (r.tipo === 'NotFoundError') await memoria.delete('buffer:canal'); // o X foi reconectado: procura de novo na próxima
  // Buffer fora do ar ou no limite: tenta de novo na próxima volta, até acabar o prazo.
  if ((r.status === 0 || r.status === 429 || r.status >= 500) && item.tentativas + 1 < TENTATIVAS) return { fim: false };
  return { fim: true, ok: false, erro: r.erro };
}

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
    const nome = item.titulo ? `«${esc(item.titulo)}»` : 'a matéria';
    if (r.ok) {
      await tg(env, 'sendMessage', { chat_id: item.chat, text: `🐦 <b>Postado no X</b>, com a foto: ${nome}\n${item.link}`, parse_mode: 'HTML', disable_web_page_preview: true });
    } else {
      await postParaPostarNaMao(env, item.chat, item.texto, item.foto, `⚠️ Não consegui postar ${nome} sozinho no X: ${esc(r.erro || 'sem detalhes')}.\nPoste na mão:`);
    }
  }
  return restam;
}
