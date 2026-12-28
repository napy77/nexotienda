import type { Tono } from '@compartido/pedido';

/** Los colores de la web (Tailwind), con los nombres de lo que son. */
export const c = {
  amarillo: '#ffe600',
  fondo: '#ebebeb',
  blanco: '#ffffff',
  negro: '#171717',
  texto: '#262626',
  texto2: '#525252',
  texto3: '#6b6b6b',
  tenue: '#a3a3a3',
  borde: '#e5e5e5',
  gris: '#fafafa',
  gris2: '#f5f5f5',
  azul: '#2563eb',
  azulFuerte: '#1d4ed8',
  azulClaro: '#eff6ff',
  azulBorde: '#bfdbfe',
  rojo: '#dc2626',
  rojoTexto: '#b91c1c',
  ambar: '#b45309',
  ambarFuerte: '#78350f',
  ambarClaro: '#fffbeb',
  ambarBorde: '#fcd34d',
  verde: '#10b981',
  verdeFuerte: '#064e3b',
  verdeClaro: '#ecfdf5',
  verdeBorde: '#a7f3d0',
  rojoClaro: '#fef2f2',
  rojoBorde: '#fecaca',
} as const;

/** Las etiquetas de estado de los pedidos. */
export const TONO: Record<Tono, { fondo: string; texto: string }> = {
  gris: { fondo: '#e5e5e5', texto: '#262626' },
  ambar: { fondo: '#fef3c7', texto: '#92400e' },
  rojo: { fondo: '#fee2e2', texto: '#991b1b' },
  verde: { fondo: '#d1fae5', texto: '#065f46' },
  azul: { fondo: '#dbeafe', texto: '#1e40af' },
};
