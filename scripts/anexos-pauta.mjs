// Baixa o que a diretoria mandou pelo Telegram para a pasta anexos/ (usada pela automação da Caixa de pautas).
//   node scripts/anexos-pauta.mjs issue 12        anexos da pauta nº 12
//   node scripts/anexos-pauta.mjs comentario 345  anexos de um pedido de ajuste (comentário nº 345)
// Precisa de: GH_TOKEN (GitHub) e CHAVE_ROBO (o mesmo TELEGRAM_BOT_TOKEN do Cloudflare).
// Fotos: anexos/foto-1.jpg, foto-2.jpg..., já registradas no banco de fotos (chave pauta-N-foto-1 ou ajuste-ID-foto-1);
// no ajuste, a foto 1 já vira a manchete. Documentos: anexos/doc-1-<nome>; Word e PDF ganham também um .txt com o texto.
// PDF sem texto dentro (feito com "Imprimir em PDF" ou escaneado) vira imagens: anexos/doc-1-<nome>-paginas/pagina-01.jpg...
// O resumo do que foi feito fica em anexos/LEIA.txt.
// A pasta anexos/ não vai para o repositório.

import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { fotoExterna } from './foto.mjs';

const [modo, numero] = process.argv.slice(2);
const REPO = process.env.GITHUB_REPOSITORY || 'lashowtimebrasil/showtime-brasil-site';
const SITE = process.env.SITE_URL || 'https://www.showtimebrasil.com';
const API = process.env.GITHUB_API_URL || 'https://api.github.com';
const { GH_TOKEN, CHAVE_ROBO } = process.env;

if (!CHAVE_ROBO) {
  console.log('Sem CHAVE_ROBO: nada a baixar do Telegram.');
  process.exit(0);
}
const caminho = modo === 'comentario' ? `/repos/${REPO}/issues/comments/${numero}` : `/repos/${REPO}/issues/${numero}`;
const r = await fetch(`${API}${caminho}`, {
  headers: { authorization: `Bearer ${GH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'showtime-brasil' },
});
const dadosDoComentario = r.ok ? await r.json() : null;
const corpo = dadosDoComentario?.body || '';
const lista = (marca) => (corpo.match(new RegExp(`<!-- telegram-${marca}: ([^>]+?) -->`))?.[1] || '').split(',').map((s) => s.trim()).filter(Boolean);
const fotos = lista('fotos');
// Fonte de cada foto, escrita por quem mandou ("fonte: ESPN"). Vira o crédito "Reprodução / ESPN".
const fontes = lista('fontes').map((f) => (f === '-' ? '' : decodeURIComponent(f)));
function creditoDaFonte(texto = '') {
  const fonte = texto.match(/https?:\/\/[^\s<>"]+/)?.[0] || '';
  let nome = texto.replace(fonte, '').replace(/^\s*reprodu[çc][ãa]o\s*[/:-]?\s*/i, '').replace(/[\s,;(/-]+$/, '').trim();
  if (!nome && fonte) {
    const u = new URL(fonte);
    const site = u.hostname.replace(/^(www|m|mobile)\./, '');
    const perfil = u.pathname.split('/')[1];
    nome = /^(x|twitter)\.com$/.test(site) && perfil && perfil !== 'i' ? `@${perfil} (X)` : site;
  }
  return { credito: nome ? `Reprodução / ${nome}` : 'Reprodução', fonte };
}
const docs = lista('docs').map((s) => {
  const [id, nome = 'documento'] = s.split('|');
  return { id, nome: decodeURIComponent(nome) };
});
if (!fotos.length && !docs.length) {
  console.log('Nada enviado pelo Telegram.');
  process.exit(0);
}

async function baixar(id) {
  const f = await fetch(`${SITE}/api/anexo?file_id=${encodeURIComponent(id)}`, { headers: { 'x-chave': CHAVE_ROBO } });
  if (!f.ok) {
    console.log(`Não consegui baixar um anexo (${f.status}).`);
    return null;
  }
  return Buffer.from(await f.arrayBuffer());
}

/** Texto de um .docx (é um zip com word/document.xml). */
function textoDoWord(arquivo) {
  const xml = execFileSync('unzip', ['-p', arquivo, 'word/document.xml'], { maxBuffer: 50e6 }).toString('utf8');
  return xml
    .replace(/<w:tab\/>/g, '\t')
    .replace(/<w:br[^>]*\/>/g, '\n')
    .replace(/<\/w:p>/g, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const PAGINAS_MAX = 20;
/** Tira o texto do PDF. Se quase não houver texto, transforma as páginas em imagens para o Claude ler. Precisa do poppler-utils. */
async function lerPdf(arquivo) {
  const paginas = Number(execFileSync('pdfinfo', [arquivo]).toString().match(/^Pages:\s+(\d+)/m)?.[1]) || 1;
  execFileSync('pdftotext', ['-layout', arquivo, `${arquivo}.txt`]);
  const letras = (await readFile(`${arquivo}.txt`, 'utf8')).replace(/\s/g, '').length;
  if (letras / paginas >= 100) return `${arquivo}: o texto está em ${arquivo}.txt.`;
  await rm(`${arquivo}.txt`); // vazio ou quase: só confundiria
  const pasta = `${arquivo}-paginas`;
  await mkdir(pasta, { recursive: true });
  execFileSync('pdftoppm', ['-jpeg', '-r', '110', '-l', String(PAGINAS_MAX), arquivo, `${pasta}/pagina`]);
  const n = (await readdir(pasta)).length;
  return `${arquivo}: este PDF não tem texto dentro, só a imagem das páginas. Leia com a ferramenta Read, uma por uma, as ${n} imagens da pasta ${pasta}/${paginas > n ? ` (o PDF tem ${paginas} páginas; só as ${n} primeiras viraram imagem)` : ''}. Trecho coberto ou ilegível: não adivinhe, deixe de fora e avise em "O que conferir".`;
}

await mkdir('anexos', { recursive: true });
const leia = [];
let n = 0;
for (const id of fotos) {
  const b = await baixar(id);
  if (!b) continue;
  n += 1;
  await writeFile(`anexos/foto-${n}.jpg`, b);
  console.log(`Baixada: anexos/foto-${n}.jpg`);
  // Já registra no banco de fotos do site, para ninguém precisar rodar comando nenhum.
  const chave = `${modo === 'comentario' ? 'ajuste' : 'pauta'}-${numero}-foto-${n}`;
  try {
    const { credito, fonte } = creditoDaFonte(fontes[fotos.indexOf(id)]);
    await fotoExterna({ chave, nome: 'Foto enviada pela diretoria', local: `anexos/foto-${n}.jpg`, credito, fonte });
    leia.push(`anexos/foto-${n}.jpg já está registrada no site com a chave "${chave}" (src/data/fotos.json, crédito "${credito}").${credito === 'Reprodução' ? ' Quem mandou não disse a fonte: só complete o crédito se tiver certeza de onde a foto saiu.' : ' O crédito foi informado por quem mandou: não mude.'}`);
    console.log(`Registrada como "${chave}"`);
  } catch (e) {
    console.log(`Não consegui registrar a foto ${n}: ${e.message}`);
  }
}

// No ajuste, a primeira foto enviada vira a manchete na hora: troca o "foto:" das matérias deste pedido.
if (modo === 'comentario' && leia.length) {
  const chave = `ajuste-${numero}-foto-1`;
  // As matérias do pedido, pela API do GitHub (o comentário diz de qual pedido é).
  const pr = String(dadosDoComentario?.issue_url || '').match(/\/issues\/(\d+)$/)?.[1];
  let arquivos = [];
  if (pr) {
    const f = await fetch(`${API}/repos/${REPO}/pulls/${pr}/files?per_page=100`, {
      headers: { authorization: `Bearer ${GH_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'showtime-brasil' },
    });
    arquivos = (f.ok ? await f.json() : [])
      .filter((x) => x.status !== 'removed' && /^src\/content\/(noticias|analises|artigos)\/[^/]+\.md$/.test(x.filename))
      .map((x) => x.filename)
      .filter((x) => existsSync(x));
  }
  if (!arquivos.length) console.log('Não achei a matéria do pedido para trocar a foto.');
  for (const f of arquivos) {
    const t = await readFile(f, 'utf8');
    if (!/^foto:/m.test(t)) continue;
    // A legenda antiga descreve a foto velha: fica uma neutra até o redator escrever a certa.
    await writeFile(f, t.replace(/^foto:.*$/m, `foto: "${chave}"`).replace(/^legendaFoto:.*$/m, 'legendaFoto: "Foto: reprodução"'));
    leia.push(`A manchete de ${f} já foi trocada para "${chave}". Falta só reescrever a legendaFoto descrevendo a foto nova (olhe anexos/foto-1.jpg).`);
    console.log(`Manchete trocada em ${f}`);
  }
}
let d = 0;
for (const doc of docs) {
  const b = await baixar(doc.id);
  if (!b) continue;
  d += 1;
  const nome = doc.nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.-]+/g, '-').slice(-80);
  const arquivo = `anexos/doc-${d}-${nome}`;
  await writeFile(arquivo, b);
  console.log(`Baixado: ${arquivo}`);
  try {
    if (/\.docx$/i.test(nome)) {
      await writeFile(`${arquivo}.txt`, textoDoWord(arquivo));
      console.log(`Texto do Word: ${arquivo}.txt`);
    } else if (/\.pdf$/i.test(nome)) {
      leia.push(await lerPdf(arquivo));
      console.log(leia.at(-1));
    }
  } catch (e) {
    console.log(`Não consegui tirar o texto de ${arquivo} (${e.message.split('\n')[0]}). O Claude lê o original.`);
  }
}
if (leia.length) await writeFile('anexos/LEIA.txt', leia.join('\n') + '\n');
