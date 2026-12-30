// Robô "Pauta Showtime" no Telegram.
//
// Diretoria: manda link (dá para compartilhar direto do app do X), áudio, texto, Word/PDF ou foto, em qualquer ordem; o link é opcional,
// escolhe o tipo e quem assina. O robô abre a pauta no GitHub, e a automação chama o Claude.
// Pedro (editor): recebe a matéria pronta aqui, com os botões Publicar, Ajustar e Descartar.
//
// Segredos no Cloudflare: TELEGRAM_BOT_TOKEN (do @BotFather), CODIGO_PAUTA, GITHUB_TOKEN.
// Áudio vira texto pelo Workers AI (Whisper), grátis até ~200 minutos por dia.

import { AUTORES, EDITOR, REMETENTES, REPO, SITE, TIPOS, achaFonteDaFoto, achaLink, corpoDaPauta, espera, json, marcaDocs, marcaFontes, sha256hex, siteFechado, tituloDaPauta } from './comum.js';
import { criarIssue, gh, publicarPedido, mudarManchete } from './github.js';
import { estado } from './estado.js';
import { materiaNoAr, textoDoPost, tituloNasRedes, vaiProInstagram } from './x.js';
import { jogosParaRefazer, lerRedes } from './jogos.js';
import { mudarTitulo } from './github.js';

const API = (env) => env.TELEGRAM_API || 'https://api.telegram.org';

export async function tg(env, metodo, params) {
  try {
    const r = await fetch(`${API(env)}/bot${env.TELEGRAM_BOT_TOKEN}/${metodo}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(params),
    });
    const d = await r.json().catch(() => ({}));
    if (!d.ok) console.log('Telegram recusou', metodo, JSON.stringify(d).slice(0, 300));
    return d;
  } catch (e) {
    console.log('Telegram fora do ar', metodo, String(e));
    return { ok: false };
  }
}

export const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const enviar = (env, chat_id, text, extra = {}) =>
  tg(env, 'sendMessage', { chat_id, text, parse_mode: 'HTML', disable_web_page_preview: true, ...extra });
const teclado = (linhas) => ({ inline_keyboard: linhas });

/** Post do X pronto para postar na mão: a foto da manchete com o texto (e o link) para copiar com um toque. */
export async function postParaPostarNaMao(env, chat, textoX, foto, cabeca = '') {
  const legendaX = `${cabeca ? `${cabeca}\n\n` : ''}🐦 <b>Post para o X</b>\n1. Toque no texto para copiar:\n<code>${esc(textoX)}</code>\n2. Compartilhe esta foto no X (ou salve e anexe) e cole o texto.`;
  const fotoX = foto ? await tg(env, 'sendPhoto', { chat_id: chat, photo: foto, caption: legendaX, parse_mode: 'HTML' }) : { ok: false };
  if (!fotoX.ok) await enviar(env, chat, legendaX.replace('Compartilhe esta foto no X (ou salve e anexe)', 'Abra o X'));
}
const PEDE_FONTE = 'De onde é a foto? Mande, por exemplo: <code>fonte: ESPN</code> (ou o link). O crédito sai "Reprodução / ESPN".';
const segredoWebhook = async (env) => (await sha256hex(`webhook:${env.TELEGRAM_BOT_TOKEN}`)).slice(0, 64);

const AJUDA = [
  '<b>Como mandar pauta</b>',
  '1. Mande o que tiver, em quantas mensagens quiser:',
  '   🔗 link da notícia (no app do X: Compartilhar → Telegram → este robô)',
  '   🎙️ áudio ou ✍️ texto explicando a pauta (não precisa de link)',
  '   📄 documento Word ou PDF com um texto pronto',
  '   📸 foto para a manchete, com a fonte na legenda (ex.: <code>fonte: ESPN</code>)',
  '2. Toque no tipo (Notícia, Análise, Artigo) e em quem assina.',
  '',
  'Sem foto? A gente escolhe uma. Toda matéria sai com imagem.',
  'O Pedro aprova antes de ir ao ar, e eu te aviso quando sair.',
  '',
  '/cancelar desiste da pauta que você está montando.',
].join('\n');

// ---------- Botões ----------

const botoesTipo = () =>
  teclado([
    [{ text: '📰 Notícia', callback_data: 'tipo:0' }, { text: '📊 Análise', callback_data: 'tipo:1' }],
    [{ text: '✍️ Artigo', callback_data: 'tipo:2' }, { text: '📰+📊 Notícia e análise', callback_data: 'tipo:3' }],
    [{ text: '❌ Cancelar', callback_data: 'cancelar' }],
  ]);

const botoesAutor = () => {
  const linhas = [];
  AUTORES.forEach((a, i) => {
    if (i % 2 === 0) linhas.push([]);
    linhas[linhas.length - 1].push({ text: a, callback_data: `autor:${i}` });
  });
  linhas.push([{ text: '↩️ Voltar', callback_data: 'voltar' }]);
  return teclado(linhas);
};

export const botoesAprovacao = (pr) =>
  teclado([
    [{ text: '✅ Publicar', callback_data: `pub:${pr}` }, { text: '⭐ Publicar como manchete', callback_data: `pubm:${pr}` }],
    [{ text: '✏️ Ajustar', callback_data: `aj:${pr}` }, { text: '🗑️ Descartar', callback_data: `desc:${pr}` }],
  ]);

function painel(r) {
  const linhas = [`📝 <b>Pauta em montagem</b>`];
  if (r.link) linhas.push(`🔗 ${esc(r.link)}`);
  for (const d of r.docs || []) linhas.push(`📄 ${esc(d.nome)}`);
  if (r.fotos.length) linhas.push(`📸 ${r.fotos.length} foto${r.fotos.length > 1 ? 's' : ''} para a manchete`);
  for (const o of r.obs) linhas.push(`• ${esc(o.length > 300 ? o.slice(0, 300) + '…' : o)}`);
  const fechado = siteFechado(r.link);
  if (fechado && !(r.docs || []).length) linhas.push('', `⚠️ O site ${esc(fechado)} não deixa robô ler a matéria. Mande também o <b>PDF</b> da página ou cole o <b>texto</b> aqui, antes de escolher o tipo.`);
  if (r.tipo) linhas.push(`Tipo: <b>${esc(r.tipo)}</b>`);
  linhas.push('', r.tipo ? 'Quem assina a matéria?' : 'Pode mandar áudio, foto ou texto. Quando terminar, escolha o tipo:');
  return linhas.join('\n');
}

// ---------- Áudio ----------

async function baixarArquivo(env, fileId) {
  const f = await tg(env, 'getFile', { file_id: fileId });
  if (!f.ok) return null;
  const r = await fetch(`${API(env)}/file/bot${env.TELEGRAM_BOT_TOKEN}/${f.result.file_path}`);
  return r.ok ? r : null;
}

async function transcrever(env, fileId) {
  if (!env.AI) return null;
  try {
    const r = await baixarArquivo(env, fileId);
    if (!r) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    let bin = '';
    for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
    try {
      const out = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: btoa(bin), language: 'pt' });
      if (out?.text?.trim()) return out.text.trim();
    } catch (e) {
      console.log('Whisper turbo falhou, tentando o Whisper comum', String(e));
    }
    const out = await env.AI.run('@cf/openai/whisper', { audio: [...buf] });
    return (out?.text || '').trim() || null;
  } catch (e) {
    console.log('Falha ao transcrever', String(e));
    return null;
  }
}

// ---------- Entrada do webhook ----------

export async function webhook(request, env, ctx) {
  if (request.method !== 'POST') return new Response('ok');
  if (!env.TELEGRAM_BOT_TOKEN) return new Response('robô desligado', { status: 503 });
  if (request.headers.get('x-telegram-bot-api-secret-token') !== (await segredoWebhook(env))) {
    return new Response('proibido', { status: 403 });
  }
  const update = await request.json().catch(() => null);
  // Trata antes de responder: com max_connections 1, o Telegram entrega uma mensagem por vez (álbum de fotos não se perde).
  if (update) await tratar(update, env).catch((e) => console.log('Erro no robô', e?.stack || String(e)));
  return new Response('ok');
}

/** Liga o robô: aponta o Telegram para este site. Abrir uma vez: /api/telegram/ligar?codigo=CÓDIGO */
export async function ligar(request, env) {
  const codigo = new URL(request.url).searchParams.get('codigo') || '';
  if (!env.TELEGRAM_BOT_TOKEN || !env.CODIGO_PAUTA) return json(503, { erro: 'Faltam os segredos TELEGRAM_BOT_TOKEN e CODIGO_PAUTA no Cloudflare.' });
  if (codigo !== env.CODIGO_PAUTA) {
    await espera(1500);
    return json(401, { erro: 'Código da diretoria errado.' });
  }
  const url = `${new URL(request.url).origin}/api/telegram`;
  const w = await tg(env, 'setWebhook', {
    url,
    secret_token: await segredoWebhook(env),
    allowed_updates: ['message', 'callback_query'],
    drop_pending_updates: true,
    max_connections: 1,
  });
  await tg(env, 'setMyCommands', {
    commands: [
      { command: 'ajuda', description: 'Como mandar pauta' },
      { command: 'cancelar', description: 'Desistir da pauta em montagem' },
      { command: 'manchete', description: 'Pedro: pôr ou tirar matéria das Manchetes' },
      { command: 'titulo', description: 'Pedro: trocar o título de uma matéria publicada' },
      { command: 'instagram', description: 'Pedro: mandar uma matéria do site para o Instagram' },
      { command: 'jogos', description: 'Pedro: ligar ou desligar os cards dos jogos nas redes' },
      { command: 'entrar', description: 'Entrar com o código da diretoria' },
    ],
  });
  const eu = await tg(env, 'getMe', {});
  return w.ok
    ? new Response(`Robô ligado! Abra o Telegram e procure @${eu.result?.username}. Mande /entrar CÓDIGO.`, { headers: { 'content-type': 'text/plain; charset=utf-8' } })
    : json(502, { erro: 'O Telegram não aceitou. Confira o TELEGRAM_BOT_TOKEN.', detalhe: w.description });
}

// ---------- Mensagens ----------

async function tratar(update, env) {
  const db = estado(env);
  if (update.callback_query) return botao(update.callback_query, env, db);
  const m = update.message;
  if (!m || m.chat.type !== 'private') return;
  const uid = String(m.from.id);
  const chat = m.chat.id;
  const texto = (m.text || m.caption || '').trim();

  if (/^\/start\b/.test(texto)) {
    const u = await db.ler(`usuario:${uid}`);
    return enviar(env, chat, u ? `Oi, ${esc(u.nome)}!\n\n${AJUDA}` : 'Oi! Sou o robô de pautas do Showtime Brasil.\nPara entrar, mande: <code>/entrar CÓDIGO</code> (o código da diretoria).');
  }
  if (/^\/entrar\b/.test(texto)) return entrar(env, db, uid, chat, texto.split(/\s+/)[1] || '');

  const usuario = await db.ler(`usuario:${uid}`);
  if (!usuario) return enviar(env, chat, 'Para usar o robô, mande: <code>/entrar CÓDIGO</code> (o código da diretoria).');
  if (/^\/ajuda\b/.test(texto)) return enviar(env, chat, AJUDA);
  if (/^\/manchete\b/.test(texto)) return comandoManchete(env, db, uid, chat, texto);
  if (/^\/titulo\b|^\/título/i.test(texto)) return comandoTitulo(env, db, uid, chat, texto);
  if (/^\/jogos\b/.test(texto)) return comandoJogos(env, db, uid, chat, texto);
  if (/^\/instagram\b/.test(texto)) return comandoInstagram(env, db, uid, chat, texto);
  if (/^\/cancelar\b/.test(texto)) {
    await db.apagar(`rascunho:${uid}`);
    await db.apagar(`ajuste:${uid}`);
    return enviar(env, chat, 'Cancelado. Quando quiser, é só mandar um link novo.');
  }

  const audio = m.voice || m.audio;
  const ehImagem = /^image\//.test(m.document?.mime_type || '');
  const fotoId = m.photo?.length ? m.photo[m.photo.length - 1].file_id : ehImagem ? m.document.file_id : null;
  const doc = m.document && !ehImagem ? { id: m.document.file_id, nome: m.document.file_name || 'documento' } : null;
  // Foto pequena fica borrada na manchete (o site usa 1200 px de largura). O Telegram informa o tamanho da foto
  // (o maior que ele guardou); arquivo de imagem não vem com tamanho, então não dá para avisar nesse caso.
  const maior = m.photo?.length ? m.photo[m.photo.length - 1] : null;
  const avisoFotoPequena =
    maior && Math.max(maior.width || 0, maior.height || 0) < 1000
      ? `\n⚠️ Essa foto é pequena (${maior.width} x ${maior.height} px) e vai ficar borrada na manchete. Se tiver uma maior, mande também: dica, no Google abra a imagem e salve a original, ou mande pelo clipe como <b>Arquivo</b>, que não perde qualidade.`
      : maior && (maior.width || 0) < 1200
        ? `\n💡 A foto serve, mas tem ${maior.width} px de largura. Para aparecer grande no Google, o ideal é foto <b>na horizontal, com 1.200 px ou mais</b>. Se tiver uma assim, mande também.`
        : '';
  if (doc && (m.document.file_size || 0) > 20e6) {
    return enviar(env, chat, 'Esse arquivo passa de 20 MB, o limite do Telegram para robôs. Mande um PDF menor ou cole o texto aqui.');
  }

  // Pedro pediu ajuste: a próxima mensagem dele (texto, áudio, foto ou documento) é a instrução. Vale por 30 minutos.
  const ajuste = await db.ler(`ajuste:${uid}`);
  if (ajuste && Date.now() - (ajuste.em || 0) < 30 * 60e3) return enviarAjuste(env, db, uid, chat, ajuste, { texto, audio, fotoId, doc, aviso: avisoFotoPequena });
  if (ajuste) await db.apagar(`ajuste:${uid}`);

  let transcricao = null;
  if (audio) {
    await tg(env, 'sendChatAction', { chat_id: chat, action: 'typing' });
    transcricao = await transcrever(env, audio.file_id);
  }

  // A pauta pode começar por qualquer coisa: link, texto, áudio, documento ou foto. Rascunho parado há 6 horas é descartado.
  let r = await db.ler(`rascunho:${uid}`);
  if (r && Date.now() - (r.em || 0) > 6 * 3600e3) r = null;
  const nova = !r;
  if (!r) r = { link: '', obs: [], fotos: [], docs: [], chat, em: Date.now() };
  r.docs ||= [];
  const continuar = () => (r.tipo ? 'Quem assina?' : 'Mais alguma coisa? Senão, escolha o tipo:');
  const botoes = () => (r.tipo ? botoesAutor() : botoesTipo());

  if (audio && !transcricao) {
    return enviar(env, chat, 'Não consegui entender o áudio. Pode mandar de novo ou escrever?', nova ? {} : { reply_markup: botoes() });
  }

  const avisos = [];
  let resto = texto;
  // Fonte da foto: na legenda da própria foto, ou numa mensagem "fonte: ..." logo depois (vale para as fotos ainda sem fonte).
  r.fontes ||= r.fotos.map(() => '');
  const semFonte = r.fotos.some((_, i) => !r.fontes[i]);
  let fonteFoto = '';
  if (fotoId || (semFonte && /^(fonte|cr[ée]dito)/i.test(texto))) {
    const a = achaFonteDaFoto(texto);
    fonteFoto = a.fonte;
    resto = a.resto;
  }
  if (fonteFoto && !fotoId) {
    r.fontes = r.fotos.map((_, i) => r.fontes[i] || fonteFoto);
    avisos.push(`📸 Crédito da foto: ${esc(fonteFoto)}`);
  }
  const link = achaLink(resto);
  if (link && !r.link) {
    r.link = link;
    resto = resto.replace(link, '').replace(/\s+([.,;:!?]+)(\s|$)/g, '$2').trim();
    const fechado = siteFechado(link);
    avisos.push(fechado && !doc && !r.docs.length ? `🔗 Link anotado.\n⚠️ O site ${esc(fechado)} não deixa robô ler a matéria. Mande também o <b>PDF</b> da página ou cole o <b>texto</b> aqui.` : '🔗 Link anotado.');
  }
  if (resto) {
    r.obs.push(resto);
    if (!fotoId && !doc) avisos.push('📝 Anotado.');
  }
  if (transcricao) {
    r.obs.push(`(áudio) ${transcricao}`);
    avisos.push(`🎙️ Anotei o áudio:\n<i>${esc(transcricao)}</i>`);
  }
  if (fotoId) {
    r.fotos.push(fotoId);
    r.fontes.push(fonteFoto);
    avisos.push('📸 Foto da manchete guardada.' + (fonteFoto ? ` Crédito: ${esc(fonteFoto)}.` : ` ${PEDE_FONTE}`) + avisoFotoPequena);
  }
  if (doc) {
    r.docs.push(doc);
    avisos.push(`📄 Documento guardado: ${esc(doc.nome)}`);
  }
  if (!avisos.length) return enviar(env, chat, 'Não entendi esse tipo de mensagem. /ajuda mostra o que dá para mandar.');

  await db.gravar(`rascunho:${uid}`, r);
  if (nova) return enviar(env, chat, `${transcricao ? avisos.find((a) => a.startsWith('🎙️')) + '\n\n' : ''}${painel(r)}${fotoId && !fonteFoto ? `\n\n📸 ${PEDE_FONTE}` : ''}`, { reply_markup: botoes() });
  return enviar(env, chat, `${avisos.join('\n')}\n\n${continuar()}`, { reply_markup: botoes() });
}

async function entrar(env, db, uid, chat, codigo) {
  if (!codigo) return enviar(env, chat, 'Mande junto o código: <code>/entrar CÓDIGO</code>');
  if (codigo !== env.CODIGO_PAUTA) {
    await espera(1500);
    return enviar(env, chat, 'Código errado. Peça o código da diretoria ao Pedro.');
  }
  const usuarios = await db.listar('usuario:');
  const ocupados = Object.entries(usuarios).filter(([k]) => k !== `usuario:${uid}`).map(([, u]) => u.nome);
  const livres = REMETENTES.map((n, i) => [n, i]).filter(([n]) => !ocupados.includes(n));
  if (!livres.length) return enviar(env, chat, 'Todos os nomes da diretoria já estão cadastrados. Fale com o Pedro.');
  await db.gravar(`entrando:${uid}`, true);
  return enviar(env, chat, 'Código certo! Quem é você?', {
    reply_markup: teclado(livres.map(([n, i]) => [{ text: n, callback_data: `eu:${i}` }])),
  });
}

async function enviarAjuste(env, db, uid, chat, ajuste, { texto, audio, fotoId, doc, aviso = '' }) {
  let instrucao = texto;
  if (audio) {
    await tg(env, 'sendChatAction', { chat_id: chat, action: 'typing' });
    const t = await transcrever(env, audio.file_id);
    if (!t) return enviar(env, chat, 'Não consegui entender o áudio. Pode mandar de novo ou escrever?');
    instrucao = `(áudio) ${t}`;
  }
  let fonteFoto = '';
  if (fotoId) ({ fonte: fonteFoto, resto: instrucao } = achaFonteDaFoto(instrucao));
  if (!instrucao && !fotoId && !doc) return enviar(env, chat, 'Me diga o que mudar: escreva, mande um áudio, uma foto nova ou um documento.');
  const corpo = [
    instrucao || (fotoId ? 'Troque a imagem da manchete pela foto enviada.' : 'Use o documento enviado.'),
    fotoId ? '\n(Foto nova enviada pelo Telegram: use como imagem da manchete. A automação baixa em anexos/.)' : '',
    doc ? `\n(Documento enviado pelo Telegram: ${doc.nome}. A automação baixa em anexos/.)` : '',
    fotoId ? `<!-- telegram-fotos: ${fotoId} -->\n${marcaFontes([fonteFoto])}` : '',
    doc ? marcaDocs([doc]) : '',
    '\n_Pedido de ajuste enviado pelo Telegram._',
  ].join('\n');
  const c = await gh(env, `/repos/${REPO}/issues/${ajuste.pr}/comments`, { method: 'POST', body: { body: corpo } });
  if (!c.ok) return enviar(env, chat, '⚠️ O GitHub não aceitou o pedido de ajuste agora. Tente de novo em um minuto.');
  await db.apagar(`ajuste:${uid}`);
  return enviar(env, chat, `✏️ Mandei para o redator${audio ? `:\n<i>${esc(instrucao.replace(/^\(áudio\) /, ''))}</i>\n\n` : '. '}Em uns 5 minutos chega a versão nova aqui.${fotoId && !fonteFoto ? '\n📸 A foto foi sem fonte: o crédito sai só "Reprodução". Para completar, quando a versão nova chegar, toque em Ajustar e mande <code>fonte: ESPN</code>.' : ''}${aviso}`);
}

// ---------- Manchetes ----------

const AJUDA_MANCHETE = [
  '<b>Manchetes da home</b> (só o Pedro)',
  'Na hora de aprovar, toque em ⭐ <b>Publicar como manchete</b>.',
  'Para uma matéria que já está no ar, mande o link:',
  '<code>/manchete https://www.showtimebrasil.com/n/1006/</code>',
  'Para tirar antes das 48 horas:',
  '<code>/manchete tirar https://www.showtimebrasil.com/n/1006/</code>',
].join('\n');

/** Acha o arquivo da matéria pelo link: /n/1006/ (link curto) ou /noticias/nome-da-materia/. */
async function arquivoDoLink(env, link) {
  let url;
  try {
    url = new URL(link);
  } catch {
    return null;
  }
  let caminho = url.pathname;
  const curto = caminho.match(/^\/n\/(\d+)\/?$/);
  if (curto) {
    // O link curto é um redirecionamento do próprio site (arquivo _redirects em dist/).
    const pedido = new Request(`https://www.showtimebrasil.com/n/${curto[1]}/`, { redirect: 'manual' });
    const r = env.ASSETS ? await env.ASSETS.fetch(pedido) : await fetch(pedido);
    // Com o _redirects vem um 301 com "location"; sem ele, a página reserva /n/<id>/ traz o destino no link canônico.
    const destino = r.headers.get('location') || (await r.text().catch(() => '')).match(/rel="canonical" href="([^"]+)"/)?.[1] || '/';
    caminho = new URL(destino, 'https://www.showtimebrasil.com').pathname;
  }
  const m = caminho.match(/^\/(noticias|analises|artigos)\/([^/]+)\/?$/);
  return m ? `src/content/${m[1]}/${decodeURIComponent(m[2])}.md` : null;
}

async function comandoManchete(env, db, uid, chat, texto) {
  const editor = await db.ler('editor');
  if (!editor || editor.uid !== uid) return enviar(env, chat, 'Só o Pedro escolhe as manchetes.');
  const tirar = /^\/manchete\s+(tirar|remover|sair)\b/i.test(texto);
  const link = achaLink(texto);
  if (!link) return enviar(env, chat, AJUDA_MANCHETE);
  const caminho = await arquivoDoLink(env, link);
  if (!caminho) return enviar(env, chat, 'Não achei matéria nesse link. Mande o link do site (pode ser o curto, /n/…).');
  const r = await mudarManchete(env, caminho, !tirar);
  if (!r.ok) return enviar(env, chat, `⚠️ Não consegui: ${esc(r.erro)}. Tente de novo em um minuto.`);
  const nome = r.titulo ? `«${esc(r.titulo)}»` : 'A matéria';
  if (r.semMudanca) return enviar(env, chat, `${nome} já não estava nas Manchetes.`);
  return enviar(
    env,
    chat,
    tirar
      ? `✅ ${nome} saiu das Manchetes. Em uns 2 minutos a home atualiza.`
      : `⭐ ${nome} entrou nas <b>Manchetes</b> da home por 48 horas. Em uns 2 minutos está no ar.`,
  );
}

// ---------- Título de matéria publicada ----------

/** /titulo <link> <título novo>: mostra o antes e o depois e só troca quando o Pedro confirma no botão. */
async function comandoTitulo(env, db, uid, chat, texto) {
  const editor = await db.ler('editor');
  if (!editor || editor.uid !== uid) return enviar(env, chat, 'Só o Pedro troca o título das matérias.');
  const link = achaLink(texto);
  if (!link) {
    return enviar(env, chat, '<b>Trocar o título de uma matéria publicada</b> (só o Pedro)\nMande o link e o título novo, tudo na mesma mensagem:\n<code>/titulo https://www.showtimebrasil.com/n/1006/ Título novo aqui</code>\n\nSe mandar só o link, eu mostro o título de hoje para você copiar e editar.');
  }
  const caminho = await arquivoDoLink(env, link);
  if (!caminho) return enviar(env, chat, 'Não achei matéria nesse link. Mande o link do site (pode ser o curto, /n/…).');
  const novo = texto.replace(/^\/t[ií]tulo(@\w+)?/i, '').replace(link, '').replace(/\s+/g, ' ').trim().replace(/^"(.*)"$/, '$1').trim();
  const atual = await mudarTitulo(env, caminho); // sem título novo: só lê
  if (!atual.ok) return enviar(env, chat, `⚠️ Não consegui: ${esc(atual.erro)}. Tente de novo em um minuto.`);
  if (!novo) return enviar(env, chat, `O título de hoje é:\n<b>${esc(atual.titulo)}</b>\n\nToque para copiar, cole aqui, mude o que quiser e mande:\n<code>/titulo ${esc(link)} ${esc(atual.titulo)}</code>`);
  if (novo === atual.titulo) return enviar(env, chat, 'Esse já é o título da matéria.');
  if (novo.length < 10 || novo.length > 160) return enviar(env, chat, `O título precisa ter entre 10 e 160 letras. Esse tem ${novo.length}.`);
  const em = Date.now();
  await db.gravar(`titulo:${uid}`, { caminho, link, novo, em });
  return enviar(env, chat, `✏️ <b>Trocar o título?</b>\n\nAntes: ${esc(atual.titulo)}\n\nDepois: <b>${esc(novo)}</b>${novo.length > 90 ? `\n\n⚠️ São ${novo.length} letras: no Google, o fim do título pode ser cortado.` : ''}`, {
    reply_markup: teclado([[{ text: '✅ Sim, trocar', callback_data: `titsim:${em}` }], [{ text: '❌ Deixar como está', callback_data: `titnao:${em}` }]]),
  });
}

// ---------- Cards de dia de jogo e de pós-jogo ----------

/** /jogos mostra se está ligado e o que vem aí; /jogos ligar e /jogos desligar mudam. */
async function comandoJogos(env, db, uid, chat, texto) {
  const editor = await db.ler('editor');
  if (!editor || editor.uid !== uid) return enviar(env, chat, 'Só o Pedro mexe nos posts dos jogos.');
  if (/\brefazer\b/i.test(texto)) {
    if (await db.ler('jogos:desligado')) return enviar(env, chat, 'Os posts dos jogos estão desligados. Mande <code>/jogos ligar</code> primeiro.');
    const lista = await jogosParaRefazer(env, await db.listar('feito:'));
    if (!lista.length) return enviar(env, chat, 'Não há post de jogo para refazer agora.');
    return enviar(env, chat, '🔁 <b>Refazer post de jogo</b>\n1. Apague o post antigo no X e no Instagram (eu não consigo apagar por você).\n2. Toque no jogo abaixo, e ele sai de novo com o texto e a arte de agora.', {
      reply_markup: teclado(lista.map((j) => [{ text: `🔁 Já apaguei. Postar: ${j.titulo}`, callback_data: `refaz:${j.chave}` }])),
    });
  }
  if (/\b(desligar|parar)\b/i.test(texto)) await db.gravar('jogos:desligado', true);
  else if (/\bligar\b/i.test(texto)) await db.apagar('jogos:desligado');
  const desligado = await db.ler('jogos:desligado');
  const hora = (iso) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const agora = Date.now();
  const { agenda } = await lerRedes(env);
  return enviar(
    env,
    chat,
    [
      desligado ? '⏸️ <b>Posts dos jogos: desligados</b>' : '🏀 <b>Posts dos jogos: ligados</b>',
      'O card de dia de jogo sai de manhã, junto com a notícia de onde assistir. O de pós-jogo sai minutos depois do fim da partida.',
      '',
      ...agenda.map((j) => `• Jogo de ${hora(j.inicio)}: card a partir de ${hora(j.dia)}${j.noticia ? ' (notícia no ar)' : ''}`),
      '',
      desligado ? 'Para voltar: <code>/jogos ligar</code>' : 'Para parar: <code>/jogos desligar</code>\nPara trocar um post que já saiu: <code>/jogos refazer</code>',
    ].join('\n'),
  );
}

// ---------- Instagram: matéria que já está no ar ----------

/** /instagram <link>: manda uma matéria já publicada para o Instagram, pelo mesmo caminho do post automático. */
async function comandoInstagram(env, db, uid, chat, texto) {
  const editor = await db.ler('editor');
  if (!editor || editor.uid !== uid) return enviar(env, chat, 'Só o Pedro manda matéria para o Instagram.');
  const link = achaLink(texto);
  if (!link) {
    return enviar(env, chat, '<b>Instagram</b> (só o Pedro)\nManda para o feed uma matéria que já está no site:\n<code>/instagram https://www.showtimebrasil.com/n/1022/</code>\n\nManchetes, análises e colunas novas já vão sozinhas.');
  }
  if (!env.BUFFER_API_KEY) return enviar(env, chat, 'Falta a chave do Buffer (BUFFER_API_KEY) no Cloudflare.');
  const pagina = (await arquivoDoLink(env, link))?.replace('src/content', '').replace(/\.md$/, '/');
  const m = pagina ? await materiaNoAr(env, pagina) : null;
  if (!m?.numero || !m.titulo) return enviar(env, chat, 'Não achei matéria nesse link. Mande o link do site (pode ser o curto, /n/…).');
  const card = `${SITE}/insta/${m.numero}.jpg`;
  const temCard = await (env.ASSETS ? env.ASSETS.fetch(new Request(card)) : fetch(card));
  if (temCard.status !== 200) return enviar(env, chat, 'Essa matéria é antiga e não tem mais card. O site guarda os das 30 mais novas.');
  await db.agendarX({ pr: `n${m.numero}`, rede: 'instagram', pedido: true, pagina, link: `${SITE}/n/${m.numero}/`, titulo: m.titulo, chat });
  return enviar(env, chat, `📸 «${esc(tituloNasRedes(m.titulo, pagina))}» vai para o Instagram em menos de um minuto. Eu aviso aqui.`);
}

// ---------- Botões ----------

async function botao(q, env, db) {
  const uid = String(q.from.id);
  const chat = q.message?.chat.id;
  const msgId = q.message?.message_id;
  const [acao, arg] = String(q.data || '').split(':');
  const responder = (text = '') => tg(env, 'answerCallbackQuery', { callback_query_id: q.id, text });
  const editar = (text, reply_markup) =>
    tg(env, 'editMessageText', { chat_id: chat, message_id: msgId, text, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup });
  const tirarBotoes = () => tg(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: msgId, reply_markup: teclado([]) });

  if (acao === 'eu') {
    if (!(await db.ler(`entrando:${uid}`))) return responder('Mande /entrar CÓDIGO primeiro.');
    const nome = REMETENTES[Number(arg)];
    const usuarios = await db.listar('usuario:');
    if (!nome || Object.entries(usuarios).some(([k, u]) => k !== `usuario:${uid}` && u.nome === nome)) return responder('Esse nome já está cadastrado.');
    await db.gravar(`usuario:${uid}`, { nome, chat });
    await db.apagar(`entrando:${uid}`);
    if (nome === EDITOR) await db.gravar('editor', { uid, chat });
    await responder('Cadastrado!');
    await editar(`✅ Pronto, ${esc(nome)}! Você está cadastrado.${nome === EDITOR ? '\n\nVocê é o editor: as matérias prontas chegam aqui para você aprovar.' : ''}`);
    return enviar(env, chat, AJUDA);
  }

  const usuario = await db.ler(`usuario:${uid}`);
  if (!usuario) return responder('Mande /entrar CÓDIGO primeiro.');

  if (acao === 'tipo' || acao === 'autor' || acao === 'voltar' || acao === 'cancelar') {
    const r = await db.ler(`rascunho:${uid}`);
    if (!r) {
      await responder('Essa pauta já foi enviada ou cancelada.');
      return tirarBotoes();
    }
    if (acao === 'cancelar') {
      await db.apagar(`rascunho:${uid}`);
      await responder('Cancelada');
      return editar('❌ Pauta cancelada.');
    }
    if (acao === 'voltar') {
      delete r.tipo;
      await db.gravar(`rascunho:${uid}`, r);
      await responder();
      return editar(painel(r), botoesTipo());
    }
    if (acao === 'tipo') {
      r.tipo = TIPOS[Number(arg)] || TIPOS[0];
      await db.gravar(`rascunho:${uid}`, r);
      await responder(r.tipo);
      return editar(painel(r), botoesAutor());
    }
    // autor: envia a pauta
    if (!r.tipo) return responder('Escolha o tipo primeiro.');
    if (!r.link && !r.obs.length && !(r.docs || []).length) {
      return responder('Falta a pauta: mande um link, um áudio, um texto ou um documento.');
    }
    const autor = AUTORES[Number(arg)] || 'Showtime Brasil';
    await responder('Enviando...');
    const resumo = r.link || r.obs[0]?.replace(/^\(áudio\) /, '') || r.docs?.[0]?.nome || '';
    const numero = await criarIssue(
      env,
      tituloDaPauta(r.tipo, usuario.nome, resumo),
      corpoDaPauta({ link: r.link, tipo: r.tipo, autor, observacao: r.obs.join('\n\n'), remetente: usuario.nome, origem: 'pelo robô do Telegram', fotos: r.fotos, fontes: r.fontes, docs: r.docs, chat }),
    );
    if (!numero) return enviar(env, chat, '⚠️ O GitHub não aceitou a pauta agora. Tente tocar no nome de novo em um minuto.');
    await db.apagar(`rascunho:${uid}`);
    await db.gravar(`pauta:${numero}`, { chat, nome: usuario.nome, link: r.link });
    await editar(`✅ <b>Pauta nº ${numero} enviada!</b>\n${esc(r.tipo)} · assina ${esc(autor)}\n${esc(r.link)}\n\nEm uns 5 a 10 minutos a matéria fica pronta e vai para o Pedro aprovar. Te aviso quando sair.`);
    const editor = await db.ler('editor');
    if (editor && editor.uid !== uid) await enviar(env, editor.chat, `📥 Nova pauta nº ${numero} de <b>${esc(usuario.nome)}</b>: ${esc(r.tipo)}\n${esc(r.link)}\n\nO redator já está escrevendo.`);
    return;
  }

  // Daqui para baixo, só o editor.
  const editor = await db.ler('editor');
  if (!editor || editor.uid !== uid) return responder('Só o Pedro aprova as matérias.');
  if (acao === 'titsim' || acao === 'titnao') {
    const t = await db.ler(`titulo:${uid}`);
    // O número no botão é a hora do pedido: botão de um pedido velho não troca o título de outro.
    if (!t || String(t.em) !== arg) {
      await responder('Esse pedido já foi resolvido.');
      return tirarBotoes();
    }
    if (acao === 'titnao') {
      await responder();
      await db.apagar(`titulo:${uid}`);
      return editar('Ok, o título ficou como estava.');
    }
    await responder('Trocando...');
    const r = await mudarTitulo(env, t.caminho, t.novo);
    if (!r.ok) return enviar(env, chat, `⚠️ Não consegui trocar: ${esc(r.erro)}. Toque no botão de novo em um minuto.`);
    await db.apagar(`titulo:${uid}`);
    return editar(`✅ <b>Título trocado!</b> Em uns 2 minutos está no ar:\n<b>${esc(t.novo)}</b>\n${esc(t.link)}\n\nO endereço da página não muda, e o que já saiu no X e no Instagram continua com o título antigo.`);
  }
  if (acao === 'refaz') {
    await responder('Postando de novo...');
    await tirarBotoes();
    const n = await db.refazerJogo(arg);
    return enviar(env, chat, n ? '🔁 Vai sair de novo em cerca de um minuto. Eu aviso aqui.' : 'Não deu: o prazo desse post já passou.');
  }
  const pr = Number(arg);
  const pedido = (await db.ler(`pedido:${pr}`)) || {};
  const nomeMateria = pedido.titulo ? `«${esc(pedido.titulo)}»` : `do pedido nº ${pr}`;

  if (acao === 'pub') {
    await responder();
    return tg(env, 'editMessageReplyMarkup', {
      chat_id: chat, message_id: msgId,
      reply_markup: teclado([[{ text: '✅ Sim, publicar agora', callback_data: `pubsim:${pr}` }], [{ text: '↩️ Voltar', callback_data: `volta:${pr}` }]]),
    });
  }
  if (acao === 'pubm') {
    await responder();
    return tg(env, 'editMessageReplyMarkup', {
      chat_id: chat, message_id: msgId,
      reply_markup: teclado([[{ text: '⭐ Sim, publicar como manchete', callback_data: `pubmsim:${pr}` }], [{ text: '↩️ Voltar', callback_data: `volta:${pr}` }]]),
    });
  }
  if (acao === 'desc') {
    await responder();
    return tg(env, 'editMessageReplyMarkup', {
      chat_id: chat, message_id: msgId,
      reply_markup: teclado([[{ text: '🗑️ Sim, descartar', callback_data: `descsim:${pr}` }], [{ text: '↩️ Voltar', callback_data: `volta:${pr}` }]]),
    });
  }
  if (acao === 'volta') {
    await responder();
    return tg(env, 'editMessageReplyMarkup', { chat_id: chat, message_id: msgId, reply_markup: botoesAprovacao(pr) });
  }
  if (acao === 'pubsim' || acao === 'pubmsim') {
    const comoManchete = acao === 'pubmsim';
    await responder('Publicando...');
    let r;
    try {
      r = await publicarPedido(env, pr, { manchete: comoManchete });
    } catch (e) {
      r = { ok: false, erro: String(e).slice(0, 150) };
    }
    if (!r.ok) {
      if (r.jaFechado) {
        await tirarBotoes();
        return enviar(env, chat, 'Esse pedido já foi publicado ou fechado.');
      }
      return enviar(env, chat, `⚠️ Não consegui publicar agora: ${esc(r.erro)}. Tente de novo em um minuto.`);
    }
    await tirarBotoes();
    const link = pedido.linkCurto ? `${SITE}/n/${pedido.linkCurto}/` : SITE;
    await enviar(
      env,
      chat,
      `✅ <b>Publicado!</b> Em uns 2 minutos está no ar:\n${link}${comoManchete ? `\n\n⭐ Entrou nas <b>Manchetes</b> da home e fica lá por 48 horas. Para tirar antes: <code>/manchete tirar ${link}</code>` : ''}`,
    );
    // Post do X sempre com a foto da manchete (pedido do Pedro, 21/12). Com a chave do Buffer, sai sozinho
    // quando a matéria estiver no ar (worker/x.js); sem ela, ou se falhar, vem pronto para postar na mão.
    // O texto é o título (pedido do Pedro, 23/12): análise e coluna ganham o rótulo na frente; notícia, não.
    const textoX = textoDoPost(tituloNasRedes(pedido.titulo, r.pagina) || pedido.postX, link);
    if (env.BUFFER_API_KEY && r.pagina && pedido.titulo) {
      const item = { pr, pagina: r.pagina, link, texto: textoX, titulo: pedido.titulo, foto: pedido.foto || null, chat };
      await db.agendarX(item);
      if (pedido.linkCurto) {
        if (vaiProInstagram(r.pagina, comoManchete)) await db.agendarX({ ...item, rede: 'instagram' });
        await db.agendarX({ ...item, rede: 'whatsapp' });
      }
      await enviar(env, chat, '🐦 O post do X sai sozinho, com a foto, assim que a matéria estiver no ar. Eu aviso aqui.');
    } else {
      await postParaPostarNaMao(env, chat, textoX, pedido.foto);
    }
    if (pedido.remetente && pedido.remetente.chat !== chat) await enviar(env, pedido.remetente.chat, `🎉 Sua pauta virou matéria publicada: ${nomeMateria}\n${link}`);
    await db.apagar(`pedido:${pr}`);
    return;
  }
  if (acao === 'descsim') {
    await responder('Descartada');
    await gh(env, `/repos/${REPO}/pulls/${pr}`, { method: 'PATCH', body: { state: 'closed' } });
    if (pedido.issue) await gh(env, `/repos/${REPO}/issues/${pedido.issue}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'not_planned' } });
    await tirarBotoes();
    await enviar(env, chat, `🗑️ Matéria ${nomeMateria} descartada.`);
    if (pedido.remetente && pedido.remetente.chat !== chat) await enviar(env, pedido.remetente.chat, `A matéria da sua pauta (${nomeMateria}) não vai ao ar desta vez. Valeu pela pauta!`);
    await db.apagar(`pedido:${pr}`);
    return;
  }
  if (acao === 'aj') {
    await responder();
    await db.gravar(`ajuste:${uid}`, { pr, em: Date.now() });
    return enviar(env, chat, `✏️ O que mudar na matéria ${nomeMateria}?\nEscreva, mande um 🎙️ áudio, uma 📸 foto nova para a manchete ou um 📄 documento.`, {
      reply_markup: { force_reply: true, input_field_placeholder: 'O que mudar?' },
    });
  }
  return responder();
}

// ---------- Avisos que vêm da automação do GitHub ----------

/** POST /api/avisar (scripts/avisar-pauta.mjs): matéria pronta, ajustada ou falha. Autenticado com x-chave = TELEGRAM_BOT_TOKEN. */
export async function avisar(request, env) {
  if (request.method !== 'POST') return json(405, { erro: 'POST' });
  if (!env.TELEGRAM_BOT_TOKEN || request.headers.get('x-chave') !== env.TELEGRAM_BOT_TOKEN) return json(401, { erro: 'chave' });
  const d = await request.json().catch(() => null);
  if (!d) return json(400, { erro: 'json' });
  const db = estado(env);
  const editor = await db.ler('editor');
  if (!editor) return json(409, { erro: 'O Pedro ainda não entrou no robô.' });
  const pauta = d.issue ? await db.ler(`pauta:${d.issue}`) : null;

  if (d.evento === 'falhou') {
    const texto = `⚠️ <b>${d.pr ? `Não consegui ajustar a matéria do pedido nº ${d.pr}` : `Não saiu matéria da pauta nº ${d.issue}`}</b>\n\n${esc(d.motivo || 'Sem detalhes.')}`;
    await enviar(env, editor.chat, texto);
    if (!d.pr && pauta && pauta.chat !== editor.chat) await enviar(env, pauta.chat, `A pauta nº ${d.issue} não virou matéria:\n${esc(d.motivo || 'sem detalhes')}`);
    return json(200, { ok: true });
  }

  // pronta ou ajustada
  const cabeca = d.evento === 'ajustada' ? '✏️ <b>Versão ajustada</b>' : '📰 <b>Matéria pronta para aprovar</b>';
  if (d.resposta) await enviar(env, editor.chat, `${cabeca}\n<i>${esc(d.resposta)}</i>`);
  // A foto da manchete fica guardada (pelo código do Telegram) para voltar junto com o post do X na hora de publicar.
  let fotoManchete = null;
  for (const [i, m] of (d.materias || []).entries()) {
    if (m.foto) {
      const f = await tg(env, 'sendPhoto', { chat_id: editor.chat, photo: m.foto, caption: m.legenda, parse_mode: 'HTML' });
      if (!f.ok) await enviar(env, editor.chat, m.legenda);
      else fotoManchete ||= f.result?.photo?.at(-1)?.file_id || null;
    } else {
      await enviar(env, editor.chat, m.legenda);
    }
    const ultima = i === d.materias.length - 1;
    for (const [j, parte] of m.partes.entries()) {
      const fim = ultima && j === m.partes.length - 1;
      await enviar(env, editor.chat, parte, fim ? { reply_markup: botoesAprovacao(d.pr) } : {});
    }
  }
  await db.gravar(`pedido:${d.pr}`, {
    issue: d.issue,
    titulo: d.titulo,
    linkCurto: d.linkCurto,
    postX: d.postX,
    foto: fotoManchete || d.materias?.find((m) => m.foto)?.foto || null,
    remetente: pauta ? { chat: pauta.chat, nome: pauta.nome } : null,
  });
  if (d.evento === 'pronta' && pauta && pauta.chat !== editor.chat) {
    await enviar(env, pauta.chat, `📰 Sua pauta nº ${d.issue} virou matéria: «${esc(d.titulo)}». Está com o Pedro para aprovar.`);
  }
  return json(200, { ok: true });
}

/** GET /api/anexo?file_id=...: a automação baixa a foto enviada pelo Telegram. Autenticado com x-chave. */
export async function anexo(request, env) {
  if (!env.TELEGRAM_BOT_TOKEN || request.headers.get('x-chave') !== env.TELEGRAM_BOT_TOKEN) return json(401, { erro: 'chave' });
  const fileId = new URL(request.url).searchParams.get('file_id') || '';
  const r = fileId ? await baixarArquivo(env, fileId) : null;
  if (!r) return json(404, { erro: 'arquivo não encontrado' });
  return new Response(r.body, { headers: { 'content-type': r.headers.get('content-type') || 'application/octet-stream' } });
}

/** Aviso de pauta que veio pela página /pauta/ do site. */
export async function avisarPautaDoSite(env, numero, remetente, tipo, link) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.ESTADO) return;
  const editor = await estado(env).ler('editor');
  if (editor) await enviar(env, editor.chat, `📥 Nova pauta nº ${numero} de <b>${esc(remetente)}</b> (pelo site): ${esc(tipo)}\n${esc(link)}\n\nO redator já está escrevendo.`);
}
