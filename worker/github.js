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

const ehMateria = (caminho) => /^src\/content\/(noticias|analises|artigos)\/[^/]+\.md$/.test(caminho);
const BANCO_DE_FOTOS = 'src/data/fotos.json';

/**
 * Publica um pedido sem "merge" do git: monta um commit novo em cima do main com os arquivos do pedido.
 * Assim nunca dá conflito no banco de fotos (src/data/fotos.json), que quase toda matéria mexe:
 * o banco do main ganha só as fotos novas do pedido. E a matéria ganha a hora da publicação no campo "data",
 * para aparecer na frente no site. Devolve { ok, erro }.
 */
/** Põe (quando = data) ou tira (quando = null) o campo "manchete" do cabeçalho de uma matéria. */
export function marcarManchete(texto, quando) {
  const sem = texto.replace(/^manchete:.*\r?\n/m, '');
  if (!quando) return sem;
  return sem.replace(/^(data:.*)$/m, `$1\nmanchete: ${quando}`);
}

/**
 * Põe ou tira uma matéria que já está no ar das Manchetes da home. caminho: src/content/<pasta>/<nome>.md
 * Devolve { ok, titulo, erro }.
 */
export async function mudarManchete(env, caminho, por) {
  if (!ehMateria(caminho)) return { ok: false, erro: 'esse link não é de uma matéria' };
  const atual = await gh(env, `/repos/${REPO}/contents/${caminho}?ref=main`);
  if (!atual.ok) return { ok: false, erro: atual.status === 404 ? 'não achei essa matéria no site' : `o GitHub não respondeu (${atual.status})` };
  const texto = b64ParaTexto(atual.dados.content);
  const titulo = (texto.match(/^titulo:\s*(.*)$/m)?.[1] || '').replace(/^["']|["']$/g, '');
  const novo = marcarManchete(texto, por ? agoraBrasilia() : null);
  if (novo === texto) return { ok: true, titulo, semMudanca: true };
  const r = await gh(env, `/repos/${REPO}/contents/${caminho}`, {
    method: 'PUT',
    body: {
      message: `${por ? 'Manchete' : 'Sai das manchetes'}: ${titulo || caminho}\n\nPedido pelo robô do Telegram.`,
      content: textoParaB64(novo),
      sha: atual.dados.sha,
      branch: 'main',
    },
  });
  return r.ok ? { ok: true, titulo } : { ok: false, erro: `o GitHub não aceitou (${r.status})` };
}

/**
 * Troca o título de uma matéria que já está no ar. Sem "novo", só lê o título atual.
 * O nome do arquivo (e o endereço da página) não muda, para os links compartilhados continuarem valendo.
 */
export async function mudarTitulo(env, caminho, novo = null) {
  if (!ehMateria(caminho)) return { ok: false, erro: 'esse link não é de uma matéria' };
  const atual = await gh(env, `/repos/${REPO}/contents/${caminho}?ref=main`);
  if (!atual.ok) return { ok: false, erro: atual.status === 404 ? 'não achei essa matéria no site' : `o GitHub não respondeu (${atual.status})` };
  const texto = b64ParaTexto(atual.dados.content);
  const cru = texto.match(/^titulo:[ \t]*(.*)$/m)?.[1].trim();
  if (!cru) return { ok: false, erro: 'não achei o título no arquivo da matéria' };
  let titulo = cru.replace(/^["']|["']$/g, '');
  try {
    if (cru.startsWith('"')) titulo = JSON.parse(cru); // aspas de dentro vêm escapadas
  } catch {}
  if (!novo || novo === titulo) return { ok: true, titulo };
  const r = await gh(env, `/repos/${REPO}/contents/${caminho}`, {
    method: 'PUT',
    body: {
      message: `Título: ${novo}\n\nAntes: ${titulo}\nPedido pelo robô do Telegram.`,
      content: textoParaB64(texto.replace(/^titulo:.*$/m, () => `titulo: ${JSON.stringify(novo)}`)),
      sha: atual.dados.sha,
      branch: 'main',
    },
  });
  return r.ok ? { ok: true, titulo: novo } : { ok: false, erro: `o GitHub não aceitou (${r.status})` };
}

export async function publicarPedido(env, pr, { manchete = false } = {}) {
  const p = await gh(env, `/repos/${REPO}/pulls/${pr}`);
  if (!p.ok) return { ok: false, erro: `não achei o pedido (${p.status})` };
  if (p.dados.merged || p.dados.state !== 'open') return { ok: false, jaFechado: true };
  const lista = await gh(env, `/repos/${REPO}/pulls/${pr}/files?per_page=100`);
  if (!lista.ok) return { ok: false, erro: `não consegui listar os arquivos (${lista.status})` };

  for (let tentativa = 0; tentativa < 3; tentativa++) {
    const ref = await gh(env, `/repos/${REPO}/git/ref/heads/main`);
    const base = ref.ok ? await gh(env, `/repos/${REPO}/git/commits/${ref.dados.object.sha}`) : null;
    if (!base?.ok) return { ok: false, erro: 'não consegui ler o main' };

    const arvore = [];
    for (const f of lista.dados) {
      if (f.status === 'removed') {
        arvore.push({ path: f.filename, mode: '100644', type: 'blob', sha: null });
      } else if (f.filename === BANCO_DE_FOTOS) {
        const doPedido = await gh(env, `/repos/${REPO}/git/blobs/${f.sha}`);
        const doMain = await gh(env, `/repos/${REPO}/contents/${BANCO_DE_FOTOS}?ref=main`);
        if (!doPedido.ok || !doMain.ok) return { ok: false, erro: 'não consegui ler o banco de fotos' };
        const banco = JSON.parse(b64ParaTexto(doMain.dados.content));
        for (const [chave, foto] of Object.entries(JSON.parse(b64ParaTexto(doPedido.dados.content)))) {
          if (!(chave in banco)) banco[chave] = foto;
        }
        const ordenado = Object.fromEntries(Object.entries(banco).sort(([a], [b]) => a.localeCompare(b)));
        arvore.push({ path: f.filename, mode: '100644', type: 'blob', content: JSON.stringify(ordenado, null, 2) + '\n' });
      } else if (ehMateria(f.filename)) {
        const b = await gh(env, `/repos/${REPO}/git/blobs/${f.sha}`);
        if (!b.ok) return { ok: false, erro: `não consegui ler ${f.filename}` };
        let texto = b64ParaTexto(b.dados.content).replace(/^data:.*$/m, `data: ${agoraBrasilia()}`);
        if (manchete) texto = marcarManchete(texto, agoraBrasilia());
        arvore.push({ path: f.filename, mode: '100644', type: 'blob', content: texto });
      } else {
        // Fotos e outros arquivos: o mesmo conteúdo do pedido.
        arvore.push({ path: f.filename, mode: '100644', type: 'blob', sha: f.sha });
      }
    }
    const t = await gh(env, `/repos/${REPO}/git/trees`, { method: 'POST', body: { base_tree: base.dados.tree.sha, tree: arvore } });
    if (!t.ok) return { ok: false, erro: `não consegui montar os arquivos (${t.status})` };
    const c = await gh(env, `/repos/${REPO}/git/commits`, {
      method: 'POST',
      body: { message: `${p.dados.title} (#${pr})\n\nPublicado pelo robô do Telegram.`, tree: t.dados.sha, parents: [ref.dados.object.sha] },
    });
    if (!c.ok) return { ok: false, erro: `não consegui criar o commit (${c.status})` };
    const mover = await gh(env, `/repos/${REPO}/git/refs/heads/main`, { method: 'PATCH', body: { sha: c.dados.sha } });
    if (mover.ok) {
      // Fecha o pedido e a pauta (o "Closes #N" só funciona com merge).
      await gh(env, `/repos/${REPO}/pulls/${pr}`, { method: 'PATCH', body: { state: 'closed' } });
      const pauta = Number(String(p.dados.body || '').match(/(?:Closes|Fixes|Resolves) #(\d+)/i)?.[1]);
      if (pauta) await gh(env, `/repos/${REPO}/issues/${pauta}`, { method: 'PATCH', body: { state: 'closed', state_reason: 'completed' } });
      // Endereço da matéria no site (src/content/noticias/x.md → /noticias/x/), para o post automático do X.
      const md = lista.dados.find((f) => f.status !== 'removed' && ehMateria(f.filename))?.filename;
      return { ok: true, pagina: md ? md.replace(/^src\/content/, '').replace(/\.md$/, '/') : null };
    }
    // O main andou no meio do caminho (outra publicação, atualização dos placares): tenta de novo.
    await new Promise((r) => setTimeout(r, 1500));
  }
  return { ok: false, erro: 'o site mudou no meio da publicação' };
}

export async function criarIssue(env, title, body) {
  const r = await gh(env, `/repos/${REPO}/issues`, { method: 'POST', body: { title, body } });
  return r.ok ? r.dados.number : null;
}
