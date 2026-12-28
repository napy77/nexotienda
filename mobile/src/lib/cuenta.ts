import { useEffect } from 'react';
import { compra } from './api';
import { useDatos } from './datos';
import { salir, useSesion } from './sesion';

/** Quién está mirando esta tienda, según la API: la sesión sola no prueba nada. */
export function useCuenta(slug: string) {
  const { lista, sesion, ...resto } = useSesion(slug);
  const token = sesion?.token ?? null;
  const { datos, fallo, recargar } = useDatos(
    lista ? `cuenta:${slug}:${sesion?.desde ?? ''}` : null,
    () => compra.cuenta(slug, token),
  );

  // El comercio lo desvinculó, o la sesión venció: se olvida y se dice.
  useEffect(() => {
    if (datos?.caduca && token) salir(slug, 'caduca');
  }, [datos, slug, token]);

  return { ...resto, lista, sesion, cuenta: datos?.caduca ? undefined : datos, fallo, recargar };
}
