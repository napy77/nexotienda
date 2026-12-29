import type { Town } from './nexopos/types';

export interface Punto {
  lat: number;
  lon: number;
}

/** Más lejos que esto no es «su pueblo»: se le muestra la lista y elige. */
export const CERCA_KM = 15;

/** La distancia en línea recta. */
export function km(a: Punto, b: Punto): number {
  const rad = (g: number) => (g * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(h));
}

/** El pueblo más cercano, si hay uno cerca. Los que no tienen ubicación no participan. */
export function puebloCercano<T extends Pick<Town, 'lat' | 'lon'>>(
  towns: readonly T[],
  aca: Punto,
): T | null {
  let mejor: T | null = null;
  let menos = CERCA_KM;
  for (const t of towns) {
    if (t.lat === undefined || t.lon === undefined) continue;
    const d = km(aca, { lat: t.lat, lon: t.lon });
    if (d <= menos) [mejor, menos] = [t, d];
  }
  return mejor;
}
