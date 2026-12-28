import type { Validacion } from './identidad';
import type { FulfillmentSlot, MerchantAccount, Order, PaymentMethod, Store } from './nexopos/types';

/** Lo que devuelve mandar un pedido. Lo arma el servidor; lo muestran la web y la app. */
export type PlaceResult =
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
   *
   * `cerrarSesion`: la cuenta ya no existe; hay que olvidar la sesión y entrar de nuevo.
   */
  | {
      ok: false;
      error: string;
      corregible?: boolean;
      identificarse?: boolean;
      validar?: { paso: Validacion; oferta: string };
      yaEntro?: string;
      cerrarSesion?: boolean;
    };

/** Quién está mirando esta tienda, según su sesión. */
export interface Libreta {
  account: MerchantAccount | null;
  displayName: string | null;
  /** La sesión existe pero ya no vale. Hay que volver a entrar desde ClubPay. */
  caduca: boolean;
}

/**
 * El pedido como sale a internet. Se nombra campo por campo y no "todo menos": lo que
 * NexoPOS sume mañana no tiene que salir solo. No van la cuenta, el contacto ni el cobro.
 */
export type OrderPublica = Pick<
  Order,
  | 'code'
  | 'storeSlug'
  | 'storeName'
  | 'lines'
  | 'feeCents'
  | 'totalCents'
  | 'slotLabel'
  | 'slotKind'
  | 'address'
  | 'paymentMethod'
  | 'paymentStatus'
  | 'paymentError'
  | 'status'
  | 'createdAt'
  | 'readyEstimate'
  | 'cancelReason'
  | 'cancelledBy'
  | 'priceChanged'
  | 'expectedTotalCents'
> & {
  /** Lleva algo que el comercio hace: "elaborando" en vez de "armando". */
  elaborated: boolean;
  /** El comercio lo mira con más cuidado antes de aceptarlo. El motivo no se cuenta. */
  aRevisar: boolean;
};

/** Quién está mirando y cómo se entra en esta tienda. Lo que la app pregunta al abrir. */
export interface CuentaEnTienda extends Libreta {
  /** Se entra con ClubPay en toda compra, se pague como se pague (DEC-018). */
  pideLogin: boolean;
  clubpayWeb: string;
}

/** El envío que se muestra antes de mandar. El que vale lo calcula NexoPOS. */
export function envio(
  store: Pick<Store, 'freeDeliveryOverCents'>,
  slot: FulfillmentSlot | undefined,
  subtotalCents: number,
): { feeCents: number; bonificado: boolean } {
  const bonificado =
    store.freeDeliveryOverCents !== undefined && subtotalCents >= store.freeDeliveryOverCents;
  return {
    bonificado,
    feeCents: slot?.kind === 'reparto' && !bonificado ? (slot.feeCents ?? 0) : 0,
  };
}

/** La misma forma que acepta NexoPOS: `algo@algo.algo`. No prueba que exista. */
const TIENE_FORMA_DE_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Lo que falta completar para poder mandarlo, o `null`. */
export function queFalta(p: {
  slotKind: 'retiro' | 'reparto' | undefined;
  payment: PaymentMethod;
  address: string;
  name: string;
  phone: string;
  email: string;
}): string | null {
  if (p.slotKind === 'reparto' && p.address.trim().length < 5) {
    return 'Necesitamos la dirección para llevártelo.';
  }
  // El comercio necesita poder avisarte, **también con sesión**: el teléfono de la
  // cuenta se precarga, pero puede no estar. Solo la libreta no lo pide, porque el
  // comercio ya te tiene en su ficha.
  if (p.payment === 'cuenta_corriente') return null;
  if (p.name.trim().length < 2 || p.phone.trim().length < 6) {
    return 'Dejanos tu nombre y un teléfono para poder avisarte.';
  }
  // NexoPOS no frena un pedido por un correo mal escrito: lo descarta en silencio.
  // Por eso se revisa acá, que es donde la persona lo puede arreglar.
  const correo = p.email.trim();
  if (correo && !TIENE_FORMA_DE_CORREO.test(correo)) {
    return 'Revisá el correo, parece que le falta algo. Si no querés dejarlo, borralo.';
  }
  return null;
}
