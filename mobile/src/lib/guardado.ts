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

export function borrar(clave: string): void {
  AsyncStorage.removeItem(clave).catch(() => {});
}

export const CLAVE_PUEBLO = 'nexotienda:pueblo';
export const claveCarrito = (slug: string) => `nexotienda:carrito:${slug}`;
export const claveComprados = (slug: string) => `nexotienda:comprados:${slug}`;
export const claveBorrador = (slug: string) => `nexotienda:borrador:${slug}`;
export const claveIntento = (slug: string) => `nexotienda:intento:${slug}`;
/** En qué comercios se entró. Las sesiones van aparte, en el guardado seguro. */
export const CLAVE_SESIONES = 'nexotienda:sesiones';
/** Qué pedidos avisan en este teléfono, y de qué comercio son. */
export const CLAVE_SEGUIDOS = 'nexotienda:seguidos';
