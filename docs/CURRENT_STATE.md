# Estado actual

Última revisión: **2026-12-29** (el inicio nuevo de la app)

Leer siempre junto a `CLAUDE.md`. Actualizar este archivo cuando una tarea cambie el
estado del sistema.

## En producción

Desplegado en el VPS compartido con NexoPOS y ClubPay, contra la API real de NexoPOS.
Comercio piloto: **Jure Hnos SRL** (`storeId: "1"`, slug `jure-hnos-srl`). Hay al menos
otro con catálogo grande (**Supermercado Delfín**, ~7.000 productos) y la página de
pueblo de **Morrison**.

## Funciona hoy

- **Ruteo por subdominio** con certificado comodín. Slug nuevo funciona al instante.
  Slugs viejos redirigen para siempre.
- **Catálogo real**: góndolas con árbol de subrubros, búsqueda server-side, paginado.
  La portada no carga el catálogo entero.
- **Ficha de producto** con galería (`images[]`), disponibilidad y compartible por URL.
- **Carrito y checkout anónimo** (nombre + teléfono, correo opcional), con franjas de retiro
  y reparto.
- **Pedidos**: se crean en NexoPOS y caen como nota de venta. Seguimiento con estados
  contextuales y refresco automático.
- **Comercio cerrado**: lo de góndola se puede encargar con confirmación; si el
  carrito tiene algo `declared`, se bloquea.
- **Campañas**: secciones en la portada, cinta roja por producto, "hasta X%" en el
  título, página propia por campaña.
- **Libreta**: se abre desde ClubPay (`/entrar?t=`), muestra saldo, disponible, cierre
  y vencimiento. **Se paga en ClubPay, no en la tienda.** Se cierra con "Salir".
  Revocación por `linkedAt`.
- **Pago con Mercado Pago** vía NexoPOS (`/checkout`): **probado contra el simulador
  de NexoPOS** (11/10) —rechazo con el motivo de NexoPOS, reintento con link nuevo,
  pago, «ya está pagado», y el comercio apagando Mercado Pago con el checkout
  abierto—. Solo se ofrece con `acceptsMercadoPago: true`. Se decide por `code`, nunca
  por el texto. Procedimiento en `DEPLOYMENT.md`.
- **Página del pueblo**: buscador de existencias, solo con los comercios que hicieron
  opt-in.

## A medio camino

| Qué | Qué falta |
|---|---|
| **Login con ClubPay en toda compra** (DEC-018) | Hecho en los tres lados y **apagado**. Desde el 15/01/2027, en este orden: `CLUBPAY_IDENTITY_KEY` en NexoPOS → probar entrar en un comercio sin ClubPay → `TIENDA_PIDE_LOGIN=on` acá → `TIENDA_EXIGE_CUENTA=on` en NexoPOS |
| **Emparejar la libreta en otra pantalla** (PC + código) | Construido de los tres lados: el código de NexoPOS ya apunta a `/pos/tienda/emparejar` y la pantalla de ClubPay está publicada desde la 1.7.0. `PENDIENTE DE VALIDAR` de punta a punta: ClubPay no registra ninguna petición |
| **App para Android e iPhone, con API y base propias** (ADR-0005, CR-0004) | Diseño en `a-nexo-ecosystem/PARA-NEXO-ECOSYSTEM_de-NEXOTIENDA_diseno-app.md`. **Etapa 1 desplegada el 28/12**: la API de lectura (`API_PROPIA.md`) anda en `api.nexotienda.app` y la web lee el catálogo de ahí (`NEXOTIENDA_API_URL`). **Etapas 2 a 5 construidas, sin publicar**: `mobile/`, con pueblo, tiendas, carrito, lector, login, pedido, Mercado Pago, seguimiento, libreta, Mis pedidos y avisos (`PARIDAD.md`). La web y la API de la etapa 4 están desplegadas, con los avisos prendidos y NexoPOS mandándolos. Falta: la clave de avisos de Apple (`DEPLOYMENT.md`), probar con ClubPay y Mercado Pago de verdad y en teléfonos de verdad, el ícono definitivo, y subirla a las tiendas: `PUBLICACION.md` dice qué hace Germán |
| **Mercado Pago con plata real** | En producción de los tres lados. Probado con plata real **en el mostrador** (14/10). `PENDIENTE DE VALIDAR` si esa prueba cubrió la tienda y la devolución |
| **Árbol de góndolas de 3 niveles** | Soportado; falta que NexoPOS mande el nivel del medio. Mientras tanto se derivan las hojas y la fila se corta a 12 chips |
| **Identidad para pagar en mano (CR-0003)** | En producción de los tres lados desde el 13/10, con las **reglas apagadas en todos los comercios**: NexoPOS manda `orderRules`, rechaza con `code` y canjea cuentas nacidas en la tienda. Falta probarlo de punta a punta en un comercio de prueba. |
| **Highlights** (más vendidos / más buscados) | Consumido. "Lo más buscado" va a estar vacío hasta que se junten búsquedas |

## Pendiente de otros equipos

**NexoPOS** (ordenado por cuánto duele):

1. **Aviso al comerciante cuando entra un pedido.** Marcado como lo más urgente desde
   la segunda tanda. `PENDIENTE DE VALIDAR` si se construyó.
   Al 27/12 su app móvil muestra un globito, consultando cada 20 s con la app abierta.
2. **Vencimiento del pedido (D19).** No aparece en su código al 27/12.
3. ~~Cargar la dirección y el secreto de los avisos~~: hecho el 28/12, sin tocar código.
4. ~~Ocultar los pedidos de Mercado Pago sin pagar~~: hecho y desplegado el 28/12.
5. **Aviso de campaña invisible** — ver `a-nexopos/campanas-que-no-se-ven.md`.
6. **Que el sync de fichas avise cuando el cursor no avanza** — ver
   `a-nexopos/fichas-sync-sin-aviso.md`.
7. **Desplegar `phone` y `email` en la cuenta y `contact.email` en el pedido.** Hecho
   y probado de su lado (23/11); sale con su próximo deploy. ClubPay ya puede
   mandarlos en el canje, detrás de su variable `TIENDA_CONTACTO`.
7. Nivel del medio del árbol de góndolas.
8. Interruptor manual abierto/cerrado, con la caja como fuente opcional.
9. Marca de desvinculación (`linkedAt` ya llega; confirmar que se mueve al desvincular).
10. **Login con clave de plataforma, niveles, lista de pedidos y lo que necesita la app**
    (DEC-018): los diez puntos hechos y desplegados el 28/12 (`1630023`). Contestamos en
    `a-nexopos/respuesta-login-unico.md`.

**ClubPay**: el login único y el celular como nivel 2 (DEC-018), en
`a-clubpay/cuenta-unica.md`: hecho; la página `/cuenta` está publicada. Falta que le den
a NexoPOS la clave de identidad, desde el 15/01/2027. De lo anterior, nada pendiente: el
botón «Ir a la tienda» funciona de punta a punta, el slug se lo manda NexoPOS desde el
13/10 y el QR de vinculación está publicado. **Pedido del 29/12**, que su app abra `/app/entrar` y
confirme con la huella (`a-clubpay/entrar-con-la-app.md`): hecho en su 1.15.0, con `/app/cuenta`.
**Pedido nuevo:** que «Ir a la tienda» use `/?t=`, en `a-clubpay/ir-a-la-tienda-en-la-app.md`.

**Nexo B2B**: la foto, la ubicación y las publicidades de cada pueblo
(`a-nexob2b/portada-y-publicidades-del-pueblo.md`), que NexoPOS nos pasa en `GET /v1/towns`. Los dos lo
tienen **hecho y sin desplegar** (29/12). De este lado no hay que tocar nada para recibirlo.
**Las publicidades esperan nuestro aviso**: Nexo B2B no prende la primera hasta que confirmemos que se
declararon en Google Play y la App Store y que se ajustó `/privacidad`. La paginación de `/api/v1/fichas` se arregló y NexoPOS
resincronizó el 23/9 (CR-0001).

## Problemas conocidos

- **Una campaña cuyos productos están todos agotados desaparece sin aviso**, en un
  comercio con `showsOutOfStock: false`. El comportamiento es correcto; el problema es
  que el comerciante no se entera. Pedido a NexoPOS. Diagnóstico:
  `deploy/diagnostico-campanas.sh <slug>`.
- **`deploy/agregar-host.sh` es código muerto**: era para la lista explícita de hosts,
  anterior al certificado comodín.

## Deuda técnica

- **La web y la app no tienen tests propios.** Los de `backend/` (`npm test`) cubren la API y parte
  de `compartido/`. `npm run lint` es `tsc --noEmit`.
- **`src/lib/nexopos/fixtures.data.ts`** es el volcado del prototipo de diseño. Se
  borra entero el día que no haga falta el modo sin API.
- **La portada pide el catálogo a NexoPOS aunque solo muestre estanterías**: se pide
  por ids, pero el relleno "Para empezar" pide una página de 12.
- **Sin observabilidad**: los errores van a `console.error` y se leen con
  `journalctl -u nexotienda`.

## Cambios recientes

- **El inicio nuevo de la app** (29/12, DEC-027). Encuentra el pueblo por la ubicación, que no sale del
  teléfono, y muestra rubros con íconos, comercios por su logo, portada, ofertas y lugar para
  publicidades. La API suma `GET /towns/:pueblo/offers` y la ubicación de cada pueblo. La foto del
  pueblo y las publicidades se cargan en Nexo B2B y llegan por NexoPOS: falta que lo desplieguen. La
  página web del pueblo sigue como estaba. API desplegada el 29/12 (`f177dd9`); la app, en la
  versión para la prueba interna de Google Play.
- **De ClubPay y de la web a la app** (29/12, DEC-025 y DEC-026). «Ir a la tienda» de ClubPay va a
  abrir la app con la persona ya identificada, con la dirección de siempre del comercio y `?t=`: falta
  que ellos cambien el enlace. La web muestra «Abrir en la app» y los logos de las tiendas, en
  «Próximamente» hasta publicar. Desplegado el 29/12.
- **Para que los enlaces abran la app sin tocar los Ajustes** falta la firma de Google Play: subirla a
  la prueba interna y cargar `ANDROID_HUELLAS` (`PUBLICACION.md`).
- **Entrar con la app de ClubPay** (29/12, DEC-024). La app de NexoTienda abre la de ClubPay si está
  instalada y sabe hacerlo; si no, el navegador. **Germán lo probó en su Android con ClubPay 1.15.0
  de verdad: entra y vuelve identificado.** Falta el iPhone: el 29/12 a las 13:40 la App Store de
  Argentina todavía mostraba la 1.14.1.
- **La app, etapa 5** (29/12, DEC-023). Versión 1.0.0 instalable en Android, probada en el emulador
  contra los comercios reales, solo mirando. Página de privacidad, acceso a eliminar la cuenta y
  enlaces de las tiendas que abren la app. **Web desplegada el 29/12. Sin subir a las tiendas.**
- **Avisos del pedido, etapa 4** (28/12, DEC-022). La API recibe los cambios de NexoPOS y le avisa al
  teléfono que sigue el pedido. Trae la primera base propia, solo para esto. **Desplegado y conectado
  con NexoPOS.** En Android llegó un aviso real, por Expo y Google, al emulador, con la app abierta y
  cerrada; los pedidos de la prueba eran simulados. En iPhone, solo con un envío simulado.
- **La app, etapa 3** (28/12, DEC-021): comprar, de punta a punta. Probada en los emuladores de
  Android y iPhone contra un NexoPOS, un ClubPay y un Mercado Pago **simulados**, también con el
  sistema cerrando la app durante el ingreso y el pago, y con la conexión cortada al mandar el
  pedido. La web usa las mismas reglas, ahora en `compartido/`. **Web y API desplegadas el 28/12**
  (`e5f2449`).
- **La app, etapa 2** (28/12, DEC-020). Probada en los emuladores de Android y iPhone con los
  datos reales de Morrison. La API suma los pueblos, la búsqueda por código de barras y las fotos
  por enlace. Las reglas que comparten se mudaron a `compartido/`. **Sin desplegar.**
- **«Abre hoy a las…» ya no sale mal en la web** (28/12): se calculaba con el reloj del
  servidor, en UTC. Ahora, siempre en hora argentina. **Sin desplegar.**
- **Next.js 16.5.3 y `/_next/image` apagado** (28/12). La 16.3.4 tenía fallas publicadas que
  nos alcanzaban: ejecución remota por el optimizador de imágenes, que estaba abierto y
  aceptaba cualquier sitio sin que lo usáramos, y cuelgue por Server Actions. **Desplegado
  el 28/12.** El deploy corre `npm ci`, que avisa las vulnerabilidades: hay que leerlo.
- **API propia de lectura** (28/12, DEC-019). La tienda por los dos caminos da lo mismo en
  11 pantallas contra un NexoPOS simulado; también con los datos reales de Jure y
  Morrison, en el servidor. **Desplegada el 28/12, con la web leyendo de ella.**
- **Mis pedidos, validar correo o celular desde el checkout, pedidos sin pagar y clave de
  repetición** (28/12). Probado contra un NexoPOS simulado. **Desplegado el
  28/12.**
- **Sesión de la libreta firmada** (27/12, DEC-017), y la cuenta del pedido sale de la
  sesión. **Desplegado el 27/12.** Quien tenía la libreta abierta entra de nuevo una vez
  desde ClubPay.
- **Teléfono y correo precargados con sesión; correo opcional en el carrito** (23/11).
  Salen de la ficha del cliente en NexoPOS, editables. El correo va en
  `contact.email`, para que NexoPOS pueda mandar el ticket y los avisos más adelante
  (todavía no manda ninguno). Hasta su deploy, los campos aparecen vacíos.
- **`/s/<slug>` desde otro host redirige al subdominio del comercio** (13/10). La
  página del pueblo dejaba comprar en un comercio bajo el host del pueblo: carrito y
  sesión en el origen equivocado, y ClubPay rechazaba el `volver`.
- **CR-0003, identidad para pagar en mano.** Una sesión es una persona identificada,
  no una libreta. Arreglado de paso: con sesión y pago al retirar no se mandaba ni
  cuenta ni contacto, y NexoPOS rechazaba el pedido con 400.

- **El sandbox de pagos corría en producción** hasta el 11/10. Hubo tres pedidos
  marcados pagados sin plata (pruebas de septiembre, nunca entregados — Germán lo
  confirmó). Ningún pago de libreta: ese endpoint nunca existió en NexoPOS.
- **Cobro con Mercado Pago vía NexoPOS** (CR-0002). Se retiró `lib/payments`, el
  sandbox, la pantalla `/pagar`, el pago de la libreta y todo método que marcara algo
  como pagado. `online` sale de `acceptsMercadoPago`, no de `acceptsOnlinePayment`.
- Campañas con descuento **por producto**; `discountPercent` pasó a ser el techo de la
  tanda y se muestra con "hasta". Se quitó el respaldo que le ponía el porcentaje de la
  campaña a un producto sin rebaja.
- La pila de resúmenes **se quitó de la tienda**: vive en ClubPay. La libreta contesta
  cuánto se debe y cuánto se puede cargar.
- Emparejar por código: construido, revertida la dirección (el código nace en la
  computadora), con candado de consulta única.
- `docs/` reorganizado por destinatario.

## Migraciones pendientes

`001_avisos.sql`. La corre `instalar-avisos.sh`; las que vengan, `deploy.sh`.
