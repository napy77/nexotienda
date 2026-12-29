import express, { type Request, type Response, type Router } from 'express';
import type { CuentaEnTienda, Libreta, OrderPublica } from '../../compartido/compra';
import type { CuentasPort } from '../../compartido/nexopos/cuentas';
import type {
  CatalogoPort,
  NewOrder,
  Order,
  OrderPage,
  PaymentMethod,
  Store,
} from '../../compartido/nexopos/types';
import { comprar, libretaDe, pedirPago } from '../../compartido/servidor/compra';
import type { selladoCon } from '../../compartido/servidor/sesion';
import { noExiste, Rechazo } from './errores';
import { freno } from './freno';

export interface OpcionesDeCompra {
  nexopos: CuentasPort;
  sellado: ReturnType<typeof selladoCon>;
  /** Se lee en cada pedido, como en la web: cambiarla es reiniciar, no recompilar. */
  pideLogin: () => boolean;
  clubpayWeb: string;
  /** La tienda en la web, con `{slug}`: a dónde vuelven ClubPay y Mercado Pago. */
  tiendaWeb: string;
}

const PAGOS: PaymentMethod[] = ['efectivo_entrega', 'online', 'transferencia', 'cuenta_corriente'];

const malHecho = () => new Rechazo(400, 'pedido_invalido', 'Ese pedido está mal armado.');

/** Un texto del cuerpo. Ausente es `undefined`; de otro tipo o larguísimo, un error. */
function texto(v: unknown, max: number): string | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'string' || v.length > max) throw malHecho();
  return v.trim() || undefined;
}

/**
 * El pedido que mandó la app, campo por campo.
 *
 * **La cuenta no está**, y si viene se ignora: sale de la sesión. El comercio tampoco: es el
 * de la dirección.
 */
function leerPedido(cuerpo: unknown, storeId: string): Omit<NewOrder, 'accountId'> {
  const b = (cuerpo ?? {}) as Record<string, unknown>;
  const lines = Array.isArray(b.lines) ? b.lines : [];
  if (lines.length === 0 || lines.length > 300) throw malHecho();
  const slotId = texto(b.slotId, 100);
  const paymentMethod = PAGOS.find((p) => p === b.paymentMethod);
  if (!slotId || !paymentMethod) throw malHecho();
  const c = b.contact as Record<string, unknown> | undefined;
  const total = b.expectedTotalCents;
  return {
    storeId,
    lines: lines.map((l) => {
      const productId = texto(l?.productId, 64);
      const quantity = l?.quantity;
      if (!productId || typeof quantity !== 'number' || !(quantity > 0)) throw malHecho();
      return { productId, quantity };
    }),
    slotId,
    address: texto(b.address, 300),
    paymentMethod,
    contact: c && {
      name: texto(c.name, 120) ?? '',
      phone: texto(c.phone, 40) ?? '',
      email: texto(c.email, 200),
    },
    expectedTotalCents: typeof total === 'number' && Number.isFinite(total) ? total : undefined,
    idempotencyKey: texto(b.idempotencyKey, 100),
  };
}

function publicar(o: Order, elaborated: boolean): OrderPublica {
  return {
    code: o.code,
    storeSlug: o.storeSlug,
    storeName: o.storeName,
    lines: o.lines.map(({ productId, name, unit, quantity, unitPriceCents }) => ({
      productId,
      name,
      unit,
      quantity,
      unitPriceCents,
    })),
    feeCents: o.feeCents,
    totalCents: o.totalCents,
    slotLabel: o.slotLabel,
    slotKind: o.slotKind,
    address: o.address,
    paymentMethod: o.paymentMethod,
    paymentStatus: o.paymentStatus,
    paymentError: o.paymentError,
    status: o.status,
    createdAt: o.createdAt,
    readyEstimate: o.readyEstimate,
    cancelReason: o.cancelReason,
    cancelledBy: o.cancelledBy,
    priceChanged: o.priceChanged,
    expectedTotalCents: o.expectedTotalCents,
    elaborated,
    aRevisar: o.review !== undefined && o.review !== null,
  };
}

/** Entrar, comprar y seguir el pedido. Es lo que usa la app; la web lo hace por su lado. */
export function rutasDeCompra(
  catalogo: CatalogoPort,
  { nexopos, sellado, pideLogin, clubpayWeb, tiendaWeb }: OpcionesDeCompra,
): Router {
  const r = express.Router();
  r.use(express.json({ limit: '64kb' }));

  const volverA = (slug: string, code: string) =>
    `${tiendaWeb.replace('{slug}', encodeURIComponent(slug))}/app/pedido/${encodeURIComponent(code)}`;

  async function tienda(req: Request): Promise<Store> {
    const slug = String(req.params.store ?? '');
    const store = /^[A-Za-z0-9_-]{1,64}$/.test(slug) ? await catalogo.getStore(slug) : null;
    if (!store?.storefrontPublished) throw noExiste('esa tienda');
    return store;
  }

  async function quienEs(req: Request, store: Store): Promise<Libreta> {
    const token = /^Bearer (.+)$/.exec(req.get('authorization') ?? '')?.[1];
    if (!token) return { account: null, displayName: null, caduca: false };
    const sesion = sellado.leerSesion(token, store.id);
    if (!sesion) return { account: null, displayName: null, caduca: true };
    return libretaDe(nexopos, store, sesion);
  }

  r.get('/stores/:store/account', async (req, res) => {
    const store = await tienda(req);
    const cuenta: CuentaEnTienda = {
      ...(await quienEs(req, store)),
      pideLogin: pideLogin(),
      clubpayWeb,
    };
    res.json(cuenta);
  });

  /** Lo que ClubPay le dio a la app, por la sesión de este comercio. */
  r.post('/stores/:store/session', freno(30), async (req, res) => {
    const store = await tienda(req);
    // `token` a secas es el de «Ir a la tienda» de ClubPay, que la app recibe directo por un
    // enlace que solo ella abre. El código es el de un ingreso que empezó en la app.
    const token =
      texto(req.body?.token, 200) ??
      sellado.abrirIngreso(
        texto(req.body?.codigo, 4_000) ?? '',
        texto(req.body?.secreto, 200) ?? '',
      );
    const sesion = token ? await nexopos.redeemLinkToken(token, store.id) : null;
    // No se distingue vencido, usado, ajeno o de otra tienda: decirlo le cuenta algo a
    // quien esté probando.
    if (!sesion || sesion.storeId !== store.id) {
      throw new Rechazo(
        401,
        'ingreso_vencido',
        'No pudimos abrir tu sesión. El enlace dura dos minutos. Probá entrar de nuevo.',
      );
    }
    res.status(201).json({
      sesion: sellado.firmarSesion({
        accountId: sesion.accountId,
        storeId: sesion.storeId,
        displayName: sesion.displayName,
        linkedAt: sesion.linkedAt,
      }),
      displayName: sesion.displayName,
    });
  });

  r.post('/stores/:store/orders', freno(30), async (req: Request, res: Response) => {
    const store = await tienda(req);
    const hecho = await comprar({
      nexopos,
      quien: await quienEs(req, store),
      input: leerPedido(req.body, store.id),
      pideLogin: pideLogin(),
      volverA,
    });
    if (hecho.ok) res.status(201).json(hecho);
    else res.status(409).json({ ...hecho, code: 'pedido_rechazado' });
  });

  r.get('/stores/:store/orders', async (req, res) => {
    const store = await tienda(req);
    const { account, displayName, caduca } = await quienEs(req, store);
    if (!account) {
      // Con nombre y sin cuenta, la sesión vale pero NexoPOS no contestó: decir que entre
      // de nuevo sería mandarlo a hacer algo que no arregla nada.
      if (displayName) throw new Error('No se pudo leer la cuenta de la sesión');
      throw new Rechazo(
        401,
        caduca ? 'sesion_cerrada' : 'sin_sesion',
        'Entrá con tu cuenta de ClubPay para ver tus pedidos.',
      );
    }
    const cursor = typeof req.query.cursor === 'string' ? req.query.cursor.slice(0, 200) : undefined;
    const { items, nextCursor } = await nexopos.listOrders(store.id, account.accountId, cursor);
    const pagina: OrderPage = {
      items: items.map((o) => ({
        code: o.code,
        createdAt: o.createdAt,
        status: o.status,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.paymentStatus,
        totalCents: o.totalCents,
        slotKind: o.slotKind,
        slotLabel: o.slotLabel,
      })),
      nextCursor,
    };
    res.json(pagina);
  });

  const codigo = (req: Request) => {
    const code = String(req.params.code ?? '');
    if (!/^[A-Za-z0-9-]{1,40}$/.test(code)) throw noExiste('ese pedido');
    return code;
  };

  /*
    Si el pedido lleva algo hecho por el comercio no cambia, y averiguarlo es una consulta
    por renglón. La pantalla pregunta cada pocos segundos: se averigua una sola vez.
  */
  let elaborados = new Map<string, boolean>();
  async function esElaborado(o: Order): Promise<boolean> {
    const sabido = elaborados.get(o.code);
    if (sabido !== undefined) return sabido;
    try {
      const ps = await Promise.all(o.lines.map((l) => catalogo.getProduct(o.storeId, l.productId)));
      const es = ps.some((p) => p?.origin === 'propio');
      if (elaborados.size >= 5_000) elaborados = new Map();
      elaborados.set(o.code, es);
      return es;
    } catch (e) {
      // Es una palabra del texto. No poder saberla no esconde el pedido.
      console.error('[nexotienda-api] no se pudieron leer los productos del pedido', e);
      return false;
    }
  }

  // Con el código alcanza, como en la web: es lo que tiene quien compró sin cuenta.
  const mirar = freno(120);
  r.get('/orders/:code', mirar, async (req, res) => {
    const o = await nexopos.getOrder(codigo(req));
    if (!o) throw noExiste('ese pedido');
    res.json(publicar(o, await esElaborado(o)));
  });

  r.post('/orders/:code/checkout', freno(30), async (req, res) => {
    const o = await nexopos.getOrder(codigo(req));
    if (!o) throw noExiste('ese pedido');
    const pago = await pedirPago(nexopos, o.code, volverA(o.storeSlug, o.code));
    if (pago.ok) res.status(201).json({ checkoutUrl: pago.checkoutUrl });
    else throw new Rechazo(409, pago.yaPagado ? 'ya_pagado' : 'pago_no_disponible', pago.error);
  });

  return r;
}
