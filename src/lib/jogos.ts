// Dia de jogo e pós-jogo: quais jogos têm página e arte, os textos em português e o que vai para as redes (/redes.json).
import { lakers, posJogos, tvBrasil, tvConfirmada, classificacao, type Jogo, type Materia } from './dados';
import { ladoLakers, horaBR, horaFalada, fmtBR, diaDeJogo, ehOndeAssistir, LAKERS_ID } from './espn.js';
import { SITE } from '../config';

const HORA = 3600e3;

// ---------- Datas ----------

const horaNum = (iso: string) => Number(horaBR(iso).split('h')[0]);
export const as = (iso: string) => (horaNum(iso) <= 1 ? 'à' : 'às');
export const diaDaSemana = (iso: string) => fmtBR(iso, { weekday: 'long' });
export const semFeira = (dia: string) => dia.replace('-feira', '');
/**
 * "sexta-feira, 25 de dezembro, às 19h". Jogo à 0h de quinta é "quinta-feira, à meia-noite" e só: já se entende que é a
 * virada da quarta, e explicar de novo fica repetido (pedido do Pedro, 23/12).
 */
export const quandoExtenso = (iso: string) =>
  `${diaDaSemana(iso)}, ${fmtBR(iso, { day: 'numeric', month: 'long' })}, ${as(iso)} ${horaFalada(iso)}`;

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

// Modelo do post de lançamento do site (pedido do Pedro, 23/12): uma informação por linha, com emoji na frente, começando
// em maiúscula, e uma linha em branco entre os blocos. Nada de frase corrida.
const blocos = (...b: (string | string[])[]) => b.map((x) => [x].flat().filter(Boolean).join('\n')).filter(Boolean).join('\n\n');
const inicial = (t: string) => t[0].toUpperCase() + t.slice(1);
const HASHTAGS_X = '#Lakers #LakeShow #NBA';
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
      const tv = !tvConfirmada(j) ? [] : /league pass/i.test(canal) ? [`📺 ${canal}`] : [`📺 ${canal}`, '💻 NBA League Pass'];
      const data = fmtBR(j.data, { day: '2-digit', month: '2-digit' });
      const quando = [`📅 ${inicial(diaDaSemana(j.data))}, ${data}`, `⏰ ${inicial(horaFalada(j.data))} (horário de Brasília)`];
      const onde = `📍 ${inicial(j.local || (emCasa ? 'Los Angeles' : adversario.nomeCompleto))}`;
      const abre = data === '25/12' ? 'DIA DE JOGO NO NATAL! 🎄💜💛' : 'DIA DE JOGO! 💜💛';
      const jogo = `🏀 LAKERS X ${adversario.nome.toUpperCase()}`;
      const mais = '📰 Onde assistir e mais informações:';
      return [
        {
          chave: `pre-${j.id}`,
          titulo: `Dia de jogo: Lakers x ${adversario.nome}`,
          imagem: SITE.url + artePre(j.id),
          link,
          de: diaDeJogo(j.data),
          ate: iso(new Date(j.data).getTime() - HORA / 4),
          x: blocos(abre, jogo, [...quando, ...tv], [mais, link], HASHTAGS_X),
          instagram: blocos(abre, jogo, [...quando, onde, ...tv], `${mais} link na bio.`, '💬 Qual é o seu palpite?', HASHTAGS),
          whatsapp: blocos(`*${abre}*`, `*${jogo}*`, [...quando, ...tv], [mais, link]),
        },
      ];
    });

  const pos = posConcluidos()
    .filter((p) => new Date(p.data).getTime() > agora - 24 * HORA)
    .map((p) => {
      const { lal, adv, venceu, top } = ladosPos(p);
      const link = `${SITE.url}/jogos/${p.id}/`;
      const placar = `Lakers ${lal.placar} x ${adv.placar} ${adv.nome}`;
      const abre = venceu ? 'VITÓRIA DO LAKERS! 💜💛' : 'FIM DE JOGO!';
      const jogo = `🏀 ${placar.toUpperCase()}`;
      const nomes = top.map((j: any) => `🔥 ${j.nome}: ${j.pts} PTS, ${j.reb} REB, ${j.ast} AST`);
      return {
        chave: `pos-${p.id}`,
        titulo: `Pós-jogo: ${placar}`,
        imagem: SITE.url + artePos(p.id),
        link,
        de: new Date(p.data).toISOString(),
        ate: iso(new Date(p.data).getTime() + 20 * HORA),
        x: blocos(abre, jogo, nomes.slice(0, 2), ['📊 O jogo em números:', link], HASHTAGS_X),
        instagram: blocos(abre, jogo, nomes, '📊 Todos os números no nosso site: link na bio.', '💬 Quem foi o melhor em quadra?', HASHTAGS),
        whatsapp: blocos(`*${abre}*`, `*${jogo}*`, nomes, ['📊 O jogo em números:', link]),
      };
    });
  return [...pos, ...pre];
}
