import { notFound } from 'next/navigation';
import type { NextRequest } from 'next/server';
import { puenteALaApp } from '@/lib/puente';

/**
 * La vuelta de Mercado Pago de un pedido hecho en la app. Lo que Mercado Pago agrega a la
 * dirección no se mira: cómo quedó el pago lo dice el pedido.
 */
export async function GET(
  request: NextRequest,
  ctx: { params: Promise<{ sub: string; code: string }> },
) {
  const { sub, code } = await ctx.params;
  // Van adentro de una página: nada que no sea un slug y un código de pedido.
  if (!/^[a-z0-9-]{1,64}$/i.test(sub) || !/^[a-z0-9-]{1,40}$/i.test(code)) notFound();
  const enSuSubdominio = !request.nextUrl.pathname.startsWith('/s/');
  return puenteALaApp(
    `s/${sub}/pedido/${code}`,
    `${enSuSubdominio ? '' : `/s/${sub}`}/pedido/${code}`,
  );
}
