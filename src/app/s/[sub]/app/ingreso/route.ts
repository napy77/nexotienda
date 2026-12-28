import { puenteALaApp } from '@/lib/puente';

/**
 * Acá se llega solo si la persona volvió de ClubPay **sin** entrar: con el token, ClubPay
 * manda a `/entrar`. La app vuelve a como estaba.
 */
export function GET() {
  return puenteALaApp('entrar');
}
