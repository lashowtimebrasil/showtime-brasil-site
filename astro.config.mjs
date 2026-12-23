import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { readdirSync, readFileSync, existsSync } from 'node:fs';

// Endereço final do site. Troque aqui (ou defina SITE_URL na hospedagem) se o domínio mudar.
const site = process.env.SITE_URL || 'https://www.showtimebrasil.com';

// Almanaque e Episódios só entram no sitemap depois do primeiro episódio publicado (rascunho: false).
const pastaEp = './src/content/episodios';
const temEpisodio =
  existsSync(pastaEp) &&
  readdirSync(pastaEp)
    .filter((f) => f.endsWith('.md'))
    .some((f) => /^rascunho:\s*false\s*$/m.test(readFileSync(`${pastaEp}/${f}`, 'utf8')));

// Data de cada matéria (para o "lastmod" do sitemap) e quem já assinou alguma (autor sem matéria fica fora do Google).
const datas = new Map();
const autoresComMateria = new Set();
const slugNome = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
for (const tipo of ['noticias', 'analises', 'artigos']) {
  const pasta = `./src/content/${tipo}`;
  if (!existsSync(pasta)) continue;
  for (const f of readdirSync(pasta).filter((f) => f.endsWith('.md'))) {
    const t = readFileSync(`${pasta}/${f}`, 'utf8');
    if (/^rascunho:\s*true/m.test(t)) continue;
    const data = new Date(t.match(/^atualizado:\s*["']?([^"'\s]+)/m)?.[1] || t.match(/^data:\s*["']?([^"'\s]+)/m)?.[1] || '');
    if (!Number.isNaN(data.getTime())) datas.set(`/${tipo}/${f.replace(/\.md$/, '')}/`, data.toISOString());
    autoresComMateria.add(slugNome(t.match(/^autor:\s*["']?([^"'\r\n]+)/m)?.[1] || ''));
  }
}

export default defineConfig({
  site,
  trailingSlash: 'always',
  build: { format: 'directory' },
  integrations: [
    sitemap({
      // Fora do sitemap: sobreposição do OBS, links curtos, cards de imagem e o Almanaque antes da estreia.
      filter: (page) => {
        const caminho = new URL(page).pathname;
        if (/^\/(obs|n|card|pauta)\//.test(caminho)) return false;
        if (!temEpisodio && /^\/(almanaque|episodios)\//.test(caminho)) return false;
        const autor = caminho.match(/^\/autores\/([^/]+)\//)?.[1];
        if (autor && !autoresComMateria.has(autor)) return false;
        return true;
      },
      serialize(item) {
        const data = datas.get(new URL(item.url).pathname);
        return data ? { ...item, lastmod: data } : item;
      },
      i18n: { defaultLocale: 'pt-BR', locales: { 'pt-BR': 'pt-BR' } },
    }),
  ],
});
