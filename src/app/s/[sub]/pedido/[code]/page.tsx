import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Check, Clock, PackageCheck, Truck } from 'lucide-react';
import { nexopos } from '@/lib/nexopos';
import { money } from '@/lib/format';
import { statusSteps } from '@/lib/orderStatus';
import { ContactButton, StoreShell } from '@/components/StoreShell';
import { OrderCancelled } from '@/components/OrderCancelled';
import { OrderLive } from '@/components/OrderLive';
import { PagoOnline } from '@/components/PagoOnline';

const PAYMENT_LABEL: Record<string, string> = {
  efectivo_entrega: 'Efectivo al recibir',
  // "Pagado online" se leía igual aunque el pago estuviera pendiente o rechazado.
  online: 'Mercado Pago',
  transferencia: 'Transferencia',
  cuenta_corriente: 'Anotado en la libreta',
};

const PAYMENT_STATE: Record<string, { text: string; tone: string }> = {
  pendiente: { text: 'Falta pagarlo', tone: 'bg-amber-100 text-amber-800' },
  pagado: { text: 'Pagado', tone: 'bg-emerald-100 text-emerald-800' },
  rechazado: { text: 'El pago no salió', tone: 'bg-red-100 text-red-800' },
  reembolsado: { text: 'Devuelto', tone: 'bg-neutral-200 text-neutral-800' },
};

export default async function PedidoPage({
  params,
}: {
  params: Promise<{ sub: string; code: string }>;
}) {
  const { sub, code } = await params;
  const [store, order] = await Promise.all([nexopos.getStore(sub), nexopos.getOrder(code)]);
  if (!store || !order) notFound();

  // "Elaborando" en vez de "armando" cuando el pedido lleva algo que el comercio
  // hace. Sale de las líneas y no del rubro: un súper que además hace prepizzas
  // elabora esa venta y arma las otras.
  const products = await Promise.all(
    order.lines.map((l) => nexopos.getProduct(order.storeId, l.productId)),
  );
  const elaborated = products.some((p) => p?.origin === 'propio');

  const STEPS = statusSteps({ slotKind: order.slotKind, lines: order.lines, elaborated });
  // Mercado Pago sin pagar: NexoPOS no se lo muestra al comercio hasta que se pague.
  // Decir "el comercio recibió tu pedido" sería falso, así que ningún paso está hecho.
  const sinPagar =
    order.paymentMethod === 'online' &&
    order.status === 'recibido' &&
    (order.paymentStatus === 'pendiente' || order.paymentStatus === 'rechazado');
  const currentIndex = sinPagar ? -1 : STEPS.findIndex((s) => s.key === order.status);
  const cancelado = order.status === 'cancelado';

  // La misma huella que devuelve `orderPulseAction`. Si el servidor devuelve otra,
  // es que el comerciante tocó algo y hay que rearmar la pantalla.
  const pulse = [
    order.status,
    order.paymentStatus,
    order.readyEstimate ?? '',
    order.cancelReason ?? '',
    order.paymentError ?? '',
  ].join('|');

  return (
    <StoreShell store={store}>
      <div className="mx-auto max-w-2xl">
        {cancelado ? (
          <>
            <OrderCancelled order={order} store={store} />
            {/*
              Uno cerrado por falta de pago puede reabrirse: si el pago entra después,
              vuelve a `recibido`. La pantalla lo tiene que ver sin recargar.
            */}
            {order.cancelledBy === 'vencimiento' && (
              <OrderLive code={order.code} pulse={pulse} terminal={false} />
            )}
          </>
        ) : (
        <div className="rounded-xl border border-neutral-200 bg-white p-6">
          <p className="text-xs font-bold tracking-widest text-neutral-400 uppercase">
            Pedido {order.code}
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-neutral-900">
            {sinPagar ? 'Falta el pago' : (STEPS[Math.max(0, currentIndex)]?.label ?? 'Tu pedido')}
          </h1>
          {/*
            Pedido "a revisar" (CR-0003): el comercio lo mira con más cuidado antes de
            aceptarlo. No es un estado —sigue en `recibido`— y el motivo no se cuenta:
            "cuenta nueva con monto alto" le dice a alguien que desconfían de él, y
            "ClubPay no contestó" es un problema nuestro. Se dice lo que va a pasar.
          */}
          {sinPagar ? (
            <p className="mt-2 text-sm text-neutral-600">
              {store.name} lo recibe apenas se acredite.
            </p>
          ) : order.status === 'recibido' && order.review ? (
            <p className="mt-2 text-sm text-neutral-600">
              {store.name} va a confirmar tu pedido antes de prepararlo. Cuando lo acepte
              te dice para cuándo lo tiene.
            </p>
          ) : order.status === 'recibido' && (
            <p className="mt-2 text-sm text-neutral-600">
              Todavía no lo aceptaron. Cuando lo hagan te dicen para cuándo lo tienen.
            </p>
          )}
          {order.readyEstimate && order.status === 'aceptado' && (
            <p className="mt-2 text-sm text-neutral-600">
              {store.name} lo tiene para {order.readyEstimate}.
            </p>
          )}

          <ol className="mt-6 space-y-3">
            {STEPS.map((s, i) => {
              const done = i <= currentIndex;
              const Icon =
                s.key === 'entregado'
                  ? PackageCheck
                  : s.key === 'en_camino' || s.key === 'listo'
                    ? Truck
                    : Check;
              return (
                <li key={s.key} className="flex items-start gap-3">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                      done ? 'bg-blue-600 text-white' : 'bg-neutral-100 text-neutral-400'
                    }`}
                  >
                    {done ? <Icon className="h-4 w-4" /> : <Clock className="h-3.5 w-3.5" />}
                  </span>
                  <span>
                    <span
                      className={`block text-sm font-semibold ${
                        done ? 'text-neutral-900' : 'text-neutral-400'
                      }`}
                    >
                      {s.label}
                    </span>
                    {/*
                      El hint es del paso **en curso**, no del cumplido. "Todavía no
                      lo aceptaron" colgado debajo de un tilde azul, con el pedido ya
                      aceptado y en preparación, es información vieja contradiciendo
                      a la de al lado.
                    */}
                    {i === currentIndex && s.hint && (
                      <span className="block text-xs text-neutral-500">{s.hint}</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>

          <OrderLive
            code={order.code}
            pulse={pulse}
            terminal={order.status === 'entregado' && order.paymentStatus !== 'pendiente'}
            confirmandoPago={order.paymentMethod === 'online' && order.paymentStatus === 'pendiente'}
          />
        </div>
        )}

        <div className="mt-4 rounded-xl border border-neutral-200 bg-white p-6">
          <h2 className="mb-3 text-sm font-bold text-neutral-900">Lo que pediste</h2>
          <ul className="divide-y divide-neutral-100">
            {order.lines.map((l) => (
              <li key={l.productId} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="w-8 shrink-0 font-bold text-neutral-500">{l.quantity}×</span>
                <span className="min-w-0 flex-1 truncate text-neutral-700">{l.name}</span>
                <span className="font-medium text-neutral-900">
                  {money(l.unitPriceCents * l.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <dl className="mt-4 space-y-1 border-t border-neutral-200 pt-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-neutral-600">{order.slotLabel}</dt>
              <dd className="font-medium">
                {order.feeCents === 0 ? 'Sin cargo' : money(order.feeCents)}
              </dd>
            </div>
            {order.address && (
              <div className="flex justify-between">
                <dt className="text-neutral-600">Dirección</dt>
                <dd className="font-medium">{order.address}</dd>
              </div>
            )}
            <div className="flex justify-between">
              <dt className="text-neutral-600">Pago</dt>
              <dd className="flex items-center gap-2 font-medium">
                {PAYMENT_LABEL[order.paymentMethod]}
                {/*
                  Con un estado que no conocemos se omite la etiqueta en vez de caerse:
                  antes, `reembolsado` hacía `undefined.tone` y la pantalla del pedido
                  —la que el comprador tiene abierta— se rompía entera.
                */}
                {order.paymentStatus !== 'no_aplica' &&
                  // "Falta pagarlo" en uno cancelado invita a pagar algo que ya no está.
                  !(cancelado && order.paymentStatus === 'pendiente') &&
                  PAYMENT_STATE[order.paymentStatus] && (
                  <span
                    className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                      PAYMENT_STATE[order.paymentStatus].tone
                    }`}
                  >
                    {PAYMENT_STATE[order.paymentStatus].text}
                  </span>
                )}
              </dd>
            </div>
            <div className="mt-2 flex justify-between border-t border-neutral-200 pt-2 text-base">
              <dt className="font-bold">Total</dt>
              <dd className="font-bold">{money(order.totalCents)}</dd>
            </div>
          </dl>

          {/*
            El precio se movió entre que armó el changuito y que lo mandó: empezó o
            terminó una campaña en el medio.

            Los dos casos no se cuentan igual. Que **baje** es una buena noticia y
            alcanza con decirla. Que **suba** es otra cosa: la persona se comprometió
            con un número y le están cobrando otro, y el pedido ya está hecho. Lo
            único honesto ahí es mostrar la diferencia con todas las letras y darle la
            salida mientras todavía se puede —el comercio no lo aceptó todavía—, que
            es la misma válvula de siempre: que hablen las dos personas.
          */}
          {order.priceChanged && order.expectedTotalCents !== undefined && (
            order.totalCents > order.expectedTotalCents ? (
              <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3">
                <p className="text-sm font-bold text-amber-900">El precio subió</p>
                <p className="mt-1 text-sm leading-relaxed text-amber-900">
                  Cuando lo mandaste decía {money(order.expectedTotalCents)} y quedó en{' '}
                  {money(order.totalCents)} —{' '}
                  {money(order.totalCents - order.expectedTotalCents)} más. Puede que
                  haya terminado una promoción.
                  {order.status === 'recibido' &&
                    ` ${store.name} todavía no lo aceptó: si no te sirve, decíselo con el botón de acá abajo.`}
                </p>
              </div>
            ) : order.totalCents < order.expectedTotalCents ? (
              <p className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
                <span className="font-bold">Te salió más barato.</span> Cuando lo
                mandaste decía {money(order.expectedTotalCents)} y quedó en{' '}
                {money(order.totalCents)}.
              </p>
            ) : null
          )}

          {/*
            Solo el pago con Mercado Pago tiene algo que mostrar acá. La transferencia y
            el efectivo los confirma el comerciante en NexoPOS —es el que ve su banco y
            recibe la plata— y para el comprador no hay nada que hacer en esta pantalla.
            Un pedido cancelado tampoco: su reembolso lo cuenta la tarjeta de cancelación.
          */}
          {order.paymentMethod === 'online' && !cancelado && <PagoOnline order={order} />}

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <ContactButton store={store} />
            <Link
              href={`/s/${store.slug}`}
              className="text-sm font-semibold text-blue-700 hover:underline"
            >
              Seguir comprando
            </Link>
          </div>
        </div>
      </div>
    </StoreShell>
  );
}
