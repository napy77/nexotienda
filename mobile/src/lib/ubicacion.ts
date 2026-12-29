import * as Location from 'expo-location';
import { Platform } from 'react-native';
import { puebloCercano } from '@compartido/cerca';
import type { Town } from '@compartido/nexopos/types';

export type Busqueda =
  | { como: 'encontrado'; town: Town }
  /** Se sabe dónde está, y no hay ningún pueblo nuestro cerca. */
  | { como: 'lejos' }
  /** `bloqueado`: el sistema ya no deja preguntar; se cambia en los Ajustes. */
  | { como: 'sin_permiso'; bloqueado: boolean }
  | { como: 'sin_ubicacion' };

/** Más vieja que esto, quien viaja ya puede estar en otro pueblo. */
const FRESCA_MS = 5 * 60_000;

/**
 * En qué pueblo está este teléfono.
 *
 * **La ubicación no sale de acá**: la API manda dónde queda cada pueblo y la cuenta se hace en el
 * teléfono. Alcanza con la aproximada, y es la única que se pide.
 */
export async function buscarPueblo(towns: Town[], preguntar: boolean): Promise<Busqueda> {
  try {
    let permiso = await Location.getForegroundPermissionsAsync();
    if (!permiso.granted && preguntar && permiso.canAskAgain) {
      permiso = await Location.requestForegroundPermissionsAsync();
    }
    if (!permiso.granted) return { como: 'sin_permiso', bloqueado: !permiso.canAskAgain };

    if (preguntar && Platform.OS === 'android') {
      // Si la ubicación está apagada, o solo por GPS, Android ofrece prenderla; con el permiso
      // aproximado, por GPS no contesta. Si no quiere, se sigue con lo que haya.
      await Location.enableNetworkProviderAsync().catch(() => {});
    }
    if (!(await Location.hasServicesEnabledAsync())) return { como: 'sin_ubicacion' };

    const donde =
      (await Location.getLastKnownPositionAsync({ maxAge: FRESCA_MS })) ??
      (await Promise.race([
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Low,
          // Ya se ofreció arriba. Sin esto el cartel saldría también al abrir el inicio.
          mayShowUserSettingsDialog: false,
        }),
        new Promise<null>((ok) => setTimeout(() => ok(null), 10_000)),
      ]));
    if (!donde) return { como: 'sin_ubicacion' };
    // Si no se pudo ubicar ningún pueblo, no se sabe si está lejos.
    if (towns.every((t) => t.lat === undefined)) return { como: 'sin_ubicacion' };
    const { latitude: lat, longitude: lon } = donde.coords;
    const town = puebloCercano(towns, { lat, lon });
    return town ? { como: 'encontrado', town } : { como: 'lejos' };
  } catch (err) {
    // La ubicación del teléfono apagada también cae acá.
    console.warn('[nexotienda] sin ubicación', err);
    return { como: 'sin_ubicacion' };
  }
}
