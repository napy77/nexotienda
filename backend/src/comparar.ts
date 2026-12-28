/**
 * Compara lo que contesta NexoPOS directo contra lo que contesta nuestra API, comercio por
 * comercio. Se corre en el servidor antes de prender `NEXOTIENDA_API_URL`. Solo lee.
 *
 *   sudo bash /opt/nexotienda/deploy/comparar-api.sh jure-hnos-srl morrison
 *
 * No prueba la búsqueda por texto: NexoPOS anota cada una en la estadística del comercio, y
 * ensuciarla con pruebas le mentiría en "lo más buscado".
 */
import { isDeepStrictEqual } from 'node:util';
import { clienteApi } from '../../compartido/api/cliente';
import { catalogoDeNexoPos } from '../../compartido/nexopos/catalogo';
import type { CatalogoPort } from '../../compartido/nexopos/types';

const { NEXOPOS_API_URL = '', NEXOPOS_KEY_CATALOGO = '', API_PORT } = process.env;
const directo = catalogoDeNexoPos({ base: NEXOPOS_API_URL, clave: NEXOPOS_KEY_CATALOGO });
const nuestra = clienteApi(`http://127.0.0.1:${Number(API_PORT) || 3101}`, { desdeElServidor: true });

let distintas = 0;

/** Lo que viaja por JSON pierde los `undefined`: se comparan los dos ya viajados. */
const viajado = (x: unknown) => JSON.parse(JSON.stringify(x ?? null));

async function igual<T>(que: string, leer: (c: CatalogoPort) => Promise<T>): Promise<T> {
  // Entre una lectura y la otra puede entrar una venta y cambiar el stock: se da otra vuelta.
  for (let vuelta = 1; ; vuelta++) {
    const [a, b] = await Promise.all([leer(directo), leer(nuestra)]);
    if (isDeepStrictEqual(viajado(a), viajado(b))) {
      console.log(`  ✔ ${que}`);
      return a;
    }
    if (vuelta === 3) {
      distintas++;
      console.log(`  ✗ ${que}: contestan distinto`);
      return a;
    }
  }
}

async function comercio(id: string, slug: string) {
  await igual('comercio', (c) => c.getStore(slug));
  const portada = await igual('portada', (c) => c.getHome(id));
  await igual('campañas', (c) => c.listCampaigns(id));
  await igual('destacados', (c) => c.listHighlights(id));
  await igual('góndolas', (c) => c.listPasillos(id));
  const primera = await igual('primera página', (c) => c.listProducts(id, { limit: 60 }));
  if (primera.total > 60) {
    await igual('segunda página', (c) => c.listProducts(id, { limit: 60, offset: 60 }));
  }
  for (const p of portada.pasillos) {
    await igual(`góndola ${p.name}`, (c) => c.listProducts(id, { pasillo: p.id, limit: 60 }));
    const sub = p.children?.[0];
    if (sub) {
      await igual(`góndola ${p.name} › ${sub.name}`, (c) =>
        c.listProducts(id, { pasillo: p.id, sub: sub.id, limit: 60 }),
      );
    }
  }
  const ids = primera.items.slice(0, 5).map((p) => p.id);
  await igual('productos por id', (c) => c.productsByIds(id, ids));
  for (const x of ids) await igual(`ficha ${x}`, (c) => c.getProduct(id, x));
  await igual('ficha que no existe', (c) => c.getProduct(id, '999999999'));
}

const slugs = process.argv.slice(2);
if (slugs.length === 0 || !NEXOPOS_API_URL) {
  console.error('Decime qué comparar: comparar-api.sh <comercio o pueblo> […]');
  process.exit(2);
}

try {
  for (const slug of slugs) {
    console.log(`\n${slug}`);
    const r = await igual('dirección', (c) => c.resolveHost(slug));
    if (r?.kind === 'store') await comercio(r.store.id, slug);
    if (r?.kind === 'town') await igual('comercios del pueblo', (c) => c.listTownStores(r.townSlug));
    if (!r) {
      distintas++;
      console.log('  ✗ esa dirección no existe: no se comparó nada');
    }
  }
} catch (e) {
  console.error('\n✗ Se cortó la comparación:', e instanceof Error ? e.message : e);
  process.exit(1);
}

console.log(
  distintas === 0
    ? '\n✔ Los dos caminos contestan lo mismo.'
    : `\n✗ ${distintas} diferencias. No prendas NEXOTIENDA_API_URL.`,
);
process.exit(distintas === 0 ? 0 : 1);
