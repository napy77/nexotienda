import { clienteApi } from '@compartido/api/cliente';
import { clienteCompra } from '@compartido/api/compra';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'https://api.nexotienda.app';

/** Los comercios se nombran por su slug: donde dice `storeId` va el slug. */
export const api = clienteApi(BASE);

/** Entrar, comprar y seguir pedidos. */
export const compra = clienteCompra(BASE);

const WEB = process.env.EXPO_PUBLIC_TIENDA_WEB ?? 'https://{slug}.nexotienda.app';

/** La dirección de la tienda en la web: la que se comparte, y a donde vuelve ClubPay. */
export const enLaWeb = (slug: string, camino = '') => WEB.replace('{slug}', slug) + camino;

/** La versión más vieja de la app que todavía sirve. */
export async function versionMinima(): Promise<string> {
  const res = await fetch(`${BASE}/v1/app/version`);
  const { minima } = (await res.json()) as { minima: string };
  return minima;
}

export function esMasVieja(una: string, otra: string): boolean {
  const [a, b] = [una, otra].map((v) => v.split('.').map(Number));
  for (let i = 0; i < 3; i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d !== 0) return d < 0;
  }
  return false;
}
