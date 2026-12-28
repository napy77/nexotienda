import { notFound } from 'next/navigation';
import Link from 'next/link';
import { ChevronRight, ReceiptText } from 'lucide-react';
import { nexopos } from '@/lib/nexopos';
import { libretaDeLaSesion } from '@/lib/libreta';
import { money } from '@/lib/format';
import { estadoDe, fechaDelPedido } from '@compartido/pedido';
import { TONO } from '@/components/tono';
import type { OrderPage } from '@/lib/nexopos/types';
import { EntrarConClubPay } from '@/components/EntrarConClubPay';
import { LibretaBar } from '@/components/LibretaBar';
import { StoreShell } from '@/components/StoreShell';

/**
 * «Mis pedidos», CON ESTE COMERCIO.
 *
 * Salen de NexoPOS por la cuenta de la sesión, así que se ven igual en cualquier
 * aparato. Los de otros comercios no están y no pueden estar: la sesión es de esta
 * tienda, y nadie de este lado sabe que es la misma persona (P3).
 */

export default async function PedidosPage({
  params,
  searchParams,
}: {
  params: Promise<{ sub: string }>;
  searchParams: Promise<{ desde?: string | string[] }>;
}) {
  const { sub } = await params;
  const { desde } = await searchParams;
  const store = await nexopos.getStore(sub);
  if (!store) notFound();
  const { account, displayName } = await libretaDeLaSesion(store);

  if (!account) {
    return (
      <StoreShell store={store}>
        <div className="mx-auto max-w-lg rounded-xl border border-neutral-200 bg-white p-8 text-center">
          <ReceiptText className="mx-auto h-8 w-8 text-neutral-300" />
          {displayName ? (
            // La sesión vale pero NexoPOS no contestó. No se le dice que no tiene pedidos.
            <p className="mt-3 text-sm font-semibold text-neutral-800">
              No pudimos traer tus pedidos. Probá de nuevo en un momento.
            </p>
          ) : (
            <>
              <p className="mt-3 text-sm font-semibold text-neutral-800">
                Entrá para ver tus pedidos
              </p>
              <p className="mt-1 mb-5 text-sm text-neutral-500">
                Vas a ver los que hiciste en {store.name} con tu cuenta de ClubPay.
              </p>
              <EntrarConClubPay
                clubpayWeb={process.env.CLUBPAY_WEB_URL || 'https://www.clubpay.com.ar'}
              />
            </>
          )}
        </div>
      </StoreShell>
    );
  }

  let pagina: OrderPage | null = null;
  try {
    pagina = await nexopos.listOrders(
      store.id,
      account.accountId,
      typeof desde === 'string' ? desde : undefined,
    );
  } catch (e) {
    console.error('[nexotienda] listOrders falló', e);
  }

  return (
    <StoreShell store={store}>
      <LibretaBar store={store} accountName={displayName} conLibreta={account.creditEnabled} />
      <h1 className="mb-1 text-2xl font-black tracking-tight text-neutral-900">Mis pedidos</h1>
      <p className="mb-5 text-sm text-neutral-600">
        Los que hiciste en {store.name} con tu cuenta.
      </p>

      {!pagina ? (
        <p className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm font-semibold text-neutral-800">
          No pudimos traer tus pedidos. Probá de nuevo en un momento.
        </p>
      ) : pagina.items.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-neutral-800">
            {desde ? 'No hay más pedidos.' : 'Todavía no hay pedidos hechos con esta cuenta.'}
          </p>
          <Link
            href={`/s/${store.slug}`}
            className="mt-3 inline-block text-sm font-semibold text-blue-700 hover:underline"
          >
            Ir a la tienda
          </Link>
        </div>
      ) : (
        <ul className="space-y-2">
          {pagina.items.map((o) => {
            const e = estadoDe(o);
            return (
              <li key={o.code}>
                <Link
                  href={`/s/${store.slug}/pedido/${encodeURIComponent(o.code)}`}
                  className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-4 transition-colors hover:border-neutral-300"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-neutral-900">
                      {fechaDelPedido(o.createdAt)}
                    </span>
                    <span className="block truncate text-xs text-neutral-500">
                      {o.code} · {o.slotLabel}
                    </span>
                    <span
                      className={`mt-1.5 inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${TONO[e.tono]}`}
                    >
                      {e.texto}
                    </span>
                  </span>
                  <span className="text-sm font-bold text-neutral-900">{money(o.totalCents)}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {pagina?.nextCursor && (
        <Link
          href={`/s/${store.slug}/pedidos?desde=${encodeURIComponent(pagina.nextCursor)}`}
          className="mt-4 inline-block text-sm font-semibold text-blue-700 hover:underline"
        >
          Ver los anteriores
        </Link>
      )}
    </StoreShell>
  );
}
