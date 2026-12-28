import * as Crypto from 'expo-crypto';
import { borrar, claveComprados, claveIntento, guardar, leer } from './guardado';

/** La misma que la web (`src/lib/intento.ts`): apretar de nuevo no crea otro pedido. */
const VIDA = 60 * 60_000;

export async function claveDelIntento(slug: string): Promise<string> {
  const v = await leer<{ clave: string; t: number }>(claveIntento(slug));
  if (typeof v?.clave === 'string' && Date.now() - v.t < VIDA) return v.clave;
  const clave = Crypto.randomUUID();
  guardar(claveIntento(slug), { clave, t: Date.now() });
  return clave;
}

/** Recién cuando el pedido entró. Un rechazo no la gasta. */
export const cerrarIntento = (slug: string) => borrar(claveIntento(slug));

const TOPE = 24;

/** Lo último comprado va adelante: lo de esta semana pesa más que lo de marzo. */
export async function anotarComprados(slug: string, ids: string[]) {
  const previos = (await leer<string[]>(claveComprados(slug))) ?? [];
  guardar(claveComprados(slug), [...ids, ...previos.filter((x) => !ids.includes(x))].slice(0, TOPE));
}
