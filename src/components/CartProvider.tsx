'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Product } from '@/lib/nexopos/types';
import {
  cambiarCantidad,
  cantidadDe,
  enElTope,
  subtotalCents,
  unidades,
  type CartLine,
} from '@compartido/carrito';

interface CartApi {
  lines: CartLine[];
  count: number;
  subtotalCents: number;
  quantityOf: (productId: string) => number;
  /** Ya se pidió todo lo que hay de este producto. */
  atMax: (product: Product) => boolean;
  add: (product: Product) => void;
  bump: (productId: string, delta: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
  ready: boolean;
}

const Ctx = createContext<CartApi | null>(null);

/**
 * Un carrito por comercio (D15): no hay carrito combinado entre tiendas, así que la
 * clave de storage lleva el slug. Cambiar de tienda no arrastra lo de la anterior.
 */
export function CartProvider({ slug, children }: { slug: string; children: React.ReactNode }) {
  const key = `nexotienda:carrito:${slug}`;
  const [lines, setLines] = useState<CartLine[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) setLines(JSON.parse(raw) as CartLine[]);
    } catch {
      // Ventana privada o storage bloqueado: se arranca con el carrito vacío.
    }
    setReady(true);
  }, [key]);

  useEffect(() => {
    if (!ready) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(lines));
    } catch {
      // No poder guardar no puede romper la compra en curso.
    }
  }, [key, lines, ready]);

  const add = useCallback(
    (product: Product) => setLines((prev) => cambiarCantidad(prev, product, 1)),
    [],
  );

  const bump = useCallback(
    (productId: string, delta: number) =>
      setLines((prev) => {
        const linea = prev.find((l) => l.product.id === productId);
        return linea ? cambiarCantidad(prev, linea.product, delta) : prev;
      }),
    [],
  );

  const remove = useCallback(
    (productId: string) => setLines((prev) => prev.filter((l) => l.product.id !== productId)),
    [],
  );

  const clear = useCallback(() => setLines([]), []);

  const value = useMemo<CartApi>(
    () => ({
      lines,
      ready,
      count: unidades(lines),
      subtotalCents: subtotalCents(lines),
      quantityOf: (id) => cantidadDe(lines, id),
      atMax: (product) => enElTope(lines, product),
      add,
      bump,
      remove,
      clear,
    }),
    [lines, ready, add, bump, remove, clear],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart(): CartApi {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCart fuera de CartProvider');
  return ctx;
}
