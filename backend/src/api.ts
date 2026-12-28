import express, { type NextFunction, type Request, type Response } from 'express';
import type { CatalogoPort } from '../../compartido/nexopos/types';
import { freno, ipDeAfuera } from './freno';

class Rechazo extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

const noExiste = (que: string) => new Rechazo(404, 'no_existe', `No existe ${que}.`);

/** Un `?q=a&q=b` llega como arreglo: se toma como ausente. */
const texto = (v: unknown, max = 200) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined;

const entero = (v: unknown) => {
  const n = Number(texto(v));
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Slugs e ids: lo que no tenga esta forma no puede existir, y no viaja a NexoPOS. */
const FORMA = /^[A-Za-z0-9_-]{1,64}$/;

function clave(req: Request, nombre: string, que: string): string {
  const v = String(req.params[nombre] ?? '');
  if (!FORMA.test(v)) throw noExiste(que);
  return v;
}

export function crearApi(
  catalogo: CatalogoPort,
  opciones: { appMinima?: string; porMinuto?: number; busquedasPorMinuto?: number } = {},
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

  const v1 = express.Router();
  app.use('/v1', freno(opciones.porMinuto ?? 300), v1);
  // Buscar es lo más caro, y NexoPOS anota cada búsqueda en la estadística del comercio.
  const buscar = freno(opciones.busquedasPorMinuto ?? 60);
  const siBusca = (req: Request, res: Response, next: NextFunction) =>
    texto(req.query.q) ? buscar(req, res, next) : next();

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
    res.json(r);
  });

  v1.get('/towns/:town/stores', async (req, res) => {
    res.json(await catalogo.listTownStores(clave(req, 'town', 'ese pueblo')));
  });

  v1.get('/towns/:town/search', buscar, async (req, res) => {
    const town = clave(req, 'town', 'ese pueblo');
    const r = await catalogo.searchTown(town, texto(req.query.q) ?? '');
    if (!r) throw noExiste('ese pueblo');
    res.json(r);
  });

  v1.get('/stores/:store', async (req, res) => {
    const store = await catalogo.getStore(clave(req, 'store', 'ese comercio'));
    if (!store) throw noExiste('ese comercio');
    res.json(store);
  });

  v1.get('/stores/:store/home', async (req, res) => {
    res.json(await catalogo.getHome(await idDelComercio(req)));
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
    if (req.query.ids !== undefined) {
      // 500 es el tope de NexoPOS: lo que pase de ahí lo descarta sin avisar.
      const ids = (texto(req.query.ids, 20_000) ?? '').split(',').filter((x) => FORMA.test(x));
      const items = await catalogo.productsByIds(id, ids.slice(0, 500));
      res.json({ items, total: items.length });
      return;
    }
    res.json(
      await catalogo.listProducts(id, {
        pasillo: texto(req.query.pasillo),
        sub: texto(req.query.sub),
        q: texto(req.query.q),
        limit: entero(req.query.limit),
        offset: entero(req.query.offset),
      }),
    );
  });

  v1.get('/stores/:store/products/:product', async (req, res) => {
    const producto = clave(req, 'product', 'ese producto');
    const p = await catalogo.getProduct(await idDelComercio(req), producto);
    if (!p) throw noExiste('ese producto');
    res.json(p);
  });

  /** La app compara la suya con `minima` y, si es más vieja, pide actualizar. */
  v1.get('/app/version', (_req, res) => {
    res.json({ minima: opciones.appMinima ?? '0.0.0' });
  });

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
    // La causa va al log y no a la respuesta: nombra direcciones internas.
    console.error(`[nexotienda-api] ${req.method} ${req.path} falló`, err);
    res.status(502).json({
      error: 'No pudimos consultar al comercio. Probá de nuevo en un momento.',
      code: 'nexopos_no_responde',
    });
  });

  return app;
}
