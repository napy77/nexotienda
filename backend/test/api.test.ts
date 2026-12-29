import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { clienteApi } from '../../compartido/api/cliente';
import { catalogoDeNexoPos } from '../../compartido/nexopos/catalogo';
import { crearApi } from '../src/api';
import { ubicador } from '../src/ubicacion';

/** Un NexoPOS de mentira con la forma del real. `2` no publicó su tienda. */
const store = (id: string, slug: string, publicada: boolean) => ({
  id, slug, name: slug, category: null, town: 'Morrison', townSlug: 'morrison', address: null,
  isOpenNow: true, verified: true, storefrontPublished: publicada, allowsCredit: true,
  acceptsMercadoPago: true, hours: [{ dia: 1, desde: '08:00', hasta: '12:00' }],
  slots: [], orderRules: { enabled: 'si' }, logoUrl: FOTO,
});
const prod = (id: string) => ({ id, storeId: '1', name: `P${id}`, priceCents: 100, imageUrl: `/${id}.jpg` });

const FOTO = `data:image/png;base64,${Buffer.from('foto').toString('base64')}`;
const SVG = 'data:image/svg+xml;base64,PHN2Zy8+';
const conFoto = (id: string) => ({ ...prod(id), imageUrl: FOTO, images: [FOTO, 'https://x/2.jpg', SVG] });

let pedidas: string[] = [];
let caido = false;
const nexopos = http.createServer((req, res) => {
  const u = new URL(req.url!, 'http://x');
  pedidas.push(u.pathname);
  const json = (b: unknown, s = 200) => {
    res.writeHead(s, { 'content-type': 'application/json' });
    res.end(JSON.stringify(b));
  };
  if (caido) return json({ error: 'interno en 10.0.0.1' }, 500);
  if (req.headers.authorization !== 'Bearer k') return json({}, 401);
  const jure = store('1', 'jure', true);
  const ruta: Record<string, unknown> = {
    '/v1/hosts/jure': { kind: 'store', store: jure },
    '/v1/hosts/viejo': { kind: 'moved', slug: 'jure' },
    '/v1/stores/jure': jure,
    '/v1/stores/oculta': store('2', 'oculta', false),
    '/v1/towns': [{ slug: 'morrison', name: 'Morrison', province: 'Córdoba', storeCount: 1 }],
    '/v1/towns/morrison/stores': [jure],
    '/v1/towns/morrison/search': {
      hits: u.searchParams.has('ean') ? [{ product: conFoto('7'), store: { id: '1', slug: 'jure', name: 'jure' } }] : [],
      query: u.searchParams.get('ean') ?? u.searchParams.get('q'),
    },
    '/v1/stores/1/pasillos': [{ id: 'a', name: 'A', productCount: 2, children: [{ name: 'Hoja' }] }],
    '/v1/stores/1/campaigns': [{ id: 'c', name: 'C', productIds: ['6'] }],
    '/v1/stores/1/highlights': { bestSellers: ['5'], mostSearched: [] },
    '/v1/stores/1/products': u.searchParams.has('ean')
      ? { items: [conFoto('7')], total: 1 }
      : { items: [prod('5'), prod('6')], total: 2 },
    '/v1/stores/1/products/7': conFoto('7'),
    '/v1/stores/2/products': { items: [prod('9')], total: 1 },
    '/v1/stores/1/products/5': prod('5'),
  };
  return u.pathname in ruta ? json(ruta[u.pathname]) : json({}, 404);
});

let base = '';
let directo: ReturnType<typeof catalogoDeNexoPos>;
let api: http.Server;
const escuchar = (s: http.Server) =>
  new Promise<string>((ok) =>
    s.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(s.address() as AddressInfo).port}`)),
  );

before(async () => {
  directo = catalogoDeNexoPos({ base: await escuchar(nexopos), clave: 'k' });
  api = http.createServer(crearApi(directo, { porMinuto: 50, busquedasPorMinuto: 3 }));
  base = await escuchar(api);
});
after(() => {
  api.close();
  nexopos.close();
});

let ip = 0;
/** Como llega por nginx. Cada llamada desde otra IP, salvo que se diga cuál. */
const afuera = (path: string, desde = `10.1.0.${++ip}`) =>
  fetch(base + path, { headers: { 'X-Real-IP': desde } });

test('la web lee lo mismo por los dos caminos', async () => {
  const web = clienteApi(base, { desdeElServidor: true });
  const viajado = (x: unknown) => JSON.parse(JSON.stringify(x ?? null));
  for (const leer of [
    (c: typeof directo) => c.resolveHost('jure'),
    (c: typeof directo) => c.resolveHost('viejo'),
    (c: typeof directo) => c.resolveHost('nadie'),
    (c: typeof directo) => c.getStore('jure'),
    (c: typeof directo) => c.getStore('nadie'),
    (c: typeof directo) => c.listTowns(),
    (c: typeof directo) => c.listTownStores('morrison'),
    (c: typeof directo) => c.searchTownByEan('morrison', '7790000000102'),
    (c: typeof directo) => c.listProducts('1', { ean: '7790000000102' }),
    (c: typeof directo) => c.getProduct('1', '7'),
    (c: typeof directo) => c.searchTown('morrison', 'yerba & té'),
    (c: typeof directo) => c.listPasillos('1'),
    (c: typeof directo) => c.listCampaigns('1'),
    (c: typeof directo) => c.listHighlights('1'),
    (c: typeof directo) => c.listProducts('1', { q: 'a', limit: 600, offset: 60 }),
    (c: typeof directo) => c.productsByIds('1', ['6', '5']),
    (c: typeof directo) => c.getProduct('1', '5'),
    (c: typeof directo) => c.getProduct('1', '404'),
    (c: typeof directo) => c.getHome('1'),
  ]) {
    assert.deepEqual(viajado(await leer(web)), viajado(await leer(directo)), leer.toString());
  }
});

test('desde afuera no se lee una tienda sin publicar, ni por slug ni por id', async () => {
  for (const p of ['oculta/products', 'oculta/home', 'id:2/products', 'id%3A2/products', 'id:1/products']) {
    const r = await afuera(`/v1/stores/${p}`);
    assert.equal(r.status, 404, p);
    assert.equal((await r.json()).code, 'no_existe', p);
  }
  assert.equal((await afuera('/v1/stores/jure/products')).status, 200);
});

test('las ofertas del pueblo salen de las campañas, con fotos por enlace', async () => {
  const o = await (await afuera('/v1/towns/morrison/offers')).json();
  assert.deepEqual(o.map((x: any) => [x.storeSlug, x.campaign.id, x.products.map((p: any) => p.id)]), [['jure', 'c', ['6']]]);
});

test('cada pueblo lleva su ubicación, y si Georef no contesta o duda va sin ella', async () => {
  let veces = 0;
  const georef = http.createServer((req, res) => {
    veces++;
    const nombre = new URL(req.url!, 'http://x').searchParams.get('nombre');
    if (nombre === 'Caído') return void res.writeHead(500).end();
    const uno = { nombre: 'MORRÍSON', centroide: { lat: -32.5, lon: -62.8 } };
    const de = { Morrison: [uno, { ...uno, nombre: 'Morrison Norte' }], Doble: [{ ...uno, nombre: 'Doble' }, { ...uno, nombre: 'Doble' }] };
    res.end(JSON.stringify({ localidades: de[nombre as 'Doble'] ?? [] }));
  });
  try {
    const ubicar = ubicador({ base: await escuchar(georef) });
    const town = (name: string) => ({ slug: name, name, province: 'Córdoba', storeCount: 1 });
    const pueblos = ['Morrison', 'Doble', 'Caído', 'Nada'].map(town);
    assert.deepEqual((await ubicar(pueblos)).map((t) => t.lat), [-32.5, undefined, undefined, undefined]);
    await ubicar(pueblos);
    assert.equal(veces, 4);
  } finally {
    georef.close();
  }
});

test('una dirección rara no llega a NexoPOS', async () => {
  pedidas = [];
  for (const p of ['/v1/stores/..%2F..%2Fcuentas', '/v1/stores/jure/products/..%2F..%2Fx', '/v1/hosts/%2e%2e%2fa']) {
    assert.equal((await afuera(p)).status, 404, p);
  }
  assert.deepEqual(pedidas, []);
  assert.equal((await afuera('/v1/stores/%E0')).status, 400);
});

test('el freno cuenta por IP y no le cuenta a la web', async () => {
  const buscar = () => afuera('/v1/towns/morrison/search?q=a', '10.9.9.9');
  for (let i = 0; i < 3; i++) assert.equal((await buscar()).status, 200);
  const r = await buscar();
  assert.equal(r.status, 429);
  assert.ok(Number(r.headers.get('retry-after')) > 0);
  assert.equal((await afuera('/v1/towns/morrison/search?q=a', '10.9.9.8')).status, 200);
  for (let i = 0; i < 60; i++) {
    assert.equal((await fetch(`${base}/v1/towns/morrison/search?q=a`)).status, 200);
  }
});

test('con NexoPOS caído avisa con code y no cuenta por qué', async () => {
  caido = true;
  try {
    const r = await afuera('/v1/stores/jure');
    const cuerpo = await r.text();
    assert.equal(r.status, 502);
    assert.equal(JSON.parse(cuerpo).code, 'nexopos_no_responde');
    assert.ok(!cuerpo.includes('10.0.0.1'));
    // Las estanterías se pierden; la tienda, no se da por inexistente.
    await assert.rejects(clienteApi(base).getStore('jure'), { status: 502 });
  } finally {
    caido = false;
  }
});

test('a la app las fotos le llegan por enlace, y el enlace trae la foto', async () => {
  const leer = async (p: string) => (await afuera(p)).json();
  const [enPueblo] = await leer('/v1/towns/morrison/stores');
  const ficha = await leer('/v1/stores/jure/products/7');
  const { items } = await leer('/v1/stores/jure/products?ean=7790000000102');
  const { hits } = await leer('/v1/towns/morrison/search?ean=7790000000102');

  assert.match(enPueblo.logoUrl, /^https:\/\/api\.nexotienda\.app\/v1\/stores\/jure\/logo\?v=/);
  assert.equal(ficha.imageUrl, ficha.images[0]);
  assert.equal(ficha.images[1], 'https://x/2.jpg');
  assert.deepEqual(items[0].images, ficha.images);
  assert.deepEqual(hits[0].product.images, ficha.images);
  for (const x of [enPueblo, ficha, items, hits]) assert.ok(!JSON.stringify(x).includes('data:'));

  for (const url of [enPueblo.logoUrl, ficha.images[0]]) {
    const r = await afuera(url.replace('https://api.nexotienda.app', ''));
    assert.equal(r.headers.get('content-type'), 'image/png');
    assert.match(r.headers.get('cache-control')!, /immutable/);
    assert.equal(await r.text(), 'foto');
  }
  // Un SVG puede llevar código: no se sirve. Y una huella vieja no se guarda para siempre.
  assert.equal((await afuera('/v1/stores/jure/products/7/images/2')).status, 404);
  assert.match((await afuera('/v1/stores/jure/logo?v=x')).headers.get('cache-control')!, /max-age=300/);
  assert.equal((await afuera('/v1/stores/jure/banner')).status, 404);
});

test('un código de barras mal leído no devuelve la góndola entera', async () => {
  for (const p of ['/v1/stores/jure/products?ean=', '/v1/stores/jure/products?ean=ABC', '/v1/towns/morrison/search?ean=1%20OR%201']) {
    const r = await afuera(p);
    assert.equal(r.status, 400, p);
    assert.equal((await r.json()).code, 'codigo_invalido');
  }
});
