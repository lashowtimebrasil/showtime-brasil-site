// Memória do robô (Durable Object com SQLite, grátis no plano Free do Cloudflare).
// Guarda: quem é quem no Telegram, a pauta que cada um está montando, as matérias esperando aprovação
// e a fila de posts que vão sair sozinhos no X (worker/x.js), com um alarme que confere a fila.
import { DurableObject } from 'cloudflare:workers';
import { esperaDoX, rodarFilaDoX } from './x.js';
import { conferirJogos, esquecerPost } from './jogos.js';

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
  /** Põe um post na fila (X, Instagram ou aviso do WhatsApp) e liga o alarme. */
  async agendarX(item) {
    await this.ctx.storage.put(`x:${item.rede ? `${item.rede}:` : ''}${item.pr}`, { ...item, tentativas: 0 });
    const quando = Date.now() + esperaDoX(this.env);
    const atual = await this.ctx.storage.getAlarm();
    if (!atual || atual > quando) await this.ctx.storage.setAlarm(quando);
  }
  /** Chamado de 5 em 5 minutos: acorda a automação e põe na fila o card do jogo que já pode sair. */
  async conferirJogos() {
    return conferirJogos(this.env, this.ctx.storage, (item) => this.agendarX(item));
  }
  /** /jogos refazer: posta de novo o card de um jogo. */
  async refazerJogo(chave) {
    await esquecerPost(this.ctx.storage, chave);
    return this.conferirJogos();
  }
  async alarm() {
    const restam = await rodarFilaDoX(this.env, this.ctx.storage);
    if (restam) await this.ctx.storage.setAlarm(Date.now() + esperaDoX(this.env));
  }
}

/** Uma única memória para o site todo. */
export const estado = (env) => env.ESTADO.get(env.ESTADO.idFromName('principal'));
