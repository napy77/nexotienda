import { clienteApi } from '@compartido/api/cliente';
import { clienteAvisos } from '@compartido/api/avisos';
import { clienteCompra } from '@compartido/api/compra';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'https://api.nexotienda.app';

/** Los comercios se nombran por su slug: donde dice `storeId` va el slug. */
export const api = clienteApi(BASE);

/** Entrar, comprar y seguir pedidos. */
export const compra = clienteCompra(BASE);

/** A qué teléfono avisarle de qué pedido. */
export const avisos = clienteAvisos(BASE);

const WEB = process.env.EXPO_PUBLIC_TIENDA_WEB ?? 'https://{slug}.nexotienda.app';

/** La dirección de la tienda en la web: la que se comparte, y a donde vuelve ClubPay. */
export const enLaWeb = (slug: string, camino = '') => WEB.replace('{slug}', slug) + camino;

/** La versión más vieja de la app que todavía sirve, y si hay avisos. */
export async function comoEstaLaApi(): Promise<{ minima: string; avisos: boolean }> {
  const res = await fetch(`${BASE}/v1/app/version`);
  const { minima, avisos } = (await res.json()) as { minima: string; avisos?: boolean };
  return { minima, avisos: avisos === true };
}

export function esMasVieja(una: string, otra: string): boolean {
  const [a, b] = [una, otra].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d !== 0) return d < 0;
  }
  return false;
}
