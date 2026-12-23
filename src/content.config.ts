import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import fotos from './data/fotos.json';
import autores from './data/autores.json';

// Quem assina a matéria: só nomes da diretoria (src/data/autores.json). Sem assinatura pessoal, fica "Showtime Brasil".
const autorDaLista = z
  .string()
  .refine((a) => autores.includes(a), (a) => ({
    message: `O autor "${a}" não está em src/data/autores.json. Use um destes: ${autores.join(', ')}`,
  }));

// Toda matéria precisa de foto, e a foto precisa estar no banco (src/data/fotos.json),
// com autor e licença. Para incluir: npm run foto -- "Nome do jogador".
const fotoDoBanco = z
  .string()
  .refine((k) => k in fotos || /^jogo-\d+$/.test(k), (k) => ({ // "jogo-<id>": capa com a arte do jogo, feita pelo site
    message: `A foto "${k}" não está em src/data/fotos.json. Rode: npm run foto -- "Nome do jogador"`,
  }));

// Notícias, análises e artigos seguem a mesma ficha, cada tipo na sua pasta de src/content/:
// - noticias/: o fato (resultado, lesão, troca, agenda).
// - analises/: leitura dos números e da tabela (classificação, desempenho, tendência).
// - artigos/: texto de fundo, com argumento ou história; sem dia fixo.
// "rascunho: true" aparece só no computador do Pedro (npm run dev), nunca no site publicado.
// Aprovar = trocar para "rascunho: false".
// O "id" é o número do link curto (/n/<id>/) e não pode repetir entre notícias e artigos.
const materia = z.object({
    id: z.number().int().positive(), // número do link curto: /n/<id>/
    titulo: z.string().max(110),
    linhaFina: z.string().max(220),
    data: z.coerce.date(),
    atualizado: z.coerce.date().optional(),
    autor: autorDaLista.default('Showtime Brasil'),
    // OBRIGATÓRIA: foto de quem está na notícia (quem jogou, quem é o assunto). Chave do banco de fotos.
    foto: fotoDoBanco,
    legendaFoto: z.string().max(160).optional(), // ex.: "Austin Reaves fez 27 pontos em Denver"
    tags: z.array(z.string()).default([]),
    postX: z.string().max(230).optional(), // texto do post no X (o link curto entra depois)
    fontes: z.array(z.object({ nome: z.string(), url: z.string().url() })).default([]),
    rascunho: z.boolean().default(true),
    // Quando o Pedro marcou como manchete (botão "⭐ Publicar como manchete" ou /manchete no Telegram).
    // Fica no bloco de Manchetes da home por 48 horas.
    manchete: z.coerce.date().optional(),
    // "Onde assistir" de um jogo: o id dele na ESPN. Com "automatica: true", quem escreve e atualiza é scripts/dia-de-jogo.mjs.
    jogo: z.string().optional(),
    automatica: z.boolean().default(false),
});

const noticias = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/noticias' }),
  schema: materia,
});

const analises = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/analises' }),
  schema: materia,
});

const artigos = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/artigos' }),
  schema: materia,
});

// Episódios: Almanaque Lakers, Giro Lakers e o podcast. O corpo do .md é a transcrição.
const episodios = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/episodios' }),
  schema: z.object({
    titulo: z.string(),
    programa: z.enum(['almanaque', 'giro', 'podcast']),
    numero: z.number().int().optional(),
    data: z.coerce.date(),
    descricao: z.string().max(300),
    duracao: z.string().optional(), // "52:10"
    duracaoISO: z.string().optional(), // "PT52M10S" (dados estruturados)
    spotifyEmbed: z.string().url().optional(), // https://open.spotify.com/embed/episode/...
    youtubeId: z.string().optional(),
    audio: z.string().url().optional(), // mp3 público, se houver
    imagem: z.string().optional(),
    era: z.string().optional(), // "1979–1980" (Almanaque)
    temas: z.array(z.string()).default([]),
    rascunho: z.boolean().default(true),
  }),
});

export const collections = { noticias, analises, artigos, episodios };
