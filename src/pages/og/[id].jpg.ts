// /og/<número>.jpg: foto da matéria na horizontal, 1200x675, para o Google e a prévia do link (src/lib/foto-google.ts).
import type { APIContext } from 'astro';
import { materiasPublicadas, type Materia } from '../../lib/dados';
import { fazerFotoGoogle, fotoGoogle } from '../../lib/foto-google';

export async function getStaticPaths() {
  return (await materiasPublicadas()).filter((m) => fotoGoogle(m).nova).map((m) => ({ params: { id: String(m.data.id) }, props: { m } }));
}

export async function GET({ props }: APIContext) {
  const jpg = await fazerFotoGoogle((props as { m: Materia }).m);
  return new Response(new Uint8Array(jpg), { headers: { 'Content-Type': 'image/jpeg' } });
}
