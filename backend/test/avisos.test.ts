import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, beforeEach, describe, test } from 'node:test';
import pg from 'pg';
import type { CatalogoPort, Order } from '../../compartido/nexopos/types';
import { crearApi } from '../src/api';
import { avisador } from '../src/avisos/avisador';
import { baseDeAvisos } from '../src/avisos/base';
import { correoDeExpo } from '../src/avisos/expo';
import { migrar } from '../src/avisos/migrar';
import { textoDelAviso } from '../src/avisos/texto';

/**
 * Necesitan un PostgreSQL **vacío y descartable**: borran todo. Sin `TEST_DATABASE_URL` se
 * saltean. Cómo levantar uno: docs/API_PROPIA.md.
 */
const URL_BASE = process.env.TEST_DATABASE_URL;
if (URL_BASE && !new URL(URL_BASE).pathname.endsWith('_test')) {
  throw new Error('TEST_DATABASE_URL tiene que ser una base que termine en _test: estos tests la vacían');
}

test('el aviso no dice importes, productos ni motivos', () => {
  const o = { storeName: 'Jure', slotKind: 'retiro', status: 'cancelado', cancelledBy: 'comercio', cancelReason: 'sin ananá', totalCents: 9900 };
  const t = textoDelAviso(o as unknown as Order);
  assert.equal(t?.title, 'Jure');
  assert.doesNotMatch(t!.body, /anan|99|\$/);
});

test('de la plata no se avisa', () => {
  const o = { storeName: 'Jure', slotKind: 'retiro' } as Order;
  assert.equal(textoDelAviso({ ...o, status: 'cancelado', cancelledBy: 'vencimiento' }), null);
  assert.equal(textoDelAviso({ ...o, status: 'recibido' }), null);
});

describe('avisos', { skip: !URL_BASE && 'falta TEST_DATABASE_URL' }, () => {
  const pool = new pg.Pool({ connectionString: URL_BASE });
  const base = baseDeAvisos(pool);
  const SECRETO = 'secreto-de-nexopos';
  let pedidos: Record<string, Partial<Order>> = {};
  let nexoposCaido = false;
  let mandados: { to: string; title: string; body: string; data: object }[] = [];
  let expo: 'anda' | 'caido' | 'muerto' = 'anda';
  let recibos: Record<string, object> = {};
  let n = 0;

  const getOrder = async (code: string) => {
    if (nexoposCaido) throw new Error('NexoPOS caído');
    return pedidos[code] ? ({ code, storeSlug: 'jure', storeName: 'Jure', slotKind: 'retiro', ...pedidos[code] } as Order) : null;
  };

  const servidorExpo = http.createServer((req, res) => {
    let crudo = '';
    req.on('data', (d) => (crudo += d));
    req.on('end', () => {
      if (expo === 'caido') return void res.writeHead(503).end('caido');
      const cuerpo = JSON.parse(crudo);
      if (req.url?.endsWith('/getReceipts')) return void res.end(JSON.stringify({ data: recibos }));
      mandados.push(...cuerpo);
      res.end(JSON.stringify({
        data: cuerpo.map(() =>
          expo === 'muerto'
            ? { status: 'error', message: 'x', details: { error: 'DeviceNotRegistered' } }
            : { status: 'ok', id: `t${++n}` }),
      }));
    });
  });

  let cartero: ReturnType<typeof avisador>;
  let api: http.Server;
  let raiz = '';

  before(async () => {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
    assert.deepEqual(await migrar(pool, 'migrations'), ['001_avisos.sql']);
    assert.deepEqual(await migrar(pool, 'migrations'), [], 'la segunda vez no hay nada que correr');
    await new Promise<void>((ok) => servidorExpo.listen(0, '127.0.0.1', ok));
    const correo = correoDeExpo({ base: `http://127.0.0.1:${(servidorExpo.address() as AddressInfo).port}` });
    cartero = avisador({ base, correo, getOrder });
    api = http.createServer(crearApi({} as CatalogoPort, { avisos: { base, avisador: cartero, getOrder, secreto: SECRETO } }));
    await new Promise<void>((ok) => api.listen(0, '127.0.0.1', ok));
    raiz = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
  });
  after(async () => {
    api.close();
    servidorExpo.close();
    await pool.end();
  });
  beforeEach(async () => {
    await pool.query('TRUNCATE devices, order_follows, webhook_events, notifications');
    pedidos = { 'P-1': { status: 'recibido' } };
    nexoposCaido = false;
    expo = 'anda';
    mandados = [];
    recibos = {};
  });

  const pedir = (metodo: string, camino: string, clave: string, cuerpo?: object, mas: Record<string, string> = {}) =>
    fetch(raiz + camino, {
      method: metodo,
      headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json', ...mas },
      body: cuerpo && JSON.stringify(cuerpo),
    });

  async function telefono(sigue: string[] = []) {
    const t = { id: randomUUID(), clave: randomBytes(32).toString('hex'), token: `ExponentPushToken[${randomBytes(8).toString('hex')}]` };
    const r = await pedir('PUT', `/v1/devices/${t.id}`, t.clave, { token: t.token, platform: 'android', version: '1.0.0' });
    assert.equal(r.status, 204);
    for (const code of sigue) {
      assert.equal((await pedir('PUT', `/v1/devices/${t.id}/orders/${code}`, t.clave)).status, 204);
    }
    return t;
  }

  /** Lo que hace NexoPOS: cambia el pedido y manda el evento, con el pedido adentro. */
  async function evento(event: string, id = `evt-${++n}`, code = 'P-1', cuando = new Date()) {
    const r = await pedir('POST', '/webhooks/nexopos', SECRETO, {
      event, event_id: id, occurred_at: cuando.toISOString(),
      order: { code, address: 'Mitre 450', contact: { name: 'Ana', phone: '3534000000' } },
    });
    await cartero.trabajar();
    return r.status;
  }

  test('le avisa a quien lo sigue, y a nadie más', async () => {
    pedidos['P-2'] = { status: 'recibido' };
    const ana = await telefono(['P-1']);
    await telefono(['P-2']);
    pedidos['P-1'] = { status: 'aceptado', readyEstimate: 'las 20 h' };
    assert.equal(await evento('order.aceptado'), 200);
    assert.equal(mandados.length, 1);
    assert.equal(mandados[0].to, ana.token);
    assert.equal(mandados[0].title, 'Jure');
    assert.equal(mandados[0].body, 'Aceptaron tu pedido. Lo tienen para las 20 h.');
    assert.deepEqual(mandados[0].data, { slug: 'jure', code: 'P-1' });
  });

  test('el mismo evento dos veces, o dos eventos del mismo estado, avisan una sola', async () => {
    await telefono(['P-1']);
    pedidos['P-1'] = { status: 'listo' };
    await evento('order.listo', 'evt-a');
    assert.equal(await evento('order.listo', 'evt-a'), 200);
    await evento('order.aceptado', 'evt-viejo'); // llegó tarde y desordenado
    assert.deepEqual(mandados.map((m) => m.body), ['Tu pedido está listo. Pasá a retirarlo.']);
  });

  test('todos juntos y a la vez: tampoco avisa doble', async () => {
    await telefono(['P-1']);
    pedidos['P-1'] = { status: 'aceptado' };
    await Promise.all(Array.from({ length: 10 }, () => evento('order.aceptado')));
    assert.equal(mandados.length, 1);
  });

  test('lo que ya estaba viendo no se le avisa', async () => {
    pedidos['P-1'] = { status: 'aceptado' };
    await telefono(['P-1']);
    await evento('order.aceptado');
    assert.equal(mandados.length, 0);
  });

  test('con NexoPOS o Expo caídos no se pierde: sale cuando vuelven', async () => {
    await telefono(['P-1']);
    pedidos['P-1'] = { status: 'listo' };
    nexoposCaido = true;
    assert.equal(await evento('order.listo'), 200);
    nexoposCaido = false;
    expo = 'caido';
    await cartero.trabajar();
    assert.equal(mandados.length, 0);
    expo = 'anda';
    await cartero.trabajar();
    await cartero.trabajar();
    assert.equal(mandados.length, 1);
  });

  test('uno que falla no frena a los demás', async () => {
    pedidos['P-2'] = { status: 'recibido' };
    await telefono(['P-1', 'P-2']);
    pedidos['P-2'] = { status: 'listo' };
    Object.defineProperty(pedidos, 'P-1', { get: () => { throw new Error('roto'); } });
    await evento('order.listo', 'evt-roto', 'P-1');
    await evento('order.listo', 'evt-sano', 'P-2');
    assert.equal(mandados.length, 1);
  });

  test('una novedad de hace un día ya no se avisa', async () => {
    await telefono(['P-1']);
    pedidos['P-1'] = { status: 'aceptado' };
    assert.equal(await evento('order.aceptado', 'evt-ayer', 'P-1', new Date(Date.now() - 86_400_000)), 200);
    assert.equal(mandados.length, 0);
  });

  test('el pago rechazado se recibe y no avisa', async () => {
    await telefono(['P-1']);
    assert.equal(await evento('order.pago_rechazado'), 200);
    assert.equal(mandados.length, 0);
  });

  test('no se guarda nada de la persona', async () => {
    await telefono(['P-1']);
    pedidos['P-1'] = { status: 'aceptado' };
    await evento('order.aceptado');
    for (const tabla of ['devices', 'order_follows', 'webhook_events', 'notifications']) {
      const { rows } = await pool.query(`SELECT * FROM ${tabla}`);
      assert.ok(rows.length > 0, tabla);
      assert.doesNotMatch(JSON.stringify(rows), /Ana|Mitre|3534|jure/i, tabla);
    }
  });

  test('un teléfono que desinstaló la app deja de recibir', async () => {
    await telefono(['P-1']);
    pedidos['P-1'] = { status: 'aceptado' };
    expo = 'muerto';
    await evento('order.aceptado');
    expo = 'anda';
    pedidos['P-1'] = { status: 'listo' };
    await evento('order.listo');
    assert.equal(mandados.length, 1);
  });

  test('y si Expo se entera después, también', async () => {
    await telefono(['P-1']);
    pedidos['P-1'] = { status: 'aceptado' };
    await evento('order.aceptado');
    const { rows } = await pool.query("UPDATE notifications SET created_at = now() - interval '20 minutes' WHERE ticket_id IS NOT NULL RETURNING ticket_id");
    recibos = { [rows[0].ticket_id]: { status: 'error', message: 'x', details: { error: 'DeviceNotRegistered' } } };
    await cartero.mirarRecibos();
    assert.equal((await pool.query('SELECT 1 FROM devices WHERE expo_token IS NOT NULL')).rowCount, 0);
    assert.deepEqual(await base.recibosPorMirar(), []);
  });

  test('sin la clave del teléfono no se toca lo suyo', async () => {
    const t = await telefono(['P-1']);
    const otra = randomBytes(32).toString('hex');
    const cuerpo = { token: 'ExponentPushToken[ladron]', platform: 'ios' };
    assert.equal((await pedir('PUT', `/v1/devices/${t.id}`, otra, cuerpo)).status, 401);
    assert.equal((await pedir('PUT', `/v1/devices/${t.id}/orders/P-1`, otra)).status, 401);
    assert.equal((await pedir('DELETE', `/v1/devices/${t.id}`, otra)).status, 401);
    pedidos['P-1'] = { status: 'aceptado' };
    await evento('order.aceptado');
    assert.equal(mandados[0].to, t.token);
  });

  test('dejar de seguir y olvidar el teléfono', async () => {
    const a = await telefono(['P-1']);
    const b = await telefono(['P-1']);
    assert.equal((await pedir('DELETE', `/v1/devices/${a.id}/orders/P-1`, a.clave)).status, 204);
    assert.equal((await pedir('DELETE', `/v1/devices/${b.id}`, b.clave)).status, 204);
    pedidos['P-1'] = { status: 'aceptado' };
    await evento('order.aceptado');
    assert.equal(mandados.length, 0);
  });

  test('la app reinstalada no recibe doble', async () => {
    const viejo = await telefono(['P-1']);
    const nuevo = { id: randomUUID(), clave: randomBytes(32).toString('hex') };
    await pedir('PUT', `/v1/devices/${nuevo.id}`, nuevo.clave, { token: viejo.token, platform: 'ios' });
    await pedir('PUT', `/v1/devices/${nuevo.id}/orders/P-1`, nuevo.clave);
    pedidos['P-1'] = { status: 'aceptado' };
    await evento('order.aceptado');
    assert.equal(mandados.length, 1);
  });

  test('NexoPOS entra solo desde adentro y con el secreto', async () => {
    const cuerpo = { event: 'order.listo', event_id: 'e', occurred_at: new Date().toISOString(), order: { code: 'P-1' } };
    assert.equal((await pedir('POST', '/webhooks/nexopos', 'otro', cuerpo)).status, 401);
    assert.equal((await pedir('POST', '/webhooks/nexopos', SECRETO, cuerpo, { 'X-Real-IP': '1.2.3.4' })).status, 404);
    assert.equal((await pedir('POST', '/webhooks/nexopos', SECRETO, { event: 'x' })).status, 400);
    assert.equal((await pool.query('SELECT 1 FROM webhook_events')).rowCount, 0);
  });

  test('un pedido que no existe no se sigue, y un token que no es de Expo no entra', async () => {
    const t = await telefono();
    assert.equal((await pedir('PUT', `/v1/devices/${t.id}/orders/P-99`, t.clave)).status, 404);
    assert.equal((await pedir('PUT', `/v1/devices/${t.id}`, t.clave, { token: 'https://x', platform: 'ios' })).status, 400);
    assert.equal((await pedir('PUT', `/v1/devices/no-es-uuid`, t.clave, { token: t.token, platform: 'ios' })).status, 400);
  });

  test('la limpieza borra lo terminado hace un mes y deja lo de hoy', async () => {
    pedidos['P-2'] = { status: 'recibido' };
    await telefono(['P-1', 'P-2']);
    pedidos['P-1'] = { status: 'entregado' };
    await evento('order.entregado');
    assert.equal(mandados.length, 0);
    await pool.query("UPDATE order_follows SET closed_at = closed_at - interval '31 days'");
    await base.limpiar();
    const { rows } = await pool.query('SELECT order_code FROM order_follows');
    assert.deepEqual(rows, [{ order_code: 'P-2' }]);
  });
});
