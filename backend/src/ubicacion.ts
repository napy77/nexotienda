import type { Town } from '../../compartido/nexopos/types';

/**
 * Dónde queda cada pueblo, según Georef, el servicio de datos geográficos del Estado.
 *
 * NexoPOS no lo manda. Se pregunta una vez por pueblo y queda en memoria. Solo se manda el nombre
 * del pueblo: la ubicación de la persona no sale de su teléfono.
 *
 * Con dos pueblos del mismo nombre en la provincia no se elige: ese queda sin ubicación.
 */
const GEOREF = 'https://apis.datos.gob.ar/georef/api/localidades';
const REINTENTO_MS = 10 * 60_000;

const igual = (a: string, b: string) => {
  const n = (x: string) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  return n(a) === n(b);
};

export function ubicador({ base = GEOREF, esperaMs = 3_000 } = {}) {
  const sabidas = new Map<string, { lat: number; lon: number } | null>();
  const hasta = new Map<string, number>();
  const enCurso = new Map<string, Promise<void>>();

  async function averiguar(t: Town) {
    const q = new URLSearchParams({
      nombre: t.name, provincia: t.province ?? '', campos: 'nombre,centroide', max: '20',
    });
    try {
      const r = await fetch(`${base}?${q}`, { signal: AbortSignal.timeout(esperaMs) });
      if (!r.ok) throw new Error(`Georef respondió ${r.status}`);
      const { localidades } = (await r.json()) as {
        localidades: { nombre: string; centroide: { lat: number; lon: number } }[];
      };
      const son = localidades.filter((l) => igual(l.nombre, t.name));
      const c = son.length === 1 ? son[0].centroide : null;
      sabidas.set(
        t.slug,
        c && Number.isFinite(c.lat) && Number.isFinite(c.lon) ? { lat: c.lat, lon: c.lon } : null,
      );
    } catch (e) {
      hasta.set(t.slug, Date.now() + REINTENTO_MS);
      console.warn(`[nexotienda-api] no se pudo ubicar ${t.slug}`, e);
    }
  }

  /** Nunca falla: sin ubicación, el pueblo se elige de la lista. */
  return async (towns: Town[]): Promise<Town[]> => {
    await Promise.all(
      towns.map((t) => {
        if (t.lat !== undefined || !t.province || sabidas.has(t.slug)) return undefined;
        if ((hasta.get(t.slug) ?? 0) > Date.now()) return undefined;
        let p = enCurso.get(t.slug);
        if (!p) {
          p = averiguar(t).finally(() => enCurso.delete(t.slug));
          enCurso.set(t.slug, p);
        }
        return p;
      }),
    );
    return towns.map((t) => ({ ...sabidas.get(t.slug), ...t }));
  };
}
