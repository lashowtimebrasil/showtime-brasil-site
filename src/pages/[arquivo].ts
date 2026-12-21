// Gera o arquivo _redirects (o Astro ignora rotas que começam com "_", por isso a rota dinâmica).
// Redirecionamentos dos links curtos (/n/12/ -> matéria) e, antes da estreia, do Almanaque.
// O Cloudflare Pages lê este arquivo. No GitHub Pages ele é ignorado e quem
// redireciona são as próprias páginas (src/pages/n/[id].astro e o Astro.redirect do Almanaque).
import { materiasPublicadas, urlNoticia, temEpisodioPublicado } from '../lib/dados';

export function getStaticPaths() {
  return [{ params: { arquivo: '_redirects' } }];
}

export async function GET() {
  const noticias = await materiasPublicadas(); // notícias, análises e artigos
  const linhas = noticias.flatMap((n) => [`/n/${n.data.id} ${urlNoticia(n)} 301`, `/n/${n.data.id}/ ${urlNoticia(n)} 301`]);
  // Almanaque e Episódios ainda não estrearam: quem chegar lá vai para a home (302 = temporário).
  if (!(await temEpisodioPublicado())) {
    for (const p of ['/almanaque', '/almanaque/', '/episodios', '/episodios/']) linhas.push(`${p} / 302`);
  }
  return new Response(linhas.join('\n') + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
