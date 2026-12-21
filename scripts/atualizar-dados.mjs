// Baixa agenda, resultados, classificação e placares do dia (dados públicos da ESPN)
// e grava em src/data/. Roda nas GitHub Actions de hora em hora e pode ser rodado à mão:
//   npm run dados
// Se uma fonte falhar, o arquivo antigo fica como está (o site nunca quebra por isso).

import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESPN, ESPN_V2, LAKERS_ID, jogo, posJogo, time } from '../src/lib/espn.js';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const pastaDados = join(raiz, 'src', 'data');
const pastaJogos = join(pastaDados, 'jogos');

async function baixar(url, tentativas = 3) {
  for (let i = 1; i <= tentativas; i++) {
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      if (i === tentativas) throw new Error(`${url}: ${e.message}`);
      await new Promise((ok) => setTimeout(ok, 1500 * i));
    }
  }
}

async function gravar(nome, dados) {
  const caminho = join(pastaDados, nome);
  await mkdir(dirname(caminho), { recursive: true });
  const novo = JSON.stringify(dados, null, 2) + '\n';
  // Só regrava se mudou algo além do carimbo de hora (evita commits à toa).
  if (existsSync(caminho)) {
    const antigo = await readFile(caminho, 'utf8');
    const semCarimbo = (s) => s.replace(/"atualizado": "[^"]*",?\n/, '');
    if (semCarimbo(antigo) === semCarimbo(novo)) return false;
  }
  await writeFile(caminho, novo);
  return true;
}

async function agendaLakers() {
  // Temporada regular (2) e playoffs (3); o play-in entra como pós-temporada na ESPN.
  const blocos = await Promise.all(
    [2, 3].map((t) =>
      baixar(`${ESPN}/teams/${LAKERS_ID}/schedule?seasontype=${t}`).catch(() => null),
    ),
  );
  const base = blocos.find(Boolean);
  if (!base) throw new Error('agenda indisponível');
  const vistos = new Set();
  const jogos = blocos
    .filter(Boolean)
    .flatMap((b) => b.events || [])
    .filter((e) => !vistos.has(e.id) && vistos.add(e.id))
    .map(jogo)
    .sort((a, b) => a.data.localeCompare(b.data));
  return {
    atualizado: new Date().toISOString(),
    temporada: base.season?.displayName || '',
    recorde: base.team?.recordSummary || '',
    time: time(base.team),
    jogos,
  };
}

function linhaClassificacao(e) {
  const s = Object.fromEntries((e.stats || []).map((x) => [x.name || x.type, x]));
  const pega = (...nomes) => {
    for (const n of nomes) if (s[n]) return s[n].displayValue ?? s[n].value;
    return '';
  };
  return {
    ...time(e.team),
    semente: Number(pega('playoffSeed')) || null,
    v: Number(pega('wins')) || 0,
    d: Number(pega('losses')) || 0,
    pct: pega('winPercent'),
    atras: pega('gamesBehind'),
    sequencia: pega('streak'),
    ultimos10: pega('Last Ten Games', 'lasttengames', 'L10'),
    casa: pega('Home', 'home'),
    fora: pega('Road', 'road'),
  };
}

async function classificacao() {
  const st = await baixar(`${ESPN_V2}/standings`);
  const conf = (trecho) => {
    const c = (st.children || []).find((x) => x.name?.includes(trecho));
    return (c?.standings?.entries || [])
      .map(linhaClassificacao)
      .sort((a, b) => (a.semente ?? 99) - (b.semente ?? 99));
  };
  return { atualizado: new Date().toISOString(), oeste: conf('Western'), leste: conf('Eastern') };
}

async function placaresDoDia() {
  const sb = await baixar(`${ESPN}/scoreboard`);
  return {
    atualizado: new Date().toISOString(),
    dia: sb.day?.date || '',
    jogos: (sb.events || []).map(jogo),
  };
}

async function posJogos(agenda, quantos = 6) {
  await mkdir(pastaJogos, { recursive: true });
  const existentes = new Set((await readdir(pastaJogos)).map((f) => f.replace('.json', '')));
  const concluidos = agenda.jogos.filter((j) => j.concluido).slice(-quantos);
  let novos = 0;
  for (const j of concluidos) {
    if (existentes.has(j.id)) continue;
    try {
      const resumo = await baixar(`${ESPN}/summary?event=${j.id}`);
      await gravar(join('jogos', `${j.id}.json`), posJogo(resumo));
      novos++;
    } catch (e) {
      console.warn(`pós-jogo ${j.id}: ${e.message}`);
    }
  }
  return novos;
}

// ---------- Últimos vídeos do canal do YouTube ----------
// Usa o feed público do YouTube (sem chave, sem custo). O canal vem de src/config.ts:
// youtubeCanalId ("UC...") ou, se estiver vazio, é descoberto pela página do @ do canal.
function lerConfig(campo) {
  const cfg = readFileSync(join(raiz, 'src', 'config.ts'), 'utf8');
  return cfg.match(new RegExp(`${campo}:\\s*'([^']*)'`))?.[1] || '';
}

const desfazer = (s) =>
  s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

async function videosYoutube() {
  let canal = lerConfig('youtubeCanalId').match(/UC[\w-]{22}/)?.[0] || '';
  const pagina = lerConfig('youtube');
  if (!canal) canal = pagina.match(/\/channel\/(UC[\w-]{22})/)?.[1] || '';
  if (!canal) {
    if (!pagina) throw new Error('sem canal configurado');
    const r = await fetch(pagina, { headers: { 'Accept-Language': 'pt-BR', 'User-Agent': 'Mozilla/5.0' } });
    if (!r.ok) throw new Error(`página do canal: HTTP ${r.status}`);
    canal = (await r.text()).match(/"(?:externalId|channelId)":"(UC[\w-]{22})"/)?.[1] || '';
    if (!canal) throw new Error('não achei o id do canal na página');
  }
  // O feed do YouTube às vezes responde 503 por alguns segundos: tenta de novo.
  let xml = '';
  for (let i = 1; i <= 4 && !xml; i++) {
    const r = await fetch(`https://www.youtube.com/feeds/videos.xml?channel_id=${canal}`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (r.ok) xml = await r.text();
    else if (i === 4) throw new Error(`feed: HTTP ${r.status}`);
    else await new Promise((ok) => setTimeout(ok, 2500 * i));
  }
  const videos = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, 8).map(([, e]) => ({
    id: e.match(/<yt:videoId>([^<]+)/)?.[1],
    titulo: desfazer(e.match(/<title>([^<]*)/)?.[1] || ''),
    data: e.match(/<published>([^<]+)/)?.[1],
    short: /\/shorts\//.test(e.match(/<link[^>]+href="([^"]+)"/)?.[1] || ''),
  }));
  return { atualizado: new Date().toISOString(), canal, videos: videos.filter((v) => v.id) };
}

// ---------- Últimos episódios do podcast no Spotify ----------
// Sem chave e sem conta: a página pública do programa lista os episódios (do mais novo para o mais antigo)
// e a página de "incorporar" de cada episódio traz título, data, duração e capa.
async function episodiosSpotify() {
  const cfg = readFileSync(join(raiz, 'src', 'config.ts'), 'utf8');
  const show = cfg.match(/spotify:\s*[`'"][^`'"]*show\/([A-Za-z0-9]{22})/)?.[1];
  if (!show) throw new Error('sem programa do Spotify em src/config.ts');
  const ua = { 'User-Agent': 'Mozilla/5.0', 'Accept-Language': 'pt-BR' };
  const r = await fetch(`https://open.spotify.com/show/${show}`, { headers: ua });
  if (!r.ok) throw new Error(`página do programa: HTTP ${r.status}`);
  const ids = [...new Set([...(await r.text()).matchAll(/episode\/([A-Za-z0-9]{22})/g)].map((m) => m[1]))].slice(0, 6);
  if (!ids.length) throw new Error('nenhum episódio na página do programa');
  const episodios = [];
  for (const id of ids) {
    const e = await fetch(`https://open.spotify.com/embed/episode/${id}`, { headers: ua });
    if (!e.ok) continue;
    const json = (await e.text()).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/)?.[1];
    const ent = json && JSON.parse(json).props?.pageProps?.state?.data?.entity;
    if (!ent?.name) continue;
    const capas = ent.relatedEntityCoverArt || ent.visualIdentity?.image || [];
    episodios.push({
      id,
      titulo: ent.name,
      data: ent.releaseDate?.isoString || null,
      minutos: ent.duration ? Math.round(ent.duration / 60000) : null,
      capa: (capas.find((c) => c.maxWidth === 300) || capas[0])?.url || null,
    });
  }
  if (!episodios.length) throw new Error('não consegui ler os episódios');
  episodios.sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  return { atualizado: new Date().toISOString(), show, episodios };
}

const tarefas = [
  ['lakers.json', agendaLakers],
  ['classificacao.json', classificacao],
  ['placares.json', placaresDoDia],
];

let falhas = 0;
let agenda = null;
for (const [arquivo, tarefa] of tarefas) {
  try {
    const dados = await tarefa();
    if (arquivo === 'lakers.json') agenda = dados;
    const mudou = await gravar(arquivo, dados);
    console.log(`${arquivo}: ${mudou ? 'atualizado' : 'sem mudança'}`);
  } catch (e) {
    falhas++;
    console.warn(`${arquivo}: falhou, mantendo o anterior (${e.message})`);
  }
}
if (agenda) console.log(`pós-jogo: ${await posJogos(agenda)} jogo(s) novo(s)`);

// YouTube fica fora da conta de falhas: sem vídeo novo, o site segue igual.
try {
  const yt = await videosYoutube();
  console.log(`youtube.json: ${(await gravar('youtube.json', yt)) ? 'atualizado' : 'sem mudança'} (${yt.videos.length} vídeos)`);
} catch (e) {
  console.warn(`youtube.json: pulado (${e.message})`);
}

// Podcast também fica fora da conta: sem episódio novo (ou Spotify fora do ar), fica a lista anterior.
try {
  const sp = await episodiosSpotify();
  console.log(`spotify.json: ${(await gravar('spotify.json', sp)) ? 'atualizado' : 'sem mudança'} (${sp.episodios.length} episódios)`);
} catch (e) {
  console.warn(`spotify.json: pulado (${e.message})`);
}

// Só falha a Action se tudo falhou (fonte fora do ar); falha parcial não para o site.
// Com --sem-falha (usado pelo npm run dev), nunca falha: sem internet, o site abre com os dados que já tem.
if (falhas === tarefas.length && !process.argv.includes('--sem-falha')) process.exit(1);
