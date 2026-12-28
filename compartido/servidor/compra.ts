/**
 * Comprar, visto desde el servidor: quién es, qué se le contesta y cómo se paga.
 *
 * Lo usan las acciones de la web y nuestra API, que es la que atiende a la app. **La web es
 * la especificación**: si las dos contestaran distinto, el mismo pedido entraría por un lado
 * y por el otro no.
 */
import type { Libreta, PlaceResult } from '../compra';
import { money } from '../format';
import { validacionPara, type Validacion } from '../identidad';
import type { CuentasPort } from '../nexopos/cuentas';
import { NexoPosError } from '../nexopos/http';
import type { MerchantAccount, NewOrder, Store } from '../nexopos/types';
import type { Sesion } from './sesion';

/**
 * La cuenta de quien está mirando, si la sesión todavía vale.
 *
 * **La sesión no tiene autoridad.** Lo único que dice la cookie es "acá está abierta
 * la libreta `CLI-4231`"; todo lo demás —si está pausada, si el comercio toma fiado
 * online, cuánto queda— se pregunta en cada operación. Si el comerciante pausa el
 * fiado, la consulta siguiente lo dice y el pedido se rechaza, sin que nadie haya
 * tenido que acordarse de revocar nada.
 *
 * Lo que eso **no** cubre es que el vínculo se corte: que el comerciante desvincule
 * al cliente, o que la persona pierda el teléfono. Ahí no alcanza con preguntar el
 * estado, porque la cuenta sigue existiendo y sigue estando al día — simplemente ya
 * no es de quien tiene la cookie.
 *
 * Para eso está `linkedAt`. Se compara el valor guardado al abrir la sesión contra el
 * que tiene la cuenta ahora: **si cambió, el vínculo cambió y la sesión deja de
 * valer.** Se compara el valor y no la fecha, así no hay relojes de por medio.
 *
 * Es la única revocación que existe en este diseño, porque la sesión es una cookie en
 * un navegador ajeno y nadie —ni NexoPOS, ni ClubPay, ni nosotros— puede cerrarla.
 * No hace falta cerrarla: alcanza con que deje de servir.
 */
export async function libretaDe(
  nexopos: CuentasPort,
  store: Pick<Store, 'id'>,
  sesion: Sesion | null,
): Promise<Libreta> {
  if (!sesion) return { account: null, displayName: null, caduca: false };

  let account: MerchantAccount | null = null;
  try {
    account = await nexopos.getAccount(store.id, sesion.accountId);
  } catch (e) {
    // Que la API esté caída no puede convertirse en "no tenés libreta": eso le diría
    // a alguien que perdió algo que no perdió. Se trata como sesión sin cuenta, la
    // opción queda grisada con su motivo, y al rato vuelve sola.
    console.error('[nexotienda] no se pudo leer la cuenta de la sesión', e);
    return { account: null, displayName: sesion.displayName || null, caduca: false };
  }

  if (!account) return { account: null, displayName: null, caduca: true };

  if (sesion.linkedAt && account.linkedAt && sesion.linkedAt !== account.linkedAt) {
    return { account: null, displayName: null, caduca: true };
  }

  return {
    account,
    displayName: account.displayName || sesion.displayName || null,
    caduca: false,
  };
}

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
export async function comprar({
  nexopos,
  quien: { account, displayName },
  input,
  pideLogin,
  volverA,
}: {
  nexopos: CuentasPort;
  quien: Libreta;
  input: Omit<NewOrder, 'accountId'>;
  pideLogin: boolean;
  /** La dirección completa del pedido: Mercado Pago vuelve ahí cuando termina. */
  volverA: (slug: string, code: string) => string | Promise<string>;
}): Promise<PlaceResult> {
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
  if (pideLogin && !account) {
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
        // Con sesión abierta quiere decir que la cuenta ya no existe: la dio de baja o
        // la unió con otra. Se cierra para que vuelva a entrar.
        if (e.code === 'requiere_cuenta' && account) return { ...r, cerrarSesion: true };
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
    await volverA(order.storeSlug, order.code),
  );
  // Si el link no salió, el pedido igual existe, y el comercio lo va a ver cuando se
  // pague. La pantalla del pedido ofrece pagarlo de nuevo.
  return { ok: true, code: order.code, checkoutUrl: pago.ok ? pago.checkoutUrl : undefined };
}

/**
 * Pedir el link de pago otra vez: rechazó la tarjeta, venció, o nunca llegó a pagar.
 *
 * Cada link nuevo da de baja el anterior en NexoPOS, así que no hace falta acordarse
 * de ninguno.
 */
export async function pedirPago(
  nexopos: CuentasPort,
  code: string,
  volver: string,
): Promise<{ ok: true; checkoutUrl: string } | { ok: false; yaPagado: boolean; error: string }> {
  const pago = await nexopos.createCheckout(code, volver);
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
