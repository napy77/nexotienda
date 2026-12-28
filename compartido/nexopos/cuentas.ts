/**
 * Los pedidos y las cuentas de NexoPOS. Los usan la web y nuestra API.
 *
 * Es la parte que escribe y la que sabe de personas: va con otras dos claves que el
 * catálogo, y las dos viven solo del lado del servidor.
 */
import { llamar, NexoPosError } from './http';
import type {
  LinkSession,
  MerchantAccount,
  NewOrder,
  NexoPosPort,
  Order,
  OrderPage,
  Pairing,
  PairingStatus,
} from './types';

// ---------------------------------------------------------------------------
// Traducción del cable al dominio
// ---------------------------------------------------------------------------

/**
 * La cuenta como la manda NexoPOS.
 *
 * Los nombres no son los del dominio —`paused` contra `creditPaused`,
 * `onlineEnabled` contra `onlineCreditEnabled`— y acá es donde se traducen, que es
 * para lo que existe un adapter. Se aceptan los dos por si queda alguna versión
 * anterior dando vueltas.
 */
interface AccountWire {
  accountId: string;
  storeId: string;
  displayName?: string;
  phone?: string | null;
  email?: string | null;
  storeName?: string;
  storeSlug?: string;
  balanceCents?: number;
  limitCents?: number | null;
  availableCents?: number | null;
  paused?: boolean;
  creditPaused?: boolean;
  onlineEnabled?: boolean;
  onlineCreditEnabled?: boolean;
  closingDay?: number;
  dueDay?: number;
  currentPeriod?: { from: string; to: string; dueDate?: string };
  linkedAt?: string;
  creditEnabled?: boolean;
}

function mapAccount(w: AccountWire): MerchantAccount {
  return {
    accountId: w.accountId,
    storeId: w.storeId,
    displayName: w.displayName,
    // Vacío o en blanco es que no hay: no se precarga nada (P6).
    phone: w.phone?.trim() || undefined,
    email: w.email?.trim().toLowerCase() || undefined,
    storeName: w.storeName ?? '',
    storeSlug: w.storeSlug ?? '',
    // `null` es sin límite, que es el default y el caso más común: así funciona el
    // cuaderno. Mostrar 0 sería exactamente al revés de la verdad, y `?? null`
    // —en vez de `?? 0`— es lo que lo garantiza cuando el campo no viene.
    availableCents: w.availableCents ?? null,
    balanceCents: w.balanceCents,
    closingDay: w.closingDay,
    dueDay: w.dueDay,
    currentPeriod: w.currentPeriod,
    creditPaused: w.creditPaused ?? w.paused ?? false,
    onlineCreditEnabled: w.onlineCreditEnabled ?? w.onlineEnabled ?? false,
    linkedAt: w.linkedAt,
    // Ausente es `true`: hasta el CR-0003 toda cuenta canjeable era una libreta
    // abierta en el mostrador, y una versión de NexoPOS sin el campo no puede
    // apagarle la libreta a nadie.
    creditEnabled: w.creditEnabled ?? true,
  };
}

export type CuentasPort = Pick<
  NexoPosPort,
  | 'redeemLinkToken'
  | 'openPairing'
  | 'pollPairing'
  | 'createOrder'
  | 'getOrder'
  | 'createCheckout'
  | 'getAccount'
  | 'listOrders'
>;

export function cuentasDeNexoPos({
  base,
  clavePedidos,
  claveCuentas,
  esperaMs,
}: {
  base: string;
  /** Funciones y no textos: la falta de una clave se descubre al usarla, no al arrancar. */
  clavePedidos: () => string;
  claveCuentas: () => string;
  esperaMs?: number;
}): CuentasPort {
  const pedidos = <T>(path: string, init?: RequestInit) =>
    llamar<T>({ base, clave: clavePedidos(), esperaMs }, path, init);
  const cuentas = <T>(path: string, init?: RequestInit) =>
    llamar<T>({ base, clave: claveCuentas(), esperaMs }, path, init);

  return {
    async redeemLinkToken(token, storeId) {
      try {
        /*
          El `storeId` va en el **pedido** y no solo en la respuesta.

          El token no dice de qué comercio es —por eso mismo ClubPay puede validarlo
          contra la clave del comercio— así que NexoPOS necesita saber a quién
          preguntarle. Nosotros siempre lo sabemos: el canje ocurre en
          `jure.nexotienda.app` y no hay ambigüedad posible.

          Y ahí se resuelve la verificación cruzada: si el token es de Jure y lo
          canjeamos diciendo "tienda de Delfín", ClubPay lo valida contra la clave de
          Delfín y no coincide.
        */
        const r = await cuentas<LinkSession | null>('/v1/cuentas/canjear', {
          method: 'POST',
          body: JSON.stringify({ token, storeId }),
        });
        if (!r?.accountId || !r.storeId) return null;
        return {
          accountId: r.accountId,
          storeId: r.storeId,
          displayName: r.displayName ?? '',
          linkedAt: r.linkedAt,
        };
      } catch (e) {
        // Un token vencido es un 4xx y es un caso normal —dos minutos pasan rápido—,
        // no una falla que haya que gritar. El que llega con uno viejo ve la pantalla
        // de "volvé a entrar desde ClubPay", no un error del servidor.
        console.error('[nexotienda] canje de token falló', e);
        return null;
      }
    },

    async openPairing(storeId, clientHint) {
      try {
        // ClubPay nombra los campos en snake_case y NexoPOS traduce. Se aceptan las dos
        // formas: si alguna vez pasan derecho, no se cae la pantalla por un guion bajo.
        type Wire = Partial<Pairing> & {
          request_id?: string;
          expires_at?: string;
        };
        const r = await cuentas<Wire | null>('/v1/cuentas/emparejar', {
          method: 'POST',
          body: JSON.stringify({ storeId, clientHint }),
        });
        const requestId = r?.requestId ?? r?.request_id;
        if (!requestId || !r?.code) {
          /*
            Un 404 se traduce a `null` más arriba, y eso es correcto para un recurso que
            no está — pero para un endpoint que **todavía no existe** convierte la falla
            en silencio: la pantalla degrada bien y no queda rastro de por qué. Que esta
            línea esté es la diferencia entre mirar un log y adivinar.
          */
          console.error(
            '[nexotienda] /v1/cuentas/emparejar no devolvió un pedido válido. ' +
              '¿Está construido del lado de NexoPOS y encadenado contra ClubPay?',
            r,
          );
          return null;
        }
        return { requestId, code: r.code, expiresAt: r.expiresAt ?? r.expires_at ?? '' };
      } catch (e) {
        // Que no exista todavía no es un error que mostrar: la pantalla ofrece el
        // camino por el teléfono, que siempre funciona.
        console.error('[nexotienda] no se pudo abrir el emparejamiento', e);
        return null;
      }
    },

    async pollPairing(storeId, requestId) {
      try {
        const r = await cuentas<PairingStatus>(
          `/v1/cuentas/emparejar/${encodeURIComponent(requestId)}?storeId=${encodeURIComponent(storeId)}`,
        );
        if (!r?.status) {
          // Mismo caso que arriba: sin esto, un endpoint inexistente se ve igual que
          // una persona que todavía no confirmó, y la pantalla espera para siempre.
          console.error(
            '[nexotienda] /v1/cuentas/emparejar/:id no devolvió estado. ' +
              '¿Está construido del lado de NexoPOS?',
          );
          return { status: 'vencido' };
        }
        return r.status === 'listo' || r.status === 'vencido' ? r : { status: 'pendiente' };
      } catch (e) {
        // Un error de red en un sondeo no es que se venció: se vuelve a preguntar.
        console.error('[nexotienda] fallo al consultar el emparejamiento', e);
        return { status: 'pendiente' };
      }
    },

    // --- pedidos: escribe, pero no llega a ninguna cuenta ---
    createOrder: (order: NewOrder) =>
      pedidos<Order>('/v1/orders', { method: 'POST', body: JSON.stringify(order) }),
    getOrder: (code) => pedidos<Order | null>(`/v1/orders/${encodeURIComponent(code)}`),

    async createCheckout(code, returnUrl) {
      try {
        const r = await pedidos<{ checkoutUrl?: string; expiresAt?: string } | null>(
          `/v1/orders/${encodeURIComponent(code)}/checkout`,
          { method: 'POST', body: JSON.stringify({ returnUrl }) },
        );
        if (!r?.checkoutUrl) {
          console.error('[nexotienda] /checkout no devolvió un link', r);
          return { ok: false, motivo: 'reintentar', mensaje: null };
        }
        return { ok: true, checkoutUrl: r.checkoutUrl, expiresAt: r.expiresAt };
      } catch (e) {
        console.error('[nexotienda] /checkout falló', e);
        if (!(e instanceof NexoPosError)) return { ok: false, motivo: 'reintentar', mensaje: null };

        switch (e.code) {
          // Muchas veces se pagó con un link anterior abierto en otra pestaña: no es un
          // error, es mostrarle el pedido.
          case 'ya_pagado':
            return { ok: false, motivo: 'ya_pagado', mensaje: e.mensaje };
          // No se pudo dar de baja el link anterior. Es transitorio: que reintente.
          case 'link_anterior_vivo':
            return { ok: false, motivo: 'reintentar', mensaje: e.mensaje };
          // mp_no_disponible, no_es_mercadopago, pedido_cancelado, o sin `code`: no hay
          // nada que decidir, se muestra el mensaje tal cual.
          default:
            return { ok: false, motivo: 'no_disponible', mensaje: e.mensaje };
        }
      }
    },

    // --- cuentas: además de la clave, piden la sesión del token de ClubPay ---
    async getAccount(storeId, accountId) {
      const w = await cuentas<AccountWire | null>(
        `/v1/cuentas/${encodeURIComponent(accountId)}?storeId=${encodeURIComponent(storeId)}`,
      );
      return w?.accountId ? mapAccount(w) : null;
    },

    async listOrders(storeId, accountId, cursor) {
      const qs = new URLSearchParams({ storeId, limit: '20' });
      if (cursor) qs.set('cursor', cursor);
      const r = await cuentas<Partial<OrderPage> | null>(
        `/v1/cuentas/${encodeURIComponent(accountId)}/pedidos?${qs.toString()}`,
      );
      return { items: Array.isArray(r?.items) ? r.items : [], nextCursor: r?.nextCursor ?? null };
    },
  };
}
