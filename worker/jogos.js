// Dia de jogo e pós-jogo nas redes, sem ninguém aprovar: só horário, placar e números, nada de texto de redator.
//
// De 5 em 5 minutos (triggers.crons no wrangler.jsonc) o robô lê /redes.json, que o site gera com os dados dos jogos
// (src/lib/jogos.ts), e faz duas coisas:
//   1. acorda a automação do GitHub na hora certa, sem esperar a rodada de hora em hora:
//      - às 8h do dia de jogo, se a notícia "Onde assistir" ainda não está no ar (scripts/dia-de-jogo.mjs);
//      - assim que a ESPN marca o jogo como encerrado, para o placar e os números entrarem no site;
//   2. põe na fila (worker/x.js) o que já pode sair:
//      - card de dia de jogo: quando a notícia "Onde assistir" entra no ar;
//      - card de pós-jogo: quando os números entram no site.
// Cada post sai uma vez só (marca "feito:" na memória) e tem prazo: passou da hora, não sai mais.
// O Pedro desliga e liga os posts pelo Telegram: /jogos desligar e /jogos ligar. Para trocar um post que já saiu: /jogos refazer.

import { JOGOS_NAS_REDES, REPO, SITE } from './comum.js';
import { gh } from './github.js';

const HORA = 3600e3;
const ESPERA = 12 * 60e3; // tempo para a automação rodar antes de chamar de novo
const CHAMADAS = 6;

export async function lerRedes(env) {
  const r = env.ASSETS ? await env.ASSETS.fetch(new Request(`${SITE}/redes.json`)) : await fetch(`${SITE}/redes.json`);
  const d = r.status === 200 ? await r.json().catch(() => null) : null;
  return { jogos: d?.jogos || [], agenda: d?.agenda || [] };
}

async function acabou(env, id) {
  const base = env.ESPN_API || 'https://sports.core.api.espn.com';
  try {
    const r = await fetch(`${base}/v2/sports/basketball/leagues/nba/events/${id}/competitions/${id}/status`);
    return r.ok && Boolean((await r.json()).type?.completed);
  } catch {
    return false;
  }
}

/** Chama a automação do GitHub (repository_dispatch, com a mesma chave que publica as matérias). */
async function acordarAutomacao(env, memoria, agenda, agora) {
  if (!env.GITHUB_TOKEN) return;
  for (const j of agenda) {
    const inicio = Date.parse(j.inicio);
    let motivo = null;
    if (!j.noticia && agora >= Date.parse(j.dia) && agora < inicio - HORA / 2) motivo = 'dia-de-jogo';
    else if (agora > inicio + 1.75 * HORA && agora < inicio + 8 * HORA) motivo = 'fim-de-jogo';
    if (!motivo) continue;
    const chave = `acordar:${motivo}:${j.id}`;
    const antes = (await memoria.get(chave)) || { n: 0, t: 0 };
    if (antes.n >= CHAMADAS || agora - antes.t < ESPERA) continue;
    if (motivo === 'fim-de-jogo' && !(await acabou(env, j.id))) continue;
    await memoria.put(chave, { n: antes.n + 1, t: agora });
    await gh(env, `/repos/${REPO}/dispatches`, { method: 'POST', body: { event_type: motivo } });
  }
}

/** Posts de jogo que já saíram e ainda estão no prazo: são os que dá para refazer (/jogos refazer). */
export async function jogosParaRefazer(env, feitos, agora = Date.now()) {
  const { jogos } = await lerRedes(env);
  return jogos.filter((j) => agora >= Date.parse(j.de) && agora <= Date.parse(j.ate) && Object.keys(feitos).some((k) => k.startsWith(`feito:${j.chave}:`)));
}

/** Esquece que o post saiu, para ele sair de novo com o texto e a arte de agora. Apagar o antigo é com o Pedro. */
export async function esquecerPost(memoria, chave, agora = Date.now()) {
  for (const rede of JOGOS_NAS_REDES[chave.split('-')[0]] || []) await memoria.delete(`feito:${chave}:${rede}`);
  await memoria.put(`refeito:${chave}`, agora);
}

/** Uma volta do relógio. "memoria" é o storage do robô; agendar(item) põe um post na fila. */
export async function conferirJogos(env, memoria, agendar, agora = Date.now()) {
  const { jogos, agenda } = await lerRedes(env);
  await acordarAutomacao(env, memoria, agenda, agora);
  if (!env.BUFFER_API_KEY || !env.TELEGRAM_BOT_TOKEN || (await memoria.get('jogos:desligado'))) return 0;
  const editor = await memoria.get('editor');
  if (!editor) return 0;
  let n = 0;
  for (const j of jogos) {
    if (agora < Date.parse(j.de) || agora > Date.parse(j.ate)) continue;
    const refeito = await memoria.get(`refeito:${j.chave}`);
    const imagem = refeito ? `${j.imagem}?v=${refeito}` : j.imagem; // endereço novo: ninguém reaproveita a arte antiga
    for (const rede of JOGOS_NAS_REDES[j.chave.split('-')[0]] || []) {
      const marca = `feito:${j.chave}:${rede}`;
      if (await memoria.get(marca)) continue;
      await memoria.put(marca, agora);
      await agendar({ pr: j.chave, rede: rede === 'x' ? '' : rede, pronto: true, titulo: j.titulo, link: j.link, imagem, foto: imagem, texto: j[rede], chat: editor.chat });
      n++;
    }
  }
  return n;
}
