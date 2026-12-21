// Worker do site: recebe as pautas da página /pauta/ e abre a pauta no GitHub.
// Todo o resto (páginas, fotos, links curtos) vem direto da pasta dist/ (env.ASSETS).
//
// Segredos (Cloudflare → Workers e Pages → showtime-brasil-site → Configurações → Variáveis e segredos):
//   CODIGO_PAUTA  código da diretoria, que a pessoa digita na página
//   GITHUB_TOKEN  chave do GitHub que só pode criar issues no repositório do site
// A pauta criada aciona a automação .github/workflows/pauta.yml, que chama o Claude.

import autores from '../src/data/autores.json';

const REPO = 'lashowtimebrasil/showtime-brasil-site';
const TIPOS = ['Notícia', 'Análise', 'Artigo', 'Notícia e análise'];
const REMETENTES = autores.filter((a) => a !== 'Showtime Brasil');

const resposta = (status, dados) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function receberPauta(request, env) {
  if (request.method !== 'POST') return resposta(405, { erro: 'Use o formulário da página /pauta/.' });
  if (!env.CODIGO_PAUTA || !env.GITHUB_TOKEN) {
    return resposta(503, { erro: 'A Caixa de pautas ainda não foi ligada. Avise o Pedro.' });
  }

  let d;
  try {
    d = await request.json();
  } catch {
    return resposta(400, { erro: 'Não entendi o envio. Recarregue a página e tente de novo.' });
  }
  const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const codigo = texto(d.codigo, 100);
  const link = texto(d.link, 500);
  const tipo = texto(d.tipo, 40);
  const autor = texto(d.autor, 80);
  const remetente = texto(d.remetente, 80);
  const observacao = texto(d.observacao, 1000);

  if (codigo !== env.CODIGO_PAUTA) {
    await espera(1500); // atrasa quem tenta adivinhar o código
    return resposta(401, { erro: 'Código da diretoria errado.' });
  }
  let url;
  try {
    url = new URL(link);
    if (!/^https?:$/.test(url.protocol)) throw new Error();
  } catch {
    return resposta(400, { erro: 'Cole um link completo, começando com https://' });
  }
  if (!TIPOS.includes(tipo)) return resposta(400, { erro: 'Escolha o tipo da matéria.' });
  if (!autores.includes(autor)) return resposta(400, { erro: 'Escolha quem assina a matéria.' });
  if (!REMETENTES.includes(remetente)) return resposta(400, { erro: 'Escolha o seu nome em "Quem está mandando".' });

  const fonte = (url.hostname.replace(/^www\./, '') + url.pathname).replace(/\/$/, '').slice(0, 60);
  const corpo = [
    '### Link', '', url.href, '',
    '### Tipo', '', tipo, '',
    '### Autor', '', autor, '',
    '### Observação (opcional)', '', observacao || '_No response_', '',
    '### Enviado por', '', `${remetente} (pela página de pauta do site)`, '',
  ].join('\n');

  const r = await fetch(`https://api.github.com/repos/${REPO}/issues`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.GITHUB_TOKEN}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'user-agent': 'showtime-brasil-pauta',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ title: `[Pauta] ${tipo} (${remetente}): ${fonte}`, body: corpo }),
  });
  if (!r.ok) {
    console.log('GitHub recusou a pauta', r.status, await r.text());
    return resposta(502, { erro: 'O GitHub não aceitou a pauta agora. Tente de novo em um minuto ou avise o Pedro.' });
  }
  const issue = await r.json();
  return resposta(200, { ok: true, numero: issue.number });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/pauta' || pathname === '/api/pauta/') return receberPauta(request, env);
    return env.ASSETS.fetch(request);
  },
};
