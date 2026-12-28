import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { AppState } from 'react-native';

const memoria = new Map<string, unknown>();

/**
 * Lo que falló y sigue en pantalla. Cuando un pedido vuelve a andar es que volvió la señal:
 * se repiten todos. Si no, "Probar de nuevo" arregla un pedazo y el resto queda con el cartel.
 */
const fallados = new Map<object, () => void>();

export function anotarFallo(quien: object, repetir: () => void) {
  fallados.set(quien, repetir);
}

export function olvidarFallo(quien: object) {
  fallados.delete(quien);
}

export function anduvo(quien: object) {
  fallados.delete(quien);
  const pendientes = [...fallados.values()];
  fallados.clear();
  for (const repetir of pendientes) repetir();
}

/**
 * Pide datos y los recuerda mientras la app está abierta: al volver a una pantalla se ve lo
 * último y se actualiza por detrás.
 *
 * También se piden de nuevo cuando la app vuelve al frente. Si no, alguien la abre a la
 * noche y lee "Abierto ahora" con el dato de la mañana.
 *
 * Sin clave todavía no se pide nada.
 */
export function useDatos<T>(clave: string | null, pedir: () => Promise<T>) {
  const [, repintar] = useReducer((n: number) => n + 1, 0);
  const enPantalla = useRef(true);
  const [falloEn, setFalloEn] = useState<string | null>(null);
  const actual = useRef(pedir);
  const yo = useRef({}).current;
  useEffect(() => {
    actual.current = pedir;
  });

  const recargar = useCallback(async () => {
    if (clave === null) return;
    try {
      memoria.set(clave, await actual.current());
      setFalloEn(null);
      anduvo(yo);
    } catch (err) {
      console.warn(`[nexotienda] ${clave}`, err);
      setFalloEn(clave);
      if (enPantalla.current) anotarFallo(yo, () => void recargarRef.current());
    }
    repintar();
  }, [clave, yo]);
  const recargarRef = useRef(recargar);
  useEffect(() => {
    recargarRef.current = recargar;
  });

  useEffect(() => {
    enPantalla.current = true;
    void recargar();
    const oyente = AppState.addEventListener('change', (s) => {
      if (s === 'active') void recargar();
    });
    return () => {
      enPantalla.current = false;
      olvidarFallo(yo);
      oyente.remove();
    };
  }, [recargar, yo]);

  return {
    datos: (clave === null ? undefined : memoria.get(clave)) as T | undefined,
    fallo: clave !== null && falloEn === clave,
    recargar,
  };
}
