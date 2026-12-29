/**
 * El cliente de nuestra API de lectura. Lo usa la web y lo va a usar la app.
 *
 * Contesta lo mismo que `catalogoDeNexoPos`: los tipos ya vienen traducidos, así que acá
 * no se transforma nada.
 */
import type {
  Campaign,
  CatalogoPort,
  Highlights,
  Pasillo,
  Portada,
  Product,
  ProductPage,
  Store,
  Town,
  TownOffer,
  TownSearchResult,
} from '../nexopos/types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    /** Para decidir. `error` es texto para mostrar y puede cambiar. */
    readonly code: string | null,
    path: string,
  ) {
    super(`La API de NexoTienda respondió ${status}${code ? ` (${code})` : ''} en ${path}`);
  }
}

const e = encodeURIComponent;

/**
 * **Desde afuera los comercios se nombran por su slug**: donde el contrato dice `storeId`,
 * la app pasa el slug.
 *
 * La web, que corre en el mismo servidor, usa `desdeElServidor`: ya tiene el id y se ahorra
 * una consulta mandando `id:<id>`, que la API solo acepta de ahí. Los dos puntos no pueden
 * estar en un slug, así que no se confunden.
 */
export function clienteApi(base: string, { desdeElServidor = false } = {}): CatalogoPort & {
  /** Las ofertas de los comercios de un pueblo. No es de NexoPOS: las junta nuestra API. */
  listTownOffers(townSlug: string): Promise<TownOffer[]>;
} {
  const comercio = (cual: string) => `/v1/stores/${e(desdeElServidor ? `id:${cual}` : cual)}`;

  async function pedir<T>(path: string): Promise<T | null> {
    let res: Response;
    try {
      res = await fetch(`${base}${path}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
    } catch (err) {
      throw new Error(
        `No se pudo llegar a la API de NexoTienda en ${base} — ${err instanceof Error ? err.message : err}`,
      );
    }
    if (res.ok) return (await res.json()) as T;
    const cuerpo = (await res.json().catch(() => null)) as { code?: unknown } | null;
    const code = typeof cuerpo?.code === 'string' ? cuerpo.code : null;
    // `no_existe` es una respuesta. Un 404 sin él es una dirección mal puesta, y tratarlo
    // como "ese comercio no existe" dejaría todas las tiendas en 404 sin decir por qué.
    if (res.status === 404 && code === 'no_existe') return null;
    throw new ApiError(res.status, code, path);
  }

  async function exigir<T>(path: string): Promise<T> {
    const r = await pedir<T>(path);
    if (r === null) throw new ApiError(404, 'no_existe', path);
    return r;
  }

  return {
    resolveHost: (sub) => pedir(`/v1/hosts/${e(sub)}`),
    getStore: (slug) => pedir<Store>(`/v1/stores/${e(slug)}`),
    listTownStores: (townSlug) => exigir<Store[]>(`/v1/towns/${e(townSlug)}/stores`),
    listTowns: () => exigir<Town[]>('/v1/towns'),
    listTownOffers: (townSlug) => exigir<TownOffer[]>(`/v1/towns/${e(townSlug)}/offers`),
    searchTownByEan: (townSlug, ean) =>
      exigir<TownSearchResult>(`/v1/towns/${e(townSlug)}/search?ean=${e(ean)}`),
    searchTown: (townSlug, q) =>
      exigir<TownSearchResult>(`/v1/towns/${e(townSlug)}/search?q=${e(q)}`),

    listPasillos: (storeId) => exigir<Pasillo[]>(`${comercio(storeId)}/pasillos`),
    listProducts(storeId, query = {}) {
      const qs = new URLSearchParams();
      if (query.pasillo) qs.set('pasillo', query.pasillo);
      if (query.sub) qs.set('sub', query.sub);
      if (query.q) qs.set('q', query.q);
      if (query.ean) qs.set('ean', query.ean);
      if (query.limit) qs.set('limit', String(query.limit));
      if (query.offset) qs.set('offset', String(query.offset));
      return exigir<ProductPage>(`${comercio(storeId)}/products?${qs.toString()}`);
    },
    async productsByIds(storeId, ids) {
      if (ids.length === 0) return [];
      const r = await exigir<ProductPage>(`${comercio(storeId)}/products?ids=${ids.map(e).join(',')}`);
      return r.items;
    },
    getProduct: (storeId, productId) =>
      pedir<Product>(`${comercio(storeId)}/products/${e(productId)}`),
    listCampaigns: (storeId) => exigir<Campaign[]>(`${comercio(storeId)}/campaigns`),
    listHighlights: (storeId) => exigir<Highlights>(`${comercio(storeId)}/highlights`),
    getHome: (storeId) => exigir<Portada>(`${comercio(storeId)}/home`),
  };
}
