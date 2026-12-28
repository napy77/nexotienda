import { useCallback, useEffect, useMemo, useSyncExternalStore } from 'react';
import {
  cambiarCantidad,
  cantidadDe,
  enElTope,
  subtotalCents,
  unidades,
  type CartLine,
} from '@compartido/carrito';
import type { Product } from '@compartido/nexopos/types';
import { claveCarrito, guardar, leer } from './guardado';

/**
 * Un carrito por comercio, como en la web (D15): no hay uno combinado entre tiendas.
 *
 * Vive fuera de las pantallas porque varias están abiertas a la vez, una sobre otra, y todas
 * tienen que ver la misma cantidad.
 */
const VACIO: CartLine[] = [];
const carritos = new Map<string, CartLine[]>();
const lecturas = new Map<string, Promise<void>>();
const oyentes = new Set<() => void>();

const avisar = () => oyentes.forEach((f) => f());

function escuchar(f: () => void) {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
}

function cargar(slug: string): Promise<void> {
  let lectura = lecturas.get(slug);
  if (!lectura) {
    lectura = leer<CartLine[]>(claveCarrito(slug)).then((guardado) => {
      carritos.set(slug, Array.isArray(guardado) ? guardado : []);
      avisar();
    });
    lecturas.set(slug, lectura);
  }
  return lectura;
}

/** Espera a que se haya leído lo guardado: si no, el primer toque lo pisaría. */
async function cambiar(slug: string, f: (lines: CartLine[]) => CartLine[]) {
  await cargar(slug);
  const antes = carritos.get(slug) ?? VACIO;
  const lines = f(antes);
  if (lines === antes) return;
  carritos.set(slug, lines);
  guardar(claveCarrito(slug), lines);
  avisar();
}

export function useCarrito(slug: string) {
  useEffect(() => {
    void cargar(slug);
  }, [slug]);
  const lines = useSyncExternalStore(
    escuchar,
    useCallback(() => carritos.get(slug) ?? VACIO, [slug]),
  );

  return useMemo(
    () => ({
      lines,
      unidades: unidades(lines),
      subtotalCents: subtotalCents(lines),
      cantidadDe: (id: string) => cantidadDe(lines, id),
      enElTope: (p: Product) => enElTope(lines, p),
      sumar: (p: Product, delta: number) => cambiar(slug, (l) => cambiarCantidad(l, p, delta)),
      vaciar: () => cambiar(slug, () => VACIO),
      sacar: (id: string) => cambiar(slug, (l) => l.filter((x) => x.product.id !== id)),
    }),
    [lines, slug],
  );
}
