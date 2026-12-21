// Cria o arquivo de uma notícia (ou artigo) novo, já com número do link curto, data, FOTO e rascunho: true.
//   npm run nova-noticia -- "Título da notícia" --foto "Nome do jogador"
//   npm run nova-noticia -- "Título da análise" --foto "Nome do jogador" --analise
//   npm run nova-noticia -- "Título do artigo" --foto "Nome do jogador" --artigo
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
const args = todosArgs.filter((a) => a !== '--artigo' && a !== '--analise');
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
  .slice(0, 70)
  .replace(/-$/, '');

// O número do link curto é único entre notícias e artigos.
let maior = 0;
for (const sub of ['noticias', 'analises', 'artigos']) {
  const p = join(raiz, 'src', 'content', sub);
  if (!existsSync(p)) continue;
  for (const f of await readdir(p)) {
    if (!f.endsWith('.md')) continue;
    const m = (await readFile(join(p, f), 'utf8')).match(/^id:\s*(\d+)/m);
    if (m) maior = Math.max(maior, Number(m[1]));
  }
}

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
id: ${maior + 1}
titulo: ${aspas(titulo)}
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
console.log(`Criado: src/content/${tipo}/${slug}.md (link curto /n/${maior + 1}/)`);
