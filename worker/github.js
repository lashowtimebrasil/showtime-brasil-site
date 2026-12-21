// Chamadas à API do GitHub com a chave GITHUB_TOKEN (Issues, Pull requests e Contents do repositório do site).
import { REPO } from './comum.js';

export async function gh(env, caminho, { method = 'GET', body } = {}) {
  const r = await fetch(`${env.GITHUB_API || 'https://api.github.com'}${caminho}`, {
    method,
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'showtime-brasil-robo',
      'content-type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const texto = await r.text();
  let dados = null;
  try {
    dados = texto ? JSON.parse(texto) : null;
  } catch {}
  if (!r.ok) console.log('GitHub recusou', method, caminho, r.status, texto.slice(0, 300));
  return { ok: r.ok, status: r.status, dados };
}

const b64ParaTexto = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\n/g, '')), (c) => c.charCodeAt(0)));
const textoParaB64 = (texto) => {
  const bytes = new TextEncoder().encode(texto);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

/** Agora, no horário de Brasília, no formato das matérias (2026-12-21T13:05:00-03:00). */
export function agoraBrasilia() {
  const d = new Date(Date.now() - 3 * 3600e3);
  return d.toISOString().slice(0, 19) + '-03:00';
}

/**
 * Antes de publicar: põe a hora da publicação no campo "data" de cada matéria do pedido,
 * para a matéria nova sempre aparecer na frente no site.
 */
export async function carimbarHoraDePublicacao(env, pr) {
  const p = await gh(env, `/repos/${REPO}/pulls/${pr}`);
  if (!p.ok || p.dados.state !== 'open') return;
  const ramo = p.dados.head.ref;
  const arquivos = await gh(env, `/repos/${REPO}/pulls/${pr}/files?per_page=100`);
  for (const f of arquivos.dados || []) {
    if (f.status === 'removed' || !/^src\/content\/(noticias|analises|artigos)\/[^/]+\.md$/.test(f.filename)) continue;
    const c = await gh(env, `/repos/${REPO}/contents/${f.filename}?ref=${encodeURIComponent(ramo)}`);
    if (!c.ok) continue;
    const texto = b64ParaTexto(c.dados.content);
    if (!/^data:.*$/m.test(texto)) continue;
    const novo = texto.replace(/^data:.*$/m, `data: ${agoraBrasilia()}`);
    await gh(env, `/repos/${REPO}/contents/${f.filename}`, {
      method: 'PUT',
      body: { message: 'Hora da publicação', content: textoParaB64(novo), sha: c.dados.sha, branch: ramo },
    });
  }
}

export async function criarIssue(env, title, body) {
  const r = await gh(env, `/repos/${REPO}/issues`, { method: 'POST', body: { title, body } });
  return r.ok ? r.dados.number : null;
}
