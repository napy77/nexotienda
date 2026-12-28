import type { Tono } from '@compartido/pedido';

/** Las etiquetas de estado de los pedidos. */
export const TONO: Record<Tono, string> = {
  gris: 'bg-neutral-200 text-neutral-800',
  ambar: 'bg-amber-100 text-amber-800',
  rojo: 'bg-red-100 text-red-800',
  verde: 'bg-emerald-100 text-emerald-800',
  azul: 'bg-blue-100 text-blue-800',
};
