import type { Order } from '../../../compartido/nexopos/types';

type Pedido = Pick<Order, 'status' | 'storeName' | 'slotKind' | 'readyEstimate' | 'cancelledBy'>;

/**
 * Qué dice el aviso, o `null` si de ese estado no se avisa.
 *
 * Se lee con el teléfono bloqueado, a la vista de cualquiera: ni importes, ni productos, ni
 * por qué se canceló. De plata no se avisa nada (P2): tampoco que un pedido se cerró por no
 * pagarlo. Y de «entregado» no hace falta: lo tiene en la mano.
 */
export function textoDelAviso(o: Pedido): { title: string; body: string } | null {
  const body = cuerpo(o);
  return body ? { title: o.storeName, body } : null;
}

function cuerpo(o: Pedido): string | null {
  const reparto = o.slotKind === 'reparto';
  switch (o.status) {
    case 'aceptado':
      return `Aceptaron tu pedido.${o.readyEstimate ? ` Lo tienen para ${o.readyEstimate}.` : ''}`;
    case 'listo':
      return `Tu pedido está listo. ${reparto ? 'Sale para tu casa.' : 'Pasá a retirarlo.'}`;
    case 'en_camino':
      return 'Tu pedido está en camino.';
    case 'cancelado':
      return o.cancelledBy === 'comercio' ? 'No pudieron tomar tu pedido. Tocá para ver por qué.' : null;
    default:
      return null;
  }
}

/** Ya no va a cambiar. Cerrado por falta de pago puede reabrirse, si el pago entra después. */
export const terminado = (o: Pick<Order, 'status' | 'cancelledBy'>) =>
  o.status === 'entregado' || (o.status === 'cancelado' && o.cancelledBy !== 'vencimiento');
