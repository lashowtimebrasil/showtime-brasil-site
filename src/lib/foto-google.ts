// Foto horizontal de cada matéria, 1200x675 (16:9), para o Google (busca e Discover) e para a prévia do link.
// O Google recomenda, para o Discover: 1200 px de largura ou mais, na horizontal, 16:9.
// https://developers.google.com/search/docs/appearance/google-discover
// O recorte é o mesmo que o site já mostra no alto da matéria (campo "foco" do banco de fotos).
// O post do X continua com a foto inteira (meta "showtime:foto", lida por worker/x.js).
import sharp from 'sharp';
import { join } from 'node:path';
import { fotoDe, type Foto, type Materia } from './dados';

export const LARGURA = 1200;
export const ALTURA = 675;
/** Esticar até 25% não se nota. Daí para cima a foto fica borrada, e é melhor mandar a original. */
const MENOR_RECORTE = 960;

/** O maior pedaço 16:9 que cabe na foto. */
const recorte = (l: number, a: number) => {
  const largura = Math.min(l, (a * LARGURA) / ALTURA);
  return { largura, altura: (largura * ALTURA) / LARGURA };
};
const precisa = (f: Foto) => {
  const prop = f.largura / f.altura;
  const jaServe = f.largura >= LARGURA && prop > 1.7 && prop < 1.85;
  return !jaServe && recorte(f.largura, f.altura).largura >= MENOR_RECORTE;
};

/** A imagem que vai para o Google: a versão horizontal ou, se a foto já serve (ou é pequena demais), a original. */
export function fotoGoogle(m: Materia) {
  const f = fotoDe(m.data.foto);
  return precisa(f) ? { arquivo: `/og/${m.data.id}.jpg`, largura: LARGURA, altura: ALTURA, nova: true } : { arquivo: f.arquivo, largura: f.largura, altura: f.altura, nova: false };
}

export async function fazerFotoGoogle(m: Materia): Promise<Buffer> {
  const foto = fotoDe(m.data.foto);
  const entrada = sharp(join(process.cwd(), 'public', foto.arquivo)).rotate();
  const { data, info } = await entrada.toBuffer({ resolveWithObject: true });
  const r = recorte(info.width, info.height);
  const [fx, fy] = (foto.foco ?? '50% 20%').split(/\s+/).map((n) => Math.min(1, Math.max(0, (parseFloat(n) || 0) / 100)));
  const [width, height] = [Math.floor(r.largura), Math.floor(r.altura)];
  return sharp(data)
    .extract({ left: Math.floor((info.width - width) * fx), top: Math.floor((info.height - height) * (fy ?? 0.2)), width, height })
    .resize(LARGURA, ALTURA, { fit: 'fill' })
    .flatten({ background: '#ffffff' })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
}
