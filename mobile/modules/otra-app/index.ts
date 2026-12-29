import { requireNativeModule } from 'expo';

const OtraApp = requireNativeModule<{
  abrir(url: string, paquete: string): Promise<boolean>;
}>('OtraApp');

/**
 * Abre un enlace en la app que es su dueña, y **solo** en esa. Devuelve `false` si no está
 * instalada, o si la versión que hay todavía no lo sabe abrir: ahí se usa el navegador.
 *
 * `Linking.openURL` no alcanza: no dice si lo abrió la app o el navegador. Y un esquema propio
 * (`algo://`) lo puede anotar cualquier app: acá se va a poner una contraseña.
 *
 * `paquete` es el de Android. En iPhone lo decide el dominio, que dice cuál es su app.
 */
export const abrirEnSuApp = (url: string, paquete: string) => OtraApp.abrir(url, paquete);
