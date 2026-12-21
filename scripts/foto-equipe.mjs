// Foto de alguém da equipe para a bolinha do Sobre e das matérias: recorta um quadrado do meio da foto.
//   npm run foto-equipe -- "C:\caminho\foto.jpg" "Raphael Silva"
//   npm run foto-equipe -- "C:\caminho\foto.jpg" "Raphael Silva" --foco esquerda   (ou direita, cima, baixo, rosto)
//   npm run foto-equipe -- "C:\caminho\foto.jpg" "Raphael Silva" --recorte 150,0,900   (x, y, lado do quadrado)
// Grava public/equipe/<nome>.jpg (400 x 400) e põe o caminho em src/data/equipe.json.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { slugDe } from './foto.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const iFoco = args.indexOf('--foco');
const foco = iFoco >= 0 ? args.splice(iFoco, 2)[1] : 'meio';
// --recorte x,y,lado: quadrado exato em pixels da foto original (para foto em pé, com o rosto no alto).
const iRec = args.indexOf('--recorte');
const recorte = iRec >= 0 ? args.splice(iRec, 2)[1].split(',').map(Number) : null;
const [arquivo, nome] = args;
if (!arquivo || !nome) {
  console.error('Use: npm run foto-equipe -- "C:\\caminho\\foto.jpg" "Nome da pessoa" [--foco esquerda|direita|cima|baixo|rosto]');
  process.exit(1);
}
const POSICOES = { meio: 'centre', esquerda: 'west', direita: 'east', cima: 'north', baixo: 'south', rosto: sharp.strategy.attention };
if (!(foco in POSICOES)) {
  console.error(`Foco "${foco}" não existe. Use: ${Object.keys(POSICOES).join(', ')}.`);
  process.exit(1);
}

const caminhoEquipe = join(raiz, 'src', 'data', 'equipe.json');
const equipe = JSON.parse(await readFile(caminhoEquipe, 'utf8'));
const pessoa = equipe.pessoas.find((p) => p.nome === nome);
if (!pessoa) {
  console.error(`"${nome}" não está em src/data/equipe.json. Nomes: ${equipe.pessoas.map((p) => p.nome).join(', ')}.`);
  process.exit(1);
}

const saida = `/equipe/${slugDe(nome)}.jpg`;
await mkdir(join(raiz, 'public', 'equipe'), { recursive: true });
let img = sharp(await readFile(arquivo)).rotate();
if (recorte) img = sharp(await img.extract({ left: recorte[0], top: recorte[1], width: recorte[2], height: recorte[2] }).toBuffer());
await img
  .resize(400, 400, { fit: 'cover', position: POSICOES[foco] })
  .jpeg({ quality: 86, mozjpeg: true })
  .toFile(join(raiz, 'public', saida));
pessoa.foto = saida;
await writeFile(caminhoEquipe, JSON.stringify(equipe, null, 2) + '\n');
console.log(`Pronto: public${saida} (recorte quadrado, foco: ${foco}).`);
