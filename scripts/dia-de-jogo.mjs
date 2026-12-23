// Notícia "Onde assistir" de todo dia de jogo, escrita sozinha com dados da ESPN (sem redator e sem custo).
// Roda na automação (.github/workflows/site.yml) logo depois do atualizar-dados.mjs:
//   - a partir das 8h do dia do jogo (Brasília), cria a notícia, já publicada;
//   - até a bola subir, atualiza o texto se mudarem os desfalques ou a TV (src/data/tv-brasil.json);
//   - se alguém da equipe já publicou um "Onde assistir" desse jogo, não faz nada: vale o da equipe.
// Quer editar a notícia na mão? Apague a linha "automatica: true" do arquivo, e o script não mexe mais nele.
// Quando a notícia entra no ar, o robô posta o card de dia de jogo nas redes (worker/jogos.js).

import { readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ESPN, LAKERS_ID, diaDeJogo, ehOndeAssistir, fmtBR, horaBR, ladoLakers } from '../src/lib/espn.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const HORA = 3600e3;
const ler = async (c) => JSON.parse(await readFile(join(raiz, c), 'utf8'));
const lista = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} e ${l.at(-1)}`);
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const brasilia = (ms) => new Date(ms - 3 * HORA).toISOString().slice(0, 19) + '-03:00';

// ---------- Lesões em português ----------

const PARTE = { Face: 'rosto', Head: 'cabeça', Nose: 'nariz', Eye: 'olho', Neck: 'pescoço', Back: 'costas', 'Lower Back': 'lombar', Shoulder: 'ombro', Arm: 'braço', Elbow: 'cotovelo', Wrist: 'pulso', Hand: 'mão', Finger: 'dedo da mão', Thumb: 'polegar', Ribs: 'costelas', Oblique: 'oblíquo', Abdomen: 'abdômen', Hip: 'quadril', Groin: 'virilha', Thigh: 'coxa', Quadriceps: 'quadríceps', Hamstring: 'posterior da coxa', Knee: 'joelho', Calf: 'panturrilha', Achilles: 'tendão de Aquiles', Ankle: 'tornozelo', Foot: 'pé', Toe: 'dedo do pé', Heel: 'calcanhar' };
const TIPO = { Bruise: 'contusão', Contusion: 'contusão', Sprain: 'entorse', Strain: 'distensão', Fracture: 'fratura', Soreness: 'dores', Surgery: 'cirurgia', Tear: 'ruptura', Inflammation: 'inflamação', Tendinitis: 'tendinite', Illness: 'doença', Concussion: 'concussão' };
function situacaoDe(status) {
  const s = String(status || '').toLowerCase();
  if (/^out|suspen/.test(s)) return 'fora';
  if (/doubtful/.test(s)) return 'improvável';
  if (/probable/.test(s)) return 'provável';
  if (/day|questionable|game time/.test(s)) return 'dúvida';
  return null; // situação que não conhecemos: melhor não publicar
}
function lesao(i) {
  const s = situacaoDe(i.status);
  if (!s || !i.athlete?.displayName) return null;
  const motivo = [TIPO[i.details?.detail], PARTE[i.details?.type]].filter(Boolean).join(', ');
  return `- **${i.athlete.displayName}**: ${s}${motivo ? ` (${motivo})` : ''}`;
}

// ---------- Texto ----------

/** Monta título, linha fina e corpo. "resumo" (ESPN) pode faltar: a notícia sai só com o que é certo. */
export function escrever({ j, agenda, classificacao, tv, resumo, ultimo, numeroDe = () => null }) {
  const { lakers, adversario: adv, emCasa } = ladoLakers(j);
  const n = Number(horaBR(j.data).split('h')[0]);
  const as = n <= 1 ? 'à' : 'às';
  const dia = (iso, o) => fmtBR(iso, o);
  const semana = (iso) => dia(iso, { weekday: 'long' }).replace('-feira', '');
  const ddmm = dia(j.data, { day: '2-digit', month: '2-digit' });
  const num = dia(j.data, { day: 'numeric' });
  const hora = horaBR(j.data);
  const vespera = new Date(Date.parse(j.data) - 24 * HORA).toISOString();
  const virada = n < 5 ? `, na virada de ${semana(vespera)} para ${semana(j.data)}` : '';
  const local = j.local || (emCasa ? 'Los Angeles' : `casa do ${adv.nome}`);
  const posicao = (id) => {
    for (const [c, nome] of [['oeste', 'Oeste'], ['leste', 'Leste']]) {
      const i = classificacao[c].findIndex((t) => t.id === id);
      if (i >= 0) return `${classificacao[c][i].v} vitórias e ${classificacao[c][i].d} derrotas, ${i + 1}º do ${nome}`;
    }
    return null;
  };
  const [pL, pA] = [posicao(lakers.id), posicao(adv.id)];

  const p = [];
  p.push(
    `O Lakers enfrenta o ${adv.nomeCompleto} **${/^(s[áa]bado|domingo)/.test(semana(j.data)) ? 'no' : 'na'} ${dia(j.data, { weekday: 'long' })}, ${dia(j.data, { day: 'numeric', month: 'long' })}, ${as} ${hora} de Brasília**${virada}. O jogo é ${emCasa ? 'em casa' : 'fora de casa'}${j.local ? ` (${j.local})` : ''}.`,
  );
  p.push('## Onde assistir');
  p.push(
    /league pass/i.test(tv || '')
      ? 'No Brasil, o jogo passa só no **NBA League Pass**, o serviço por assinatura da própria liga. Não há transmissão marcada na ESPN nem no Prime Video.'
      : tv
      ? `No Brasil, a transmissão é de **${tv}**. O jogo também passa no **NBA League Pass**, o serviço por assinatura da própria liga.`
      : 'Até a publicação desta notícia, não tínhamos a confirmação de um canal de TV no Brasil. A opção é o **NBA League Pass**, o streaming da liga. Se um canal for confirmado, atualizamos aqui.',
  );
  if (j.tvEUA?.length) p.push(`Nos Estados Unidos, passa em ${lista([...new Set(j.tvEUA)])}.`);

  const grupos = (resumo?.injuries || []).map((t) => ({ id: String(t.team?.id), itens: (t.injuries || []).map(lesao).filter(Boolean) }));
  if (grupos.length) {
    p.push('## Desfalques e dúvidas');
    for (const t of [lakers, adv]) {
      const itens = grupos.find((g) => g.id === t.id)?.itens || [];
      p.push(itens.length ? `**${t.nome}**\n\n${itens.join('\n')}` : `**${t.nome}**: nenhum jogador na lista de lesões da ESPN.`);
    }
    p.push('A lista pode mudar até perto da bola ao alto.');
  }

  p.push('## Como chegam os times');
  const campanha = [pL && `O Lakers tem ${pL}.`, pA && `O ${adv.nome} tem ${pA}.`].filter(Boolean).join(' ');
  if (campanha) p.push(campanha);
  const forma = (id) => {
    const e = (resumo?.lastFiveGames || []).find((t) => String(t.team?.id) === id)?.events || [];
    return e.length === 5 ? e.filter((x) => x.gameResult === 'W').length : null;
  };
  const [fL, fA] = [forma(lakers.id), forma(adv.id)];
  const vit = (k) => (k === 0 ? 'não venceu nenhum' : k === 5 ? 'venceu todos' : `venceu ${k}`);
  if (fL !== null && fA !== null) p.push(`Nos últimos cinco jogos, o Lakers ${vit(fL)} e o ${adv.nome} ${vit(fA)}.`);
  const lideres = (id) => {
    const l = (resumo?.leaders || []).find((t) => String(t.team?.id) === id)?.leaders || [];
    return [['pointsPerGame', 'pontos'], ['reboundsPerGame', 'rebotes'], ['assistsPerGame', 'assistências']]
      .map(([k, nome]) => {
        const x = l.find((y) => y.name === k)?.leaders?.[0];
        return x?.athlete?.displayName ? `| ${nome[0].toUpperCase() + nome.slice(1)} | ${x.athlete.displayName} | ${String(x.displayValue).replace('.', ',')} |` : null;
      });
  };
  const [lL, lA] = [lideres(lakers.id), lideres(adv.id)];
  if ([...lL, ...lA].every(Boolean) && lL.length) {
    const linha = (a, b) => `${a} ${b.split('|').slice(2, 3).join('').trim()} (${b.split('|')[3].trim()}) |`;
    p.push(['| Média por jogo | Lakers | ' + adv.nome + ' |', '| --- | --- | --- |', ...lL.map((a, i) => linha(`| ${a.split('|')[1].trim()} | ${a.split('|')[2].trim()} (${a.split('|')[3].trim()}) |`, lA[i]))].join('\n'));
  }
  const titulares = (ultimo?.jogadores?.LAL || []).filter((x) => x.titular).map((x) => x.nome);
  if (titulares.length === 5) p.push(`No último jogo, o Lakers começou com ${lista(titulares)}. A escalação só é confirmada perto do início da partida.`);

  const antes = agenda.jogos.filter((x) => x.concluido && x.id !== j.id && ladoLakers(x).adversario.id === adv.id);
  if (antes.length) {
    p.push(`## Lakers x ${adv.nome} nesta temporada`);
    p.push(
      antes
        .map((x) => {
          const l = ladoLakers(x);
          return `- ${fmtBR(x.data, { day: '2-digit', month: '2-digit' })}: ${l.lakers.placar > l.adversario.placar ? 'vitória' : 'derrota'} do Lakers por ${l.lakers.placar} x ${l.adversario.placar}, ${l.emCasa ? 'em casa' : 'fora'}`;
        })
        .join('\n'),
    );
  }
  p.push(`Durante a partida, acompanhe o [placar ao vivo](/ao-vivo/). Quando ela acabar, os números ficam na [página do jogo](/jogos/${j.id}/).`);

  return {
    titulo: `Onde assistir Lakers x ${adv.nome} (${ddmm}): horário e TV`,
    linhaFina: `O jogo é ${as} ${hora} de ${semana(j.data)} (${num}), no horário de Brasília. Veja a transmissão, os desfalques e como chegam os times.`,
    legendaFoto: `Lakers x ${adv.nome}: ${semana(j.data)}, ${ddmm}, ${as} ${hora} de Brasília`,
    tags: ['Lakers', adv.nome, 'Onde assistir'],
    arquivo: `onde-assistir-lakers-x-${slug(adv.nome)}-${chaveArquivo(j.data)}.md`,
    temTv: Boolean(tv),
    corpo: p.join('\n\n') + '\n',
  };
}
const chaveArquivo = (iso) => fmtBR(iso, { day: '2-digit', month: '2-digit', year: 'numeric' }).replaceAll('/', '-');

const q = (s) => JSON.stringify(s);
export function ficha(j, m, { data, atualizado = null, manchete = null }) {
  return `---
id: ${100000 + (Number(j.id) % 100000)}
titulo: ${q(m.titulo)}
autor: "Showtime Brasil"
linhaFina: ${q(m.linhaFina)}
data: ${data}
${atualizado ? `atualizado: ${atualizado}\n` : ''}${manchete ? `manchete: ${manchete}\n` : ''}foto: "jogo-${j.id}"
legendaFoto: ${q(m.legendaFoto)}
tags: ${JSON.stringify(m.tags)}
jogo: "${j.id}"
automatica: true
fontes:
  - nome: "ESPN: dados do jogo, lista de lesões e estatísticas"
    url: "https://www.espn.com/nba/game/_/gameId/${j.id}"
${m.temTv ? '  - nome: "NBA: agenda oficial, com os canais do Brasil"\n    url: "https://www.nba.com/schedule/lakers?region=11"\n' : ''}rascunho: false
---

${m.corpo}`;
}

/** Decide o que fazer agora. Devolve [{ arquivo, texto, acao }]. Separado do resto para dar para testar com outra hora. */
export async function planejar({ agora, agenda, classificacao, mapaTv, noticias, baixarResumo, ultimo }) {
  const saida = [];
  for (const j of agenda.jogos) {
    const inicio = Date.parse(j.data);
    if (j.estado !== 'pre' || j.status !== 'STATUS_SCHEDULED') continue;
    if (agora < Date.parse(diaDeJogo(j.data)) || agora > inicio - HORA / 2) continue;
    const adv = ladoLakers(j).adversario;
    const existente = noticias.find((n) => n.campos.rascunho !== 'true' && ehOndeAssistir({ arquivo: n.arquivo, jogo: n.campos.jogo, data: n.campos.data }, j.id, adv.nome, j.data));
    if (existente && existente.campos.automatica !== 'true') continue;
    const chaveBR = fmtBR(j.data, { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/').reverse().join('-');
    const resumo = await baixarResumo(j.id);
    // Sem a ESPN agora, não troca uma notícia completa por uma mais pobre.
    if (existente && !resumo) continue;
    const m = escrever({ j, agenda, classificacao, tv: mapaTv[j.id] || mapaTv[chaveBR] || null, resumo, ultimo });
    if (!existente) {
      saida.push({ arquivo: m.arquivo, texto: ficha(j, m, { data: brasilia(agora) }), acao: 'nova' });
      continue;
    }
    const guarda = { data: existente.campos.data, manchete: existente.campos.manchete || null };
    const semCarimbo = (t) => t.replace(/\r\n/g, '\n').replace(/^atualizado:.*\n/m, '');
    const novo = ficha(j, m, { ...guarda, atualizado: brasilia(agora) });
    if (semCarimbo(novo) !== semCarimbo(existente.texto)) saida.push({ arquivo: existente.arquivo, texto: novo, acao: 'atualizada' });
  }
  return saida;
}

export async function lerNoticias(pasta) {
  const nomes = (await readdir(pasta)).filter((f) => f.endsWith('.md'));
  return Promise.all(
    nomes.map(async (arquivo) => {
      const texto = await readFile(join(pasta, arquivo), 'utf8');
      const topo = texto.split(/^---\s*$/m)[1] || '';
      const campos = Object.fromEntries([...topo.matchAll(/^(\w+):[ \t]*(.*?)\r?$/gm)].map((m) => [m[1], m[2].replace(/^"|"$/g, '')]));
      return { arquivo, texto, campos };
    }),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pasta = join(raiz, 'src', 'content', 'noticias');
  const agenda = await ler('src/data/lakers.json');
  const anterior = agenda.jogos.filter((j) => j.concluido).at(-1);
  const plano = await planejar({
    agora: Date.now(),
    agenda,
    classificacao: await ler('src/data/classificacao.json'),
    mapaTv: await ler('src/data/tv-brasil.json'),
    noticias: await lerNoticias(pasta),
    ultimo: anterior ? await ler(`src/data/jogos/${anterior.id}.json`).catch(() => null) : null,
    baixarResumo: (id) =>
      fetch(`${ESPN}/summary?event=${id}`, { signal: AbortSignal.timeout(15000) })
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null),
  });
  for (const x of plano) {
    await writeFile(join(pasta, x.arquivo), x.texto);
    console.log(`dia de jogo: notícia ${x.acao} (${x.arquivo})`);
  }
  if (!plano.length) console.log('dia de jogo: nada a fazer agora');
}
