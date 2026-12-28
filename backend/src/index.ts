import { catalogoDeNexoPos } from '../../compartido/nexopos/catalogo';
import { cuentasDeNexoPos } from '../../compartido/nexopos/cuentas';
import { selladoCon } from '../../compartido/servidor/sesion';
import { crearApi } from './api';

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

const app = crearApi(
  catalogoDeNexoPos({ base: NEXOPOS_API_URL, clave: NEXOPOS_KEY_CATALOGO, esperaMs: 10_000 }),
  {
    appMinima: APP_VERSION_MINIMA,
    publica: API_PUBLICA,
    compra: {
      nexopos: cuentasDeNexoPos({
        base: NEXOPOS_API_URL,
        clavePedidos: () => exigir('NEXOPOS_KEY_PEDIDOS', NEXOPOS_KEY_PEDIDOS),
        claveCuentas: () => exigir('NEXOPOS_KEY_CUENTAS', NEXOPOS_KEY_CUENTAS),
        // Más que al leer: para aceptar un pedido, NexoPOS le pregunta a ClubPay.
        esperaMs: 20_000,
      }),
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
