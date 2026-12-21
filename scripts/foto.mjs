// Busca uma foto LIVRE (Creative Commons ou domínio público) de um jogador no Wikimedia Commons,
// baixa para public/fotos/ e registra autor e licença em src/data/fotos.json.
//
//   npm run foto -- "Austin Reaves"
//   npm run foto -- "Austin Reaves" --arquivo "File:Austin Reaves 2023.jpg"   (escolher outra foto)
//   npm run foto -- "Austin Reaves" --opcoes                                  (só listar as opções)
//
// Prefere fotos com "Lakers" no nome do arquivo. Sem foto livre, avisa e não inventa nada.

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// SITE_RAIZ: a automação roda uma cópia deste script fora da pasta scripts/ e diz onde fica o site.
const raiz = process.env.SITE_RAIZ || join(dirname(fileURLToPath(import.meta.url)), '..');
const arquivoBanco = join(raiz, 'src', 'data', 'fotos.json');
const pastaFotos = join(raiz, 'public', 'fotos');
const UA = 'ShowtimeBrasilSite/0.1 (fanpage de basquete; busca de fotos livres)';
const LICENCAS_OK = /^(CC0|CC BY(-SA)?( \d\.\d)?|Public domain|PD)/i;

export const slugDe = (s) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
let ultima = 0;
async function api(url) {
  // Wikimedia pede calma: no máximo uma consulta a cada 1,2 s, e espera se mandar parar.
  for (let tentativa = 1; tentativa <= 5; tentativa++) {
    const falta = 1200 - (Date.now() - ultima);
    if (falta > 0) await espera(falta);
    ultima = Date.now();
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    if (r.status === 429 || r.status >= 500) {
      await espera(5000 * tentativa);
      continue;
    }
    const texto = await r.text();
    if (texto.includes('too many requests')) {
      await espera(5000 * tentativa);
      continue;
    }
    const json = JSON.parse(texto);
    if (/busy|ratelimit|maxlag/i.test(json.error?.code || '')) {
      await espera(4000 * tentativa);
      continue;
    }
    return json;
  }
  throw new Error('Wikimedia não respondeu (limite de consultas). Tente de novo em alguns minutos.');
}

const COMMONS = 'https://commons.wikimedia.org/w/api.php?format=json&';
const WIKIDATA = 'https://www.wikidata.org/w/api.php?format=json&';

async function pessoa(nome) {
  const r = await api(`${WIKIDATA}action=wbsearchentities&language=en&limit=5&search=${encodeURIComponent(nome)}`);
  const ent = (r.search || []).find((e) => /basketball/i.test(e.description || ''));
  if (!ent) throw new Error(`Não achei "${nome}" como jogador de basquete no Wikidata. Confira a grafia.`);
  const c = await api(`${WIKIDATA}action=wbgetclaims&property=P18&entity=${ent.id}`);
  const p18 = (c.claims?.P18 || []).map((x) => `File:${x.mainsnak.datavalue.value}`);
  return { id: ent.id, rotulo: ent.label || nome, p18 };
}

async function candidatos(rotulo, p18) {
  const sobrenome = rotulo.split(' ').slice(-1)[0];
  const semAcento = sobrenome.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const lista = [];
  for (const s of new Set([sobrenome, semAcento])) {
    const busca = await api(
      `${COMMONS}action=query&list=search&srnamespace=6&srlimit=20&srsearch=${encodeURIComponent(`${s} Lakers`)}`,
    ).catch(() => ({}));
    for (const r of busca.query?.search || []) lista.push(r.title);
  }
  const cat = await api(
    `${COMMONS}action=query&list=categorymembers&cmtype=file&cmlimit=50&cmtitle=${encodeURIComponent(`Category:${rotulo}`)}`,
  ).catch(() => ({}));
  for (const m of cat.query?.categorymembers || []) lista.push(m.title);
  lista.push(...p18);
  const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const sob = norm(sobrenome);
  const unicos = [...new Set(lista)].filter((t) => /\.(jpe?g|png)$/i.test(t) && norm(t).includes(sob));
  // Ordem: com "Lakers" no nome > recortada (foca num jogador só) > foto principal do Wikidata > mais recente.
  const ano = (t) => Number((t.match(/20\d\d/) || [0])[0]);
  return unicos.sort(
    (a, b) =>
      Number(/lakers/i.test(b)) - Number(/lakers/i.test(a)) ||
      Number(/cropped/i.test(b)) - Number(/cropped/i.test(a)) ||
      Number(p18.includes(b)) - Number(p18.includes(a)) ||
      ano(b) - ano(a),
  );
}

/** Deixa a foto leve para o site: no máximo 1200 px de largura, JPEG ~80%. */
export async function otimizar(entrada) {
  const { default: sharp } = await import('sharp');
  const { data, info } = await sharp(entrada)
    .rotate()
    .resize({ width: 1200, withoutEnlargement: true })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer({ resolveWithObject: true });
  return { buffer: data, largura: info.width, altura: info.height };
}

const limpaHtml =(s = '') => s.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

async function info(titulo) {
  const r = await api(
    `${COMMONS}action=query&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=1400&titles=${encodeURIComponent(titulo)}`,
  );
  const pag = Object.values(r.query?.pages || {})[0];
  const ii = pag?.imageinfo?.[0];
  if (!ii) return null;
  const m = ii.extmetadata || {};
  return {
    titulo,
    url: ii.thumburl || ii.url,
    largura: ii.thumbwidth || ii.width,
    altura: ii.thumbheight || ii.height,
    autor: limpaHtml(m.Artist?.value) || 'Autor desconhecido',
    licenca: limpaHtml(m.LicenseShortName?.value),
    licencaUrl: m.LicenseUrl?.value || '',
    pagina: ii.descriptionurl,
  };
}

/** Grava uma entrada no banco de fotos (src/data/fotos.json), em ordem alfabética. */
async function registrar(slug, dados) {
  const banco = existsSync(arquivoBanco) ? JSON.parse(await readFile(arquivoBanco, 'utf8')) : {};
  banco[slug] = dados;
  const ordenado = Object.fromEntries(Object.entries(banco).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(arquivoBanco, JSON.stringify(ordenado, null, 2) + '\n');
  return banco[slug];
}

/** Monta um cartão 1200x630 com a logo centralizada (para logos de empresas, canais etc.). */
async function cartaoDeLogo(entrada, fundo) {
  const { default: sharp } = await import('sharp');
  // Logo pequena no meio: os cards da home cortam as laterais da imagem, e a logo precisa caber inteira.
  const logo = await sharp(entrada, { density: 300 }).resize({ width: 420, height: 220, fit: 'inside' }).png().toBuffer();
  const data = await sharp({ create: { width: 1200, height: 630, channels: 3, background: fundo } })
    .composite([{ input: logo, gravity: 'center' }])
    .jpeg({ quality: 88, mozjpeg: true })
    .toBuffer();
  return { buffer: data, largura: 1200, altura: 630 };
}

/**
 * Foto que não vem do Wikimedia: print de vídeo ou post, logo de empresa, foto enviada pelo Pedro.
 * O crédito sai como "Reprodução" com o nome de quem publicou, e o link da origem.
 */
export async function fotoExterna({ chave, nome, url, local, credito, fonte, licenca = '', logo = false, fundo = '#ffffff' }) {
  if (!chave || !nome || !credito || (!url && !local)) {
    throw new Error('Use: npm run foto -- --externa --chave "nome-da-foto" --nome "Quem/o que aparece" --url "https://..." (ou --local "C:\\caminho\\foto.jpg") --credito "Reprodução / quem publicou" --fonte "link do post"');
  }
  let bruto;
  if (url) {
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
    if (!r.ok) throw new Error(`Não consegui baixar a imagem (${r.status}).`);
    bruto = Buffer.from(await r.arrayBuffer());
  } else bruto = await readFile(local);
  const otim = logo ? await cartaoDeLogo(bruto, fundo) : await otimizar(bruto);
  await mkdir(pastaFotos, { recursive: true });
  await writeFile(join(pastaFotos, `${chave}.jpg`), otim.buffer);
  const r = await registrar(chave, {
    nome,
    arquivo: `/fotos/${chave}.jpg`,
    largura: otim.largura,
    altura: otim.altura,
    credito,
    licenca,
    licencaUrl: '',
    fonte: fonte || url || '',
    baixadaEm: new Date().toISOString().slice(0, 10),
  });
  return { slug: chave, ...r, outras: [] };
}

/** Foto do Wikimedia que não é de jogador (arena, ginásio, torcida): precisa de --arquivo, --chave e --nome. */
async function fotoDeLugar({ chave, nome, arquivo }) {
  const i = await info(arquivo.startsWith('File:') ? arquivo : `File:${arquivo}`);
  if (!i) throw new Error(`Não achei ${arquivo} no Wikimedia Commons.`);
  if (!LICENCAS_OK.test(i.licenca)) throw new Error(`A licença "${i.licenca}" não é livre. Escolha outra foto.`);
  const img = await fetch(i.url, { headers: { 'User-Agent': UA } });
  const otim = await otimizar(Buffer.from(await img.arrayBuffer()));
  await mkdir(pastaFotos, { recursive: true });
  await writeFile(join(pastaFotos, `${chave}.jpg`), otim.buffer);
  const r = await registrar(chave, {
    nome,
    arquivo: `/fotos/${chave}.jpg`,
    largura: otim.largura,
    altura: otim.altura,
    credito: `${i.autor} / Wikimedia Commons`,
    licenca: i.licenca,
    licencaUrl: i.licencaUrl,
    fonte: i.pagina,
    baixadaEm: new Date().toISOString().slice(0, 10),
  });
  return { slug: chave, ...r, outras: [] };
}

export async function buscarFoto(nome, { arquivo, soOpcoes = false, chave } = {}) {
  const p = await pessoa(nome);
  const lista = arquivo ? [arquivo.startsWith('File:') ? arquivo : `File:${arquivo}`] : await candidatos(p.rotulo, p.p18);
  if (soOpcoes) return { pessoa: p, opcoes: lista };
  for (const t of lista.slice(0, 8)) {
    const i = await info(t);
    if (!i) continue;
    if (!LICENCAS_OK.test(i.licenca)) {
      console.warn(`  pulando ${t}: licença "${i.licenca}" não é livre`);
      continue;
    }
    if (i.altura > i.largura * 1.6 || i.largura < 500) continue; // muito estreita ou pequena
    // --chave guarda uma segunda (terceira...) foto do mesmo jogador sem apagar a anterior.
    const slug = chave || slugDe(p.rotulo);
    await mkdir(pastaFotos, { recursive: true });
    const img = await fetch(i.url, { headers: { 'User-Agent': UA } });
    if (!img.ok) continue;
    const ext = 'jpg';
    const otim = await otimizar(Buffer.from(await img.arrayBuffer()));
    await writeFile(join(pastaFotos, `${slug}.${ext}`), otim.buffer);
    i.largura = otim.largura;
    i.altura = otim.altura;
    const banco = existsSync(arquivoBanco) ? JSON.parse(await readFile(arquivoBanco, 'utf8')) : {};
    banco[slug] = {
      ...(banco[slug]?.foco && !arquivo ? { foco: banco[slug].foco } : {}),
      nome: p.rotulo,
      arquivo: `/fotos/${slug}.${ext}`,
      largura: i.largura,
      altura: i.altura,
      credito: `${i.autor} / Wikimedia Commons`,
      licenca: i.licenca,
      licencaUrl: i.licencaUrl,
      fonte: i.pagina,
      baixadaEm: new Date().toISOString().slice(0, 10),
    };
    const ordenado = Object.fromEntries(Object.entries(banco).sort(([a], [b]) => a.localeCompare(b)));
    await writeFile(arquivoBanco, JSON.stringify(ordenado, null, 2) + '\n');
    return { slug, ...banco[slug], outras: lista.filter((x) => x !== t).slice(0, 6) };
  }
  throw new Error(`Não achei foto livre de "${nome}". Use uma foto sua ou com licença (veja o README, seção Fotos).`);
}

// Uso pela linha de comando
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  // npm run foto -- --otimizar-todas : recomprime as fotos do banco (útil para fotos colocadas à mão).
  if (args.includes('--otimizar-todas')) {
    const banco = JSON.parse(await readFile(arquivoBanco, 'utf8'));
    for (const [k, f] of Object.entries(banco)) {
      const caminho = join(raiz, 'public', f.arquivo);
      const o = await otimizar(await readFile(caminho));
      await writeFile(caminho, o.buffer);
      banco[k] = { ...f, largura: o.largura, altura: o.altura };
      console.log(`${f.arquivo}: ${Math.round(o.buffer.length / 1024)} KB`);
    }
    await writeFile(arquivoBanco, JSON.stringify(banco, null, 2) + '\n');
    process.exit(0);
  }
  // Opções com valor: --arquivo, --chave, --nome, --url, --local, --credito, --fonte, --fundo
  const COM_VALOR = ['--arquivo', '--chave', '--nome', '--url', '--local', '--credito', '--fonte', '--fundo', '--licenca'];
  const op = {};
  const soltos = [];
  for (let k = 0; k < args.length; k++) {
    if (COM_VALOR.includes(args[k])) op[args[k].slice(2)] = args[++k];
    else if (!args[k].startsWith('--')) soltos.push(args[k]);
  }
  const { arquivo, chave } = op;
  const soOpcoes = args.includes('--opcoes');
  const nome = soltos.join(' ').trim();
  try {
    let r;
    if (args.includes('--externa')) r = await fotoExterna({ ...op, logo: args.includes('--logo') });
    else if (op.nome && arquivo && chave) r = await fotoDeLugar({ chave, nome: op.nome, arquivo });
    else if (!nome) {
      console.error('Use: npm run foto -- "Nome do jogador"   (veja as outras formas no README, seção Fotos)');
      process.exit(1);
    } else r = await buscarFoto(nome, { arquivo, soOpcoes, chave });
    if (soOpcoes) {
      console.log(`Opções para ${r.pessoa.rotulo}:`);
      r.opcoes.forEach((o) => console.log(`  ${o}`));
    } else {
      console.log(`Foto salva: public${r.arquivo}  (use  foto: "${r.slug}"  na matéria)`);
      console.log(`Crédito: ${r.credito}${r.licenca ? ` · ${r.licenca}` : ''}`);
      console.log(`Fonte: ${r.fonte}`);
      if (r.outras.length) console.log(`Outras opções (use --arquivo "..."):\n  ${r.outras.join('\n  ')}`);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
