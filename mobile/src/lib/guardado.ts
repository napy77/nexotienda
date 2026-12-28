import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Lo que queda en el teléfono: el pueblo elegido, los carritos y lo que se compró. Las claves
 * de los carritos y de lo comprado son las mismas que usa la web en el navegador.
 */
export async function leer<T>(clave: string): Promise<T | null> {
  try {
    const crudo = await AsyncStorage.getItem(clave);
    return crudo ? (JSON.parse(crudo) as T) : null;
  } catch {
    return null;
  }
}

/** No poder guardar no puede romper lo que la persona está haciendo. */
export function guardar(clave: string, valor: unknown): void {
  AsyncStorage.setItem(clave, JSON.stringify(valor)).catch(() => {});
}

export const CLAVE_PUEBLO = 'nexotienda:pueblo';
export const claveCarrito = (slug: string) => `nexotienda:carrito:${slug}`;
export const claveComprados = (slug: string) => `nexotienda:comprados:${slug}`;
