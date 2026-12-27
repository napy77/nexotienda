import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import type { Store } from '@/lib/nexopos/types';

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
const DIAS = 30;

export interface Sesion {
  accountId: string;
  /** De qué comercio es la cuenta. Una sesión de uno no abre la de otro. */
  storeId: string;
  displayName: string;
  /** El `linkedAt` que tenía el vínculo cuando se abrió la sesión. Ver `libreta.ts`. */
  linkedAt?: string;
}

export function sessionCookieName(storeSlug: string): string {
  return `nt_lib_${storeSlug}`;
}

/**
 * La clave con que se firma la sesión.
 *
 * Se **deriva** de la clave de `cuentas` en vez de pedir una variable nueva: es la que
 * protege los mismos datos, y sin ella la libreta no funciona igual. Así no existe el
 * despliegue al que le falta la variable. Rotar esa clave cierra todas las sesiones.
 *
 * Sin `NEXOPOS_API_URL` la tienda corre con datos inventados y no hay nada que
 * proteger. Con la API real y sin clave devuelve `null`, y ninguna sesión vale.
 */
function claveDeFirma(): Buffer | null {
  const base = process.env.NEXOPOS_API_URL ? process.env.NEXOPOS_KEY_CUENTAS : 'fixtures';
  if (!base) return null;
  return Buffer.from(hkdfSync('sha256', base, 'nexotienda', 'sesion-de-libreta', 32));
}

function firmar(cuerpo: string, clave: Buffer): Buffer {
  return createHmac('sha256', clave).update(cuerpo).digest();
}

/**
 * Todo en una cookie y no en tres.
 *
 * Una persona puede tener libreta en el almacén, la ferretería y la rotisería; con
 * una cookie por dato serían nueve cabeceras viajando en cada imagen de producto.
 *
 * Va `<JSON en base64url>.<firma>`. No está cifrado: lo de adentro no es secreto para
 * quien la tiene. Pero **la firma es obligatoria**: `httpOnly` impide que la lea un
 * script, no que alguien mande la que quiera, y el `accountId` es correlativo. El
 * vencimiento va adentro porque el `maxAge` lo aplica el navegador, no nosotros.
 */
function empaquetar(s: Sesion): string {
  const clave = claveDeFirma();
  if (!clave) throw new Error('Falta NEXOPOS_KEY_CUENTAS: no se puede firmar la sesión.');
  const exp = Date.now() + DIAS * 24 * 60 * 60 * 1000;
  const cuerpo = Buffer.from(JSON.stringify({ ...s, exp }), 'utf8').toString('base64url');
  return `${cuerpo}.${firmar(cuerpo, clave).toString('base64url')}`;
}

function desempaquetar(raw: string, storeId: string): Sesion | null {
  const clave = claveDeFirma();
  if (!clave) return null;
  const [cuerpo, firma, ...resto] = raw.split('.');
  if (!cuerpo || !firma || resto.length) return null;

  // La firma antes que el contenido: lo que no firmamos nosotros no se interpreta.
  const esperada = firmar(cuerpo, clave);
  const recibida = Buffer.from(firma, 'base64url');
  if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) return null;

  try {
    const s = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8'));
    if (typeof s?.accountId !== 'string' || s.storeId !== storeId) return null;
    if (typeof s.exp !== 'number' || s.exp <= Date.now()) return null;
    return {
      accountId: s.accountId,
      storeId: s.storeId,
      displayName: s.displayName ?? '',
      linkedAt: s.linkedAt,
    };
  } catch {
    return null;
  }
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
  const sesion = desempaquetar(raw, store.id);
  return { sesion, invalida: !sesion };
}

export const sessionCookieOptions = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  path: '/',
  maxAge: DIAS * 24 * 60 * 60,
};

export function sessionCookieValue(s: Sesion): string {
  return empaquetar(s);
}
