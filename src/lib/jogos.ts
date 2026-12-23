// Dia de jogo e pós-jogo: quais jogos têm página e arte, os textos em português e o que vai para as redes (/redes.json).
import { lakers, posJogos, tvBrasil, tvConfirmada, classificacao, type Jogo, type Materia } from './dados';
import { ladoLakers, horaBR, fmtBR, diaDeJogo, ehOndeAssistir, LAKERS_ID } from './espn.js';
import { SITE } from '../config';

const HORA = 3600e3;

// ---------- Datas ----------

const horaNum = (iso: string) => Number(horaBR(iso).split('h')[0]);
export const as = (iso: string) => (horaNum(iso) <= 1 ? 'à' : 'às');
export const diaDaSemana = (iso: string) => fmtBR(iso, { weekday: 'long' });
export const semFeira = (dia: string) => dia.replace('-feira', '');
const vespera = (iso: string) => new Date(new Date(iso).getTime() - 24 * HORA).toISOString();
/** Jogo de madrugada confunde: diz de que noite para que dia ele é. Vazio nos outros horários. */
export const virada = (iso: string) => (horaNum(iso) < 5 ? `na virada de ${diaDaSemana(vespera(iso))} para ${diaDaSemana(iso)}` : '');
/** "sexta-feira, 25 de dezembro, às 19h" */
export const quandoExtenso = (iso: string) =>
  `${diaDaSemana(iso)}, ${fmtBR(iso, { day: 'numeric', month: 'long' })}, ${as(iso)} ${horaBR(iso)}${virada(iso) ? `, ${virada(iso)}` : ''}`;

// ---------- Jogos com página e arte ----------

/** Próximos jogos com página própria e arte de dia de jogo. Fica até o pós-jogo chegar (os dados se atualizam de hora em hora). */
export function jogosPre(quantos = 8, agora = Date.now()): Jogo[] {
  const comPos = new Set(posJogos.filter((p) => p.concluido).map((p) => p.id));
  return lakers.jogos.filter((j) => !comPos.has(j.id) && new Date(j.data).getTime() > agora - 30 * HORA).slice(0, quantos);
}

export const posConcluidos = () =>
  posJogos.filter((p) => p.concluido).sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());

/** Só os jogos mais novos têm arte de pós-jogo, para o site gerar rápido. */
export const posComArte = () => posConcluidos().slice(0, 12);

export const artePre = (id: string) => `/arte/pre-${id}.jpg`;
export const artePos = (id: string) => `/arte/pos-${id}.jpg`;

/** Campanha e posição de um time: { campanha: "23-6", lugar: "2º do Oeste" } */
export function situacao(idTime: string) {
  for (const [conf, nome] of [['oeste', 'Oeste'], ['leste', 'Leste']] as const) {
    const i = classificacao[conf].findIndex((t) => t.id === idTime);
    if (i >= 0) return { campanha: `${classificacao[conf][i].v}-${classificacao[conf][i].d}`, lugar: `${i + 1}º do ${nome}` };
  }
  return null;
}

/** Jogos já disputados nesta temporada contra o mesmo adversário. */
export function confrontos(j: Jogo) {
  const adv = ladoLakers(j).adversario.id;
  return lakers.jogos.filter((x) => x.concluido && x.id !== j.id && ladoLakers(x).adversario.id === adv);
}

export function ladosPos(p: any) {
  const lal = p.times.find((t: any) => t.id === LAKERS_ID);
  const adv = p.times.find((t: any) => t.id !== LAKERS_ID);
  return { lal, adv, venceu: lal.placar > adv.placar, top: (p.jogadores[lal.sigla] || []).slice(0, 3) };
}

// ---------- Redes ----------

const HASHTAGS = '#Lakers #LakersBrasil #NBA #NBABrasil #ShowtimeBrasil';
const iso = (ms: number) => new Date(ms).toISOString();

/** A notícia "Onde assistir" deste jogo, se já estiver no ar. */
export const noticiaDoJogo = (noticias: Materia[], j: Jogo) =>
  noticias.find((n) => ehOndeAssistir({ arquivo: n.id, jogo: n.data.jogo, data: n.data.data }, j.id, ladoLakers(j).adversario.nome, j.data));

const valido = (j: Jogo) => !/POSTPONED|CANCEL/.test(j.status);

/** Próximos jogos para o robô vigiar: chama a automação às 8h do dia de jogo e quando a partida acaba. */
export const agendaDoRobo = (noticias: Materia[], agora = Date.now()) =>
  jogosPre(3, agora).filter(valido).map((j) => ({ id: j.id, inicio: j.data, dia: diaDeJogo(j.data), noticia: Boolean(noticiaDoJogo(noticias, j)) }));

/**
 * O que o robô pode postar sozinho (worker/jogos.js lê /redes.json), a partir de "de" e até "ate": depois do prazo
 * o post não sai mais, para nunca publicar coisa velha.
 * - Dia de jogo: só entra quando a notícia "Onde assistir" está no ar, e o post leva para ela.
 * - Pós-jogo: entra assim que os números chegam ao site.
 */
export function redesDosJogos(noticias: Materia[], agora = Date.now()) {
  const pre = jogosPre(3, agora)
    .filter((j) => j.estado === 'pre' && valido(j))
    .flatMap((j) => {
      const noticia = noticiaDoJogo(noticias, j);
      if (!noticia) return [];
      const { adversario, emCasa } = ladoLakers(j);
      const link = `${SITE.url}/n/${noticia.data.id}/`;
      // Sem TV confirmada, o post não promete canal: aponta para a notícia, que se atualiza.
      // Pela agenda da NBA, todo jogo com canal no Brasil também passa no League Pass.
      const canal = tvBrasil(j);
      const tv = tvConfirmada(j) ? `📺 ${canal}${/league pass/i.test(canal) ? '' : ' · NBA League Pass'}` : '';
      const quando = `🕒 ${quandoExtenso(j.data)} (horário de Brasília)`;
      const onde = `📍 ${j.local || (emCasa ? 'Los Angeles' : adversario.nomeCompleto)}`;
      const abre = `Dia de jogo! 🏀 Lakers x ${adversario.nome}`;
      const linhas = (...l: string[]) => l.filter(Boolean).join('\n');
      return [
        {
          chave: `pre-${j.id}`,
          titulo: `Dia de jogo: Lakers x ${adversario.nome}`,
          imagem: SITE.url + artePre(j.id),
          link,
          de: diaDeJogo(j.data),
          ate: iso(new Date(j.data).getTime() - HORA / 4),
          x: `${abre}\n\n${linhas(quando, tv)}\n\nOnde assistir e mais informações:`,
          instagram: `${abre}\n\n${linhas(quando, onde, tv)}\n\nOnde assistir e mais informações: link na bio.\n\nQual é o seu palpite?\n\n${HASHTAGS}`,
          whatsapp: `*${abre}*\n\n${linhas(quando, tv)}\n\nOnde assistir e mais informações: ${link}`,
        },
      ];
    });

  const pos = posConcluidos()
    .filter((p) => new Date(p.data).getTime() > agora - 24 * HORA)
    .map((p) => {
      const { lal, adv, venceu, top } = ladosPos(p);
      const link = `${SITE.url}/jogos/${p.id}/`;
      const placar = `Lakers ${lal.placar} x ${adv.placar} ${adv.nome}`;
      const abre = venceu ? 'Vitória do Lakers! 💜💛' : 'Fim de jogo.';
      const nomes = top.map((j: any) => `${j.nome}: ${j.pts} pts, ${j.reb} reb, ${j.ast} ast`);
      return {
        chave: `pos-${p.id}`,
        titulo: `Pós-jogo: ${placar}`,
        imagem: SITE.url + artePos(p.id),
        link,
        de: new Date(p.data).toISOString(),
        ate: iso(new Date(p.data).getTime() + 20 * HORA),
        x: `${abre} ${placar}\n\n${nomes.slice(0, 2).join('\n')}\n\nO jogo em números:`,
        instagram: `${abre} ${placar}\n\n${nomes.join('\n')}\n\nQuem foi o melhor em quadra?\n\nTodos os números no nosso site: link na bio.\n\n${HASHTAGS}`,
        whatsapp: `*${abre} ${placar}*\n\n${nomes.join('\n')}\n\nO jogo em números: ${link}`,
      };
    });
  return [...pos, ...pre];
}
