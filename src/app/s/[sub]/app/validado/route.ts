import { puenteALaApp } from '@/lib/puente';

/** Volvió de validar el correo o el celular. El nivel lo pregunta NexoPOS con el pedido. */
export function GET() {
  return puenteALaApp('validado');
}
