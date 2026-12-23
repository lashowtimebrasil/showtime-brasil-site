// /redes.json: posts prontos de dia de jogo e de pós-jogo, e a agenda que o robô vigia. Ele confere de 5 em 5 minutos (worker/jogos.js).
import { agendaDoRobo, redesDosJogos } from '../lib/jogos';
import { noticiasPublicadas } from '../lib/dados';

export async function GET() {
  const noticias = await noticiasPublicadas();
  return new Response(JSON.stringify({ gerado: new Date().toISOString(), jogos: redesDosJogos(noticias), agenda: agendaDoRobo(noticias) }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
