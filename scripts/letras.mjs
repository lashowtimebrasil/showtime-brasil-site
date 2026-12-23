// Tira o desenho das letras da League Gothic e da Oswald e guarda em src/data/letras.json (usado no card do Instagram).
// Só precisa rodar de novo se faltar alguma letra: node scripts/letras.mjs
import * as fontkitten from 'fontkitten'; // vem junto com o Astro
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const basicas = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
const acentos = [...'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ“”‘’–—…·ºª°čćžšđČĆŽŠĐ'];
const FONTES = {
  titulo: ['league-gothic/files/league-gothic-latin-400-normal', 'league-gothic/files/league-gothic-latin-ext-400-normal'],
  texto: ['oswald/files/oswald-latin-500-normal', 'oswald/files/oswald-latin-ext-500-normal'],
};

const saida = {};
for (const [nome, arquivos] of Object.entries(FONTES)) {
  const fontes = arquivos.map((a) => fontkitten.create(readFileSync(join(raiz, 'node_modules', '@fontsource', `${a}.woff2`))));
  const letras = {};
  for (const c of [...basicas, ...acentos]) {
    const cp = c.codePointAt(0);
    const f = fontes.find((x) => x.hasGlyphForCodePoint(cp));
    if (!f) {
      console.log(`${nome}: a fonte não tem "${c}"`);
      continue;
    }
    const g = f.glyphForCodePoint(cp);
    letras[c] = [Math.round(g.advanceWidth), g.path.toSVG().replace(/-?\d+\.\d+/g, (n) => String(Math.round(Number(n))))];
  }
  saida[nome] = { em: fontes[0].unitsPerEm, letras };
}
writeFileSync(join(raiz, 'src', 'data', 'letras.json'), JSON.stringify(saida));
console.log('src/data/letras.json pronto');
