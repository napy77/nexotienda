/**
 * La lectura del catálogo contra NexoPOS, y su traducción a nuestros tipos.
 *
 * Está acá y no en la web porque la usan dos procesos: nuestra API siempre, y la web
 * cuando no pasa por ella (`NEXOTIENDA_API_URL` vacía). Una sola traducción, para que
 * los dos caminos no puedan contestar distinto.
 *
 * NexoPOS no habla exactamente la forma de `types.ts`: manda `hours` en vez de
 * `schedule`, un `townSlug` suelto en vez de `regions[]`, y booleanos en vez de la lista
 * de medios de pago. Se resuelve acá, y no deformando los tipos del dominio.
 */
import { portadaDe } from '../portada';
import { llamar } from './http';
import type {
  Campaign,
  CatalogoPort,
  CategoryNode,
  Highlights,
  OpeningSlot,
  OrderRules,
  OrderRulesLevel,
  Pasillo,
  PaymentMethod,
  Product,
  ProductPage,
  Store,
  Town,
  TownSearchResult,
} from './types';

/** Lo que manda NexoPOS, que no es exactamente nuestro `Store`. */
interface StoreWire {
  id: string;
  slug: string | null;
  name: string;
  category: string | null;
  town: string | null;
  townSlug: string | null;
  address: string | null;
  phone?: string;
  whatsapp?: string;
  logoUrl?: string;
  bannerUrl?: string;
  openingHours?: string | null;
  hours?: { dia: number; desde: string; hasta: string }[];
  isOpenNow: boolean | null;
  verified: boolean;
  storefrontPublished: boolean;
  showsOutOfStock?: boolean;
  slots: { id: string; label: string; kind: 'retiro' | 'reparto'; feeCents?: number }[];
  freeDeliveryOverCents?: number;
  /**
   * **No se usa para decidir nada.** Da `true` también con contra entrega o
   * transferencia: no dice si se puede cobrar online. Queda en el tipo porque viaja.
   */
  acceptsOnlinePayment?: boolean;
  /**
   * `true` solo si el comercio conectó Mercado Pago en ClubPay, lo autorizó para
   * NexoPOS y NexoTienda, y lo prendió para su tienda. Si cualquiera de las tres se
   * apaga, pasa a `false` solo. Es lo único que habilita "Pagar con Mercado Pago".
   */
  acceptsMercadoPago?: boolean;
  allowsCredit: boolean;
  /** CR-0003. Ausente es apagado. Ver `leerReglas`. */
  orderRules?: unknown;
}

/**
 * Las reglas del CR-0003, leídas con desconfianza.
 *
 * Ante cualquier forma que no se entienda, **apagado**: es exactamente lo que había
 * antes de que existieran, y el rechazo con `code` de NexoPOS sigue protegiendo al
 * comercio. Al revés —tratar algo raro como prendido— cerraría el pago al retirar en
 * una tienda por un campo mal escrito.
 */
function leerReglas(raw: unknown): OrderRules {
  if (!raw || typeof raw !== 'object') return { enabled: false };
  const r = raw as { enabled?: unknown; levels?: unknown; deliveryCashRequiresPickups?: unknown };
  if (r.enabled !== true || !Array.isArray(r.levels)) return { enabled: false };

  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
  const levels: OrderRulesLevel[] = r.levels
    .filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
    .filter((l) => typeof l.level === 'number')
    .map((l) => ({
      level: l.level as number,
      pickupCash: l.pickupCash === true,
      deliveryCash: l.deliveryCash === true,
      maxTotalCents: num(l.maxTotalCents),
      maxItems: num(l.maxItems),
    }));
  return {
    enabled: true,
    levels,
    deliveryCashRequiresPickups: num(r.deliveryCashRequiresPickups),
  };
}

function mapStore(w: StoreWire): Store {
  const schedule: OpeningSlot[] | undefined = w.hours?.map((h) => ({
    day: h.dia,
    from: h.desde,
    to: h.hasta,
  }));

  /**
   * NexoPOS expone un booleano y no la lista de medios, así que se deriva.
   *
   * Se pierde el detalle de la transferencia, que del lado de ellos existe como
   * campo aparte. Mientras no lo expongan, la tienda no puede mostrar el alias —
   * y ofrecer "transferencia" sin decir a dónde sería peor que no ofrecerla.
   */
  const acceptedPayments: PaymentMethod[] = [
    'efectivo_entrega',
    // Antes salía de `acceptsOnlinePayment`, que es `true` también con contra entrega:
    // la tienda ofrecía "Pagar ahora" en comercios que no cobran online, y desde que
    // NexoPOS contesta 409 a esos pedidos el comprador se quedaba con un error.
    ...(w.acceptsMercadoPago === true ? (['online'] as const) : []),
    ...(w.allowsCredit ? (['cuenta_corriente'] as const) : []),
  ];

  return {
    id: w.id,
    slug: w.slug ?? '',
    name: w.name,
    category: w.category ?? '',
    town: w.town ?? '',
    // Llega solo la región donde el comerciante eligió aparecer: ya viene filtrada
    // por el opt-in, así que si está es porque quiere figurar (D13).
    regions: w.townSlug ? [{ regionSlug: w.townSlug, listedInTownPage: true }] : [],
    address: w.address ?? '',
    phone: w.phone,
    whatsapp: w.whatsapp,
    logoUrl: w.logoUrl,
    bannerUrl: w.bannerUrl,
    openingHours: w.openingHours ?? undefined,
    schedule,
    isOpenNow: w.isOpenNow,
    verified: w.verified,
    storefrontPublished: w.storefrontPublished,
    // Ante la ausencia, mostrar. Es el default de ellos y es el que no esconde
    // mercadería por un campo que no llegó.
    showsOutOfStock: w.showsOutOfStock ?? true,
    slots: w.slots,
    freeDeliveryOverCents: w.freeDeliveryOverCents,
    acceptedPayments,
    allowsCredit: w.allowsCredit,
    orderRules: leerReglas(w.orderRules),
  };
}

/**
 * Lo que el cable manda de un producto.
 *
 * `images` es opcional **acá y solo acá**. NexoPOS lo agregó y dice que nunca es
 * nulo, y les creemos; pero NexoTienda y NexoPOS se despliegan por separado, y una
 * versión de la API sin el campo no puede tirar abajo el catálogo de todas las
 * tiendas. El dominio recibe la garantía; el adapter se come la duda.
 */
type ProductWire = Omit<Product, 'images'> & { images?: unknown };

/**
 * El árbol viene con ids desde que NexoPOS lo manda, pero un nodo sin id no puede
 * romper la góndola: se cae al nombre, que es lo que se usaba antes de que
 * existieran los ids.
 */
function conIds(nodos: CategoryNode[] | undefined): CategoryNode[] | undefined {
  if (!Array.isArray(nodos)) return undefined;
  return nodos.map((n) => ({ ...n, id: n.id ?? n.name, children: conIds(n.children) }));
}

function mapProduct(w: ProductWire): Product {
  const galeria = Array.isArray(w.images)
    ? w.images.filter((u): u is string => typeof u === 'string' && u.length > 0)
    : [];

  // La portada va primero. Si ya viene en la lista —que es lo que NexoPOS hace— el
  // Set la deja donde está y no la duplica. NexoB2B usa la convención contraria
  // (portada aparte, fuera del arreglo) y este es justo el lugar donde esa
  // diferencia se termina.
  const images = [...new Set(w.imageUrl ? [w.imageUrl, ...galeria] : galeria)];

  // Y al revés: un producto con fotos de catálogo y sin portada propia igual tiene
  // qué mostrar en la tarjeta.
  return { ...w, images, imageUrl: w.imageUrl ?? images[0] };
}

export function catalogoDeNexoPos(conexion: {
  base: string;
  clave: string;
  esperaMs?: number;
}): CatalogoPort {
  const catalogo = <T>(path: string) => llamar<T>(conexion, path);

  const port: CatalogoPort = {
    async resolveHost(sub) {
      const r = await catalogo<
        | { kind: 'store'; store: StoreWire }
        | { kind: 'town'; townSlug: string; name: string }
        | { kind: 'moved'; slug: string }
        | null
      >(`/v1/hosts/${encodeURIComponent(sub)}`);
      if (!r) return null;
      if (r.kind === 'store') return { kind: 'store', store: mapStore(r.store) };
      return r;
    },

    async getStore(slug) {
      const w = await catalogo<StoreWire | null>(`/v1/stores/${encodeURIComponent(slug)}`);
      return w ? mapStore(w) : null;
    },

    async listTownStores(townSlug) {
      const ws = await catalogo<StoreWire[]>(`/v1/towns/${encodeURIComponent(townSlug)}/stores`);
      return (ws ?? []).map(mapStore);
    },

    listTowns: async () => (await catalogo<Town[]>('/v1/towns')) ?? [],

    searchTownByEan: (townSlug, ean) =>
      catalogo<TownSearchResult>(
        `/v1/towns/${encodeURIComponent(townSlug)}/search?ean=${encodeURIComponent(ean)}`,
      ),

    searchTown: (townSlug, query) =>
      catalogo<TownSearchResult>(`/v1/towns/${encodeURIComponent(townSlug)}/search?q=${encodeURIComponent(query)}`),

    async listPasillos(storeId) {
      const ps = await catalogo<Pasillo[]>(`/v1/stores/${encodeURIComponent(storeId)}/pasillos`);
      return (ps ?? []).map((p) => ({ ...p, children: conIds(p.children) }));
    },
    async listProducts(storeId, query = {}) {
      const qs = new URLSearchParams();
      if (query.pasillo) qs.set('pasillo', query.pasillo);
      if (query.sub) qs.set('sub', query.sub);
      if (query.q) qs.set('q', query.q);
      if (query.ean) qs.set('ean', query.ean);
      qs.set('limit', String(Math.min(query.limit ?? 60, 200)));
      if (query.offset) qs.set('offset', String(query.offset));

      const r = await catalogo<ProductPage | ProductWire[]>(
        `/v1/stores/${encodeURIComponent(storeId)}/products?${qs.toString()}`,
      );
      // La forma vieja —el arreglo pelado— sigue viajando de su lado hasta que
      // confirmemos la migración, y un rollback la devolvería. Se aceptan las dos.
      if (Array.isArray(r)) {
        const items = r.map(mapProduct);
        return { items, total: items.length };
      }
      const items = (r?.items ?? []).map((w) => mapProduct(w as ProductWire));
      return { items, total: typeof r?.total === 'number' ? r.total : items.length };
    },

    async productsByIds(storeId, ids) {
      if (ids.length === 0) return [];
      const r = await catalogo<ProductPage | ProductWire[]>(
        `/v1/stores/${encodeURIComponent(storeId)}/products?ids=${ids.map(encodeURIComponent).join(',')}`,
      );
      const items = Array.isArray(r) ? r : (r?.items ?? []);
      const porId = new Map(items.map((w) => [w.id, mapProduct(w as ProductWire)]));
      // En el orden en que se pidieron, que es el que significa algo: la campaña lo
      // eligió, o es lo último que esta persona compró.
      return ids.map((id) => porId.get(id)).filter((p): p is Product => p !== undefined);
    },
    async getProduct(storeId, productId) {
      const w = await catalogo<ProductWire | null>(
        `/v1/stores/${encodeURIComponent(storeId)}/products/${encodeURIComponent(productId)}`,
      );
      return w ? mapProduct(w) : null;
    },

    async listHighlights(storeId) {
      // Misma tolerancia que las campañas: son estanterías, no la tienda. Y acá hay
      // un motivo de más — una tienda recién abierta no tiene estadística de nada, así
      // que "vacío" es el estado normal del primer mes y no una falla que reportar.
      try {
        const h = await catalogo<Partial<Highlights>>(`/v1/stores/${encodeURIComponent(storeId)}/highlights`);
        return {
          bestSellers: Array.isArray(h?.bestSellers) ? h.bestSellers : [],
          mostSearched: Array.isArray(h?.mostSearched) ? h.mostSearched : [],
        };
      } catch (e) {
        console.error('[nexotienda] listHighlights falló', e);
        return { bestSellers: [], mostSearched: [] };
      }
    },

    async listCampaigns(storeId) {
      // Las ofertas son el adorno de la tienda, no la tienda. Si el endpoint todavía
      // no existe —lo estamos pidiendo—, si se cae o si devuelve cualquier cosa, el
      // comercio tiene que seguir vendiendo: se pierde la sección, no el catálogo.
      try {
        const cs = await catalogo<Campaign[]>(`/v1/stores/${encodeURIComponent(storeId)}/campaigns`);
        if (!Array.isArray(cs)) return [];
        const ahora = Date.now();
        return cs.filter((c) => {
          if (!c?.id || !c.name || !Array.isArray(c.productIds)) return false;
          // NexoPOS manda solo las vigentes; esto es el cinturón por si una página
          // quedó armada antes de que la campaña se venciera.
          const fin = c.endsAt ? Date.parse(c.endsAt) : NaN;
          return Number.isNaN(fin) || fin >= ahora;
        });
      } catch (e) {
        console.error('[nexotienda] listCampaigns falló', e);
        return [];
      }
    },

    getHome: (storeId) => portadaDe(port, storeId),
  };
  return port;
}
