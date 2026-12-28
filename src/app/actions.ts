'use server';

import { cookies, headers } from 'next/headers';
import {
  sessionCookieName,
  sessionCookieOptions,
  sessionCookieValue,
} from '@/lib/session';
import { nexopos } from '@/lib/nexopos';
import { libretaDeLaSesion, pideLoginSiempre } from '@/lib/libreta';
import { validacionPara, type Validacion } from '@/lib/identidad';
import { NexoPosError } from '@/lib/nexopos/client';
import type { NewOrder, TownSearchHit } from '@/lib/nexopos/types';
import { money } from '@/lib/format';

export async function searchTownAction(
  townSlug: string,
  query: string,
): Promise<TownSearchHit[]> {
  const result = await nexopos.searchTown(townSlug, query);
  // TODO(D12): registrar las búsquedas sin resultado — son señal de demanda para el
  // comercio, para el mayorista y para el equipo comercial de Nexo B2B.
  return result.hits;
}

type PlaceResult =
  | { ok: true; code: string; checkoutUrl?: string }
  /**
   * `corregible`: el comprador lo arregla ahí mismo —elegir otro medio de pago,
   * sacar productos—. Lo demás es una falla que no puede resolver y necesita la
   * salida de hablar con el comercio. Las dos se muestran distinto.
   *
   * `identificarse`: lo que lo arregla es entrar con ClubPay. La pantalla ofrece el
   * botón al lado del mensaje.
   *
   * `validar`: lo que lo arregla es validar el correo o el celular. Trae la frase que
   * dice qué gana la persona con eso.
   *
   * `yaEntro`: el código del pedido que sí había entrado en un intento anterior.
   */
  | {
      ok: false;
      error: string;
      corregible?: boolean;
      identificarse?: boolean;
      validar?: { paso: Validacion; oferta: string };
      yaEntro?: string;
    };

/**
 * La salida que se ofrece cuando el pedido supera lo que el comercio acepta para el
 * nivel de la persona. Los topes son los que mandó NexoPOS para **ese** nivel; el que no
 * vino no se menciona (P6).
 */
function ofertaDeValidar(e: NexoPosError): { paso: Validacion; oferta: string } | undefined {
  const paso = validacionPara(e.dato('requiredLevel'));
  if (!paso) return undefined;
  const que = `Validá tu ${paso}`;
  const monto = e.dato('requiredLevelMaxTotalCents');
  const items = e.dato('requiredLevelMaxItems');
  if (e.code === 'excede_tope_monto' && monto !== null) {
    return { paso, oferta: `${que} y podés pedir hasta ${money(monto)}.` };
  }
  if (e.code === 'excede_tope_productos' && items !== null) {
    return { paso, oferta: `${que} y podés pedir hasta ${items} productos distintos.` };
  }
  return { paso, oferta: `${que} y podés hacer este pedido.` };
}

/**
 * Los rechazos del CR-0003, por `code` y nunca por el texto.
 *
 * Los textos nuestros no ofrecen Mercado Pago: acá no sabemos si este comercio lo
 * toma. Eso lo agrega la pantalla, que sí lo sabe.
 *
 * El mensaje de NexoPOS va primero —es para el comprador y ellos lo pueden mejorar
 * sin pedirnos nada—; el nuestro es para cuando no mandaron uno. Ninguno dice "no
 * confiamos en vos": el comercio pide algo, y se dice qué.
 */
function rechazoDeReglas(e: NexoPosError): Exclude<PlaceResult, { ok: true }> | null {
  const suyo = e.mensaje;
  switch (e.code) {
    case 'requiere_cuenta':
      return {
        ok: false,
        corregible: true,
        identificarse: true,
        error:
          suyo ??
          'Para hacer este pedido, entrá con tu cuenta de ClubPay.',
      };
    case 'nivel_insuficiente':
      return {
        ok: false,
        corregible: true,
        validar: ofertaDeValidar(e),
        error:
          suyo ??
          'Para pagar al retirar o al recibir, este comercio pide que valides tu cuenta de ClubPay.',
      };
    case 'excede_tope_monto': {
      const tope = e.dato('maxTotalCents');
      return {
        ok: false,
        corregible: true,
        validar: ofertaDeValidar(e),
        error:
          suyo ??
          (tope !== null
            ? `Para pagar al retirar o al recibir, este comercio toma pedidos de hasta ${money(tope)}. Podés sacar algo.`
            : 'Este pedido supera el monto que el comercio toma para pagar al retirar o al recibir. Podés sacar algo.'),
      };
    }
    case 'excede_tope_productos': {
      const tope = e.dato('maxItems');
      return {
        ok: false,
        corregible: true,
        validar: ofertaDeValidar(e),
        error:
          suyo ??
          (tope !== null
            ? `Para pagar al retirar o al recibir, este comercio toma pedidos de hasta ${tope} productos distintos. Podés sacar algo.`
            : 'Este pedido tiene más productos de los que el comercio toma para pagar al retirar o al recibir. Podés sacar algo.'),
      };
    }
    case 'reparto_requiere_historial':
      return {
        ok: false,
        corregible: true,
        error:
          suyo ??
          'Para pagar al recibir, este comercio pide que la primera vez lo retires en el local. Podés elegir retirarlo en el local.',
      };
    case 'libreta_no_activa':
    case 'falta_cuenta':
      return {
        ok: false,
        corregible: true,
        error: suyo ?? 'No tenés libreta habilitada en este comercio. Elegí otra forma de pago.',
      };
    // Neutro a propósito: no se le cuenta a nadie que lo bloquearon. Y no es
    // corregible: la salida es hablar con el comercio.
    case 'cuenta_bloqueada':
      return {
        ok: false,
        error: suyo ?? 'Este comercio no está tomando pedidos online de esta cuenta. Comunicate con el comercio.',
      };
    // Un intento anterior entró y la respuesta se perdió; después cambió el carrito.
    case 'clave_repetida':
      return {
        ok: false,
        corregible: true,
        yaEntro: e.texto('orderCode') ?? undefined,
        error: suyo ?? 'Ese pedido ya había entrado con otros datos. Miralo antes de hacer otro.',
      };
    default:
      return null;
  }
}

/**
 * **Quién compra sale de la sesión, nunca de lo que manda el navegador.**
 *
 * Una Server Action es un endpoint abierto: cualquiera la llama con los datos que
 * quiera. Si la cuenta viniera en el pedido, alcanzaría con escribir el número de otro
 * para anotarle una compra en la libreta. Por eso el tipo no la acepta, y si igual
 * llega se pisa. La sesión se relee acá —y no se confía en la que vio la pantalla—
 * para que una que se cortó recién no pueda comprar.
 */
export async function placeOrderAction(
  storeSlug: string,
  input: Omit<NewOrder, 'accountId'>,
): Promise<PlaceResult> {
  const { account, displayName } = await libretaDeLaSesion({
    id: input.storeId,
    slug: storeSlug,
  });
  if (input.paymentMethod === 'cuenta_corriente' && !account) {
    return {
      ok: false,
      corregible: true,
      // Con nombre y sin cuenta, la sesión vale pero NexoPOS no contestó: decirle que
      // su libreta está cerrada sería afirmar algo que no sabemos (P5).
      error: displayName
        ? 'No pudimos consultar tu libreta. Probá de nuevo en un momento, o elegí otra forma de pago.'
        : 'Tu libreta no está abierta acá. Volvé a entrar desde ClubPay, o elegí otra forma de pago.',
    };
  }

  // La pantalla ya lo pide, pero esto es un endpoint abierto: acá se decide.
  if (pideLoginSiempre() && !account) {
    return {
      ok: false,
      corregible: true,
      identificarse: !displayName,
      error: displayName
        ? 'No pudimos consultar tu cuenta. Probá de nuevo en un momento.'
        : 'Para hacer el pedido, entrá con tu cuenta de ClubPay.',
    };
  }

  let order;
  try {
    /*
      La cuenta va con cualquier forma de pago: NexoPOS la necesita para saber el nivel
      cuando el comercio pide identificarse. No depende de `orderRules.enabled`, que
      ellos prenden y apagan sin pensar en el resto. El nivel no se manda: lo averigua
      NexoPOS.
    */
    const pedido = { ...input, accountId: account?.accountId };
    try {
      order = await nexopos.createOrder(pedido);
    } catch (e) {
      // Se cortó la red: puede haber entrado o no. Con la clave se pregunta de nuevo sin
      // riesgo, porque si entró devuelve ese. Sin clave, repetir podría duplicarlo.
      if (e instanceof NexoPosError || !input.idempotencyKey) throw e;
      console.warn('[nexotienda] createOrder se cortó, se reintenta con la misma clave', e);
      order = await nexopos.createOrder(pedido);
    }
  } catch (e) {
    // El comercio apagó Mercado Pago entre que se cargó la página y el clic. No es una
    // falla: el comprador elige otro medio y listo. El mensaje lo redacta NexoPOS.
    if (e instanceof NexoPosError && e.code === 'mp_no_disponible') {
      return {
        ok: false,
        corregible: true,
        error: e.mensaje ?? 'Este comercio no está cobrando con Mercado Pago por ahora. Elegí otra forma de pago.',
      };
    }
    if (e instanceof NexoPosError) {
      const r = rechazoDeReglas(e);
      if (r) {
        // Al log igual: si un comercio rechaza mucho, alguien lo va a querer saber.
        console.warn(`[nexotienda] pedido rechazado por las reglas del comercio: ${e.code}`);
        if (e.code === 'requiere_cuenta' && account) {
          // Con sesión abierta quiere decir que la cuenta ya no existe: la dio de baja o
          // la unió con otra. Se cierra acá para que vuelva a entrar.
          (await cookies()).delete(sessionCookieName(storeSlug));
        }
        // Validar es de quien tiene cuenta. Sin sesión, primero hay que entrar.
        if (r.validar && !account) return { ...r, validar: undefined, identificarse: true };
        return r;
      }
    }
    // El detalle va al log, no a la pantalla. "NexoPOS respondió 401 en /v1/orders"
    // no le dice nada a alguien que está comprando fideos, y encima cuenta cómo
    // está armado esto por dentro. Lo que sí sirve es que sepa que el pedido no
    // salió y que puede llamar al comercio.
    console.error('[nexotienda] createOrder falló', e);
    // Sin respuesta o con una falla de ellos, no sabemos si entró: no se afirma (P5).
    if (input.idempotencyKey && (!(e instanceof NexoPosError) || e.status >= 500)) {
      return {
        ok: false,
        error:
          'No pudimos confirmar si tu pedido entró. Podés probar de nuevo: si ya había entrado, no se repite.',
      };
    }
    return {
      ok: false,
      // Sin prometer que reintentar sirve: si el pedido no salió, puede ser algo
      // que no se arregla solo. La salida real es hablar con el comercio, y el
      // botón para hacerlo está al lado de este mensaje.
      error: 'No pudimos mandar tu pedido.',
    };
  }

  // `call` traduce el 404 a `null`: para un pedido nuevo es que no entró.
  if (!order) {
    console.error('[nexotienda] createOrder contestó 404');
    return { ok: false, error: 'No pudimos mandar tu pedido.' };
  }

  // Solo Mercado Pago se cobra acá. El efectivo y la transferencia los confirma el
  // comerciante en NexoPOS —es el que ve su banco y recibe la plata en la mano— y el
  // fiado se anota en la libreta.
  if (order.paymentMethod !== 'online') {
    return { ok: true, code: order.code };
  }

  const pago = await nexopos.createCheckout(
    order.code,
    await urlDelPedido(order.storeSlug, order.code),
  );
  // Si el link no salió, el pedido igual existe, y el comercio lo va a ver cuando se
  // pague. La pantalla del pedido ofrece pagarlo de nuevo.
  return { ok: true, code: order.code, checkoutUrl: pago.ok ? pago.checkoutUrl : undefined };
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

/**
 * Pedir el link de pago otra vez: rechazó la tarjeta, venció, o nunca llegó a pagar.
 *
 * Cada link nuevo da de baja el anterior en NexoPOS, así que no hace falta acordarse
 * de ninguno.
 */
export async function reintentarPagoAction(
  slug: string,
  code: string,
): Promise<{ ok: true; checkoutUrl: string } | { ok: false; yaPagado: boolean; error: string }> {
  const pago = await nexopos.createCheckout(code, await urlDelPedido(slug, code));
  if (pago.ok) return { ok: true, checkoutUrl: pago.checkoutUrl };
  if (pago.motivo === 'ya_pagado') {
    return { ok: false, yaPagado: true, error: pago.mensaje ?? 'Este pedido ya está pagado.' };
  }
  return {
    ok: false,
    yaPagado: false,
    error:
      pago.mensaje ??
      (pago.motivo === 'reintentar'
        ? 'No pudimos abrir Mercado Pago. Probá de nuevo en un momento.'
        : 'Este pedido no se puede pagar online.'),
  };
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
    return [
      order.status,
      order.paymentStatus,
      order.readyEstimate ?? '',
      order.cancelReason ?? '',
      order.paymentError ?? '',
    ].join('|');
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
