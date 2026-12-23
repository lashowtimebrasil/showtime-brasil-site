// /insta/<número>.jpg: card 1080x1350 da matéria. O robô manda esta imagem para o Instagram (worker/x.js).
// Só as 30 matérias mais novas, para o site gerar rápido.
import type { APIContext } from 'astro';
import { materiasPublicadas, type Materia } from '../../lib/dados';
import { cardInstagram } from '../../lib/card-instagram';

export async function getStaticPaths() {
  // As de dia de jogo têm arte própria (/arte/pre-<jogo>.jpg).
  return (await materiasPublicadas()).filter((m) => !m.data.foto.startsWith('jogo-')).slice(0, 30).map((m) => ({ params: { id: String(m.data.id) }, props: { m } }));
}

export async function GET({ props }: APIContext) {
  const jpg = await cardInstagram((props as { m: Materia }).m);
  return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg' } });
}
