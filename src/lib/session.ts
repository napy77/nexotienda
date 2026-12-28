import { cookies } from 'next/headers';
import type { Store } from '@/lib/nexopos/types';
import { DIAS, selladoCon, type Sesion } from '@compartido/servidor/sesion';

export type { Sesion };

/**
 * Quién está comprando.
 *
 * El caso normal es **nadie**: alguien entra a `supersol.nexotienda.app`, pone dos
 * paquetes de harina en el changuito y paga al recibirlos. Sin cuenta, sin ClubPay,
 * sin identificarse. Esa es la venta que va a ser la mayoría.
 *
 * ---
 *
 * **Acá no existe estar logueado, y no es una carencia: es P3 metido en el frasco.**
 *
 * La cookie es por comercio —`nt_lib_jure`— así que no hay, en ningún lado del
 * sistema, un estado que diga "esta persona es Germán Yovan". Hay, como mucho, "en
 * esta tienda está abierta la libreta `CLI-4231`". La sesión en el almacén no es la
 * misma identidad que en la ferretería, y no hay ninguna clave que las una.
 *
 * Por eso NexoTienda **nunca autentica a nadie**. Recibe una prueba que emitió
 * ClubPay, la canjea del lado del servidor y abre una libreta. No hay contraseñas, no
 * hay recuperación de cuenta, no hay usuarios. Un login propio sería una segunda
 * identidad que tendría que coincidir con la de ClubPay, y el uno por ciento en que
 * no coincidan es alguien viendo la deuda de otro.
 *
 * La libreta se sigue autorizando en el mostrador, con el cliente presente y con DNI
 * (D23). Esto es solo la llave de la puerta, no el permiso.
 */

/**
 * Sin `NEXOPOS_API_URL` la tienda corre con datos inventados y no hay nada que proteger.
 * Con la API real y sin clave, ninguna sesión vale.
 */
export const sellado = selladoCon(
  process.env.NEXOPOS_API_URL ? process.env.NEXOPOS_KEY_CUENTAS : 'fixtures',
);

export function sessionCookieName(storeSlug: string): string {
  return `nt_lib_${storeSlug}`;
}

/**
 * `invalida`: hay una cookie, pero no vale —vencida, de otro comercio, sin firma o con
 * una que no es nuestra—. Se distingue de no tener ninguna para poder decirle a la
 * persona que vuelva a entrar, en vez de que su libreta desaparezca sin explicación.
 */
export async function getSesion(
  store: Pick<Store, 'id' | 'slug'>,
): Promise<{ sesion: Sesion | null; invalida: boolean }> {
  const jar = await cookies();
  const raw = jar.get(sessionCookieName(store.slug))?.value;
  if (!raw) return { sesion: null, invalida: false };
  const sesion = sellado.leerSesion(raw, store.id);
  return { sesion, invalida: !sesion };
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: DIAS * 24 * 60 * 60,
};

/**
 * Todo en una cookie y no en tres: una persona puede tener libreta en el almacén, la
 * ferretería y la rotisería, y viajan en cada imagen de producto.
 */
export function sessionCookieValue(s: Sesion): string {
  return sellado.firmarSesion(s);
}
