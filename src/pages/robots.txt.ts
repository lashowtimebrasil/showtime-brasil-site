import { SITE } from '../config';

export function GET() {
  const corpo = ['User-agent: *', 'Allow: /', 'Disallow: /obs/', 'Disallow: /card/', 'Disallow: /pauta/', 'Disallow: /api/', '', `Sitemap: ${SITE.url}/sitemap-index.xml`, `Sitemap: ${SITE.url}/sitemap-noticias.xml`, ''].join('\n');
  return new Response(corpo, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
