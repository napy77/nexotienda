import { catalogoDeNexoPos } from '../../compartido/nexopos/catalogo';
import { crearApi } from './api';

const { NEXOPOS_API_URL, NEXOPOS_KEY_CATALOGO, API_PORT, API_PUBLICA, APP_VERSION_MINIMA } = process.env;

if (!NEXOPOS_API_URL || !NEXOPOS_KEY_CATALOGO) {
  console.error('[nexotienda-api] Faltan NEXOPOS_API_URL o NEXOPOS_KEY_CATALOGO en /opt/nexotienda/.env');
  process.exit(1);
}

const app = crearApi(
  catalogoDeNexoPos({ base: NEXOPOS_API_URL, clave: NEXOPOS_KEY_CATALOGO, esperaMs: 10_000 }),
  { appMinima: APP_VERSION_MINIMA, publica: API_PUBLICA },
);

const puerto = Number(API_PORT) || 3101;
// Solo este servidor. A internet sale por nginx, y de eso depende `ipDeAfuera`.
const server = app.listen(puerto, '127.0.0.1', (err) => {
  if (err) {
    console.error('[nexotienda-api] No se pudo abrir el puerto', err);
    process.exit(1);
  }
  console.log(`[nexotienda-api] escuchando en 127.0.0.1:${puerto}`);
});

// Al reiniciar, que terminen las consultas que ya entraron.
process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
  server.closeIdleConnections();
});
