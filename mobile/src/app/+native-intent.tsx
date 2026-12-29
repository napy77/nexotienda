import { getLinkingURL } from 'expo-linking';
import { deLaWeb } from '@/lib/enlaces';
import { volvioDelPago } from '@/lib/pago';
import { llegarDeClubPay, terminarIngreso } from '@/lib/sesion';

/**
 * Lo que llega por `nexotienda://`, y los enlaces de las tiendas. Con la app abierta, las vueltas de ClubPay y de Mercado
 * Pago no navegan: la pantalla de donde se salió sigue ahí. Si el sistema la había cerrado,
 * se vuelve a abrir esa.
 */
export async function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try {
    // Si Android cerró la app, al volver arranca con el enlace con que se había abierto la
    // primera vez. El que la trajo ahora es este.
    if (initial) path = getLinkingURL() ?? path;
    if (/^(?:nexotienda:\/\/|\/)(?:entrar|validado)(?:[/?]|$)/.test(path)) {
      const volver = await terminarIngreso(path);
      return initial ? (volver ?? '/') : null;
    }
    const deClubPay = llegarDeClubPay(path);
    if (deClubPay) return deClubPay;
    const pedido = /\/pedido\/([A-Za-z0-9-]+)/.exec(path)?.[1];
    if (pedido && volvioDelPago(pedido) && !initial) return null;
    return (await deLaWeb(path)) ?? path;
  } catch {
    return initial ? '/' : null;
  }
}
