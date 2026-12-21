// ads.txt do AdSense: gerado sozinho a partir do "cliente" em src/config.ts.
import { SITE } from '../config';

export function GET() {
  const pub = SITE.adsense.cliente.replace(/^ca-/, '');
  const corpo = pub
    ? `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`
    : '# AdSense ainda não configurado (preencha adsense.cliente em src/config.ts)\n';
  return new Response(corpo, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
