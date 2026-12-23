// Artes de dia de jogo e de pós-jogo (1080x1350, JPG), feitas na hora de gerar o site com os dados da agenda e do jogo.
// Sem foto de jogo. Dia de jogo: escudos num degradê do dourado para o roxo (no Natal, com luzes e neve).
// Pós-jogo: placar, parciais e retratos dos jogadores (ESPN).
import sharp from 'sharp';
import { join } from 'node:path';
import type { Jogo } from './dados';
import { ladoLakers, horaBR, fmtBR, escudoPequeno, LAKERS_ID } from './espn.js';
import { escrever, medir } from './card-instagram';
import { situacao, ladosPos, virada, diaDaSemana, semFeira } from './jogos';

const L = 1080;
const A = 1350;
const ROXO = '#552583';
const FUNDO = '#1c0a30';
const OURO = '#fdb927';
const SUAVE = '#c9bbda';

type Fonte = Parameters<typeof medir>[0];
const centro = (f: Fonte, t: string, x: number, y: number, tam: number, cor: string, esp = 0) =>
  escrever(f, t, x - medir(f, t, tam, esp) / 2, y, tam, cor, esp);
/** Maior tamanho (até "max") em que o texto cabe na largura. */
const cabe = (f: Fonte, t: string, largura: number, max: number) => Math.min(max, Math.floor((max * largura) / medir(f, t, max)));

// ---------- Imagens da ESPN: se a rede falhar, a arte sai sem elas (nunca derruba a publicação) ----------

const guardadas = new Map<string, Promise<Buffer | null>>();
function baixar(url: string | null): Promise<Buffer | null> {
  if (!url) return Promise.resolve(null);
  if (!guardadas.has(url)) {
    guardadas.set(
      url,
      fetch(url, { signal: AbortSignal.timeout(8000) })
        .then(async (r) => (r.ok ? Buffer.from(await r.arrayBuffer()) : null))
        .catch(() => null),
    );
  }
  return guardadas.get(url)!;
}
async function escudo(sigla: string, tam: number) {
  const b = await baixar(escudoPequeno(sigla, 400));
  return b && sharp(b).resize(tam, tam, { fit: 'contain', background: '#0000' }).png().toBuffer().catch(() => null);
}
const marca = () =>
  sharp(join(process.cwd(), 'public', 'logo.png'))
    .resize(120, 120, { fit: 'cover' })
    .composite([{ input: Buffer.from('<svg width="120" height="120"><circle cx="60" cy="60" r="60"/></svg>'), blend: 'dest-in' }])
    .png()
    .toBuffer();

type Camada = { input: Buffer; left: number; top: number };
const svg = (miolo: string, larg = L, alt = A) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${larg}" height="${alt}"><defs>
<linearGradient id="pre" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="${OURO}"/><stop offset=".27" stop-color="#ee9a2c"/><stop offset=".46" stop-color="#9c3a78"/><stop offset=".64" stop-color="${ROXO}"/><stop offset="1" stop-color="#2a0f47"/></linearGradient>
<radialGradient id="brilho" cx=".9" cy="0" r=".8"><stop offset="0" stop-color="${OURO}" stop-opacity=".28"/><stop offset="1" stop-color="${OURO}" stop-opacity="0"/></radialGradient>
<radialGradient id="roxo" cx="0" cy="1" r=".9"><stop offset="0" stop-color="${ROXO}" stop-opacity=".9"/><stop offset="1" stop-color="${ROXO}" stop-opacity="0"/></radialGradient>
</defs>${miolo}</svg>`);
const montar = (camadas: (Camada | null)[], larg = L, alt = A) =>
  sharp({ create: { width: larg, height: alt, channels: 3, background: FUNDO } })
    .composite(camadas.filter((c): c is Camada => Boolean(c)))
    .jpeg({ quality: 88 })
    .toBuffer();
const etiqueta = (t: string, y = 70) =>
  `<rect x="70" y="${y}" width="${(medir('texto', t, 32, 3) + 48).toFixed(0)}" height="60" fill="${OURO}"/>${escrever('texto', t, 94, y + 42, 32, FUNDO, 3)}`;
const rodape = (direita = '') =>
  `<rect x="70" y="1262" width="940" height="2" fill="${ROXO}"/>${escrever('texto', 'showtimebrasil.com', 70, 1308, 30, OURO)}${escrever('texto', direita, 1010 - medir('texto', direita, 18), 1306, 18, SUAVE)}`;

// ---------- Dia de jogo ----------

/** Linhas de quadra, bem leves, por cima do degradê. */
const QUADRA = `<g fill="none" stroke="#ffffff" stroke-opacity=".13" stroke-width="5"><circle cx="540" cy="600" r="330"/><circle cx="540" cy="600" r="120"/><path d="M0 600H1080"/></g>`;

/** Natal: fio de luzes no alto e neve caindo. As posições são fixas, para a arte sair sempre igual. */
function natal() {
  const neve = Array.from({ length: 90 }, (_, k) => {
    const [x, y] = [(k * 397 + 53) % L, (k * 611 + 90) % A];
    return `<circle cx="${x}" cy="${y}" r="${3 + (k % 4) * 1.6}" fill="#ffffff" fill-opacity="${0.25 + (k % 3) * 0.17}"/>`;
  }).join('');
  const CORES = ['#e0364c', '#ffffff', '#2f9e5b', ROXO];
  const vaos = 4;
  const vao = L / vaos;
  const altura = (x: number) => 8 + 46 * 4 * ((x % vao) / vao) * (1 - (x % vao) / vao); // barriga do fio entre dois pregos
  const fio = `<path d="M0 8${Array.from({ length: vaos }, (_, k) => `Q${(k + 0.5) * vao} 100 ${(k + 1) * vao} 8`).join('')}" fill="none" stroke="${FUNDO}" stroke-width="4"/>`;
  const luzes = Array.from({ length: vaos * 4 }, (_, k) => {
    const x = (k + 0.5) * (vao / 4);
    const y = altura(x);
    return `<circle cx="${x}" cy="${y + 20}" r="24" fill="#ffffff" fill-opacity=".22"/><rect x="${x - 5}" y="${y - 2}" width="10" height="10" fill="${FUNDO}"/><ellipse cx="${x}" cy="${y + 20}" rx="10" ry="14" fill="${CORES[k % 4]}"/>`;
  }).join('');
  return neve + fio + luzes;
}

/** Datas com cara própria. All-Star e playoffs entram aqui quando chegar a hora. */
function temaDoJogo(iso: string) {
  if (fmtBR(iso, { day: '2-digit', month: '2-digit' }) === '25/12') return { etiqueta: 'DIA DE JOGO · NATAL', chamada: 'NATAL TEM LAKERS', enfeite: natal() };
  return { etiqueta: 'DIA DE JOGO', chamada: 'TEM LAKERS!', enfeite: '' };
}

export async function artePreJogo(j: Jogo): Promise<Buffer> {
  const { lakers, adversario } = ladoLakers(j);
  const tema = temaDoJogo(j.data);
  const [eL, eA, logo] = await Promise.all([escudo(lakers.sigla, 300), escudo(adversario.sigla, 300), marca()]);

  const time = (t: { id: string; nome: string }, x: number, cor: string) => {
    const s = situacao(t.id);
    const nome = t.nome.toUpperCase();
    return (
      centro('titulo', nome, x, 860, cabe('titulo', nome, 420, 104), cor) +
      (s ? centro('texto', `${s.campanha} · ${s.lugar}`, x, 908, 32, '#ffffff') : '')
    );
  };
  const data = `${semFeira(diaDaSemana(j.data))}, ${fmtBR(j.data, { day: '2-digit', month: '2-digit' })} · ${horaBR(j.data)}`.toUpperCase();
  const linha2 = ['horário de Brasília', virada(j.data).replaceAll('-feira', '')].filter(Boolean).join(' · ');

  return montar([
    {
      input: svg(`<rect width="${L}" height="${A}" fill="url(#pre)"/>${QUADRA}${tema.enfeite}
<rect x="70" y="90" width="${(medir('texto', tema.etiqueta, 32, 3) + 48).toFixed(0)}" height="60" fill="${FUNDO}"/>${escrever('texto', tema.etiqueta, 94, 132, 32, OURO, 3)}
${centro('titulo', tema.chamada, 540, 372, cabe('titulo', tema.chamada, 940, 200), FUNDO)}
${eL ? '' : centro('titulo', lakers.sigla, 290, 660, 170, OURO)}${eA ? '' : centro('titulo', adversario.sigla, 790, 660, 170, '#ffffff')}
${centro('titulo', 'X', 540, 640, 110, '#ffffff')}
${time(lakers, 290, OURO)}${time(adversario, 790, '#ffffff')}
${centro('titulo', data, 540, 1062, cabe('titulo', data, 940, 132), '#ffffff')}
${centro('texto', linha2, 540, 1114, cabe('texto', linha2, 940, 34), '#ffffff')}
<rect x="70" y="1156" width="940" height="136" fill="${OURO}"/>
${centro('texto', 'ONDE ASSISTIR E MAIS INFORMAÇÕES', 540, 1200, 30, FUNDO, 1)}
${centro('titulo', 'CONFIRA NO SHOWTIMEBRASIL.COM', 540, 1270, 68, FUNDO)}`),
      left: 0,
      top: 0,
    },
    eL && { input: eL, left: 140, top: 450 },
    eA && { input: eA, left: 640, top: 450 },
    { input: logo, left: 890, top: 84 },
  ]);
}

/** Capa 1200x675 da notícia "Onde assistir". Sem campanha dos times: a notícia fica no ar e o número envelheceria. */
export async function capaDoJogo(j: Jogo): Promise<Buffer> {
  const [W, H] = [1200, 675];
  const { lakers, adversario } = ladoLakers(j);
  const tema = temaDoJogo(j.data);
  const [eL, eA, logo] = await Promise.all([escudo(lakers.sigla, 230), escudo(adversario.sigla, 230), marca()]);
  const data = `${semFeira(diaDaSemana(j.data))}, ${fmtBR(j.data, { day: '2-digit', month: '2-digit' })} · ${horaBR(j.data)}`.toUpperCase();
  return montar([
    {
      input: svg(`<rect width="${W}" height="${H}" fill="url(#pre)"/><g fill="none" stroke="#ffffff" stroke-opacity=".13" stroke-width="4"><circle cx="600" cy="350" r="250"/><circle cx="600" cy="350" r="90"/><path d="M0 350H1200"/></g>
${centro('titulo', tema.chamada, 600, 190, 130, FUNDO)}
${eL ? '' : centro('titulo', lakers.sigla, 340, 400, 130, OURO)}${eA ? '' : centro('titulo', adversario.sigla, 860, 400, 130, '#ffffff')}
${centro('titulo', 'X', 600, 385, 90, '#ffffff')}
${centro('titulo', data, 600, 580, cabe('titulo', data, 900, 116), '#ffffff')}
${centro('texto', 'horário de Brasília', 600, 628, 30, '#ffffff')}`, W, H),
      left: 0,
      top: 0,
    },
    eL && { input: eL, left: 225, top: 236 },
    eA && { input: eA, left: 745, top: 236 },
    { input: logo, left: 1050, top: 30 },
  ], W, H);
}

// ---------- Pós-jogo ----------

export async function artePosJogo(p: any): Promise<Buffer> {
  const { lal, adv, venceu, top } = ladosPos(p);
  const fora = p.times.find((t: any) => t.lado === 'away');
  const casa = p.times.find((t: any) => t.lado === 'home');
  const [eL, eA, logo, ...rostos] = await Promise.all([
    escudo(lal.sigla, 170),
    escudo(adv.sigla, 170),
    marca(),
    ...top.map(async (t: any) => {
      const b = await baixar(t.foto);
      return b && sharp(b).resize(270, 196, { fit: 'cover', position: 'top' }).png().toBuffer().catch(() => null);
    }),
  ]);

  const resultado = venceu ? 'VITÓRIA' : 'DERROTA';
  const n = Math.max(casa.parciais.length, fora.parciais.length);
  const colunas = Array.from({ length: n }, (_, i) => (i < 4 ? `${i + 1}º` : n > 5 ? `P${i - 3}` : 'PR'));
  const xCol = (i: number) => 330 + (i * 560) / Math.max(1, n - 1 + 0.6);
  const linhaParcial = (t: any, y: number) => {
    const cor = t.id === LAKERS_ID ? OURO : '#ffffff';
    return (
      escrever('texto', t.sigla, 94, y, 32, cor) +
      colunas.map((_, i) => centro('texto', String(t.parciais[i] ?? '–'), xCol(i), y, 32, cor)).join('') +
      centro('titulo', String(t.placar), 960, y + 4, 46, cor)
    );
  };
  const cartoes = top
    .map((t: any, i: number) => {
      const x = 70 + i * 320;
      const nome = t.nome.toUpperCase();
      const nums = `${t.reb} reb · ${t.ast} ast`;
      return `<rect x="${x}" y="860" width="300" height="372" rx="14" fill="#ffffff" fill-opacity=".07" stroke="${OURO}" stroke-opacity=".35"/>
${centro('titulo', nome, x + 150, 1104, cabe('titulo', nome, 270, 46), '#ffffff')}
${centro('titulo', `${t.pts} PTS`, x + 150, 1166, 60, OURO)}
${centro('texto', nums, x + 150, 1206, 28, SUAVE)}`;
    })
    .join('');

  return montar([
    {
      input: svg(`<rect width="${L}" height="${A}" fill="url(#brilho)"/><rect width="${L}" height="${A}" fill="url(#roxo)"/>
${etiqueta('PÓS-JOGO')}
${escrever('texto', `${fmtBR(p.data, { day: '2-digit', month: '2-digit' })} · ${lal.lado === 'home' ? 'em casa' : 'fora de casa'}`, 70, 176, 30, SUAVE)}
${centro('titulo', resultado, 540, 350, 210, venceu ? OURO : '#ff8a8a')}
${eL ? '' : centro('titulo', lal.sigla, 155, 510, 90, OURO)}${eA ? '' : centro('titulo', adv.sigla, 925, 510, 90, '#ffffff')}
${escrever('titulo', String(lal.placar), 505 - medir('titulo', String(lal.placar), 200), 560, 200, OURO)}
${centro('titulo', 'X', 540, 530, 60, SUAVE)}
${escrever('titulo', String(adv.placar), 575, 560, 200, '#ffffff')}
<rect x="70" y="622" width="940" height="196" rx="14" fill="#ffffff" fill-opacity=".05"/>
${colunas.map((c, i) => centro('texto', c, xCol(i), 664, 24, SUAVE)).join('')}${centro('texto', 'Total', 960, 664, 24, SUAVE)}
${linhaParcial(fora, 720)}${linhaParcial(casa, 784)}
${cartoes}
${rodape('Dados e retratos: ESPN')}`),
      left: 0,
      top: 0,
    },
    eL && { input: eL, left: 70, top: 400 },
    eA && { input: eA, left: 840, top: 400 },
    ...rostos.map((b, i) => (b ? { input: b as Buffer, left: 85 + i * 320, top: 866 } : null)),
    { input: logo, left: 920, top: 40 },
  ]);
}
