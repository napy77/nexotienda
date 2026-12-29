/**
 * Los archivos con los que Android y iPhone comprueban que la app es nuestra. Con eso, tocar
 * un enlace de la tienda abre la app en quien la tiene, y la web en quien no.
 *
 * Los dos datos salen de las cuentas de Google y de Apple, y no son secretos. Sin cargarlos,
 * el archivo no existe y los enlaces abren la web, como siempre.
 */
const APP = 'app.nexotienda';

/**
 * Lo que abre la app. Nada más: `/entrar`, `/salir` y `/app/…` son de quien está en el
 * navegador, y si la app se los llevara, no podría entrar desde la web.
 * Van iguales en `mobile/app.json`.
 */
const CAMINOS = ['/', '/abrir', '/producto/*', '/ofertas/*', '/pedido/*'];

const noEsta = () => new Response('No está.', { status: 404 });
const json = (cuerpo: unknown) =>
  Response.json(cuerpo, { headers: { 'Cache-Control': 'public, max-age=3600' } });

/** `ANDROID_HUELLAS`: las SHA-256 con que se firma la app, separadas por coma. */
export function paraAndroid(): Response {
  const huellas = (process.env.ANDROID_HUELLAS ?? '')
    .split(',')
    .map((h) => h.trim().toUpperCase())
    .filter((h) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(h));
  if (huellas.length === 0) return noEsta();
  return json([
    {
      relation: ['delegate_permission/common.handle_all_urls'],
      target: { namespace: 'android_app', package_name: APP, sha256_cert_fingerprints: huellas },
    },
  ]);
}

/** `APPLE_EQUIPO`: el Team ID de la cuenta de Apple. */
export function paraApple(): Response {
  const equipo = (process.env.APPLE_EQUIPO ?? '').trim();
  if (!/^[A-Z0-9]{10}$/.test(equipo)) return noEsta();
  return json({
    applinks: {
      details: [{ appIDs: [`${equipo}.${APP}`], components: CAMINOS.map((c) => ({ '/': c })) }],
    },
  });
}
