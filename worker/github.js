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

export async function criarIssue(env, title, body) {
  const r = await gh(env, `/repos/${REPO}/issues`, { method: 'POST', body: { title, body } });
  return r.ok ? r.dados.number : null;
}
