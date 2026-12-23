// /arte/pre-<jogo>.jpg e /arte/pos-<jogo>.jpg: artes 1080x1350 de dia de jogo e de pós-jogo.
// /arte/capa-<jogo>.jpg: capa 1200x675 da notícia automática "Onde assistir".
// Aparecem na página do jogo (com botão de baixar) e são as imagens que o robô posta (worker/jogos.js).
import type { APIContext } from 'astro';
import { jogosPre, posComArte } from '../../lib/jogos';
import { artePreJogo, artePosJogo, capaDoJogo } from '../../lib/card-jogo';
import { lakers, noticiasPublicadas } from '../../lib/dados';

export async function getStaticPaths() {
  const comCapa = new Set((await noticiasPublicadas()).map((n) => n.data.foto.match(/^jogo-(\d+)$/)?.[1]));
  return [
    ...lakers.jogos.filter((j) => comCapa.has(j.id)).map((j) => ({ params: { nome: `capa-${j.id}` }, props: { tipo: 'capa', dados: j } })),
    ...jogosPre().map((j) => ({ params: { nome: `pre-${j.id}` }, props: { tipo: 'pre', dados: j } })),
    ...posComArte().map((p) => ({ params: { nome: `pos-${p.id}` }, props: { tipo: 'pos', dados: p } })),
  ];
}

export async function GET({ props }: APIContext) {
  const { tipo, dados } = props as { tipo: 'pre' | 'pos' | 'capa'; dados: any };
  const jpg = await (tipo === 'pre' ? artePreJogo(dados) : tipo === 'pos' ? artePosJogo(dados) : capaDoJogo(dados));
  return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg' } });
}
