// Destaca citações nas matérias: o trecho entre aspas (“assim” ou "assim") ganha <span class="citacao">,
// que o CSS pinta de dourado. Pedido do Pedro em 21/12.
// Age sobre o HTML já pronto da matéria e não mexe em títulos, links, código, tabelas nem nas
// frases em destaque (blockquote), que já têm estilo próprio.

const PULAR = /^(a|code|pre|h[1-6]|table|blockquote|script|style)$/i;
const ASPAS = /“[^“”<]+”|"[^"<\n]+"|&quot;(?:(?!&quot;)[^<\n])+&quot;|&#x22;(?:(?!&#x22;)[^<\n])+&#x22;/g;

export function destacarCitacoes(html: string): string {
  const pilha: string[] = [];
  return html
    .split(/(<[^>]+>)/)
    .map((pedaco) => {
      const tag = pedaco.match(/^<(\/?)([a-z0-9]+)/i);
      if (tag) {
        const nome = tag[2].toLowerCase();
        if (PULAR.test(nome)) {
          if (tag[1]) pilha.pop();
          else if (!pedaco.endsWith('/>')) pilha.push(nome);
        }
        return pedaco;
      }
      if (pilha.length || !pedaco) return pedaco;
      return pedaco.replace(ASPAS, (m) => `<span class="citacao">${m}</span>`);
    })
    .join('');
}
