// Cria o arquivo de uma notícia (ou artigo) novo, já com número do link curto, data, FOTO e rascunho: true.
//   npm run nova-noticia -- "Título da notícia" --foto "Nome do jogador"
//   npm run nova-noticia -- "Título da análise" --foto "Nome do jogador" --analise
//   npm run nova-noticia -- "Título do artigo" --foto "Nome do jogador" --artigo
//   npm run nova-noticia -- "Título" --foto "chave-da-foto" --id 1005   (número fixo; a Caixa de pautas usa 1000 + nº da pauta)
//   npm run nova-noticia -- "Título" --foto "chave-da-foto" --autor "Americo Gomes"   (quem assina; lista em src/data/autores.json)
// A foto é obrigatória: de quem jogou o jogo ou de quem é o assunto da notícia.
// Se o jogador ainda não estiver no banco de fotos, o script busca uma foto livre no Wikimedia Commons.
// Depois é só escrever o texto no arquivo criado e, para publicar, trocar rascunho para false.

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buscarFoto, slugDe } from './foto.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const todosArgs = process.argv.slice(2);
const tipo = todosArgs.includes('--artigo') ? 'artigos' : todosArgs.includes('--analise') ? 'analises' : 'noticias';
const pasta = join(raiz, 'src', 'content', tipo);
await mkdir(pasta, { recursive: true });
let args = todosArgs.filter((a) => a !== '--artigo' && a !== '--analise');
const iId = args.indexOf('--id');
const idFixo = iId >= 0 ? Number(args[iId + 1]) : 0;
if (iId >= 0) args = args.filter((_, k) => k !== iId && k !== iId + 1);
const iAutor = args.indexOf('--autor');
const autor = iAutor >= 0 ? (args[iAutor + 1] || '').trim() : 'Showtime Brasil';
if (iAutor >= 0) args = args.filter((_, k) => k !== iAutor && k !== iAutor + 1);
const autores = JSON.parse(await readFile(join(raiz, 'src', 'data', 'autores.json'), 'utf8'));
if (!autores.includes(autor)) {
  console.error(`Autor "${autor}" não está na lista. Use um destes: ${autores.join(', ')}`);
  process.exit(1);
}
const iFoto = args.indexOf('--foto');
const jogador = iFoto >= 0 ? (args[iFoto + 1] || '').trim() : '';
const titulo = args.filter((_, k) => iFoto < 0 || (k !== iFoto && k !== iFoto + 1)).join(' ').trim();
if (!titulo || !jogador) {
  console.error('Use: npm run nova-noticia -- "Título da notícia" --foto "Nome do jogador"');
  console.error('A foto é obrigatória: de quem jogou o jogo ou de quem é o assunto da notícia.');
  process.exit(1);
}

// Foto: usa a do banco se já existir; senão busca uma livre.
const banco = JSON.parse(await readFile(join(raiz, 'src', 'data', 'fotos.json'), 'utf8'));
let chaveFoto = Object.keys(banco).find((k) => k === slugDe(jogador) || slugDe(banco[k].nome) === slugDe(jogador));
if (!chaveFoto) {
  console.log(`Buscando foto livre de ${jogador}...`);
  try {
    const f = await buscarFoto(jogador);
    chaveFoto = f.slug;
    console.log(`Foto: ${f.credito} (${f.licenca}). Confira em public${f.arquivo}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

const slug = titulo
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '')
  .replace(/^(.{0,70})(-.*)?$/, '$1') // até 70 letras, sem cortar palavra no meio
  .slice(0, 70);

// O número do link curto é único entre notícias e artigos.
// Números a partir de 1000 são da Caixa de pautas (1000 + nº da pauta) e não entram na conta.
let maior = 0;
const usados = new Set();
for (const sub of ['noticias', 'analises', 'artigos']) {
  const p = join(raiz, 'src', 'content', sub);
  if (!existsSync(p)) continue;
  for (const f of await readdir(p)) {
    if (!f.endsWith('.md')) continue;
    const m = (await readFile(join(p, f), 'utf8')).match(/^id:\s*(\d+)/m);
    if (!m) continue;
    usados.add(Number(m[1]));
    if (Number(m[1]) < 1000) maior = Math.max(maior, Number(m[1]));
  }
}
if (idFixo && (!Number.isInteger(idFixo) || idFixo < 1 || usados.has(idFixo))) {
  console.error(`O número ${idFixo} não serve: precisa ser inteiro, positivo e ainda não usado.`);
  process.exit(1);
}
const id = idFixo || maior + 1;

const agora = new Date();
const br = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Sao_Paulo',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
}).format(agora).replace(' ', 'T');

const arquivo = join(pasta, `${slug}.md`);
if (existsSync(arquivo)) {
  console.error(`Já existe: ${arquivo}`);
  process.exit(1);
}

const aspas = (s) => JSON.stringify(s);
await writeFile(
  arquivo,
  `---
id: ${id}
titulo: ${aspas(titulo)}
autor: ${aspas(autor)}
linhaFina: ""
data: ${br}:00-03:00
foto: ${aspas(chaveFoto)}
legendaFoto: ""
tags: ["Lakers"]
postX: ""
fontes: []
rascunho: true
---

Primeiro parágrafo: o fato principal, em uma ou duas frases.

## Intertítulo

Contexto, números e o que vem a seguir.
`,
);
console.log(`Criado: src/content/${tipo}/${slug}.md (link curto /n/${id}/)`);
