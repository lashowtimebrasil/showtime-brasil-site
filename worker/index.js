// Worker do site. Só atende /api/...; páginas, fotos e links curtos vêm direto da pasta dist/ (env.ASSETS).
//
//   /api/pauta              página /pauta/ do site → abre a pauta no GitHub
//   /api/telegram           robô "Pauta Showtime" do Telegram (webhook)
//   /api/telegram/ligar     liga o robô (abrir uma vez, com ?codigo=CÓDIGO)
//   /api/avisar             a automação do GitHub avisa que a matéria ficou pronta
//   /api/anexo              a automação baixa a foto enviada pelo Telegram
//
// Segredos (Cloudflare → Workers e Pages → showtime-brasil-site → Configurações → Variáveis e segredos):
//   CODIGO_PAUTA, GITHUB_TOKEN, TELEGRAM_BOT_TOKEN
//   BUFFER_API_KEY (opcional): o post do X sai sozinho, com a foto, depois do Publicar (worker/x.js)

import { REMETENTES, AUTORES, TIPOS, corpoDaPauta, espera, json, tituloDaPauta } from './comum.js';
import { criarIssue } from './github.js';
import { estado } from './estado.js';
import { anexo, avisar, avisarPautaDoSite, ligar, webhook } from './telegram.js';

export { Estado } from './estado.js';

async function receberPauta(request, env, ctx) {
  if (request.method !== 'POST') return json(405, { erro: 'Use o formulário da página /pauta/.' });
  if (!env.CODIGO_PAUTA || !env.GITHUB_TOKEN) return json(503, { erro: 'A Caixa de pautas ainda não foi ligada. Avise o Pedro.' });

  let d;
  try {
    d = await request.json();
  } catch {
    return json(400, { erro: 'Não entendi o envio. Recarregue a página e tente de novo.' });
  }
  const texto = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
  const codigo = texto(d.codigo, 100);
  const link = texto(d.link, 500);
  const tipo = texto(d.tipo, 40);
  const autor = texto(d.autor, 80);
  const remetente = texto(d.remetente, 80);
  const observacao = texto(d.observacao, 4000);

  if (codigo !== env.CODIGO_PAUTA) {
    await espera(1500); // atrasa quem tenta adivinhar o código
    return json(401, { erro: 'Código da diretoria errado.' });
  }
  let url = null;
  if (link) {
    try {
      url = new URL(link);
      if (!/^https?:$/.test(url.protocol)) throw new Error();
    } catch {
      return json(400, { erro: 'Cole um link completo, começando com https://' });
    }
  } else if (!observacao) {
    return json(400, { erro: 'Sem link, explique a pauta na observação.' });
  }
  if (!TIPOS.includes(tipo)) return json(400, { erro: 'Escolha o tipo da matéria.' });
  if (!AUTORES.includes(autor)) return json(400, { erro: 'Escolha quem assina a matéria.' });
  if (!REMETENTES.includes(remetente)) return json(400, { erro: 'Escolha o seu nome em "Quem está mandando".' });

  const numero = await criarIssue(
    env,
    tituloDaPauta(tipo, remetente, url ? url.href : observacao),
    corpoDaPauta({ link: url ? url.href : '', tipo, autor, observacao, remetente, origem: 'pela página de pauta do site' }),
  );
  if (!numero) return json(502, { erro: 'O GitHub não aceitou a pauta agora. Tente de novo em um minuto ou avise o Pedro.' });
  ctx.waitUntil(avisarPautaDoSite(env, numero, remetente, tipo, url ? url.href : observacao.slice(0, 200)).catch(() => {}));
  return json(200, { ok: true, numero });
}

export default {
  /** Relógio do Cloudflare (triggers.crons no wrangler.jsonc): dia de jogo e pós-jogo nas redes. */
  async scheduled(evento, env, ctx) {
    ctx.waitUntil(estado(env).conferirJogos());
  },
  async fetch(request, env, ctx) {
    const caminho = new URL(request.url).pathname.replace(/\/$/, '');
    if (caminho === '/api/pauta') return receberPauta(request, env, ctx);
    if (caminho === '/api/telegram') return webhook(request, env, ctx);
    if (caminho === '/api/telegram/ligar') return ligar(request, env);
    if (caminho === '/api/avisar') return avisar(request, env);
    if (caminho === '/api/anexo') return anexo(request, env);
    return env.ASSETS.fetch(request);
  },
};
