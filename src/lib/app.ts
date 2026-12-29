/**
 * Dónde se baja la app. **Sin cargar no se ofrece nada**: un botón a una app que todavía no
 * está publicada lleva a una página de error, y lo ven los clientes de comercios reales.
 */
const PAQUETE = 'app.nexotienda';
const ROOT = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? 'nexotienda.app';

export interface Tiendas {
  /** El enlace a Google Play. */
  play: string | null;
  /** El número de la app en la App Store, y su enlace. */
  apple: { id: string; url: string } | null;
}

/** `APP_EN_PLAY=on` y `APP_EN_APPSTORE=<número>`, recién cuando la puede bajar cualquiera. */
export function dondeSeBaja(): Tiendas {
  const id = (process.env.APP_EN_APPSTORE ?? '').trim();
  return {
    play:
      process.env.APP_EN_PLAY === 'on'
        ? `https://play.google.com/store/apps/details?id=${PAQUETE}`
        : null,
    apple: /^\d{6,12}$/.test(id) ? { id, url: `https://apps.apple.com/ar/app/id${id}` } : null,
  };
}

export type Telefono = 'android' | 'iphone' | null;

export function telefonoDe(userAgent: string): Telefono {
  if (/android/i.test(userAgent)) return 'android';
  return /iPhone|iPad|iPod/.test(userAgent) ? 'iphone' : null;
}

/** La dirección de esta página, en su subdominio. */
export const direccion = (sub: string, camino: string) => `https://${sub}.${ROOT}${camino}`;

/**
 * Abre esta misma página en la app; si no está instalada, Google Play. Nombra a la app por su
 * paquete, así que anda aunque Android todavía no le haya dado los enlaces de la tienda.
 */
export function enlaceAndroid(url: string, play: string): string {
  const seguro = url.replace(/^https:/, 'intent:').replace(/#.*$/, '');
  return `${seguro}#Intent;scheme=https;package=${PAQUETE};S.browser_fallback_url=${encodeURIComponent(play)};end`;
}
