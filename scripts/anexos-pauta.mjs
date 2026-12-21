// Baixa as fotos que a diretoria mandou pelo Telegram para a pasta anexos/ (usada pela automação da Caixa de pautas).
//   node scripts/anexos-pauta.mjs issue 12        fotos da pauta nº 12
//   node scripts/anexos-pauta.mjs comentario 345  fotos de um pedido de ajuste (comentário nº 345)
// Precisa de: GH_TOKEN (GitHub) e CHAVE_ROBO (o mesmo TELEGRAM_BOT_TOKEN do Cloudflare).
// As fotos ficam em anexos/foto-1.jpg, foto-2.jpg... (a pasta não vai para o repositório).

import { mkdir, writeFile } from 'node:fs/promises';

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
const corpo = r.ok ? (await r.json()).body || '' : '';
const ids = (corpo.match(/<!-- telegram-fotos: ([^>]+?) -->/)?.[1] || '').split(',').map((s) => s.trim()).filter(Boolean);
if (!ids.length) {
  console.log('Nenhuma foto enviada pelo Telegram.');
  process.exit(0);
}
await mkdir('anexos', { recursive: true });
let n = 0;
for (const id of ids) {
  const f = await fetch(`${SITE}/api/anexo?file_id=${encodeURIComponent(id)}`, { headers: { 'x-chave': CHAVE_ROBO } });
  if (!f.ok) {
    console.log(`Não consegui baixar uma foto (${f.status}).`);
    continue;
  }
  n += 1;
  await writeFile(`anexos/foto-${n}.jpg`, Buffer.from(await f.arrayBuffer()));
  console.log(`Baixada: anexos/foto-${n}.jpg`);
}
