// Card do Instagram de cada matéria: 1080x1350 (4:5) em JPG, feito na hora de gerar o site.
// O Instagram só aceita JPG e proporção entre 4:5 e 1,91:1; por isso não dá para mandar a foto crua de qualquer tamanho.
// As letras viram desenho (src/data/letras.json, tirado da League Gothic e da Oswald): assim o card sai igual
// no computador do Pedro e no Cloudflare, que não tem as fontes instaladas.
import sharp from 'sharp';
import { join } from 'node:path';
import letras from '../data/letras.json';
import { fotoDe, type Materia } from './dados';

type Fonte = keyof typeof letras;
const L = 1080;
const A = 1350;
const FOTO = 760; // altura da foto; o resto é o painel roxo com o título
const MARGEM = 70;

const glifo = (fonte: Fonte, c: string): [number, string] => {
  const g = letras[fonte].letras as unknown as Record<string, [number, string]>;
  return g[c] ?? g[c.normalize('NFD')[0]] ?? g[' '];
};
export const medir = (fonte: Fonte, texto: string, tam: number, esp = 0) =>
  [...texto].reduce((s, c) => s + (glifo(fonte, c)[0] * tam) / letras[fonte].em + esp, 0);

export function escrever(fonte: Fonte, texto: string, x: number, y: number, tam: number, cor: string, esp = 0) {
  const e = tam / letras[fonte].em;
  let svg = '';
  for (const c of texto) {
    const [avanco, d] = glifo(fonte, c);
    if (d) svg += `<path transform="translate(${x.toFixed(1)} ${y}) scale(${e.toFixed(5)} ${(-e).toFixed(5)})" d="${d}"/>`;
    x += avanco * e + esp;
  }
  return `<g fill="${cor}">${svg}</g>`;
}

/** Quebra o título em linhas, no maior tamanho que couber no painel. */
function encaixar(titulo: string, largura: number, altura: number) {
  for (let tam = 128; ; tam -= 4) {
    const linhas: string[] = [];
    for (const p of titulo.split(/\s+/)) {
      const junto = linhas.length ? `${linhas[linhas.length - 1]} ${p}` : p;
      if (linhas.length && medir('titulo', junto, tam) <= largura) linhas[linhas.length - 1] = junto;
      else linhas.push(p);
    }
    const cabe = linhas.length * tam * 1.06 <= altura && linhas.every((l) => medir('titulo', l, tam) <= largura);
    if (cabe || tam <= 48) return { linhas, tam };
  }
}

/** Mesmos nomes do post automático (worker/x.js): o Pedro chama o Artigo assinado de Coluna nas redes. */
const ROTULO_CARD: Record<Materia['collection'], string> = { noticias: 'Notícia', analises: 'Análise', artigos: 'Coluna' };

export async function cardInstagram(m: Materia): Promise<Buffer> {
  const foto = fotoDe(m.data.foto);
  const arquivo = join(process.cwd(), 'public', foto.arquivo);
  // Recorta a foto no mesmo ponto que o site mostra (campo "foco" do banco de fotos).
  const [fx, fy] = (foto.foco ?? '50% 20%').split(/\s+/).map((n) => Math.min(1, Math.max(0, (parseFloat(n) || 0) / 100)));
  const real = await sharp(arquivo).metadata();
  const escala = Math.max(L / real.width, FOTO / real.height);
  const w = Math.max(L, Math.ceil(real.width * escala));
  const h = Math.max(FOTO, Math.ceil(real.height * escala));
  const recorte = await sharp(arquivo)
    .resize(w, h, { fit: 'fill' })
    .extract({ left: Math.round((w - L) * fx), top: Math.round((h - FOTO) * (fy ?? 0.2)), width: L, height: FOTO })
    .flatten({ background: '#ffffff' })
    .toBuffer();

  const rotulo = ROTULO_CARD[m.collection].toUpperCase();
  const larguraRotulo = medir('texto', rotulo, 30, 3) + 44;
  const { linhas, tam } = encaixar(m.data.titulo.toUpperCase(), L - 2 * MARGEM, 370);
  const topo = FOTO + 62;
  const assina = m.data.autor === 'Showtime Brasil' ? 'showtimebrasil.com' : `Por ${m.data.autor} · showtimebrasil.com`;
  let credito = `${/^reprodu/i.test(foto.credito) ? '' : 'Foto: '}${foto.credito}`;
  while (medir('texto', credito, 20) > L - 2 * MARGEM && credito.length > 10) credito = credito.slice(0, -2).trimEnd() + '…';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c0a30" stop-opacity="0"/><stop offset="1" stop-color="#1c0a30"/></linearGradient></defs>
<rect y="${FOTO - 220}" width="${L}" height="222" fill="url(#g)"/>
<rect y="${FOTO}" width="${L}" height="${A - FOTO}" fill="#1c0a30"/>
<rect x="${MARGEM}" y="${FOTO - 28}" width="${larguraRotulo.toFixed(0)}" height="56" fill="#fdb927"/>
${escrever('texto', rotulo, MARGEM + 22, FOTO + 11, 30, '#1c0a30', 3)}
${linhas.map((l, i) => escrever('titulo', l, MARGEM, Math.round(topo + tam * 0.86 + i * tam * 1.06), tam, '#ffffff')).join('')}
<rect x="${MARGEM}" y="1236" width="${L - 2 * MARGEM}" height="2" fill="#552583"/>
${escrever('texto', assina, MARGEM, 1284, 30, '#fdb927')}
${escrever('texto', credito, MARGEM, 1320, 20, '#b9a8cc')}
</svg>`;

  const logo = await sharp(join(process.cwd(), 'public', 'logo.png')).resize(120, 120, { fit: 'cover' })
    .composite([{ input: Buffer.from('<svg width="120" height="120"><circle cx="60" cy="60" r="60"/></svg>'), blend: 'dest-in' }])
    .png()
    .toBuffer();
  return sharp({ create: { width: L, height: A, channels: 3, background: '#1c0a30' } })
    .composite([
      { input: recorte, left: 0, top: 0 },
      { input: Buffer.from(svg), left: 0, top: 0 },
      { input: logo, left: L - 40 - 120, top: 40 },
    ])
    .jpeg({ quality: 88 })
    .toBuffer();
}
