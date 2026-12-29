/**
 * El cliente de compra de nuestra API. Lo usa la app: la web compra por sus propias
 * acciones, que terminan en las mismas reglas (`compartido/servidor/compra.ts`).
 *
 * Donde pide `sesion` va la de **ese** comercio, o nada si no entró.
 */
import type { CuentaEnTienda, OrderPublica, PlaceResult } from '../compra';
import type { NewOrder, OrderPage } from '../nexopos/types';
import { ApiError } from './cliente';

const e = encodeURIComponent;

export type PedidoNuevo = Omit<NewOrder, 'accountId' | 'storeId'>;

export function clienteCompra(base: string) {
  async function llamar(path: string, sesion: string | null, cuerpo?: object) {
    const res = await fetch(`${base}/v1${path}`, {
      method: cuerpo ? 'POST' : 'GET',
      headers: {
        Accept: 'application/json',
        ...(cuerpo && { 'Content-Type': 'application/json' }),
        ...(sesion && { Authorization: `Bearer ${sesion}` }),
      },
      cache: 'no-store',
      body: cuerpo && JSON.stringify(cuerpo),
    });
    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    return { res, json, code: typeof json?.code === 'string' ? json.code : null };
  }

  async function pedir<T>(path: string, sesion: string | null, cuerpo?: object): Promise<T> {
    const { res, json, code } = await llamar(path, sesion, cuerpo);
    if (!res.ok || !json) throw new ApiError(res.status, code, path);
    return json as T;
  }

  return {
    cuenta: (slug: string, sesion: string | null) =>
      pedir<CuentaEnTienda>(`/stores/${e(slug)}/account`, sesion),

    /** Con lo que trajo un ingreso que empezó en la app, o con el token de «Ir a la tienda». */
    abrirSesion: (slug: string, prueba: { codigo: string; secreto: string } | { token: string }) =>
      pedir<{ sesion: string; displayName: string }>(`/stores/${e(slug)}/session`, null, prueba),

    /** Un rechazo es una respuesta: viene con qué hacer. Lo demás se lanza. */
    async comprar(slug: string, sesion: string | null, pedido: PedidoNuevo): Promise<PlaceResult> {
      const path = `/stores/${e(slug)}/orders`;
      const { res, json, code } = await llamar(path, sesion, pedido);
      if (json && (res.ok || code === 'pedido_rechazado')) return json as PlaceResult;
      throw new ApiError(res.status, code, path);
    },

    misPedidos: (slug: string, sesion: string, cursor?: string) =>
      pedir<OrderPage>(`/stores/${e(slug)}/orders${cursor ? `?cursor=${e(cursor)}` : ''}`, sesion),

    async pedido(code: string): Promise<OrderPublica | null> {
      const path = `/orders/${e(code)}`;
      const r = await llamar(path, null);
      if (r.res.ok && r.json) return r.json as unknown as OrderPublica;
      if (r.code === 'no_existe') return null;
      throw new ApiError(r.res.status, r.code, path);
    },

    /** El link de Mercado Pago. Ya pagado no es un error: se muestra el pedido. */
    async pagar(
      code: string,
    ): Promise<{ ok: true; checkoutUrl: string } | { ok: false; yaPagado: boolean; error: string }> {
      const path = `/orders/${e(code)}/checkout`;
      const r = await llamar(path, null, {});
      if (r.res.ok && typeof r.json?.checkoutUrl === 'string') {
        return { ok: true, checkoutUrl: r.json.checkoutUrl };
      }
      if (r.res.status === 409 && typeof r.json?.error === 'string') {
        return { ok: false, yaPagado: r.code === 'ya_pagado', error: r.json.error };
      }
      throw new ApiError(r.res.status, r.code, path);
    },
  };
}
