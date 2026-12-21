// Memória do robô (Durable Object com SQLite, grátis no plano Free do Cloudflare).
// Guarda: quem é quem no Telegram, a pauta que cada um está montando e as matérias esperando aprovação.
import { DurableObject } from 'cloudflare:workers';

export class Estado extends DurableObject {
  async ler(chave) {
    return (await this.ctx.storage.get(chave)) ?? null;
  }
  async gravar(chave, valor) {
    await this.ctx.storage.put(chave, valor);
  }
  async apagar(chave) {
    await this.ctx.storage.delete(chave);
  }
  async listar(prefixo) {
    return Object.fromEntries(await this.ctx.storage.list({ prefix: prefixo }));
  }
}

/** Uma única memória para o site todo. */
export const estado = (env) => env.ESTADO.get(env.ESTADO.idFromName('principal'));
