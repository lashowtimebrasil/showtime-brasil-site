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
        return true;
      },
      i18n: { defaultLocale: 'pt-BR', locales: { 'pt-BR': 'pt-BR' } },
    }),
  ],
});
