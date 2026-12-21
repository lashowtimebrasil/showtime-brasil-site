import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { materiasPublicadas, urlNoticia, tipoDe } from '../lib/dados';
import { SITE } from '../config';

export async function GET(context: APIContext) {
  const materias = await materiasPublicadas();
  return rss({
    title: `${SITE.nome}: notícias, análises e artigos do Lakers`,
    description: SITE.descricao,
    site: context.site ?? SITE.url,
    items: materias.map((n) => ({
      title: n.data.titulo,
      description: n.data.linhaFina,
      pubDate: n.data.data,
      link: urlNoticia(n),
      categories: [tipoDe(n).rotulo, ...n.data.tags],
    })),
    customData: '<language>pt-BR</language>',
  });
}
