/**
 * Adapter HTTP contra la API real de NexoPOS.
 *
 * **Tres claves, separadas por capacidad — no por comercio.**
 *
 * La primera versión de esto tenía una clave de plataforma y una por comercio. Estaba
 * mal pensado: NexoTienda es un solo servidor que renderiza la tienda de cualquier
 * comercio, no es cliente de uno. Manejar N claves no tiene forma.
 *
 * | Clave      | Qué abre                                              |
 * |------------|-------------------------------------------------------|
 * | `catalogo` | hosts, stores, pasillos, products, búsqueda del pueblo |
 * | `pedidos`  | crear y leer pedidos, confirmar el cobro              |
 * | `cuentas`  | la cuenta de una persona en un comercio, y su pago    |
 *
 * Y la clave `cuentas` **sola no alcanza**: esos endpoints piden además la sesión que
 * sale del token de un solo uso de ClubPay. La clave dice *qué endpoint*, el token
 * dice *de quién*. Una clave filtrada sin token no puede recorrer las cuentas del
 * pueblo.
 *
 * Las tres viven solo del lado del servidor. Nunca llegan al navegador.
 *
 * ---
 *
 * Las llamadas y su traducción viven en `compartido/nexopos/`, porque también las usa
 * nuestra API. Acá queda con qué claves llama la web.
 */
import { catalogoDeNexoPos } from '@compartido/nexopos/catalogo';
import { cuentasDeNexoPos } from '@compartido/nexopos/cuentas';
import type { NexoPosPort } from './types';

const BASE = process.env.NEXOPOS_API_URL ?? '';

const KEYS = {
  catalogo: process.env.NEXOPOS_KEY_CATALOGO ?? '',
  pedidos: process.env.NEXOPOS_KEY_PEDIDOS ?? '',
  cuentas: process.env.NEXOPOS_KEY_CUENTAS ?? '',
} as const;

type Capacidad = keyof typeof KEYS;

function claveDe(cap: Capacidad): string {
  if (!KEYS[cap]) {
    throw new Error(
      `Falta la clave de ${cap}: seteá NEXOPOS_KEY_${cap.toUpperCase()} en /opt/nexotienda/.env ` +
        `con el mismo valor que NEXOTIENDA_KEY_${cap.toUpperCase()} en NexoPOS, y volvé a desplegar.`,
    );
  }
  return KEYS[cap];
}

export const client: NexoPosPort = {
  ...catalogoDeNexoPos({
    base: BASE,
    // Se lee al usarla: importar este archivo sin claves —los fixtures— no puede fallar.
    get clave() {
      return claveDe('catalogo');
    },
  }),
  ...cuentasDeNexoPos({
    base: BASE,
    clavePedidos: () => claveDe('pedidos'),
    claveCuentas: () => claveDe('cuentas'),
  }),
};
