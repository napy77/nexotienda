import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, test } from 'node:test';
import type { CuentasPort } from '../../compartido/nexopos/cuentas';
import { NexoPosError } from '../../compartido/nexopos/http';
import type { CatalogoPort, MerchantAccount, NewOrder, Order } from '../../compartido/nexopos/types';
import { selladoCon } from '../../compartido/servidor/sesion';
import { crearApi } from '../src/api';

const tiendas = {
  jure: { id: '1', slug: 'jure', storefrontPublished: true },
  delfin: { id: '2', slug: 'delfin', storefrontPublished: true },
  oculta: { id: '3', slug: 'oculta', storefrontPublished: false },
} as Record<string, unknown>;

const catalogo = {
  getStore: async (slug: string) => tiendas[slug] ?? null,
  getProduct: async (_s: string, id: string) => ({ id, origin: id === 'pizza' ? 'propio' : 'canonico' }),
} as unknown as CatalogoPort;

const cuenta = { accountId: 'CLI-1', storeId: '1', displayName: 'Ana', linkedAt: 'ayer', creditEnabled: false };

let recibidos: NewOrder[] = [];
let cuentas: Record<string, unknown> = {};
let rechazar: { status: number; body: object } | null = null;
let cortes = 0;
let pagado = false;
let vueltas: string[] = [];
let productos = 0;

const nexopos: CuentasPort = {
  async redeemLinkToken(token, storeId) {
    return token === `token-de-${storeId}` ? { accountId: 'CLI-1', storeId, displayName: 'Ana', linkedAt: 'ayer' } : null;
  },
  async getAccount(storeId, id) {
    return (cuentas[`${storeId}/${id}`] as MerchantAccount) ?? null;
  },
  async createOrder(o) {
    recibidos.push(o);
    if (cortes-- > 0) throw new Error('se cortó');
    if (rechazar) throw new NexoPosError(rechazar.status, '/v1/orders', JSON.stringify(rechazar.body));
    return { code: 'P-1', storeSlug: 'jure', paymentMethod: o.paymentMethod } as Order;
  },
  async getOrder(code) {
    if (code !== 'P-1') return null;
    return {
      code, storeId: '1', storeSlug: 'jure', storeName: 'Jure', accountId: 'CLI-1', paymentId: 'mp_9',
      contact: { name: 'Ana', phone: '3534000000' }, review: { reason: 'cuenta_nueva' },
      lines: [{ productId: 'pizza', name: 'Pizza', unit: 'u', quantity: 1, unitPriceCents: 100, costo: 5 }],
      status: 'recibido', paymentMethod: 'online', paymentStatus: 'pendiente', totalCents: 100, feeCents: 0,
    } as unknown as Order;
  },
  async createCheckout(_code, vuelta) {
    vueltas.push(vuelta);
    return pagado
      ? { ok: false, motivo: 'ya_pagado', mensaje: null }
      : { ok: true, checkoutUrl: 'https://mp/pagar' };
  },
  async listOrders(storeId, accountId, cursor) {
    return { items: [], nextCursor: `${storeId}/${accountId}/${cursor ?? ''}` };
  },
  openPairing: async () => null,
  pollPairing: async () => ({ status: 'vencido' }),
};

const sellado = selladoCon('clave');
let pideLogin = false;
let api: http.Server;
let base = '';

before(async () => {
  api = http.createServer(
    crearApi(
      { ...catalogo, getProduct: (s, id) => (productos++, catalogo.getProduct(s, id)) },
      {
        compra: {
          nexopos, sellado, pideLogin: () => pideLogin,
          clubpayWeb: 'https://clubpay', tiendaWeb: 'https://{slug}.tienda',
        },
      },
    ),
  );
  await new Promise<void>((ok) => api.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}/v1`;
});
after(() => api.close());
beforeEach(() => {
  recibidos = [];
  vueltas = [];
  cuentas = { '1/CLI-1': cuenta };
  rechazar = null;
  cortes = 0;
  pagado = false;
  pideLogin = false;
});

let ip = 0;
async function pedir(path: string, { cuerpo, sesion }: { cuerpo?: unknown; sesion?: string } = {}) {
  const r = await fetch(base + path, {
    method: cuerpo === undefined ? 'GET' : 'POST',
    headers: {
      'X-Real-IP': `10.2.0.${++ip % 250}`,
      'Content-Type': 'application/json',
      ...(sesion && { Authorization: `Bearer ${sesion}` }),
    },
    body: cuerpo === undefined ? undefined : typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
  });
  return { status: r.status, json: await r.json() };
}

const deJure = () => sellado.firmarSesion({ accountId: 'CLI-1', storeId: '1', displayName: 'Ana', linkedAt: 'ayer' });
const pedido = (mas: object = {}) => ({
  lines: [{ productId: '5', quantity: 2 }], slotId: 'retiro', paymentMethod: 'efectivo_entrega',
  contact: { name: 'Ana', phone: '3534000000' }, idempotencyKey: 'clave-de-prueba', ...mas,
});

test('el ingreso solo lo abre quien lo pidió, y en la tienda que corresponde', async () => {
  const secreto = randomBytes(32).toString('hex');
  const reto = createHash('sha256').update(secreto).digest('base64url');
  const codigo = sellado.cerrarIngreso('token-de-1', reto);
  assert.ok(!Buffer.from(codigo, 'base64url').toString('latin1').includes('token-de-1'));

  const entrar = (slug: string, cuerpo: unknown) => pedir(`/stores/${slug}/session`, { cuerpo });
  for (const [slug, cuerpo] of [
    ['jure', { codigo, secreto: 'otro' }],
    ['jure', { codigo }],
    ['jure', { codigo: 'token-de-1', secreto }],
    ['jure', { codigo: selladoCon('otra clave').cerrarIngreso('token-de-1', reto), secreto }],
    ['jure', { codigo: `${codigo.slice(0, -4)}AAAA`, secreto }],
    ['delfin', { codigo, secreto }],
  ] as const) {
    const r = await entrar(slug, cuerpo);
    assert.equal(r.status, 401);
    assert.equal(r.json.code, 'ingreso_vencido');
  }
  const r = await entrar('jure', { codigo, secreto });
  assert.equal(r.status, 201);
  assert.equal(r.json.displayName, 'Ana');
  assert.equal((await pedir('/stores/jure/account', { sesion: r.json.sesion })).json.account.accountId, 'CLI-1');
});

test('«Ir a la tienda» de ClubPay entra con el token, solo en su tienda', async () => {
  const entrar = (slug: string, token: unknown) => pedir(`/stores/${slug}/session`, { cuerpo: { token } });
  for (const [slug, token] of [['delfin', 'token-de-1'], ['jure', 'inventado'], ['jure', '']] as const) {
    assert.equal((await entrar(slug, token)).json.code, 'ingreso_vencido');
  }
  assert.equal((await entrar('jure', 'x'.repeat(201))).status, 400);
  const r = await entrar('jure', 'token-de-1');
  assert.equal(r.status, 201);
  assert.equal((await pedir('/stores/jure/account', { sesion: r.json.sesion })).json.account.accountId, 'CLI-1');
});

test('la cuenta sale de la sesión y nunca de lo que manda la app', async () => {
  const ajeno = { accountId: 'CLI-9', storeId: '2' };
  assert.equal((await pedir('/stores/jure/orders', { cuerpo: pedido(ajeno) })).status, 201);
  assert.equal((await pedir('/stores/jure/orders', { cuerpo: pedido(ajeno), sesion: deJure() })).status, 201);
  assert.deepEqual(recibidos.map((o) => [o.accountId, o.storeId]), [[undefined, '1'], ['CLI-1', '1']]);
});

test('la sesión de un comercio no sirve en otro, ni una inventada, ni una desvinculada', async () => {
  const cuerpo = Buffer.from(JSON.stringify({ accountId: 'CLI-1', storeId: '1', exp: 9e15 })).toString('base64url');
  for (const [slug, sesion] of [['delfin', deJure()], ['jure', `${cuerpo}.${cuerpo}`], ['jure', cuerpo]]) {
    const r = await pedir(`/stores/${slug}/account`, { sesion });
    assert.equal(r.json.account, null);
    assert.equal(r.json.caduca, true);
    assert.equal((await pedir(`/stores/${slug}/orders`, { sesion })).json.code, 'sesion_cerrada');
  }
  cuentas['1/CLI-1'] = { ...cuenta, linkedAt: 'hoy' };
  assert.equal((await pedir('/stores/jure/account', { sesion: deJure() })).json.caduca, true);
  assert.equal((await pedir('/stores/jure/orders')).json.code, 'sin_sesion');
  assert.equal((await pedir('/stores/jure/orders?cursor=7', { sesion: deJure() })).status, 401);
  cuentas['1/CLI-1'] = cuenta;
  assert.equal((await pedir('/stores/jure/orders?cursor=7', { sesion: deJure() })).json.nextCursor, '1/CLI-1/7');
});

test('con el login prendido no se compra sin cuenta', async () => {
  pideLogin = true;
  assert.equal((await pedir('/stores/jure/account')).json.pideLogin, true);
  const r = await pedir('/stores/jure/orders', { cuerpo: pedido() });
  assert.equal(r.status, 409);
  assert.equal(r.json.identificarse, true);
  assert.equal(recibidos.length, 0);
  assert.equal((await pedir('/stores/jure/orders', { cuerpo: pedido(), sesion: deJure() })).status, 201);
});

test('un rechazo de NexoPOS llega con su salida', async () => {
  const mandar = async (body: object, sesion?: string) => {
    rechazar = { status: 409, body };
    return (await pedir('/stores/jure/orders', { cuerpo: pedido(), sesion })).json;
  };
  const tope = { code: 'excede_tope_monto', requiredLevel: 2, requiredLevelMaxTotalCents: 8_000_000 };
  const conCuenta = await mandar(tope, deJure());
  assert.equal(conCuenta.validar.paso, 'celular');
  assert.match(conCuenta.validar.oferta, /80\.000/);
  assert.equal((await mandar(tope)).identificarse, true);
  assert.equal((await mandar({ code: 'requiere_cuenta' }, deJure())).cerrarSesion, true);
  assert.equal((await mandar({ code: 'clave_repetida', orderCode: 'P-7' })).yaEntro, 'P-7');
  assert.equal((await mandar({ code: 'cuenta_bloqueada' }, deJure())).corregible, undefined);
});

test('si se corta, se repite una vez con la misma clave y no se afirma nada', async () => {
  cortes = 1;
  assert.equal((await pedir('/stores/jure/orders', { cuerpo: pedido() })).status, 201);
  assert.equal(new Set(recibidos.map((o) => o.idempotencyKey)).size, 1);
  assert.equal(recibidos.length, 2);
  cortes = 2;
  assert.match((await pedir('/stores/jure/orders', { cuerpo: pedido() })).json.error, /No pudimos confirmar/);
});

test('Mercado Pago vuelve a la app, y ya pagado no es un error cualquiera', async () => {
  const r = await pedir('/stores/jure/orders', { cuerpo: pedido({ paymentMethod: 'online' }) });
  assert.equal(r.json.checkoutUrl, 'https://mp/pagar');
  assert.equal((await pedir('/orders/P-1/checkout', { cuerpo: {} })).status, 201);
  assert.deepEqual(vueltas, Array(2).fill('https://jure.tienda/app/pedido/P-1'));
  pagado = true;
  assert.equal((await pedir('/orders/P-1/checkout', { cuerpo: {} })).json.code, 'ya_pagado');
  assert.equal((await pedir('/orders/P-2/checkout', { cuerpo: {} })).status, 404);
});

test('el pedido sale sin los datos de quien compró', async () => {
  productos = 0;
  const { json } = await pedir('/orders/P-1');
  await pedir('/orders/P-1');
  assert.equal(json.elaborated, true);
  assert.equal(json.aRevisar, true);
  assert.equal(productos, 1);
  assert.doesNotMatch(JSON.stringify(json), /CLI-1|353400|mp_9|cuenta_nueva|costo/);
  for (const c of ['P-2', '..%2Faccount', 'a%20b']) assert.equal((await pedir(`/orders/${c}`)).status, 404);
});

test('un pedido mal armado no llega a NexoPOS', async () => {
  for (const cuerpo of [
    '{', '[]', '{}', pedido({ lines: [] }), pedido({ lines: [null] }), pedido({ lines: [{ productId: '5', quantity: -1 }] }),
    pedido({ lines: [{ productId: 5, quantity: 1 }] }), pedido({ paymentMethod: 'regalo' }), pedido({ slotId: null }),
    pedido({ address: 'x'.repeat(301) }),
  ]) {
    const r = await pedir('/stores/jure/orders', { cuerpo });
    assert.equal(r.status, 400, JSON.stringify(cuerpo));
    assert.equal(r.json.code, 'pedido_invalido');
  }
  assert.equal((await pedir('/stores/jure/orders', { cuerpo: pedido({ x: 'x'.repeat(70_000) }) })).status, 413);
  assert.equal((await pedir('/stores/oculta/orders', { cuerpo: pedido() })).status, 404);
  assert.equal(recibidos.length, 0);
});
