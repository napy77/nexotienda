import { createHash, timingSafeEqual } from 'node:crypto';
import express, { type Request, type RequestHandler, type Router } from 'express';
import type { Order } from '../../../compartido/nexopos/types';
import { noExiste, Rechazo } from '../errores';
import { freno, ipDeAfuera } from '../freno';
import type { Avisador } from './avisador';
import type { BaseDeAvisos } from './base';
import { terminado } from './texto';

export interface OpcionesDeAvisos {
  base: BaseDeAvisos;
  avisador: Pick<Avisador, 'trabajar'>;
  getOrder: (code: string) => Promise<Order | null>;
  /** El que manda NexoPOS en cada aviso. */
  secreto: string;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const CODIGO = /^[A-Za-z0-9-]{1,40}$/;
const TOKEN_DE_EXPO = /^Expo(nent)?PushToken\[[^\]\s]{1,200}\]$/;

const sha = (v: string) => createHash('sha256').update(v).digest();
const portador = (req: Request) => /^Bearer (.+)$/.exec(req.get('authorization') ?? '')?.[1] ?? '';
const malHecho = () => new Rechazo(400, 'pedido_invalido', 'Ese pedido está mal armado.');

/** Si lo que falla es la base, no es culpa del comercio, y se dice distinto. */
const conBase =
  (f: (req: Request, res: express.Response) => Promise<void>): RequestHandler =>
  async (req, res) => {
    try {
      await f(req, res);
    } catch (e) {
      if (e instanceof Rechazo) throw e;
      console.error(`[nexotienda-api] ${req.method} de avisos falló`, e);
      throw new Rechazo(503, 'avisos_no_responden', 'No pudimos guardar los avisos. Probá en un rato.');
    }
  };

/** Los teléfonos: alta, y qué pedidos siguen. */
export function rutasDeAvisos({ base, getOrder }: OpcionesDeAvisos): Router {
  const r = express.Router();
  r.use('/devices', express.json({ limit: '4kb' }), freno(60));

  function telefono(req: Request) {
    const id = String(req.params.device ?? '').toLowerCase();
    const clave = portador(req);
    if (!UUID.test(id) || clave.length < 32 || clave.length > 200) throw malHecho();
    return { id, secretHash: sha(clave).toString('hex') };
  }
  const ajeno = () => new Rechazo(401, 'telefono_desconocido', 'Ese teléfono no está anotado.');

  async function elSuyo(req: Request): Promise<string> {
    const t = telefono(req);
    if (!(await base.esElTelefono(t.id, t.secretHash))) throw ajeno();
    return t.id;
  }

  function codigo(req: Request): string {
    const code = String(req.params.code ?? '');
    if (!CODIGO.test(code)) throw noExiste('ese pedido');
    return code;
  }

  r.put(
    '/devices/:device',
    conBase(async (req, res) => {
      const t = telefono(req);
      const { token, platform, version } = (req.body ?? {}) as Record<string, unknown>;
      if (typeof token !== 'string' || !TOKEN_DE_EXPO.test(token)) throw malHecho();
      if (platform !== 'ios' && platform !== 'android') throw malHecho();
      const v = typeof version === 'string' ? version.slice(0, 20) : null;
      if (!(await base.anotarTelefono({ ...t, token, platform, version: v }))) throw ajeno();
      res.status(204).end();
    }),
  );

  r.delete(
    '/devices/:device',
    conBase(async (req, res) => {
      await base.olvidarTelefono(await elSuyo(req));
      res.status(204).end();
    }),
  );

  r.put(
    '/devices/:device/orders/:code',
    conBase(async (req, res) => {
      const id = await elSuyo(req);
      const code = codigo(req);
      const o = await getOrder(code).catch((e: unknown) => {
        console.error('[nexotienda-api] no se pudo mirar el pedido a seguir', e);
        throw new Rechazo(502, 'nexopos_no_responde', 'No pudimos consultar al comercio. Probá en un momento.');
      });
      if (!o) throw noExiste('ese pedido');
      if (!terminado(o)) await base.seguir(id, code, o.status);
      res.status(204).end();
    }),
  );

  r.delete(
    '/devices/:device/orders/:code',
    conBase(async (req, res) => {
      await base.dejarDeSeguir(await elSuyo(req), codigo(req));
      res.status(204).end();
    }),
  );

  return r;
}

/** De los ocho eventos, los que cambian el estado del pedido. Los del pago se anotan y nada más. */
const DE_ESTADO = new Set([
  'order.aceptado',
  'order.listo',
  'order.en_camino',
  'order.entregado',
  'order.cancelado',
]);

/**
 * Lo que manda NexoPOS cuando cambia un pedido.
 *
 * Corre en este mismo servidor: **desde internet no se contesta**. El cuerpo trae el contacto y
 * la dirección de la persona, y así no salen de la máquina.
 */
export function recibirDeNexoPos({ base, avisador, secreto }: OpcionesDeAvisos): Router {
  const r = express.Router();
  r.use((req, _res, next) => {
    if (ipDeAfuera(req)) throw new Rechazo(404, 'ruta_desconocida', 'Esa dirección no existe.');
    if (!timingSafeEqual(sha(portador(req)), sha(secreto))) {
      throw new Rechazo(401, 'secreto_invalido', 'El secreto no es el que esperamos.');
    }
    next();
  });
  // Trae el pedido entero, con todos sus renglones.
  r.post(
    '/',
    express.json({ limit: '1mb' }),
    conBase(async (req, res) => {
      const { event_id: id, event, occurred_at, order } = (req.body ?? {}) as Record<string, any>;
      const occurredAt = new Date(occurred_at);
      const code: unknown = order?.code;
      if (typeof id !== 'string' || !id || id.length > 100 || typeof event !== 'string') throw malHecho();
      if (typeof code !== 'string' || !CODIGO.test(code) || Number.isNaN(occurredAt.getTime())) throw malHecho();
      await base.anotarEvento({ id, event: event.slice(0, 60), code, occurredAt }, DE_ESTADO.has(event));
      res.json({ ok: true });
      // Primero se contesta: NexoPOS espera diez segundos y lo que tarde de más lo reintenta.
      void avisador.trabajar();
    }),
  );
  return r;
}
