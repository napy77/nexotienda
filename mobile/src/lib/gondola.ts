import { useCallback, useEffect, useRef, useState } from 'react';
import type { Product, ProductQuery } from '@compartido/nexopos/types';
import { api } from './api';
import { anduvo, anotarFallo, olvidarFallo } from './datos';

const DE_A = 60;

type Estado = { items: Product[]; total: number; paso: 'cargando' | 'listo' | 'fallo' };

/** Una góndola o una búsqueda, de a sesenta. */
export function useGondola(slug: string, { pasillo, sub, q }: ProductQuery) {
  const [estado, setEstado] = useState<Estado>({ items: [], total: 0, paso: 'cargando' });
  // Al cambiar de góndola rápido, lo que llega tarde de la anterior no puede pisar la nueva.
  const vuelta = useRef(0);
  const yo = useRef({}).current;

  const pedir = useCallback(
    async (previos: Product[]) => {
      const esta = ++vuelta.current;
      setEstado((e) => ({ items: previos, total: previos.length ? e.total : 0, paso: 'cargando' }));
      try {
        const r = await api.listProducts(slug, { pasillo, sub, q, limit: DE_A, offset: previos.length });
        if (esta !== vuelta.current) return;
        // Entre una tanda y otra se puede agotar algo y correrse la lista.
        const vistos = new Set(previos.map((p) => p.id));
        setEstado({
          items: [...previos, ...r.items.filter((p) => !vistos.has(p.id))],
          total: r.total,
          paso: 'listo',
        });
        anduvo(yo);
      } catch {
        if (esta !== vuelta.current) return;
        setEstado((e) => ({ ...e, paso: 'fallo' }));
        anotarFallo(yo, () => void pedirRef.current(previos));
      }
    },
    [slug, pasillo, sub, q, yo],
  );

  const pedirRef = useRef(pedir);

  useEffect(() => {
    pedirRef.current = pedir;
    void pedir([]);
    return () => {
      // Lo que llegue después de irse (o de cambiar de góndola) ya no le importa a nadie.
      vuelta.current++;
      olvidarFallo(yo);
    };
  }, [pedir, yo]);

  return { ...estado, seguir: () => void pedir(estado.items) };
}
