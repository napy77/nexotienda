import Link from 'next/link';
import {
  BadgeCheck,
  BookOpenCheck,
  LayoutGrid,
  PackageCheck,
  Tag,
  Truck,
  Wallet,
} from 'lucide-react';
import { ventajas, type Ventaja } from '@compartido/ventajas';
import type { Campaign, MerchantAccount, Pasillo, Store } from '@/lib/nexopos/types';

const ASPECTO: Record<Ventaja['key'], { icon: typeof Truck; tono: string }> = {
  reparto: {
    icon: Truck,
    tono: 'border-amber-200/60 bg-amber-50 text-amber-700',
  },
  retiro: {
    icon: PackageCheck,
    tono: 'border-blue-200/60 bg-blue-50 text-blue-700',
  },
  libreta: {
    icon: BookOpenCheck,
    tono: 'border-emerald-200/60 bg-emerald-50 text-emerald-700',
  },
  ofertas: {
    icon: Tag,
    tono: 'border-red-200/60 bg-red-50 text-red-700',
  },
  catalogo: {
    icon: LayoutGrid,
    tono: 'border-indigo-200/60 bg-indigo-50 text-indigo-700',
  },
  pagos: {
    icon: Wallet,
    tono: 'border-violet-200/60 bg-violet-50 text-violet-700',
  },
  verificado: {
    icon: BadgeCheck,
    tono: 'border-sky-200/60 bg-sky-50 text-sky-700',
  },
};

export function ValueProps({
  store,
  account,
  campaigns = [],
  pasillos = [],
}: {
  store: Store;
  account: MerchantAccount | null;
  campaigns?: Campaign[];
  pasillos?: Pasillo[];
}) {
  const visibles = ventajas({ store, account, campaigns, pasillos }).map((v) => ({
    ...v,
    ...ASPECTO[v.key],
    href: v.key === 'libreta' ? `/s/${store.slug}/libreta` : undefined,
  }));
  if (visibles.length === 0) return null;

  // La grilla se acomoda a lo que hay: dos tarjetas ocupan la barra entera en vez de
  // dejar un tercio en blanco.
  const columnas = visibles.length === 1 ? '' : visibles.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-3';

  return (
    <div
      className={`mb-6 grid grid-cols-1 divide-y divide-neutral-100 rounded-lg border border-neutral-200/90 bg-white p-4 shadow-xs sm:p-5 md:divide-x md:divide-y-0 ${columnas}`}
    >
      {visibles.map((p, i) => {
        const Icon = p.icon;
        const cuerpo = (
          <>
            <div
              className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border transition-transform ${p.tono} ${p.href ? 'group-hover:scale-105' : ''}`}
            >
              <Icon className="h-6 w-6" />
            </div>
            <div>
              <h4 className="text-sm leading-tight font-bold text-neutral-900">{p.title}</h4>
              <p className="mt-0.5 text-xs text-neutral-600">{p.text}</p>
            </div>
          </>
        );

        const espaciado = `flex items-center gap-4 ${i === 0 ? 'pt-2 md:pt-0' : 'pt-3 md:pt-0 md:pl-6'}`;

        return p.href ? (
          <Link
            key={p.key}
            href={p.href}
            className={`group -m-2 rounded-lg p-2 transition-colors hover:bg-neutral-50/70 ${espaciado}`}
          >
            {cuerpo}
          </Link>
        ) : (
          <div key={p.key} className={espaciado}>
            {cuerpo}
          </div>
        );
      })}
    </div>
  );
}
