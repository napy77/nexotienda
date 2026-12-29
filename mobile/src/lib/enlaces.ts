import { api } from './api';

/**
 * De la dirección web de una tienda a su pantalla en la app.
 *
 * El subdominio puede ser un comercio, un pueblo o una dirección vieja: lo dice la API, igual
 * que en la web. `null` si no es una dirección nuestra. Qué caminos llegan hasta acá se
 * declara en `app.json` y en el `src/lib/enlaces.ts` de la web.
 */
export async function deLaWeb(url: string): Promise<string | null> {
  const m = /^https:\/\/([a-z0-9-]+)\.nexotienda\.app(\/[^?#]*)?(\?[^#]*)?/i.exec(url);
  if (!m) return /^https:\/\/nexotienda\.app(?:[/?#]|$)/i.test(url) ? '/' : null;
  const sub = m[1].toLowerCase();
  const camino = m[2] ?? '/';
  if (['www', 'api'].includes(sub)) return '/';
  if (camino !== '/') return `/s/${sub}${camino}`;

  const es = await api.resolveHost(sub).catch(() => null);
  if (es?.kind === 'town') {
    return `/?slug=${encodeURIComponent(es.townSlug)}&name=${encodeURIComponent(es.name)}`;
  }
  const slug = es?.kind === 'moved' ? es.slug : sub;
  const q = new URLSearchParams(m[3] ?? '');
  // La góndola y la búsqueda, que en la web son la misma página.
  return q.has('p') || q.has('q') ? `/s/${slug}/gondola?${q}` : `/s/${slug}`;
}
