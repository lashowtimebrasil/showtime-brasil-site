import { getCollection, type CollectionEntry } from 'astro:content';
import lakers from '../data/lakers.json';
import classificacao from '../data/classificacao.json';
import placares from '../data/placares.json';
import tvBrasilMapa from '../data/tv-brasil.json';
import bancoFotos from '../data/fotos.json';
import { SITE } from '../config';
import { chaveDiaBR, ladoLakers } from './espn.js';

export { lakers, classificacao, placares };

export type Jogo = (typeof lakers.jogos)[number];

const posJogoArquivos = import.meta.glob('../data/jogos/*.json', { eager: true, import: 'default' });
export const posJogos = Object.values(posJogoArquivos) as any[];

export function posJogoDe(id: string) {
  return posJogos.find((p) => p.id === id);
}

export function proximosJogos(n = 5, agora = new Date()) {
  return lakers.jogos
    .filter((j) => j.estado !== 'post' && new Date(j.data).getTime() > agora.getTime() - 4 * 3600e3)
    .slice(0, n);
}

export function ultimosResultados(n = 5) {
  return lakers.jogos.filter((j) => j.concluido).slice(-n).reverse();
}

export function tvBrasil(j: Jogo): string {
  const mapa = tvBrasilMapa as Record<string, string>;
  return mapa[j.id] || mapa[chaveDiaBR(j.data)] || SITE.tvPadrao;
}

/** A transmissão deste jogo está anotada em tv-brasil.json? (Sem isso, tvBrasil() devolve só o padrão.) */
export function tvConfirmada(j: Jogo): boolean {
  const mapa = tvBrasilMapa as Record<string, string>;
  return Boolean(mapa[j.id] || mapa[chaveDiaBR(j.data)]);
}

export function resultadoLakers(j: Jogo) {
  const { lakers: l, adversario: a, emCasa } = ladoLakers(j);
  const venceu = l?.venceu ?? ((l?.placar ?? 0) > (a?.placar ?? 0));
  return { l, a, emCasa, venceu, placar: `${l?.placar ?? '-'} x ${a?.placar ?? '-'}` };
}

/** "20/12 às 20h07" (Brasília): quando os dados foram baixados pela última vez. */
export function carimbo(iso: string) {
  const f = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('pt-BR', { timeZone: SITE.fuso, ...o }).format(new Date(iso));
  return `${f({ day: '2-digit', month: '2-digit' })} às ${f({ hour: '2-digit', hour12: false })}h${f({ minute: '2-digit' }).padStart(2, '0')}`;
}

export function posicaoNoOeste() {
  const i = classificacao.oeste.findIndex((t) => t.id === '13');
  return i >= 0 ? { posicao: i + 1, linha: classificacao.oeste[i] } : null;
}

// ---------- Notícias e episódios ----------

const mostrarRascunhos = import.meta.env.DEV;

/** Notícia, análise ou artigo: a mesma ficha (foto obrigatória, fontes, link curto). */
export type Materia = CollectionEntry<'noticias'> | CollectionEntry<'analises'> | CollectionEntry<'artigos'>;
export type TipoMateria = Materia['collection'];

/** Nome de cada tipo: o rótulo amarelo dos cards, a seção do menu e o tipo para o Google. */
export const TIPOS: Record<TipoMateria, { rotulo: string; secao: string; url: string; schema: string }> = {
  noticias: { rotulo: 'Notícia', secao: 'Notícias', url: '/noticias/', schema: 'NewsArticle' },
  analises: { rotulo: 'Análise', secao: 'Análises', url: '/analises/', schema: 'AnalysisNewsArticle' },
  artigos: { rotulo: 'Artigo', secao: 'Artigos', url: '/artigos/', schema: 'Article' },
};
export const tipoDe = (m: Materia) => TIPOS[m.collection];

const maisRecentes = <T extends Materia>(lista: T[]) => lista.sort((a, b) => b.data.data.getTime() - a.data.data.getTime());

export async function publicadas<T extends TipoMateria>(tipo: T) {
  return maisRecentes(await getCollection(tipo, (n: Materia) => mostrarRascunhos || !n.data.rascunho)) as CollectionEntry<T>[];
}
export const noticiasPublicadas = () => publicadas('noticias');
export const analisesPublicadas = () => publicadas('analises');
export const artigosPublicados = () => publicadas('artigos');

/** Notícias, análises e artigos juntos. Para os links curtos, o RSS e o "última matéria". Barra o id repetido. */
export async function materiasPublicadas(): Promise<Materia[]> {
  const todas = maisRecentes<Materia>([
    ...(await noticiasPublicadas()),
    ...(await analisesPublicadas()),
    ...(await artigosPublicados()),
  ]);
  const vistos = new Map<number, string>();
  for (const m of todas) {
    const outro = vistos.get(m.data.id);
    if (outro) throw new Error(`O id ${m.data.id} está em "${outro}" e em "${m.id}". Cada matéria precisa de um id próprio.`);
    vistos.set(m.data.id, m.id);
  }
  return todas;
}

export async function episodiosPublicados(programa?: CollectionEntry<'episodios'>['data']['programa']) {
  const todos = await getCollection(
    'episodios',
    (e) => (mostrarRascunhos || !e.data.rascunho) && (!programa || e.data.programa === programa),
  );
  return todos.sort((a, b) => b.data.data.getTime() - a.data.data.getTime());
}

export type Foto = {
  nome: string;
  arquivo: string;
  largura: number;
  altura: number;
  credito: string;
  licenca: string;
  licencaUrl?: string;
  fonte?: string;
  foco?: string; // ponto da foto que fica visível no recorte (CSS object-position), ex.: "50% 15%"
};

/** Foto do banco (src/data/fotos.json). A chave é validada no content.config.ts. */
export function fotoDe(chave: string): Foto {
  // Capa das notícias automáticas de dia de jogo: arte feita pelo site (src/pages/arte). Fora da agenda, usa a arena.
  const idJogo = chave.match(/^jogo-(\d+)$/)?.[1];
  if (idJogo) {
    const j = lakers.jogos.find((x) => x.id === idJogo);
    if (!j) return fotoDe('crypto-com-arena-quadra');
    return { nome: `Arte: Lakers x ${ladoLakers(j).adversario.nome}`, arquivo: `/arte/capa-${idJogo}.jpg`, largura: 1200, altura: 675, credito: SITE.nome, licenca: '', foco: '50% 50%' };
  }
  const f = (bancoFotos as Record<string, Foto>)[chave];
  if (!f) throw new Error(`Foto "${chave}" não está em src/data/fotos.json`);
  return { foco: '50% 20%', ...f };
}

/** Almanaque e episódios "estreiam" no primeiro episódio com rascunho: false. Até lá não aparecem no site. */
export async function temEpisodioPublicado() {
  return (await getCollection('episodios', (e) => !e.data.rascunho)).length > 0;
}

/** Por quanto tempo uma manchete fica no topo da home. */
export const HORAS_DE_MANCHETE = 48;

/**
 * Manchetes escolhidas pelo Pedro (campo "manchete" da matéria), da marcada por último para a mais antiga.
 * Vale notícia, análise ou artigo. Saem sozinhas depois de HORAS_DE_MANCHETE (o site é refeito toda hora).
 */
export async function manchetesAtuais(max = 4): Promise<Materia[]> {
  const agora = Date.now();
  return (await materiasPublicadas())
    .filter((m) => m.data.manchete && agora - m.data.manchete.getTime() < HORAS_DE_MANCHETE * 3600e3)
    .sort((a, b) => b.data.manchete!.getTime() - a.data.manchete!.getTime())
    .slice(0, max);
}

export const urlNoticia = (n: Materia) => `/${n.collection}/${n.id}/`;
export const urlCurta = (n: Materia) => `${SITE.url}/n/${n.data.id}/`;
export const urlEpisodio = (e: CollectionEntry<'episodios'>) => `/episodios/${e.id}/`;

/** Link de "intent" do X: abre o post pronto no app, sem API e sem custo. */
export function intentX(texto: string, url: string) {
  const p = new URLSearchParams({ text: texto, url });
  return `https://x.com/intent/post?${p.toString()}`;
}

export function intentWhatsApp(texto: string, url: string) {
  return `https://wa.me/?text=${encodeURIComponent(`${texto} ${url}`)}`;
}

export const NOMES_PROGRAMA = {
  almanaque: 'Almanaque Lakers',
  giro: 'Giro Lakers',
  podcast: 'Podcast Showtime Brasil',
} as const;

export function dataExtenso(d: Date, comHora = false) {
  // Data sem hora no .md (ex.: 2027-01-19) chega como meia-noite UTC: não converter de fuso.
  // Matérias e vídeos sempre têm hora (comHora = true): 21h de Brasília também é meia-noite UTC,
  // e aí a conversão para Brasília é obrigatória.
  const soData = !comHora && d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0;
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: soData ? 'UTC' : SITE.fuso,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);
}
