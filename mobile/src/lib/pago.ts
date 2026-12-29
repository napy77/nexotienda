import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { abrirEnNavegador } from './navegador';

/**
 * Abre Mercado Pago encima del pedido, que ya está en pantalla.
 *
 * En iPhone termina cuando se cierra el navegador; en Android, apenas se abre, y la vuelta se
 * nota porque la app vuelve al frente. **Volver no prueba nada**: cómo quedó lo dice el pedido.
 */
export async function abrirPago(checkoutUrl: string): Promise<void> {
  await abrirEnNavegador(checkoutUrl);
}

let aLaVista: string | null = null;

/** Qué pedido se está mirando. Lo anota su pantalla. */
export function mirandoPedido(code: string | null) {
  aLaVista = code;
}

/** Si ese pedido está en pantalla. */
export const seEstaMirando = (code: unknown) => aLaVista !== null && aLaVista === code;

/** Volvió por el enlace. Si ese pedido es el que está abajo, alcanza con cerrar el navegador. */
export function volvioDelPago(code: string): boolean {
  if (aLaVista !== code) return false;
  if (Platform.OS === 'ios') WebBrowser.dismissBrowser().catch(() => {});
  return true;
}
