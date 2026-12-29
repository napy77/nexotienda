/**
 * Dónde se baja la app. Lo que no está cargado se muestra como «Próximamente» y sin enlace: la
 * página de una app sin publicar da error, y lo verían los clientes de comercios reales.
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

/** El aviso de que la app no está en este teléfono. Se muestra al llegar a él. */
export const SIN_APP = 'sin-app';

/**
 * Abre esta misma página en la app; si no está instalada, `siNoEsta`. Nombra a la app por su
 * paquete, así que anda aunque Android todavía no le haya dado los enlaces de la tienda.
 */
export function enlaceAndroid(url: string, siNoEsta: string): string {
  const seguro = url.replace(/^https:/, 'intent:').replace(/#.*$/, '');
  return `${seguro}#Intent;scheme=https;package=${PAQUETE};S.browser_fallback_url=${encodeURIComponent(siNoEsta)};end`;
}
