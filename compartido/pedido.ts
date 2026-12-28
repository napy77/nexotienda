import type { Order, OrderSummary, PaymentMethod, PaymentStatus } from './nexopos/types';

/** Cómo se cuenta un pedido, en su pantalla y en «Mis pedidos». */

export type Tono = 'gris' | 'ambar' | 'rojo' | 'verde' | 'azul';

/** Cómo se ofrece cada forma de pago al comprar. */
export const PAYMENT_OPCION: Record<PaymentMethod, { label: string; hint: string }> = {
  efectivo_entrega: { label: 'Al recibirlo o retirarlo', hint: 'Pagás en mano, sin nada más' },
  // "Con ClubPay, tarjeta o transferencia" era falso: online es Mercado Pago y nada
  // más, y la transferencia es otro medio que confirma el comerciante.
  online: { label: 'Pagar con Mercado Pago', hint: 'Te llevamos a Mercado Pago y volvés acá' },
  transferencia: { label: 'Transferencia', hint: 'Te pasamos el alias del comercio' },
  cuenta_corriente: { label: 'Anotar en la libreta', hint: '' },
};

/** Y cómo se cuenta una vez hecho el pedido. */
export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  efectivo_entrega: 'Efectivo al recibir',
  // "Pagado online" se leía igual aunque el pago estuviera pendiente o rechazado.
  online: 'Mercado Pago',
  transferencia: 'Transferencia',
  cuenta_corriente: 'Anotado en la libreta',
};

const PAYMENT_STATE: Partial<Record<PaymentStatus, { texto: string; tono: Tono }>> = {
  pendiente: { texto: 'Falta pagarlo', tono: 'ambar' },
  pagado: { texto: 'Pagado', tono: 'verde' },
  rechazado: { texto: 'El pago no salió', tono: 'rojo' },
  reembolsado: { texto: 'Devuelto', tono: 'gris' },
};

/**
 * La etiqueta del pago, o `null` si no hay nada que decir.
 *
 * Con un estado que no conocemos se omite en vez de caerse. Y "Falta pagarlo" en uno
 * cancelado invita a pagar algo que ya no está.
 */
export function estadoDelPago(
  o: Pick<Order, 'status' | 'paymentStatus'>,
): { texto: string; tono: Tono } | null {
  if (o.status === 'cancelado' && o.paymentStatus === 'pendiente') return null;
  return PAYMENT_STATE[o.paymentStatus] ?? null;
}

const ESTADO: Record<string, string> = {
  recibido: 'Esperando que lo acepten',
  aceptado: 'En preparación',
  listo: 'Listo',
  en_camino: 'En camino',
  entregado: 'Entregado',
};

export function estadoDe(
  o: Pick<OrderSummary, 'status' | 'paymentMethod' | 'paymentStatus'>,
): { texto: string; tono: Tono } {
  if (o.status === 'cancelado') return { texto: 'Cancelado', tono: 'gris' };
  // Mercado Pago sin pagar: el comercio todavía no lo recibió.
  if (o.paymentMethod === 'online' && o.paymentStatus === 'pendiente') {
    return { texto: 'Falta pagarlo', tono: 'ambar' };
  }
  if (o.paymentMethod === 'online' && o.paymentStatus === 'rechazado') {
    return { texto: 'El pago no salió', tono: 'rojo' };
  }
  return {
    // Un estado que no conocemos no se inventa: se dice que está en curso.
    texto: ESTADO[o.status] ?? 'En curso',
    tono: o.status === 'entregado' ? 'verde' : 'azul',
  };
}

/**
 * Mercado Pago sin pagar: NexoPOS no se lo muestra al comercio hasta que se pague.
 * Decir "el comercio recibió tu pedido" sería falso.
 */
export function faltaElPago(o: Pick<Order, 'status' | 'paymentMethod' | 'paymentStatus'>): boolean {
  return (
    o.paymentMethod === 'online' &&
    o.status === 'recibido' &&
    (o.paymentStatus === 'pendiente' || o.paymentStatus === 'rechazado')
  );
}

/** Si la huella es la misma, no cambió nada que se vea. */
export function huella(
  o: Pick<Order, 'status' | 'paymentStatus' | 'readyEstimate' | 'cancelReason' | 'paymentError'>,
): string {
  return [
    o.status,
    o.paymentStatus,
    o.readyEstimate ?? '',
    o.cancelReason ?? '',
    o.paymentError ?? '',
  ].join('|');
}

/** Con la zona escrita: el servidor corre en UTC y a la noche diría el día siguiente. */
export function fechaDelPedido(iso: string): string {
  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'America/Argentina/Cordoba',
  }).format(new Date(iso));
}
