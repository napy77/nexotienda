import { clienteApi } from '@compartido/api/cliente';

const BASE = process.env.EXPO_PUBLIC_API_URL ?? 'https://api.nexotienda.app';

/** Los comercios se nombran por su slug: donde dice `storeId` va el slug. */
export const api = clienteApi(BASE);

/** La dirección de la tienda en la web, que es la que se comparte. */
export const enLaWeb = (slug: string, camino = '') => `https://${slug}.nexotienda.app${camino}`;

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
