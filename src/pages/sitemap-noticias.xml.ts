// Mapa de notícias para o Google (Google Notícias e Discover acham a matéria nova mais rápido).
// Regra do Google: só entram matérias dos últimos 2 dias. O site é refeito a cada publicação e a cada atualização de dados,
// então as antigas saem sozinhas daqui (e continuam no sitemap-index.xml, que tem tudo).
import { materiasPublicadas, urlNoticia } from '../lib/dados';
import { SITE } from '../config';

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export async function GET() {
  const limite = Date.now() - 48 * 3600e3;
  const recentes = (await materiasPublicadas()).filter((m) => !m.data.rascunho && m.data.data.getTime() > limite);
  const itens = recentes.map(
    (m) => `  <url>
    <loc>${SITE.url}${urlNoticia(m)}</loc>
    <news:news>
      <news:publication><news:name>${xml(SITE.nome)}</news:name><news:language>pt</news:language></news:publication>
      <news:publication_date>${m.data.data.toISOString()}</news:publication_date>
      <news:title>${xml(m.data.titulo)}</news:title>
    </news:news>
  </url>`,
  );
  const corpo = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${itens.join('\n')}
</urlset>
`;
  return new Response(corpo, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
