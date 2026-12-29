import pg from 'pg';
import { catalogoDeNexoPos } from '../../compartido/nexopos/catalogo';
import { cuentasDeNexoPos } from '../../compartido/nexopos/cuentas';
import { selladoCon } from '../../compartido/servidor/sesion';
import { crearApi } from './api';
import { avisador } from './avisos/avisador';
import { baseDeAvisos } from './avisos/base';
import { correoDeExpo } from './avisos/expo';
import { ubicador } from './ubicacion';

const {
  NEXOPOS_API_URL,
  NEXOPOS_KEY_CATALOGO,
  NEXOPOS_KEY_PEDIDOS,
  NEXOPOS_KEY_CUENTAS,
  API_PORT,
  API_PUBLICA,
  APP_VERSION_MINIMA,
  CLUBPAY_WEB_URL,
  TIENDA_WEB,
  NEXOTIENDA_DATABASE_URL,
  NEXOPOS_WEBHOOK_SECRET,
  EXPO_ACCESS_TOKEN,
  EXPO_PUSH_URL,
} = process.env;

if (!NEXOPOS_API_URL || !NEXOPOS_KEY_CATALOGO) {
  console.error('[nexotienda-api] Faltan NEXOPOS_API_URL o NEXOPOS_KEY_CATALOGO en /opt/nexotienda/.env');
  process.exit(1);
}

/** Sin una de estas la vidriera anda igual; lo que falla es comprar, y el log dice por qué. */
function exigir(nombre: string, valor: string | undefined): string {
  if (!valor) throw new Error(`Falta ${nombre} en /opt/nexotienda/.env`);
  return valor;
}

const nexopos = cuentasDeNexoPos({
  base: NEXOPOS_API_URL,
  clavePedidos: () => exigir('NEXOPOS_KEY_PEDIDOS', NEXOPOS_KEY_PEDIDOS),
  claveCuentas: () => exigir('NEXOPOS_KEY_CUENTAS', NEXOPOS_KEY_CUENTAS),
  // Más que al leer: para aceptar un pedido, NexoPOS le pregunta a ClubPay.
  esperaMs: 20_000,
});

/** Los avisos necesitan la base y el secreto. Sin ellos se vende igual, sin avisar. */
function armarAvisos() {
  if (!NEXOTIENDA_DATABASE_URL || !NEXOPOS_WEBHOOK_SECRET) {
    console.log('[nexotienda-api] avisos apagados: faltan NEXOTIENDA_DATABASE_URL o NEXOPOS_WEBHOOK_SECRET');
    return undefined;
  }
  const pool = new pg.Pool({
    connectionString: NEXOTIENDA_DATABASE_URL,
    max: 5,
    connectionTimeoutMillis: 5_000,
  });
  // Sin esto, que PostgreSQL se reinicie tira abajo la API entera.
  pool.on('error', (e) => console.error('[nexotienda-api] se cortó una conexión a la base', e));
  const base = baseDeAvisos(pool);
  const getOrder = nexopos.getOrder;
  const cartero = avisador({
    base,
    getOrder,
    correo: correoDeExpo({ base: EXPO_PUSH_URL || undefined, token: EXPO_ACCESS_TOKEN }),
  });
  cartero.arrancar();
  return { base, avisador: cartero, getOrder, secreto: NEXOPOS_WEBHOOK_SECRET };
}

const app = crearApi(
  catalogoDeNexoPos({ base: NEXOPOS_API_URL, clave: NEXOPOS_KEY_CATALOGO, esperaMs: 10_000 }),
  {
    appMinima: APP_VERSION_MINIMA,
    publica: API_PUBLICA,
    avisos: armarAvisos(),
    ubicar: ubicador(),
    compra: {
      nexopos,
      sellado: selladoCon(NEXOPOS_KEY_CUENTAS),
      pideLogin: () => process.env.TIENDA_PIDE_LOGIN === 'on',
      clubpayWeb: CLUBPAY_WEB_URL || 'https://www.clubpay.com.ar',
      tiendaWeb: TIENDA_WEB || 'https://{slug}.nexotienda.app',
    },
  },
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
