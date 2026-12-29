import express, { type NextFunction, type Request, type Response } from 'express';
import type { CatalogoPort, Product, Town } from '../../compartido/nexopos/types';
import { recibirDeNexoPos, rutasDeAvisos, type OpcionesDeAvisos } from './avisos/rutas';
import { rutasDeCompra, type OpcionesDeCompra } from './compra';
import { noExiste, Rechazo } from './errores';
import { freno, ipDeAfuera } from './freno';
import { abrirFoto, porEnlace } from './imagenes';
import { ofertasDelPueblo } from './ofertas';

/** Un `?q=a&q=b` llega como arreglo: se toma como ausente. */
const texto = (v: unknown, max = 200) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;

const entero = (v: unknown) => {
  const n = Number(texto(v));
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Slugs e ids: lo que no tenga esta forma no puede existir, y no viaja a NexoPOS. */
const FORMA = /^[A-Za-z0-9_-]{1,64}$/;

/** El código que leyó el teléfono. Si vino y no son números, es un pedido mal hecho. */
function codigo(req: Request): string | undefined {
  if (req.query.ean === undefined) return undefined;
  const ean = texto(req.query.ean) ?? '';
  // Sin esto, un `ean` roto se ignoraría y volvería la góndola entera como si coincidiera.
  if (!/^\d{6,14}$/.test(ean)) {
    throw new Rechazo(400, 'codigo_invalido', 'Ese código de barras no es válido.');
  }
  return ean;
}

function clave(req: Request, nombre: string, que: string): string {
  const v = String(req.params[nombre] ?? '');
  if (!FORMA.test(v)) throw noExiste(que);
  return v;
}

export function crearApi(
  catalogo: CatalogoPort,
  opciones: {
    appMinima?: string;
    porMinuto?: number;
    busquedasPorMinuto?: number;
    /** Cómo se ve esta API desde internet. Para armar los enlaces de las fotos. */
    publica?: string;
    /** Le agrega a cada pueblo dónde queda. */
    ubicar?: (towns: Town[]) => Promise<Town[]>;
    /** Lo que hace falta para vender. Sin esto, la API solo lee. */
    compra?: OpcionesDeCompra;
    /** Los avisos al teléfono. Sin base no hay, y la app no los ofrece. */
    avisos?: OpcionesDeAvisos;
  } = {},
) {
  const app = express();
  app.disable('x-powered-by');
  // El stock cambia con cada venta del mostrador.
  app.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  if (opciones.avisos) app.use('/webhooks/nexopos', recibirDeNexoPos(opciones.avisos));

  const v1 = express.Router();
  app.use('/v1', freno(opciones.porMinuto ?? 300), v1);
  // Buscar es lo más caro, y NexoPOS anota cada búsqueda en la estadística del comercio.
  const buscar = freno(opciones.busquedasPorMinuto ?? 60);
  const siBusca = (req: Request, res: Response, next: NextFunction) =>
    texto(req.query.q) ? buscar(req, res, next) : next();

  const enlazadas = porEnlace(opciones.publica ?? 'https://api.nexotienda.app');
  /** A la app, las fotos por enlace. A la web le van como vinieron. */
  const fotos = (req: Request) => (ipDeAfuera(req) ? enlazadas : null);

  function mandarFoto(req: Request, res: Response, dato: string | undefined) {
    const foto = abrirFoto(dato);
    if (!foto) throw noExiste('esa foto');
    res
      .set({
        'Content-Type': foto.tipo,
        'X-Content-Type-Options': 'nosniff',
        // Con la huella al día, ese enlace no va a cambiar nunca de foto.
        'Cache-Control':
          req.query.v === foto.huella ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
      })
      .send(foto.bytes);
  }

  /**
   * El id del comercio que se está mirando.
   *
   * NexoPOS contesta el catálogo de cualquier id, tenga o no la tienda publicada. Nosotros
   * no: precios y stock de quien no publicó no son públicos. Por eso desde afuera se entra
   * solo por el slug y con la tienda publicada, y `id:` queda para la web, que ya lo miró.
   */
  async function idDelComercio(req: Request): Promise<string> {
    const v = String(req.params.store ?? '');
    if (v.startsWith('id:') && !ipDeAfuera(req)) {
      const id = v.slice(3);
      if (!FORMA.test(id)) throw noExiste('ese comercio');
      return id;
    }
    const store = await catalogo.getStore(clave(req, 'store', 'ese comercio'));
    if (!store?.storefrontPublished) throw noExiste('esa tienda');
    return store.id;
  }

  v1.get('/hosts/:sub', async (req, res) => {
    const r = await catalogo.resolveHost(clave(req, 'sub', 'esa dirección'));
    if (!r) throw noExiste('esa dirección');
    const f = fotos(req);
    res.json(r.kind === 'store' && f ? { ...r, store: f.store(r.store) } : r);
  });

  v1.get('/towns', async (_req, res) => {
    const towns = await catalogo.listTowns();
    res.json(opciones.ubicar ? await opciones.ubicar(towns) : towns);
  });

  v1.get('/towns/:town/stores', async (req, res) => {
    const stores = await catalogo.listTownStores(clave(req, 'town', 'ese pueblo'));
    const f = fotos(req);
    res.json(f ? stores.map(f.store) : stores);
  });

  const ofertas = ofertasDelPueblo(catalogo);
  v1.get('/towns/:town/offers', async (req, res) => {
    const lista = await ofertas(clave(req, 'town', 'ese pueblo'));
    const f = fotos(req);
    res.json(
      f
        ? lista.map((o) => ({ ...o, products: o.products.map((p) => f.product(o.storeSlug, p)) }))
        : lista,
    );
  });

  v1.get('/towns/:town/search', buscar, async (req, res) => {
    const town = clave(req, 'town', 'ese pueblo');
    const ean = codigo(req);
    const r = ean
      ? await catalogo.searchTownByEan(town, ean)
      : await catalogo.searchTown(town, texto(req.query.q) ?? '');
    if (!r) throw noExiste('ese pueblo');
    const f = fotos(req);
    res.json(
      f
        ? { ...r, hits: r.hits.map((h) => ({ ...h, product: f.product(h.store.slug, h.product) })) }
        : r,
    );
  });

  v1.get('/stores/:store', async (req, res) => {
    const store = await catalogo.getStore(clave(req, 'store', 'ese comercio'));
    if (!store) throw noExiste('ese comercio');
    res.json(fotos(req)?.store(store) ?? store);
  });

  v1.get('/stores/:store/:cual', async (req, res, next) => {
    const { cual } = req.params;
    if (cual !== 'logo' && cual !== 'banner') return next();
    const store = await catalogo.getStore(clave(req, 'store', 'ese comercio'));
    mandarFoto(req, res, cual === 'logo' ? store?.logoUrl : store?.bannerUrl);
  });

  v1.get('/stores/:store/home', async (req, res) => {
    const h = await catalogo.getHome(await idDelComercio(req));
    res.json(fotos(req)?.portada(clave(req, 'store', 'ese comercio'), h) ?? h);
  });

  v1.get('/stores/:store/pasillos', async (req, res) => {
    res.json(await catalogo.listPasillos(await idDelComercio(req)));
  });

  v1.get('/stores/:store/campaigns', async (req, res) => {
    res.json(await catalogo.listCampaigns(await idDelComercio(req)));
  });

  v1.get('/stores/:store/highlights', async (req, res) => {
    res.json(await catalogo.listHighlights(await idDelComercio(req)));
  });

  v1.get('/stores/:store/products', siBusca, async (req, res) => {
    const id = await idDelComercio(req);
    const f = fotos(req);
    const vistos = (items: Product[]) =>
      f ? items.map((p) => f.product(clave(req, 'store', 'ese comercio'), p)) : items;
    if (req.query.ids !== undefined) {
      // 500 es el tope de NexoPOS: lo que pase de ahí lo descarta sin avisar.
      const ids = (texto(req.query.ids, 20_000) ?? '').split(',').filter((x) => FORMA.test(x));
      const items = await catalogo.productsByIds(id, ids.slice(0, 500));
      res.json({ items: vistos(items), total: items.length });
      return;
    }
    const pagina = await catalogo.listProducts(id, {
      pasillo: texto(req.query.pasillo),
      sub: texto(req.query.sub),
      q: texto(req.query.q),
      ean: codigo(req),
      limit: entero(req.query.limit),
      offset: entero(req.query.offset),
    });
    res.json({ ...pagina, items: vistos(pagina.items) });
  });

  v1.get('/stores/:store/products/:product', async (req, res) => {
    const producto = clave(req, 'product', 'ese producto');
    const p = await catalogo.getProduct(await idDelComercio(req), producto);
    if (!p) throw noExiste('ese producto');
    res.json(fotos(req)?.product(clave(req, 'store', 'ese comercio'), p) ?? p);
  });

  v1.get('/stores/:store/products/:product/images/:n', async (req, res) => {
    const producto = clave(req, 'product', 'ese producto');
    const p = await catalogo.getProduct(await idDelComercio(req), producto);
    mandarFoto(req, res, p?.images[Number(req.params.n)]);
  });

  /** La app compara la suya con `minima` y, si es más vieja, pide actualizar. `avisos`: si los hay. */
  v1.get('/app/version', (_req, res) => {
    res.json({ minima: opciones.appMinima ?? '0.0.0', avisos: !!opciones.avisos });
  });

  if (opciones.avisos) v1.use(rutasDeAvisos(opciones.avisos));
  if (opciones.compra) v1.use(rutasDeCompra(catalogo, opciones.compra));

  app.use((_req, res) => {
    res.status(404).json({ error: 'Esa dirección no existe.', code: 'ruta_desconocida' });
  });

  // Express reconoce el manejador de errores por sus cuatro parámetros.
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof Rechazo) {
      res.status(err.status).json({ error: err.message, code: err.code });
      return;
    }
    // Un `%` suelto en la dirección: lo lanza Express al decodificar.
    if (err instanceof URIError) {
      res.status(400).json({ error: 'Esa dirección está mal escrita.', code: 'pedido_invalido' });
      return;
    }
    // Un cuerpo que no es JSON o es enorme. Se reconoce por `type`, que lo pone
    // `express.json`: un error de NexoPOS también trae `status`, y no es culpa de quien llama.
    const { status, type } = (err ?? {}) as { status?: number; type?: unknown };
    if (typeof type === 'string' && status && status < 500) {
      res.status(status).json({ error: 'Ese pedido está mal armado.', code: 'pedido_invalido' });
      return;
    }
    // La causa va al log y no a la respuesta: nombra direcciones internas.
    console.error(`[nexotienda-api] ${req.method} ${req.path} falló`, err);
    res.status(502).json({
      error: 'No pudimos consultar al comercio. Probá de nuevo en un momento.',
      code: 'nexopos_no_responde',
    });
  });

  return app;
}
