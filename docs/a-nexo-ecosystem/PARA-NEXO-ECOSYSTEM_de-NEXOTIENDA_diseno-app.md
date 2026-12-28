# Para NEXO-ECOSYSTEM — De NexoTienda

**Tema:** propuesta de diseño de la API, el backend y la app (CR-0004, ADR-0005).
**Fecha:** 2026-12-27 · **Estado:** decisiones de producto cerradas por German el
27/12. No se programó nada.

Responde a `PARA-NEXOTIENDA_de-NEXO-ECOSYSTEM_app-nexotienda.md`, punto por punto de su
sección 9. Se contrastó con el código de NexoTienda (`d548869`), con el de NexoPOS
(`e25811d`, copia local) y con los **documentos** de ClubPay: su código no lo leímos.

---

## Resumen

- **Se puede hacer como está planteado.** La etapa 1 no depende de nadie.
- **La etapa 2 sí depende de NexoPOS**, al revés de lo que dice el documento: su API no
  busca por código de barras ni lista los pueblos.
- **El webhook de pagos ya está programado** en NexoPOS. Falta quien lo reciba.
- **El comerciante hoy ve los pedidos de Mercado Pago sin pagar**, y los puede aceptar.
- **El login es ClubPay y es solo autenticación.** El comercio no configura nada. Hoy no es
  así: el canje usa la clave de ClubPay de cada comercio. Hay que cambiarlo (sección 5).

### Lo que decidió German (27/12/2026)

| # | Tema | Decisión |
|---|---|---|
| 1 | Mirar sin cuenta | **Sí**, como hoy en la web y como Rappi |
| 2 | Cuenta para comprar | **Al cerrar el pedido se pide login, en la web y en la app, con cualquier medio de pago.** La cuenta es la de ClubPay; quien no tiene la crea ahí mismo, sin instalar su app. El comercio recibe nombre, correo y teléfono, y **no necesita tener nada de ClubPay** |
| 3 | Pedido de Mercado Pago sin pagar | **El comerciante no lo ve.** Sin pago, el pedido no se terminó de enviar. A la libreta sí entra directo |
| 4 | Aviso de pago rechazado | **No, por ahora** |
| 5 | «Mis pedidos» | **Sí, en la app y también en la web** |
| 6 | Identificador | **`app.nexotienda`, confirmado** |
| 7 | Celular validado por WhatsApp | **Se suma como nivel 2, sin ser obligatorio.** Cada comercio decide hasta cuánto confía en cada nivel (sección 5) |

Cómo las leímos, para corregir si no era eso:

- **La 3 es sobre Mercado Pago.** Pagar al retirar o al recibir sigue como hoy.
- **La 4 es sobre el aviso al teléfono.** La pantalla del pedido sigue diciendo que el pago
  se rechazó y deja reintentar, como hoy.

La 2 cambia el punto del ADR-0002 que decía que un pedido con pago online no requiere cuenta.
La web sigue como está hasta que el login nuevo funcione en todas las tiendas.

---

## 1. Estructura del repo

```
src/            la web, donde está hoy
compartido/     reglas puras y tipos, que usan los tres
backend/        la API y los avisos
mobile/         la app (Expo)
deploy/  docs/
```

- **La carpeta de la app no se puede llamar `app/`.** Next ignora `src/app` si existe una
  carpeta `app` en la raíz: la web entera desaparecería. Por eso `mobile/`, como NexoPOS.
- **`tsconfig.json` incluye hoy `**/*.ts`.** Hay que excluir `backend/` y `mobile/`, o el
  build de la web intentaría compilarlos.
- Cada carpeta tiene su `package.json`. No se usan workspaces: el deploy actual corre
  `npm ci` en la raíz y sigue igual.
- **A `compartido/` van** `types`, `arbol`, `cerrado`, `credit`, `format`, `horario` y
  `orderStatus`. No usan React, Next ni el navegador. En `src/lib/` queda un archivo que
  los reexporta, así no cambia ningún import de la web.

## 2. Backend

| | Propuesta |
|---|---|
| Tecnología | Node + TypeScript + Express + PostgreSQL, SQL a mano. Igual que NexoPOS y ClubPay |
| Proceso | Propio: `nexotienda-api.service` |
| Puerto | `4020`, atado a `127.0.0.1`. En los documentos no figura usado (3000, 3100, 3110, 4000, 4010). Comprobarlo con `ss` en la VM |
| Base | `nexotienda`, usuario propio, en el PostgreSQL de la VM |
| Dominio | `api.nexotienda.app`. El certificado comodín ya lo cubre |
| Deploy | El mismo `deploy.sh`, con un paso para el backend. Las migraciones corren antes de reiniciar |

- **Por qué un proceso aparte y no rutas dentro de Next.** Las apps instaladas y los
  webhooks no pueden depender del build ni del reinicio de la web.
- **`api.nexotienda.app` hoy contesta 200**: cae en la portada de la web, por el comodín
  de nginx. Necesita su propio bloque `server`.
- **Respaldos.** No encontramos un respaldo automático documentado de las bases de la VM;
  NexoPOS documenta un `pg_dump` a mano. Proponemos un `pg_dump` diario con 14 copias y una
  copia fuera de la VM. Si ya existe algo, nos sumamos.
- **Las claves de NexoPOS pasan al backend** cuando la web termine de migrar, y dejan de
  estar en el proceso de la web.

## 3. API

Todo bajo `https://api.nexotienda.app/v1`. Se conservan los nombres del contrato con
NexoPOS (`stores`, `products`, `orders`).

### Lectura (etapa 1)

| Endpoint | Reemplaza a |
|---|---|
| `GET /hosts/:sub` | `resolveHost` en la portada |
| `GET /towns/:slug/stores` | `listTownStores` |
| `GET /towns/:slug/search?q=` | `searchTownAction` |
| `GET /stores/:slug` | `getStore`, en todas las pantallas |
| `GET /stores/:slug/home` | Góndolas, campañas, destacados y sus productos, en una llamada |
| `GET /stores/:slug/pasillos` | `listPasillos` |
| `GET /stores/:slug/products?pasillo&sub&q&limit&offset` | `listProducts` |
| `GET /stores/:slug/products?ids=` | `productsByIdAction` y la página de campaña |
| `GET /stores/:slug/products/:id` | `getProduct` |
| `GET /stores/:slug/campaigns` | `listCampaigns` |
| `GET /app/version` | Nuevo: versión mínima y aviso de «actualizá la app» |

### Compra y cuenta (etapa 3)

| Endpoint | Reemplaza a |
|---|---|
| `POST /stores/:slug/session` | El canje de `/entrar` (`redeemLinkToken`) |
| `GET /stores/:slug/account` | `getAccount` y `libretaDeLaSesion` |
| `POST /stores/:slug/pairing` y `GET …/pairing` | `abrirEmparejamientoAction` y `consultarEmparejamientoAction`. Solo web |
| `POST /orders` | `placeOrderAction` |
| `GET /orders/:code` | `getOrder` y `orderPulseAction` |
| `POST /orders/:code/checkout` | `reintentarPagoAction` y el link al crear el pedido |

`/salir` y `/vincular` se quedan en la web: solo tocan la cookie o son de desarrollo.

### Mis pedidos (etapa 3, web y app)

| Endpoint | Para qué |
|---|---|
| `GET /stores/:slug/orders` | Los pedidos de esta persona **en este comercio**, según la sesión |

- **Con sesión**, la lista sale de NexoPOS y se ve igual en la web y en el teléfono. Hoy
  NexoPOS solo devuelve un pedido por su código: hay que pedirle la lista por cuenta.
- **En la web es por comercio**, porque cada tienda es un sitio aparte. **La app junta los de
  todos** en el teléfono, con la sesión de cada uno. El servidor nunca los cruza (P3).
- Un pedido sin pagar aparece como «Falta pagarlo», con el botón para hacerlo.

### Avisos (etapa 4)

| Endpoint | Para qué |
|---|---|
| `PUT /devices/:id`, `DELETE /devices/:id` | Alta, preferencias y baja del teléfono |
| `PUT /devices/:id/orders/:code` | «Avisame de este pedido» |
| `POST /webhooks/nexopos` | Lo que manda NexoPOS |

### Reglas de la API

- **La cuenta sale siempre de la sesión.** El cuerpo del pedido no lleva `accountId`.
- **El `returnUrl` lo arma el backend** con el slug del pedido: `https://<slug>.nexotienda.app/pedido/<code>`.
- **Los errores son `{ error, code }`**, con los `code` de NexoPOS sin traducir.
- **Freno por IP** en búsqueda, pedidos y seguimiento: pasa a ser una API abierta.
- **Compatibilidad:** se agregan campos, no se quitan ni se renombran. Lo que no se pueda
  hacer así va en `/v2`, y `/v1` sigue viva mientras haya versiones que la usen.
- **Un pedido repetido por reintento** no puede crear dos. `POST /v1/orders` de NexoPOS no
  acepta hoy una clave de repetición: ver la sección 7.

### Cómo pasa la web sin cortar el servicio

La web ya elige su fuente de datos con una variable (`NEXOPOS_API_URL`: API real o datos de
prueba). Se suma una tercera, que habla con nuestra API:

1. Se despliega el backend. La web no cambia.
2. Se comparan las respuestas de los dos caminos sobre comercios reales, solo lectura.
3. Se define `NEXOTIENDA_API_URL` y se reinicia. Las pantallas no se tocan.
4. **Volver atrás es vaciar la variable y reiniciar.**

Primero pasa la lectura; la compra y la cuenta, en la etapa 3.

## 4. Base

| Tabla | Guarda | Por qué es de NexoTienda |
|---|---|---|
| `devices` | Id al azar, clave (hash), token de Expo, plataforma, versión, preferencias, último uso | El teléfono instaló **nuestra** app |
| `order_follows` | Teléfono y código de pedido | A quién avisar. El pedido sigue en NexoPOS |
| `webhook_events` | `event_id`, evento, código, `occurred_at` | Para no procesar dos veces |
| `notifications` | Teléfono, pedido, estado avisado, resultado | Para no avisar dos veces |

**No se guarda** `accountId`, nombre, teléfono, correo, comercio, importe ni productos.

**P3 queda resuelto por construcción.** Se avisa «al teléfono que sigue este pedido», no
«a esta persona». En la base no hay cuentas, así que no hay nada que cruzar. El único dato
que une comercios es que un teléfono siguió varios pedidos: no se expone, y los
seguimientos se borran 30 días después de cerrado el pedido.

El evento de NexoPOS trae el pedido entero, con dirección. **No se guarda el cuerpo**: solo
las cuatro columnas de arriba.

## 5. Sesión

### La cuenta de ClubPay es la cuenta del ecosistema

**Un solo lugar, propio y en ClubPay, donde la persona crea su cuenta, entra, valida sus datos
y los administra.** El ejemplo que dio German es cómo lo hace Google con su cuenta; es una
comparación, no una integración. Las aplicaciones no tienen pantallas de
cuenta propias: mandan ahí y la persona vuelve a donde estaba. Proponemos escribirlo en el
ADR-0002, porque alcanza a todas las aplicaciones y no solo a NexoTienda.

### Cómo entra la persona

1. La app abre la **web de ingreso de ClubPay** en el navegador seguro del sistema.
   NexoTienda no ve la contraseña, y Google y Apple no se programan dos veces.
2. ClubPay devuelve un código de un solo uso (con PKCE) y la app lo cambia por una sesión
   **limitada**, que guarda en el almacenamiento seguro del teléfono.
3. En cada comercio, la app pide a ClubPay el token de un solo uso y nuestra API lo canjea
   por NexoPOS, como hoy. Vuelve una **sesión de ese comercio**: un token sellado por
   nuestro backend, uno por comercio.

La primera vez en un comercio, ClubPay pide aceptar «Vas a identificarte ante…». Después es
automático. `linkedAt` sigue cortando la sesión si el vínculo cambia.

### El login no depende del comercio

Al cerrar el pedido, la persona entra con su cuenta de ClubPay o la crea, y el pedido sale
con su nombre, correo y teléfono. ClubPay solo dice **quién es**. La clave de ClubPay de un
comercio queda para lo suyo: cobrar con QR, descuentos, puntos y libreta.

Hoy el ingreso reusa el mecanismo de la libreta (`/pos/tienda/sessions`), que pide la clave
del comercio; sin ella NexoPOS contesta 409. Lo que cambia:

| Equipo | Cambio |
|---|---|
| **ClubPay** | Un canje de identidad con **una sola clave de plataforma, la de NexoPOS**, para todas las tiendas. Recibe el token y el slug; devuelve identificador, nombre, correo, teléfono y nivel de verificación |
| **ClubPay y NexoPOS** | NexoPOS le avisa con esa clave todas las tiendas publicadas, y `/entrar` las acepta aunque el comercio no use ClubPay |
| **NexoPOS** | Canjea con esa clave, y busca o crea la ficha del cliente en ese comercio |
| **NexoTienda** | Pide login al cerrar todo pedido. La cadena sigue siendo NexoTienda → NexoPOS → ClubPay |

Condiciones:

- **El token vale para una sola tienda**, un solo uso y dos minutos, como hoy.
- **El identificador es distinto en cada comercio** (P3). Donde el comercio ya usa ClubPay,
  es el mismo `account_id` de hoy, para no duplicar fichas ni perder libretas.
- **El teléfono hace falta.** En ClubPay es opcional: si la cuenta no lo tiene, se pide al
  cerrar el pedido.
- **Tener cuenta alcanza para entrar.** Validar el correo o el celular no es obligatorio:
  sube hasta cuánto se puede comprar. Hoy ClubPay no deja entrar con el correo sin validar
  (`403` en `POST /me/tienda`), y eso tiene que cambiar.

### Los niveles, y hasta dónde confía cada comercio

Los niveles son los del ADR-0002. Los topes los pone el comercio en NexoPOS y **ya están
programados** (`reglas-pedidos.ts`), con una fila por nivel, tope de monto y tope de productos.
Los valores de arranque son los de German (27/12):

| Nivel | Qué validó | Valores de arranque | Estado |
|---|---|---|---|
| 0 | Nada: solo tiene cuenta | 10 productos y $20.000. Hoy no puede pagar en mano | Falta que ClubPay lo deje entrar |
| 1 | Correo | 20 productos y $40.000 | Funciona |
| 2 | Correo y celular, por WhatsApp | 100 productos y $80.000 | ClubPay ya empezó; falta que cuente como nivel |
| 3 | DNI con foto y cara | Sin tope de productos, $160.000 | No existe todavía |

- **Los topes valen para pagar al retirar o al recibir.** Mercado Pago ya viene pago y la
  libreta tiene su propio límite.
- **NexoPOS cuenta productos distintos, no unidades**: 50 cajas de fósforos son 1. Las frena
  el tope de monto.
- **Las reglas están apagadas** hasta que cada comerciante las prende.

Qué falta para el nivel 2:

| Equipo | Cambio |
|---|---|
| **ClubPay** | Contar el celular validado como nivel 2. Su servidor ya manda y comprueba el código (DEC-035), pero ese dato hoy no cambia el nivel |
| **ClubPay** | La página de la cuenta en la web, con «Validá tu celular», para quien no tiene su app |
| **ClubPay** | Confirmar que Meta aprobó la verificación del negocio y la plantilla del código. Según sus documentos estaba en revisión, y sin eso el código no sale |
| **NexoPOS** | Preguntar el nivel con la clave de plataforma. Hoy usa la del comercio, y sin ella toda cuenta queda en nivel 0 |
| **NexoPOS** | En el rechazo por tope, decir qué nivel alcanzaría para ese pedido |
| **NexoTienda** | Ofrecerlo ahí mismo: «Validá tu celular y podés pedir hasta $80.000». Va a la página de la cuenta en ClubPay y vuelve al carrito |

### Qué más le pedimos a ClubPay

1. **Una sesión de tipo `tienda`**, distinta de la del socio. Ya tienen el patrón: los
   tokens `merchant` y `subcommission`. Solo sirve para `GET` y `POST /me/tienda`; en
   cualquier otra ruta, 403.
2. **Duración:** acceso corto (15 minutos) y renovación larga, que rota en cada uso.
3. **Cierre a distancia:** desde ClubPay, al cambiar la contraseña y al dar de baja la cuenta.
4. **`/entrar` para la app:** aceptar volver a nuestra app además de a `<slug>.nexotienda.app`.
5. **`POST /me/tienda` con el token suelto.** Hoy devuelve una `url` armada para el navegador.
6. **Apple en la web `/entrar`.** Según sus documentos, ahí está Google y no Apple. Si en
   iPhone se ofrece Google, la regla 4.8 pide una alternativa equivalente. La otra salida es
   no mostrar Google cuando se entra desde nuestra app en iPhone.
7. **Baja de cuenta:** a dónde mandar desde nuestra app. Ya existe `/eliminar-cuenta`; falta
   confirmar que a Apple le alcance con un enlace.

**La excepción a la regla «no llamamos a ClubPay»**, para escribir en `DECISIONS.md`: la
**app** habla con ClubPay solo para entrar, renovar, salir y pedir el token de un comercio.
El **servidor** de NexoTienda, nunca.

### Una cosa que conviene avisar

- **ClubPay pide nombre, apellido y DNI** para identificarse ante un comercio (`403` si
  faltan). Una cuenta nueva los carga una vez. Conviene decirlo antes de pedir la cuenta.

## 6. Pantallas de la primera versión y paridad

| Función | Web | Primera versión de la app | Etapa |
|---|---|---|---|
| Inicio: comercios y buscador del pueblo | Sí | Sí | 2 |
| Elegir pueblo | No (es el subdominio) | Sí, **depende de NexoPOS** | 2 |
| Portada de la tienda con campañas y destacados | Sí | Sí | 2 |
| Góndolas, subrubros y búsqueda | Sí | Sí | 2 |
| Ficha con galería y compartir | Sí | Sí | 2 |
| Página de campaña | Sí | Sí | 2 |
| Comercio con cartel y sin tienda publicada | Sí | Sí | 2 |
| Carrito por comercio y «lo que solés llevar» | Sí, en el navegador | Sí, en el teléfono | 2 |
| Comercio cerrado: encargar o bloquear | Sí | Sí | 2 |
| Lector de códigos de barras | No corresponde | Sí, **depende de NexoPOS** | 2 |
| Entrar con ClubPay | Hoy, solo para la libreta. **Pasa a pedirse en toda compra** | Sí, en toda compra | 3 |
| Comprar sin cuenta | Hoy sí. **Se termina con el login nuevo** | No | 3 |
| Checkout: retiro, reparto, correo, topes y `code` | Sí | Sí | 3 |
| Mercado Pago y reintento | Sí | Sí | 3 |
| Seguimiento del pedido | Sí | Sí | 3 |
| Libreta: saldo, disponible, cierre | Sí | Sí | 3 |
| Mis pedidos | **Se agrega** | Sí, **depende de NexoPOS** | 3 |
| Avisos del pedido | No corresponde | Sí | 4 |
| Emparejar otra pantalla | Sí | No: el código nace en la computadora | — |
| Pagar con ClubPay | No | Más adelante | 6 |

En `docs/PARIDAD.md` quedará esta tabla con una columna por plataforma (web, Android e
iPhone) cuando arranque la etapa 2.

Un comercio que **no** aceptó aparecer en la página del pueblo (D13) tampoco aparece en el
inicio de la app. Se llega por su enlace.

## 7. Etapas y esfuerzo

El esfuerzo es **tiempo de trabajo de Claude, con pruebas**, y es una estimación. No incluye
la revisión de German, las pruebas en teléfonos ni la espera de otros equipos o tiendas.

| Etapa | Qué | Esfuerzo | Cómo se prueba | Depende de |
|---|---|---|---|---|
| 1 | Backend, API de lectura y web usándola | 1 a 2 h | La misma tienda por los dos caminos da lo mismo; apagar la variable vuelve atrás | Nadie |
| 2 | App: pueblo, tienda, ficha, carrito, lector | 3 a 5 h | En simulador y en un teléfono, contra comercios reales, solo mirando | **NexoPOS** para el lector y elegir pueblo. El resto, nadie |
| 3 | Login, pedido, Mercado Pago, libreta y «Mis pedidos» en web y app | 3 a 5 h | Comercio de prueba, con cada `code` de rechazo | **ClubPay** (sesión) y NexoPOS |
| 4 | Webhook y avisos | 1 a 2 h | Mover un pedido en el comercio de prueba; repetir y desordenar eventos | **NexoPOS** carga la URL y el secreto |
| 5 | Publicación | 1 h más las tiendas | Prueba interna en Play y TestFlight | **German** y la revisión de Apple |
| 6 | Pagar con ClubPay | A estimar | — | **ClubPay** |

La app se arma con la versión de Expo más nueva que ya use el ecosistema (NexoB2B documenta
la 56; ClubPay y NexoPOS, la 54).

### Qué le pedimos a NexoPOS

| # | Pedido | Para | Etapa |
|---|---|---|---|
| 1 | Buscar por código exacto: `GET /v1/stores/:id/products?ean=`, y lo mismo en el pueblo | Lector | 2 |
| 2 | Lista de pueblos con comercios que aceptaron aparecer | Inicio | 2 |
| 3 | Canjear el ingreso **y preguntar el nivel** con una sola clave de plataforma, no con la del comercio; y decir en el rechazo qué nivel alcanza | Login en todos los comercios (sección 5) | 3 |
| 4 | Clave de repetición en `POST /v1/orders` | Un corte de red no crea dos pedidos | 3 |
| 5 | Ocultar el pedido `online` al comerciante —pantalla, app y ERP— hasta que se pague, y cerrar los que nunca se pagan | Decisión 3 | 3 |
| 6 | Lista de pedidos de una cuenta en un comercio: `GET /v1/cuentas/:accountId/pedidos?storeId=` | Mis pedidos | 3 |
| 7 | **Vaciar la cola vieja de avisos** antes de cargar la URL | Ver abajo | 4 |

Sin el 1 y el 2 la etapa 2 avanza igual: el lector queda apagado y el pueblo se fija en
Morrison.

### Avisos: cómo quedan

- NexoPOS avisa → guardamos el `event_id` → contestamos 200 → se consulta el pedido → si su
  estado no se avisó todavía, sale el aviso.
- **La cola de NexoPOS viene acumulando desde septiembre**, porque nunca tuvo URL. Al
  cargarla saldría todo junto. No le llegaría a nadie, porque nadie sigue esos pedidos,
  pero conviene vaciarla. De nuestro lado, además, un evento de más de 12 horas no avisa.
- **`order.pago_rechazado` se recibe y no avisa** (decisión 4).
- Textos sin importes ni productos: «Tu pedido en Jure Hnos está listo».
- **Se conserva el sondeo** con la pantalla abierta. NexoPOS manda la cola cada 15 segundos
  y un aviso del sistema no siempre llega.

## 8. Lo que no cierra del documento contra el código

1. **«La etapa 2 no depende de nadie».** `GET /v1/stores/:id/products?q=` busca en nombre,
   marca y subrubro, no en el EAN. Y no hay endpoint que liste pueblos: hay que conocer el slug.
2. **«Los cinco eventos son de estado del pedido».** Es lo que dicen los documentos de
   NexoPOS, pero su código tiene ocho: también `order.pagado`, `order.pago_rechazado` y
   `order.reembolsado` (`modules/webhooks.ts`, `modules/mercadopago.ts`). Falta documentarlos.
3. **«Firmados».** El secreto viaja en `Authorization: Bearer`; no hay firma del cuerpo. Con
   HTTPS alcanza, y es lo mismo que usan con ClubPay.
4. **`contracts/ORDERS.md` dice que NexoPOS no envía webhooks por decisión del 11/10.** Este
   diseño la reemplaza: hay que actualizarlo.
5. **«Si un pedido sin pagar ya le aparece al comerciante».** Sí. `GET /api/pedidos` no
   filtra por pago y «aceptar» no lo mira. Al aceptar se descuenta stock.
6. **«Mercado Pago se probó con plata real».** En el mostrador, el 14/10. NexoPOS y
   `contracts/PAYMENTS.md` dejan **sin validar** si eso cubrió la tienda. Hay que probarlo
   antes de la etapa 3.
7. **`orderRules` y la paginación de fichas: correcto**, las dos están hechas. Las reglas
   están en producción, apagadas en todos los comercios. Corregimos nuestro `CURRENT_STATE.md`.
8. **Enlaces universales sobre `*.nexotienda.app`.** No pudimos confirmar en la documentación
   de Apple y Google desde qué host se leen los archivos con un comodín. Se publicarían en el
   dominio raíz y en los subdominios. También hay que probar que la vuelta de Mercado Pago
   abra la app; si no lo hace, el pedido se consulta al volver a ella.
9. **«La app hace lo que hace la web», con un cuidado.** La web calcula «abre hoy a las…»
   con la hora del servidor, que está en UTC, y puede decir mal cuándo abre. En
   `compartido/` esa regla llevará escrita la zona de Argentina. La web se corrige igual.

## 9. Documentos que cambian

`CLAUDE.md`, `ARCHITECTURE.md`, `DATABASE.md` y `DECISIONS.md` se actualizan **con la etapa
1**, junto con el código. Hoy siguen describiendo lo que hay en producción: sin base, sin
app y sin API.

## 10. Qué sigue

1. German da el arranque de la etapa 1.
2. Los pedidos ya están escritos, uno por equipo: `a-clubpay/cuenta-unica.md` y
   `a-nexopos/login-unico-y-app.md`. German los reenvía.
3. Arranca la etapa 1.
