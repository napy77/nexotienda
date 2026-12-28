import { maxQuantity } from './disponibilidad';
import type { Product } from './nexopos/types';

/**
 * Las cuentas del carrito, sin pantalla ni almacenamiento. Las usan la web y la app.
 *
 * No se puede pedir más de lo que hay: si el POS dice 3, el tope es 3.
 */
export interface CartLine {
  product: Product;
  quantity: number;
}

/** Suma `delta` a un producto. Lo agrega si no estaba y lo saca si llega a cero. */
export function cambiarCantidad(lines: CartLine[], product: Product, delta: number): CartLine[] {
  const linea = lines.find((l) => l.product.id === product.id);
  const max = maxQuantity(product.availability);
  const pedida = (linea?.quantity ?? 0) + delta;
  const cantidad = max === null ? pedida : Math.min(pedida, max);

  if (cantidad <= 0) return linea ? lines.filter((l) => l !== linea) : lines;
  if (!linea) return [...lines, { product, quantity: cantidad }];
  if (cantidad === linea.quantity) return lines;
  return lines.map((l) => (l === linea ? { ...l, quantity: cantidad } : l));
}

export function cantidadDe(lines: CartLine[], productId: string): number {
  return lines.find((l) => l.product.id === productId)?.quantity ?? 0;
}

/** Ya se pidió todo lo que hay de este producto. */
export function enElTope(lines: CartLine[], product: Product): boolean {
  const max = maxQuantity(product.availability);
  return max !== null && cantidadDe(lines, product.id) >= max;
}

export const unidades = (lines: CartLine[]) => lines.reduce((a, l) => a + l.quantity, 0);

/** Lo que se ve mientras se arma. El total del pedido lo calcula NexoPOS. */
export const subtotalCents = (lines: CartLine[]) =>
  lines.reduce((a, l) => a + l.product.priceCents * l.quantity, 0);
