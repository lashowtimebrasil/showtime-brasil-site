// Último passo da automação da Caixa de pautas: manda a matéria pronta para o Pedro aprovar no Telegram.
//   node scripts/avisar-pauta.mjs escrever 12   depois de escrever a pauta nº 12 (procura o pedido do ramo pauta-12)
//   node scripts/avisar-pauta.mjs ajustar 34    depois de ajustar o pedido de publicação nº 34
// Também garante "rascunho: false" na matéria, para o Publicar do Telegram já pôr no ar.
// Precisa de: GH_TOKEN, CHAVE_ROBO (TELEGRAM_BOT_TOKEN) e, se houver, EXECUCAO (relatório do Claude).

import { readFile } from 'node:fs/promises';

/** Lê o cabeçalho da matéria (campos simples "chave: valor"). */
function lerCabecalho(texto) {
  const fm = {};
  for (const linha of texto.split('\n')) {
    const m = linha.match(/^(\w+):\s*(.*?)\s*$/);
    if (!m) continue;
    let v = m[2].replace(/\s+#.*$/, '');
    if (v.startsWith('"')) {
      try {
        v = JSON.parse(v);
      } catch {
        v = v.replace(/^"|"$/g, '');
      }
    } else if (v.startsWith("'")) v = v.replace(/^'|'$/g, '').replace(/''/g, "'");
    fm[m[1]] = v;
  }
  return fm;
}

const [modo, numeroTxt] = process.argv.slice(2);
const numero = Number(numeroTxt);
const REPO = process.env.GITHUB_REPOSITORY || 'lashowtimebrasil/showtime-brasil-site';
const SITE = process.env.SITE_URL || 'https://www.showtimebrasil.com';
const API = process.env.GITHUB_API_URL || 'https://api.github.com';
const { GH_TOKEN, CHAVE_ROBO, EXECUCAO } = process.env;
const ROTULO = { noticias: 'Notícia', analises: 'Análise', artigos: 'Artigo' };

if (!CHAVE_ROBO) {
  console.log('Sem CHAVE_ROBO: o robô do Telegram não está ligado. Nada a avisar.');
  process.exit(0);
}

async function gh(caminho, opcoes = {}) {
  const r = await fetch(`${API}${caminho}`, {
    ...opcoes,
    headers: { authorization: `Bearer ${GH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'showtime-brasil', 'content-type': 'application/json' },
  });
  return r.ok ? r.json() : null;
}

async function avisar(dados) {
  const r = await fetch(`${SITE}/api/avisar`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-chave': CHAVE_ROBO },
    body: JSON.stringify(dados),
  });
  console.log('Aviso ao Telegram:', r.status, await r.text());
}

/** O que o Claude disse no fim (resumo do que fez ou por que parou). */
async function respostaDoClaude() {
  if (!EXECUCAO) return '';
  try {
    const exec = JSON.parse(await readFile(EXECUCAO, 'utf8'));
    const fim = [...exec].reverse().find((e) => e.type === 'result');
    return String(fim?.result || '').trim().slice(0, 700);
  } catch {
    return '';
  }
}

// ---------- Markdown → HTML do Telegram ----------

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (s) =>
  esc(s)
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, (_, t, u) => `<a href="${u.replace(/"/g, '&quot;')}">${t}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<i>$2</i>')
    .replace(/(^|\s)_([^_\n]+)_/g, '$1<i>$2</i>');

function paraTelegram(md) {
  const blocos = [];
  let citacao = [];
  const fecharCitacao = () => {
    if (citacao.length) blocos.push(`<blockquote>${citacao.join('\n').trim()}</blockquote>`);
    citacao = [];
  };
  for (const linha of md.split('\n')) {
    const l = linha.trimEnd();
    if (/^>/.test(l)) {
      citacao.push(inline(l.replace(/^>\s?/, '')));
      continue;
    }
    fecharCitacao();
    if (!l.trim()) blocos.push('');
    else if (/^#{1,6}\s/.test(l)) blocos.push(`\n<b>${inline(l.replace(/^#{1,6}\s+/, ''))}</b>`);
    else if (/^\s*[-*]\s+/.test(l)) blocos.push(`• ${inline(l.replace(/^\s*[-*]\s+/, ''))}`);
    else if (/^\|/.test(l)) {
      if (/^\|[\s:|-]+\|$/.test(l)) continue;
      blocos.push(l.split('|').map((c) => c.trim()).filter(Boolean).map(inline).join(' · '));
    } else blocos.push(inline(l));
  }
  fecharCitacao();
  return blocos.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function fatiar(html, max = 3800) {
  const partes = [];
  let atual = '';
  for (const p of html.split('\n\n')) {
    if ((atual + '\n\n' + p).length > max && atual) {
      partes.push(atual);
      atual = p;
    } else atual = atual ? `${atual}\n\n${p}` : p;
  }
  if (atual) partes.push(atual);
  return partes;
}

// ---------- Pedido de publicação ----------

let pr;
if (modo === 'escrever') {
  const [dono] = REPO.split('/');
  const lista = await gh(`/repos/${REPO}/pulls?state=open&head=${dono}:pauta-${numero}`);
  pr = lista?.[0];
} else {
  pr = await gh(`/repos/${REPO}/pulls/${numero}`);
}

if (!pr || pr.state !== 'open') {
  const motivo = (await respostaDoClaude()) || 'O redator não abriu o pedido de publicação. Veja a pauta no GitHub para detalhes.';
  await avisar({ evento: 'falhou', issue: modo === 'escrever' ? numero : null, pr: modo === 'ajustar' ? numero : null, motivo });
  process.exit(0);
}

const ramo = pr.head.ref;
const issue = Number(pr.body?.match(/(?:Closes|Fixes|Resolves) #(\d+)/i)?.[1]) || (modo === 'escrever' ? numero : null);
const arquivos = ((await gh(`/repos/${REPO}/pulls/${pr.number}/files?per_page=100`)) || [])
  .filter((f) => f.status !== 'removed' && /^src\/content\/(noticias|analises|artigos)\/[^/]+\.md$/.test(f.filename))
  .map((f) => f.filename);

const lerArquivo = async (caminho) => {
  const c = await gh(`/repos/${REPO}/contents/${caminho}?ref=${encodeURIComponent(ramo)}`);
  return c ? { texto: Buffer.from(c.content, 'base64').toString('utf8'), sha: c.sha } : null;
};
const fotos = JSON.parse((await lerArquivo('src/data/fotos.json'))?.texto || '{}');
const conferir = (
  pr.body?.match(/#{1,6}\s*O que conferir:?\s*\n+([\s\S]*?)(?=\n#{1,6}\s|$)/i)?.[1] ||
  pr.body?.match(/\*\*O que conferir:?\*\*:?\s*([^\n]*(?:\n[-*] [^\n]*)*)/i)?.[1] ||
  ''
).trim().slice(0, 1500);

const materias = [];
let titulo = '';
let linkCurto = '';
let postX = '';
for (const caminho of arquivos) {
  const arq = await lerArquivo(caminho);
  if (!arq) continue;
  let { texto } = arq;
  // Garante que a matéria entra publicada quando o Pedro tocar em Publicar.
  if (!/^rascunho:\s*false\s*$/m.test(texto)) {
    texto = /^rascunho:.*$/m.test(texto) ? texto.replace(/^rascunho:.*$/m, 'rascunho: false') : texto.replace(/^---\n([\s\S]*?)\n---/, '---\n$1\nrascunho: false\n---');
    await gh(`/repos/${REPO}/contents/${caminho}`, {
      method: 'PUT',
      body: JSON.stringify({ message: 'Marca a matéria para publicar', content: Buffer.from(texto).toString('base64'), sha: arq.sha, branch: ramo }),
    });
  }
  const m = texto.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) continue;
  const fm = lerCabecalho(m[1]);
  const tipo = ROTULO[caminho.split('/')[2]] || 'Matéria';
  if (!titulo) {
    titulo = fm.titulo || '';
    linkCurto = fm.id ? String(fm.id) : '';
    // O post do X é o título (worker/x.js): análise e coluna ganham o rótulo na frente; notícia sai só com o título.
    const rotulo = { analises: 'Análise: ', artigos: 'Coluna: ' }[caminho.split('/')[2]] || '';
    postX = titulo.toLowerCase().startsWith(rotulo.trim().toLowerCase()) ? titulo : rotulo + titulo;
  }
  const f = fotos[fm.foto];
  const foto = f?.arquivo ? `https://raw.githubusercontent.com/${REPO}/${encodeURIComponent(ramo)}/public${f.arquivo}` : '';
  const legenda = [
    `<b>${esc(tipo.toUpperCase())}</b> · por ${esc(fm.autor || 'Showtime Brasil')}`,
    '',
    `<b>${esc(fm.titulo)}</b>`,
    `<i>${esc(fm.linhaFina)}</i>`,
    f ? `\n📷 ${esc(f.credito || '')}${/^reprodução$/i.test(f.credito || '') ? ' (sem fonte: toque em Ajustar e mande "fonte: ESPN")' : ''}` : '',
  ].join('\n').slice(0, 1000);
  const partes = fatiar(paraTelegram(m[2]));
  materias.push({ foto, legenda, partes });
}

if (!materias.length) {
  await avisar({ evento: 'falhou', issue, pr: modo === 'ajustar' ? pr.number : null, motivo: 'O pedido de publicação não tem matéria. ' + (await respostaDoClaude()) });
  process.exit(0);
}

const ultima = materias[materias.length - 1];
const extras = [];
if (postX) extras.push(`<b>Post para o X</b>\n<code>${esc(postX)} ${SITE}/n/${linkCurto}/</code>`);
if (conferir) extras.push(`<b>O que conferir</b>\n${paraTelegram(conferir)}`);
if (extras.length) ultima.partes.push(extras.join('\n\n'));

await avisar({
  evento: modo === 'ajustar' ? 'ajustada' : 'pronta',
  issue,
  pr: pr.number,
  titulo,
  linkCurto,
  postX,
  resposta: modo === 'ajustar' ? await respostaDoClaude() : '',
  materias,
});
