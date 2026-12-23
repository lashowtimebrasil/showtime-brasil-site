// Normalização dos dados públicos da ESPN (sem chave, com CORS aberto).
// Usado em dois lugares: no script das GitHub Actions (Node) e no navegador
// (ticker e painel ao vivo). Por isso é JavaScript puro, sem dependências.

export const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
export const ESPN_V2 = 'https://site.api.espn.com/apis/v2/sports/basketball/nba';
export const LAKERS_ID = '13';
export const FUSO = 'America/Sao_Paulo';

const num = (v) => {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'object') return num(v.value ?? v.displayValue);
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

export function logoDoTime(sigla) {
  return `https://a.espncdn.com/i/teamlogos/nba/500/${String(sigla || '').toLowerCase()}.png`;
}

/** Escudo pequeno (≈3 KB), na versão para fundo escuro: usado na barra rolante. */
export function escudoPequeno(sigla, tamanho = 56) {
  const s = String(sigla || '').toLowerCase();
  return `https://a.espncdn.com/combiner/i?img=/i/teamlogos/nba/500-dark/${s}.png&w=${tamanho}&h=${tamanho}`;
}

export function time(t = {}) {
  const sigla = t.abbreviation || '';
  return {
    id: String(t.id ?? ''),
    sigla,
    nome: t.shortDisplayName || t.name || t.displayName || sigla,
    nomeCompleto: t.displayName || '',
    logo: t.logo || t.logos?.[0]?.href || logoDoTime(sigla),
  };
}

function competidor(c) {
  const recorde = Array.isArray(c.records)
    ? c.records.find((r) => r.type === 'total' || r.name === 'overall')?.summary
    : Array.isArray(c.record)
      ? c.record.find((r) => r.type === 'total')?.summary
      : undefined;
  return {
    ...time(c.team),
    lado: c.homeAway,
    placar: num(c.score),
    venceu: typeof c.winner === 'boolean' ? c.winner : null,
    parciais: (c.linescores || []).map((l) => num(l)).filter((n) => n !== null),
    recorde: recorde || null,
    lideres: (c.leaders || [])
      .map((l) => {
        const top = l.leaders?.[0];
        if (!top) return null;
        return {
          categoria: l.name,
          valor: top.displayValue,
          jogador: top.athlete?.shortName || top.athlete?.displayName || '',
          foto: top.athlete?.headshot || null,
        };
      })
      .filter(Boolean),
  };
}

/** Converte um "event" da ESPN (agenda ou placar do dia) num jogo simples. */
export function jogo(evento) {
  const c = evento.competitions?.[0] || {};
  const st = c.status || evento.status || {};
  const tipo = st.type || {};
  const comps = (c.competitors || []).map(competidor);
  const casa = comps.find((x) => x.lado === 'home') || comps[0];
  const fora = comps.find((x) => x.lado === 'away') || comps[1];
  return {
    id: String(evento.id),
    data: evento.date,
    estado: tipo.state || 'pre', // pre | in | post
    status: tipo.name || '',
    concluido: Boolean(tipo.completed),
    periodo: st.period || 0,
    relogio: st.displayClock || '',
    detalheEn: tipo.shortDetail || '',
    casa,
    fora,
    local: c.venue?.fullName || '',
    cidade: [c.venue?.address?.city, c.venue?.address?.state].filter(Boolean).join(', '),
    tvEUA: (c.broadcasts || [])
      .map((b) => b.media?.shortName || (b.names || []).join('/'))
      .filter(Boolean),
    temporadaTipo: evento.seasonType?.type ?? evento.season?.type ?? null,
  };
}

const nomePeriodo = (p) => (p <= 4 ? `${p}º quarto` : p === 5 ? 'Prorrogação' : `${p - 4}ª prorrogação`);

/** Texto do status em português: "3º quarto · 5:32", "Intervalo", "Final". */
export function statusPt(j) {
  if (!j) return '';
  if (j.status === 'STATUS_POSTPONED') return 'Adiado';
  if (j.status === 'STATUS_CANCELED') return 'Cancelado';
  if (j.estado === 'post') return j.periodo > 4 ? 'Final (prorrogação)' : 'Final';
  if (j.estado === 'in') {
    if (j.status === 'STATUS_HALFTIME') return 'Intervalo';
    if (j.status === 'STATUS_END_PERIOD') return `Fim do ${nomePeriodo(j.periodo)}`;
    return `${nomePeriodo(j.periodo)} · ${j.relogio}`;
  }
  return horaBR(j.data);
}

export function fmtBR(iso, opcoes) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, ...opcoes }).format(new Date(iso));
}

/** "19h" ou "21h30" no horário de Brasília. */
/** Para textos: "meia-noite" no lugar de "0h"; o resto igual (0h30, 22h30). */
export const horaFalada = (iso) => (horaBR(iso) === '0h' ? 'meia-noite' : horaBR(iso));
export function horaBR(iso) {
  const [h, m] = fmtBR(iso, { hour: '2-digit', minute: '2-digit', hour12: false }).split(':');
  return m === '00' ? `${Number(h)}h` : `${Number(h)}h${m}`;
}

/** "qui, 25/12" */
export function diaBR(iso) {
  const sem = fmtBR(iso, { weekday: 'short' }).replace('.', '');
  return `${sem}, ${fmtBR(iso, { day: '2-digit', month: '2-digit' })}`;
}

/** Chave AAAA-MM-DD do dia em Brasília (para "hoje", "amanhã"). */
export function chaveDiaBR(iso) {
  return fmtBR(iso, { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/').reverse().join('-');
}

export function quandoBR(iso, agora = new Date()) {
  const d = chaveDiaBR(iso);
  const hoje = chaveDiaBR(agora.toISOString());
  const amanha = chaveDiaBR(new Date(agora.getTime() + 864e5).toISOString());
  const dia = d === hoje ? 'Hoje' : d === amanha ? 'Amanhã' : diaBR(iso);
  return `${dia} · ${horaBR(iso)}`;
}

/** Quando começa o "dia de jogo": 8h de Brasília do dia em que o torcedor vai ver. Jogo à 0h de quinta é da quarta. */
export function diaDeJogo(iso) {
  return new Date(`${chaveDiaBR(new Date(new Date(iso).getTime() - 6 * 3600e3).toISOString())}T08:00:00-03:00`).toISOString();
}

/** Esta notícia é o "Onde assistir" deste jogo? Pelo campo "jogo" ou, nas escritas à mão, pelo nome do arquivo e a data. */
export function ehOndeAssistir({ arquivo, jogo, data }, idJogo, nomeAdversario, inicio) {
  if (jogo) return String(jogo) === idJogo;
  const adv = String(nomeAdversario).toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const antes = new Date(inicio).getTime() - new Date(data).getTime();
  return arquivo.startsWith('onde-assistir') && arquivo.includes(adv) && antes > 0 && antes < 4 * 864e5;
}

/** Lakers e adversário de um jogo, do ponto de vista do Lakers. */
export function ladoLakers(j) {
  const lakersEmCasa = j.casa?.id === LAKERS_ID;
  return {
    lakers: lakersEmCasa ? j.casa : j.fora,
    adversario: lakersEmCasa ? j.fora : j.casa,
    emCasa: lakersEmCasa,
  };
}

export const ROTULOS_ESTATISTICA = {
  fieldGoalPct: 'Arremessos (%)',
  threePointFieldGoalPct: 'Bolas de 3 (%)',
  freeThrowPct: 'Lances livres (%)',
  totalRebounds: 'Rebotes',
  offensiveRebounds: 'Rebotes ofensivos',
  assists: 'Assistências',
  steals: 'Roubos de bola',
  blocks: 'Tocos',
  totalTurnovers: 'Erros (turnovers)',
  pointsInPaint: 'Pontos no garrafão',
  fastBreakPoints: 'Pontos de contra-ataque',
  turnoverPoints: 'Pontos após erros',
  largestLead: 'Maior vantagem',
};

export const ROTULOS_LIDERES = {
  points: 'Pontos',
  rebounds: 'Rebotes',
  assists: 'Assistências',
  rating: 'Eficiência',
};

/** Resume o endpoint /summary (box score) para o pós-jogo em números. */
export function posJogo(resumo) {
  const header = resumo.header?.competitions?.[0] || {};
  const times = (header.competitors || []).map((c) => ({
    ...time(c.team),
    lado: c.homeAway,
    placar: num(c.score),
    venceu: Boolean(c.winner),
    parciais: (c.linescores || []).map((l) => num(l)),
    recorde: (c.record || []).find((r) => r.type === 'total')?.summary || null,
  }));
  const estatisticas = {};
  for (const t of resumo.boxscore?.teams || []) {
    const m = {};
    for (const s of t.statistics || []) m[s.name] = s.displayValue;
    estatisticas[t.team.abbreviation] = m;
  }
  const jogadores = {};
  for (const bloco of resumo.boxscore?.players || []) {
    const grupo = bloco.statistics?.[0];
    if (!grupo) continue;
    const nomes = grupo.names || grupo.labels || [];
    const idx = (n) => nomes.indexOf(n);
    jogadores[bloco.team.abbreviation] = (grupo.athletes || [])
      .filter((a) => !a.didNotPlay && a.stats?.length)
      .map((a) => ({
        nome: a.athlete?.displayName,
        curto: a.athlete?.shortName,
        foto: a.athlete?.headshot?.href || null,
        titular: Boolean(a.starter),
        min: a.stats[idx('MIN')],
        pts: Number(a.stats[idx('PTS')]) || 0,
        reb: Number(a.stats[idx('REB')]) || 0,
        ast: Number(a.stats[idx('AST')]) || 0,
        arr: a.stats[idx('FG')],
        tres: a.stats[idx('3PT')],
        ll: a.stats[idx('FT')],
        maisMenos: a.stats[idx('+/-')],
      }))
      .sort((a, b) => b.pts - a.pts);
  }
  const st = header.status?.type || {};
  return {
    id: String(header.id || resumo.header?.id || ''),
    data: header.date,
    concluido: Boolean(st.completed),
    periodo: header.status?.period || 4,
    local: resumo.gameInfo?.venue?.fullName || '',
    publico: resumo.gameInfo?.attendance || null,
    times,
    estatisticas,
    jogadores,
  };
}
