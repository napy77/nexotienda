import { nexopos } from '@/lib/nexopos';
import { getSesion } from '@/lib/session';
import type { Store } from '@/lib/nexopos/types';
import type { Libreta } from '@compartido/compra';
import { libretaDe } from '@compartido/servidor/compra';

export type { Libreta };

/**
 * ¿La tienda pide entrar con ClubPay en **toda** compra, se pague como se pague? (DEC-018)
 *
 * Es un interruptor y no el comportamiento fijo porque depende de NexoPOS: hasta que
 * tenga la clave de identidad de ClubPay, en un comercio sin ClubPay no se puede entrar,
 * y pedirlo ahí sería dejar de vender. Se lee en cada pedido; no hace falta recompilar.
 */
export function pideLoginSiempre(): boolean {
  return process.env.TIENDA_PIDE_LOGIN === 'on';
}

/** La cuenta de quien está mirando, si la sesión todavía vale. Ver `libretaDe`. */
export async function libretaDeLaSesion(store: Pick<Store, 'id' | 'slug'>): Promise<Libreta> {
  const { sesion, invalida } = await getSesion(store);
  if (!sesion) return { account: null, displayName: null, caduca: invalida };
  return libretaDe(nexopos, store, sesion);
}
