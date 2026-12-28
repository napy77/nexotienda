import { createHash } from 'node:crypto';
import type { Portada, Product, Store } from '../../compartido/nexopos/types';

/**
 * Las fotos que vienen metidas en los datos (`data:image/jpeg;base64,…`), por enlace.
 *
 * NexoPOS guarda así los logos, las portadas y las fotos que sube el comercio. La lista de
 * tres comercios de Morrison pesaba 396 KB, y se bajaba entera cada vez. Por enlace, el
 * teléfono baja cada foto una vez y la guarda.
 *
 * El enlace lleva la huella de la foto: si el comercio la cambia, cambia el enlace.
 */
const INCRUSTADA = /^data:(image\/(?:jpeg|png|webp|gif));base64,/;

const huella = (dato: string) => createHash('sha256').update(dato).digest('hex').slice(0, 12);

function enlace(dato: string, ruta: string): string {
  return dato.startsWith('data:') ? `${ruta}?v=${huella(dato)}` : dato;
}

export interface Foto {
  tipo: string;
  bytes: Buffer;
  huella: string;
}

/** `null` si no es una foto que se pueda servir. Un SVG no: puede llevar código. */
export function abrirFoto(dato: string | undefined): Foto | null {
  const m = dato && INCRUSTADA.exec(dato);
  if (!m) return null;
  return {
    tipo: m[1],
    bytes: Buffer.from(dato.slice(m[0].length), 'base64'),
    huella: huella(dato),
  };
}

/** Cambia las fotos incrustadas por enlaces a `publica`. */
export function porEnlace(publica: string) {
  const de = (slug: string) => `${publica}/v1/stores/${encodeURIComponent(slug)}`;

  const store = (s: Store): Store => ({
    ...s,
    logoUrl: s.logoUrl && enlace(s.logoUrl, `${de(s.slug)}/logo`),
    bannerUrl: s.bannerUrl && enlace(s.bannerUrl, `${de(s.slug)}/banner`),
  });

  const product = (slug: string, p: Product): Product => {
    const images = p.images.map((u, i) =>
      enlace(u, `${de(slug)}/products/${encodeURIComponent(p.id)}/images/${i}`),
    );
    // La portada del producto siempre es la primera: lo garantiza `mapProduct`.
    return { ...p, images, imageUrl: p.imageUrl && images[0] };
  };

  return {
    store,
    product,
    portada: (slug: string, h: Portada): Portada => ({
      ...h,
      products: h.products.map((p) => product(slug, p)),
      fallback: h.fallback.map((p) => product(slug, p)),
    }),
  };
}
