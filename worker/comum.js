// Peças comuns do Worker: endereços, listas e o formato da pauta que vira issue no GitHub.
import autores from '../src/data/autores.json';

export const REPO = 'lashowtimebrasil/showtime-brasil-site';
export const SITE = 'https://www.showtimebrasil.com';
export const TIPOS = ['Notícia', 'Análise', 'Artigo', 'Notícia e análise'];
export const AUTORES = autores;
export const REMETENTES = autores.filter((a) => a !== 'Showtime Brasil');
export const EDITOR = 'Pedro Xerebeu'; // quem aprova as matérias no Telegram

export const json = (status, dados) =>
  new Response(JSON.stringify(dados), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export const espera = (ms) => new Promise((r) => setTimeout(r, ms));

export async function sha256hex(texto) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export function achaLink(texto) {
  const m = (texto || '').match(/https?:\/\/[^\s<>"]+/);
  return m ? m[0].replace(/[).,;!?]+$/, '') : '';
}

export function tituloDaPauta(tipo, remetente, link) {
  let fonte = link;
  try {
    const u = new URL(link);
    fonte = (u.hostname.replace(/^www\./, '') + u.pathname).replace(/\/$/, '');
  } catch {}
  return `[Pauta] ${tipo} (${remetente}): ${fonte.slice(0, 60)}`;
}

/** Corpo da issue: o mesmo formato do formulário do GitHub, mais os anexos do Telegram em comentários HTML. */
export function corpoDaPauta({ link, tipo, autor, observacao, remetente, origem, fotos = [], chat }) {
  return [
    '### Link', '', link, '',
    '### Tipo', '', tipo, '',
    '### Autor', '', autor, '',
    '### Observação (opcional)', '', observacao || '_No response_', '',
    '### Foto da manchete', '',
    fotos.length ? `Enviada por ${remetente} (${fotos.length} imagem${fotos.length > 1 ? 's' : ''}; a automação baixa em anexos/).` : 'Não enviada: escolha pela regra do manual.',
    '',
    '### Enviado por', '', `${remetente} (${origem})`, '',
    fotos.length ? `<!-- telegram-fotos: ${fotos.join(',')} -->` : '',
    chat ? `<!-- telegram-chat: ${chat} -->` : '',
  ].join('\n');
}
