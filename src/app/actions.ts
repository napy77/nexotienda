'use server';

import { cookies, headers } from 'next/headers';
import {
  sessionCookieName,
  sessionCookieOptions,
  sessionCookieValue,
} from '@/lib/session';
import { nexopos } from '@/lib/nexopos';
import { libretaDeLaSesion, pideLoginSiempre } from '@/lib/libreta';
import type { NewOrder, TownSearchHit } from '@/lib/nexopos/types';
import type { PlaceResult } from '@compartido/compra';
import { huella } from '@compartido/pedido';
import { comprar, pedirPago } from '@compartido/servidor/compra';

export async function searchTownAction(
  townSlug: string,
  query: string,
): Promise<TownSearchHit[]> {
  const result = await nexopos.searchTown(townSlug, query);
  // TODO(D12): registrar las búsquedas sin resultado — son señal de demanda para el
  // comercio, para el mayorista y para el equipo comercial de Nexo B2B.
  return result.hits;
}

/**
 * Una Server Action es un endpoint abierto: la sesión se relee acá —y no se confía en la
 * que vio la pantalla— para que una que se cortó recién no pueda comprar.
 */
export async function placeOrderAction(
  storeSlug: string,
  input: Omit<NewOrder, 'accountId'>,
): Promise<PlaceResult> {
  const r = await comprar({
    nexopos,
    quien: await libretaDeLaSesion({ id: input.storeId, slug: storeSlug }),
    input,
    pideLogin: pideLoginSiempre(),
    volverA: urlDelPedido,
  });
  if (!r.ok && r.cerrarSesion) (await cookies()).delete(sessionCookieName(storeSlug));
  return r;
}

/**
 * La URL pública del pedido, completa: Mercado Pago vuelve ahí cuando termina.
 *
 * En producción es la del subdominio —`https://jure-hnos-srl.nexotienda.app/pedido/P-…`—
 * y no la ruta interna `/s/<sub>/…`, que es una reescritura nuestra y no sale del repo.
 *
 * Si se entró sin subdominio —en desarrollo, `localhost:3000/s/supersol/…`— la ruta
 * corta no tiene cómo saber de qué tienda es y la vuelta cae en "no encontramos esta
 * tienda". Ahí se usa la ruta con el slug adentro.
 */
async function urlDelPedido(slug: string, code: string): Promise<string> {
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? '';
  const proto = h.get('x-forwarded-proto') ?? (host.includes('localhost') ? 'http' : 'https');
  const enSuSubdominio = host.toLowerCase().startsWith(`${slug.toLowerCase()}.`);
  const ruta = enSuSubdominio ? '' : `/s/${encodeURIComponent(slug)}`;
  return `${proto}://${host}${ruta}/pedido/${encodeURIComponent(code)}`;
}

export async function reintentarPagoAction(slug: string, code: string) {
  return pedirPago(nexopos, code, await urlDelPedido(slug, code));
}

/**
 * El latido del pedido: lo mínimo para saber si algo cambió.
 *
 * La pantalla de seguimiento la consulta cada tanto. Devuelve una huella y no el
 * pedido entero a propósito — esto se llama muchas veces por pedido y lo caro es
 * rearmar la página, no preguntar. Solo cuando la huella cambia se refresca.
 *
 * Es un parche hasta que NexoPOS mande los webhooks que les pedimos: ellos saben
 * cuándo el comerciante toca el botón, nosotros solo podemos preguntar.
 */
export async function orderPulseAction(code: string): Promise<string | null> {
  try {
    const order = await nexopos.getOrder(code);
    if (!order) return null;
    return huella(order);
  } catch (e) {
    // Que la API esté caída no es noticia para el que está esperando su pizza: la
    // pantalla se queda como está y se vuelve a preguntar en el próximo turno.
    console.error('[nexotienda] orderPulse falló', e);
    return null;
  }
}

/**
 * Traer productos sueltos por id.
 *
 * Lo usa la estantería de "lo que solés llevar", que sabe qué ids quiere recién en
 * el navegador —el historial vive ahí—. Se acota a lo que esa estantería puede
 * mostrar: es un endpoint abierto y no hay razón para que sirva de volcador del
 * catálogo.
 */
export async function productsByIdAction(storeId: string, ids: string[]) {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  try {
    // El orden lo respeta el port: lo último comprado va primero.
    return await nexopos.productsByIds(storeId, ids.slice(0, 24));
  } catch (e) {
    console.error('[nexotienda] productsById falló', e);
    return [];
  }
}

// ---------------------------------------------------------------------------
// Abrir la libreta en una pantalla que no es la del teléfono
// ---------------------------------------------------------------------------

/**
 * Empareja la pantalla grande con la app.
 *
 * El `requestId` **queda en una cookie `httpOnly` de este navegador y no vuelve al
 * cliente**. Es lo que ata la aprobación a esta pantalla: aunque alguien apruebe un
 * pedido que no es suyo, solo el navegador que lo abrió puede canjearlo. Sin eso, un
 * código dictado por teléfono le abriría la libreta a cualquiera.
 */
export async function abrirEmparejamientoAction(storeId: string, storeSlug: string) {
  /*
    Una descripción corta de quién pide, para la pantalla de confirmación de la app.

    **No es prueba de nada** —en el ataque el que abre el pedido es el atacante, así
    que esta cadena la escribe él y puede poner "tu iPhone"— y así se lo dijimos a los
    dos equipos. Sirve en el caso honesto: "sí, es mi compu". La defensa es el nombre
    del comercio, que ClubPay deduce de la clave, y la pregunta.
  */
  const ua = (await headers()).get('user-agent') ?? '';
  const navegador = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : null;
  const aparato = /Mobile|Android|iPhone/.test(ua) ? 'un teléfono' : 'una computadora';
  const pista = navegador ? `${aparato} con ${navegador}` : aparato;

  const par = await nexopos.openPairing(storeId, pista);
  if (!par) return null;

  const jar = await cookies();
  jar.set(`nt_par_${storeSlug}`, par.requestId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 5 * 60,
  });

  // El requestId no se devuelve: la pantalla solo necesita mostrar el código.
  return { code: par.code, expiresAt: par.expiresAt };
}

/**
 * ¿Ya lo aprobaron? Si sí, canjea el token y abre la libreta acá.
 *
 * Termina en el **mismo canje** que el handoff desde la app. Una segunda forma de
 * abrir sesión sería una segunda superficie que auditar, y esta es la parte del
 * sistema donde eso menos conviene.
 */
export async function consultarEmparejamientoAction(
  storeId: string,
  storeSlug: string,
): Promise<'pendiente' | 'listo' | 'vencido'> {
  const jar = await cookies();
  const requestId = jar.get(`nt_par_${storeSlug}`)?.value;
  if (!requestId) return 'vencido';

  const r = await nexopos.pollPairing(storeId, requestId);
  if (r.status !== 'listo') return r.status;

  const sesion = await nexopos.redeemLinkToken(r.token, storeId);
  if (!sesion || sesion.storeId !== storeId) return 'vencido';

  jar.set(
    sessionCookieName(storeSlug),
    sessionCookieValue({
      accountId: sesion.accountId,
      storeId: sesion.storeId,
      displayName: sesion.displayName,
      linkedAt: sesion.linkedAt,
    }),
    sessionCookieOptions,
  );
  jar.delete(`nt_par_${storeSlug}`);
  return 'listo';
}
