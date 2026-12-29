# Decisiones

Por qué el sistema funciona como funciona. Las `D1`–`D44` y `P1`–`P6` del documento
fundacional se citan pero no se repiten; acá van las decisiones **de este repositorio**
tomadas durante la construcción.

---

## DEC-001 — La tienda es una vidriera, no un sistema

**Fecha** 2026-08 · **Estado** vigente

**Decisión.** NexoTienda no es dueña de ningún dato del negocio. Lee de NexoPOS y le
escribe pedidos. No calcula precios, totales, imputaciones ni saldos.

**Motivo.** Si el precio se calculara de los dos lados, el changuito diría un número y
la nota de venta otro — y de los dos el que vale es el del POS (P6).

**Consecuencias.** Se puede borrar el servidor y no se pierde nada. Cada vez que se
duplicó una vista, se duplicó la regla que la calcula y apareció un error: el saldo
salía de sumar resúmenes cerrados (dejando afuera el período abierto) y los fixtures
emulaban la imputación del pago, contradiciendo D31.

**Afecta** NexoTienda, NexoPOS.

## DEC-002 — Sin base de datos

**Fecha** 2026-08 · **Estado** vigente

**Decisión.** Ningún motor de base de datos. El estado propio es cookies `httpOnly` y
`localStorage`.

**Motivo.** Consecuencia de DEC-001. Una base propia sería una segunda copia de datos
ajenos, con la obligación de mantenerla sincronizada.

**Consecuencias.** Despliegue trivial, sin migraciones ni backups. Los pedidos en
modo fixtures viven en memoria y se pierden al reiniciar.

## DEC-003 — Tres claves por capacidad, no una por comercio

**Fecha** 2026-09 · **Estado** vigente

**Decisión.** `catalogo`, `pedidos` y `cuentas`. NexoTienda **nunca** tiene la clave de
un comercio y por lo tanto **nunca llama a ClubPay directo**: la cadena es
NexoTienda → NexoPOS → ClubPay.

**Motivo.** Es un solo servidor que renderiza la tienda de cualquier comercio, no un
cliente de uno. Con cuatrocientas tiendas serían cuatrocientas claves de ClubPay en el
proceso que atiende a las cuatrocientas.

**Consecuencias.** ClubPay tuvo que rediseñar su canje para que lo llame NexoPOS. El
`storeId` viaja en el pedido del canje porque el que tiene la clave del comercio es
NexoPOS.

**Afecta** los tres.

## DEC-004 — Port + adapter para toda dependencia externa

**Fecha** 2026-08 · **Estado** vigente

**Decisión.** `NexoPosPort` y `PaymentsPort`, con implementación real y de prueba.
Se elige por variable de entorno. La traducción vive en el adapter.

**Motivo.** Permitió construir la tienda entera antes de que la API existiera, y
seguir desplegando mientras el otro lado migra.

**Consecuencias.** El adapter es tolerante a las dos formas de cada campo. Cambiaron
el modelo entero de campañas y no hubo que tocar una línea de precio.

## DEC-005 — Subdominio con certificado comodín

**Fecha** 2026-09 · **Estado** vigente

**Decisión.** `{slug}.nexotienda.app`, comodín por acme-dns con delegación CNAME.
`proxy.ts` reescribe a `/s/<sub>`. Los slugs viejos redirigen para siempre.

**Motivo.** Los links viajan por WhatsApp y no se pueden dejar morir. Con el comodín un
slug nuevo funciona al instante.

**Consecuencias.** `acme` y `acme-ns` son intocables. El `/s/<sub>` es interno y no
debe salir del repo — se filtró a un equipo y costó un 404.

## DEC-006 — La libreta online requiere ClubPay

**Fecha** 2026-09-17 · **Estado** vigente · **Decidió** Germán

**Decisión.** Sin ClubPay no hay libreta online. NexoTienda no construye login propio.

**Motivo.** Un login propio sería una segunda identidad que tiene que coincidir con la
de ClubPay, y el uno por ciento en que no coincidan es alguien viendo la deuda de otro.

*Corregido el 2026-10-13 (CR-0003):* el texto original agregaba que el teléfono como
usuario sería «la clave cross-comercio que P3 prohíbe». Era un motivo equivocado: **P3
prohíbe exponer la deuda de un cliente a otros comercios, no identificar a la
persona.** La conclusión no cambia; el motivo es no tener dos identidades que deban
coincidir.

**Consecuencias.** El que no tiene ClubPay sigue comprando fiado en el mostrador. Sin
sesión no sabemos si la persona tiene libreta, así que el mensaje no lo afirma.

## DEC-007 — Los resúmenes se quedan en ClubPay

**Fecha** 2026-09-18 · **Estado** vigente · **Decidió** Germán

**Decisión.** La tienda contesta *cuánto debo* y *cuánto puedo cargar*. La pila de
períodos no se pide ni se muestra. Los tipos y el endpoint se borraron.

**Motivo.** Por DEC-006, todo el que puede abrir la libreta en la tienda ya tiene la
pila en ClubPay. No es mostrar menos: es no mostrarle lo mismo dos veces con dos
implementaciones que pueden no coincidir. Y acota una sesión robada a comprar, no a
pasearse por la historia financiera de alguien.

**Consecuencias.** Al sacarlo apareció que el saldo se calculaba mal. Se borró de
verdad, no detrás de un `if`: una rama que nunca se ejecuta envejece mal.

## DEC-008 — El código de emparejar nace en la computadora

**Fecha** 2026-09-18 · **Estado** vigente

**Decisión.** Para abrir la libreta en una PC, el código lo genera la computadora y la
persona lo tipea en ClubPay. **Nunca al revés.**

**Motivo.** Al revés es un OTP, y los OTP son la credencial más robada que existe. La
diferencia que decide es **dónde puede intervenir el defensor**: así el ataque pasa por
una pantalla de ClubPay que nombra el comercio y pregunta; invertido, en el momento en
que alguien dicta el código la app no participa.

**Historia.** Se invirtió y se revirtió. El error fue sacar una conclusión demasiado
grande de un hallazgo correcto: que el `clientHint` no fuera una defensa no significaba
que la dirección estuviera mal — lo que defiende es la pantalla de confirmación.

**Consecuencias.** `clientHint` viaja pero **no es prueba de nada**. Solo una consulta
en vuelo por vez: el token se entrega una sola vez.

## DEC-009 — Con el comercio cerrado decide el producto, no el rubro

**Fecha** 2026-09-11 · **Estado** vigente

**Decisión.** Todo `stock` se puede encargar avisando cuánto falta para que abra. Si
hay una línea `declared`, no se puede pedir. `unknown` no bloquea nada.

**Motivo.** Jure es almacén **y** hace pizzas. `declared` es, textualmente, lo que el
comercio declaró que tiene **hoy**. El corte lo pone el changuito.

## DEC-010 — La portada no es el catálogo

**Fecha** 2026-09-16 · **Estado** vigente

**Decisión.** Estanterías en la portada; la grilla aparece al elegir góndola o buscar.
El filtrado es server-side y el estado vive en la URL. Se fue el chip de "Todo".

**Motivo.** Delfín tiene ~7.000 productos. Abrir en "Todo" mandaba siete mil fichas al
teléfono, que paga el que entró con sus datos y su batería.

**Consecuencias.** La búsqueda se manda, no filtra por tecla. Una góndola o una
búsqueda se pueden mandar por WhatsApp.

## DEC-011 — Solo se afirma lo que se puede respaldar

**Fecha** transversal · **Estado** vigente

**Decisión.** "Los más vendidos" solo existe si NexoPOS manda el dato; sin él la
estantería se llama "Para empezar". La barra de la tienda se rellena con hechos
contados —productos en oferta, productos cargados, medios de pago— nunca con
adjetivos. Si `closingDay` no viene, no se dice.

**Motivo.** En un pueblo el almacenero sabe de memoria qué es lo que más vende, y el
que lee conoce al del mostrador. Una lista que diga otra cosa enseña en dos segundos
que la pantalla inventa, y después no le creen ninguna otra.

## DEC-012 — `docs/` tiene una carpeta por destinatario

**Fecha** 2026-09-18 · **Estado** vigente

**Decisión.** `a-nexopos/`, `a-clubpay/`, `interno/`. Cada archivo lo repite en su
primera línea. **Un archivo, un destinatario.**

**Motivo.** Estos documentos se reenvían; un documento para los dos equipos no se puede
reenviar sin editarlo. Y la misma respuesta escrita en dos lados se contradijo sola.

## DEC-013 — Un fallo nunca se presenta como "todo bien"

**Fecha** 2026-09-19 · **Estado** vigente

**Decisión.** Un error de la capa de atrás no se traduce a un estado de éxito ni de
espera. Todo sondeo tiene final. Un 404 en un endpoint de acción se loguea.

**Motivo.** Apareció tres veces en dos días: NexoPOS reenviaba el 404 de ClubPay como
propio y acusaba al equipo equivocado; nuestro sondeo devolvía `pendiente` ante un
error y giraba para siempre; y dos consultas simultáneas mostraban "venció" justo
cuando acababa de funcionar.

**Afecta** NexoTienda, NexoPOS.

## DEC-014 — Mercado Pago se conecta una vez, en ClubPay

**Fecha** 2026-10-11 · **Estado** vigente · **Decidió** Germán (ADR-0001 del ecosistema)

**Decisión.** El comercio hace el OAuth de Mercado Pago **una sola vez, en ClubPay**, y
se reutiliza en el mostrador y en la tienda. NexoTienda **no integra Mercado Pago**: le
pide el link a NexoPOS y consulta el estado del pedido.

**Motivo.** Que un comercio conecte Mercado Pago en tres apps es tres veces la fricción
y tres lugares con credenciales. ClubPay ya lo necesitaba para cobrar con descuentos y
pagar libretas.

**Consecuencias.** Se descartó `lib/payments/mercadopago.ts` antes de terminarlo. No
hay `MP_ACCESS_TOKEN`. La decisión "autorizar vs capturar" dejó de ser nuestra.

**Afecta** los cuatro sistemas.

## DEC-015 — La tienda nunca declara algo como pagado

**Fecha** 2026-10-11 · **Estado** vigente

**Decisión.** El port no tiene ningún método para marcar un pedido o una libreta como
pagados. Quien confirma un pago es quien lo ve: **Mercado Pago** el cobro online, **el
comerciante en NexoPOS** la transferencia (mira su banco) y el efectivo (lo recibe en
la mano), y **ClubPay** la libreta.

**Motivo.** El sandbox de pagos corría en producción —nadie había seteado
`MP_ACCESS_TOKEN`, así que era el adapter elegido— y su botón "Aprobar" marcaba
pedidos y libretas como pagados sin que entrara plata. La tienda no ve el banco ni la
caja: no puede ser la que confirma.

**Consecuencias.** Se borró el sandbox entero en vez de esconderlo: una simulación del
cobro al lado de la API real es exactamente el riesgo. Para desarrollar, la emulación
vive **dentro del adapter de fixtures**, que por construcción no convive con un NexoPOS
real. La tienda puede juntar evidencia —el alias, a futuro el comprobante— nunca el
veredicto.

## DEC-016 — Identificarse con ClubPay para pagar en mano, y la sesión deja de ser libreta

**Fecha** 2026-10-13 · **Estado** vigente · **Decidió** Germán (ADR-0002 del ecosistema, CR-0003)

**Decisión.** Cada comercio puede pedir, desde NexoPOS, que quien paga al retirar o al
recibir se identifique con ClubPay (email verificado) y ponerle topes. Viene **apagado**.
Mercado Pago no pasa por estas reglas. Una sesión pasa a ser **una persona
identificada**; la libreta es un permiso aparte (`creditEnabled`).

**Motivo.** Un pedido falso de 50 productos a nombre de «Lando Landa». Con reparto y
pago al recibir, un pedido así manda un cadete a la casa de alguien que no pidió nada.

**Consecuencias.**
- La tienda manda a `www.clubpay.com.ar/entrar?volver=<URL completa>` y vuelve por
  `/entrar` con `volver`, un camino validado (nunca una URL).
- La vidriera (`orderRules`) dice qué ofrecer; **decide el rechazo con `code`** de
  NexoPOS. La tienda no conoce ni manda el nivel de nadie.
- `accountId` viaja con cualquier forma de pago cuando hay sesión. No se ata a
  `orderRules.enabled` (pedido de NexoPOS el 13/10).
- Todo pedido que no va a la libreta pide teléfono, haya sesión o no. *(23/11: con
  sesión se precarga de la cuenta, editable. El correo se pide opcional y va en
  `contact.email`; la forma se valida acá porque NexoPOS lo descarta en silencio.)* Esto arregló un bug: con sesión y pago al retirar no se mandaba ni
  cuenta ni contacto, y NexoPOS lo rechazaba.
- Un email verificado prueba una casilla, no una persona: lo que protege al comercio
  son sus topes y mirar las cuentas nuevas. La pantalla no dice «por tu seguridad».

## DEC-017 — La sesión va firmada, y la cuenta de un pedido sale de la sesión

**Fecha** 2026-12-27 · **Estado** vigente · **Decidió** Germán

**Decisión.** La cookie de la libreta lleva firma, comercio y vencimiento. Ninguna
Server Action acepta del navegador de quién es la cuenta: la lee de la sesión.

**Motivo.** Una cookie `httpOnly` no la lee un script, pero la escribe quien quiera; y
una Server Action es un endpoint abierto. Lo que llega del navegador es un dato, no una
prueba. La prueba la emite ClubPay y, desde el canje, la sostiene nuestra firma.

**Consecuencias.** La firma se deriva de `NEXOPOS_KEY_CUENTAS`: no hay variable nueva, y
rotar esa clave cierra las sesiones. Las abiertas antes de este cambio dejan de valer: la
persona ve «Tu libreta se cerró acá» y vuelve a entrar desde ClubPay. La API de la app
(CR-0004) sigue la misma regla.

**Afecta** NexoTienda.

## DEC-018 — Toda compra pide login, y el login es solo autenticación

**Fecha** 2026-12-27 · **Estado** construido, **apagado** (`TIENDA_PIDE_LOGIN`) hasta el 15/01/2027 · **Decidió** Germán

**Decisión.** Se mira sin cuenta. Al cerrar el pedido se entra con la cuenta de ClubPay o se
crea, en la web y en la app y con cualquier forma de pago. El comercio no necesita tener nada
de ClubPay. Validar el correo o el celular no es obligatorio: cada comercio decide cuánto
acepta en cada nivel. La cuenta se administra en una página propia de ClubPay (el modelo
es el de la cuenta de Google, sin usar nada de Google); acá no hay pantallas de cuenta.

**Motivo.** Que el comercio sepa quién le compra, y frenar el pedido de broma.

**Consecuencias.**
- Cambia el ADR-0002 en un punto: pagar con Mercado Pago también pide cuenta.
- El canje deja de usar la clave de cada comercio y pasa a una de plataforma, entre NexoPOS y
  ClubPay. **La tienda no pide login en todo pedido hasta que eso esté**: antes, dejaría de
  vender en los comercios sin clave.
- Un pedido de Mercado Pago sin pagar no se le muestra al comerciante.

**Afecta** NexoTienda, NexoPOS, ClubPay. Pedidos: `a-clubpay/cuenta-unica.md` y
`a-nexopos/login-unico-y-app.md`.

## DEC-019 — La API propia lee, y la web puede no usarla

**Fecha** 2026-12-28 · **Estado** en producción, con la web leyendo de la API · **Decidió** Germán (etapa 1 del ADR-0005)

**Decisión.** Un proceso aparte (`backend/`) expone el catálogo. La web elige con
`NEXOTIENDA_API_URL` si lee de ahí o de NexoPOS directo. La traducción es una sola.

**Consecuencias.**
- Afina DEC-002: **todavía no hay base**. Se crea con los avisos, que es lo primero para
  guardar.
- La API es pública y NexoPOS no filtra por tienda publicada: lo filtra la nuestra.
- La web no cambia sola de camino si la API falla. Taparía la falla; systemd la reinicia.
- `compartido/` tiene solo lo que hoy usan dos. Las que usa la app ya se mudaron (DEC-020 y
  DEC-021).

**Afecta** NexoTienda.

## DEC-020 — La app comparte las reglas con la web, no las pantallas

**Fecha** 2026-12-28 · **Estado** etapa 2 construida, sin publicar · **Decidió** Germán (alcance); NexoTienda (técnica)

**Decisión.** La app (`mobile/`, Expo) es la misma tienda que la web: mismas reglas y mismos
textos. Horario, disponibilidad, carrito, comercio cerrado, árbol, ventajas y formato están en
`compartido/` y los usan las dos. Las pantallas se escriben aparte. Qué hay en cada lado:
`PARIDAD.md`.

**Consecuencias.**
- **Expo 57 y no 56**, que era lo previsto: la 56 tiene una falla conocida de memoria en las
  apps que traen Reanimated, y la navegación lo trae.
- Tiene su propio `package.json`, como `backend/`. El deploy de la web no la toca.
- Lee solo de `api.nexotienda.app` y no lleva ninguna clave.
- El horario se calcula en hora argentina en todos lados. Se corrigió también en la web.
- Buscar un código dentro de una tienda no ofrece otros comercios: el cliente está en esa.

**Afecta** NexoTienda.

## DEC-021 — La app entra con ClubPay por la web de la tienda, y con un código que solo le sirve a ella

**Fecha** 2026-12-28 · **Estado** etapa 3 construida, sin desplegar · **Decidió** Germán (alcance); NexoTienda (técnica)

**Decisión.** La app abre ClubPay en el navegador del teléfono. ClubPay vuelve a la web de la tienda,
como siempre, y la web le pasa el ingreso a la app **cifrado**. Para abrirlo hace falta un secreto
que nunca salió del teléfono. La app lo canjea en nuestra API por una sesión. El recorrido está en
`INTEGRATIONS.md`, 5 ter.

**Motivo.** ClubPay solo vuelve a direcciones de la tienda, y así no tiene que cambiar nada. Cualquier
app puede anotarse como `nexotienda://` y quedarse con lo que llega por ahí: sin el secreto no le sirve.

**Consecuencias.**
- **Una sesión por comercio**, igual que en la web: el identificador es de la relación (P3). La
  persona entra una vez en cada tienda. Una sola entrada para todas depende de ClubPay.
- La sesión es la misma que la de la web, con la misma firma, y se guarda en el llavero del teléfono.
- **`compartido/servidor/` es solo para la web y la API.** Usa las claves; la app no lo importa nunca.
- Si la conexión se corta al mandar el pedido, la app repite con la misma clave y no se duplica.
- En Android el navegador se abre sin el intermediario de Expo: si el sistema cerraba la app, mostraba
  la página anterior en vez de Mercado Pago.

**Afecta** NexoTienda.

## DEC-022 — Se avisa a un teléfono que sigue un pedido, no a una persona

**Fecha** 2026-12-28 · **Estado** etapa 4 construida, sin desplegar · **Decidió** Germán (alcance, ADR-0005); NexoTienda (técnica)

**Decisión.** Nace la base propia y guarda solo qué teléfono sigue qué código de pedido. NexoPOS nos
manda cada cambio y le avisamos a quien lo sigue. En la base no hay cuentas ni comercios.

**Motivo.** Así P3 se cumple por construcción: no hay nada que cruzar.

**Consecuencias.**
- **El permiso se pide en la pantalla del pedido, cuando la persona toca «Avisame»**, y no al abrir la
  app. Quien aceptó una vez sigue sus pedidos nuevos sin volver a tocar.
- Al salir de la cuenta en un comercio, ese teléfono deja de recibir los avisos de ese comercio.
- No se avisa de un pago rechazado (decisión de Germán), ni de un pedido cerrado por no pagarlo, ni de
  «entregado», porque ya lo tiene en la mano.
- La pantalla del pedido sigue preguntando sola: un aviso del sistema no siempre llega.
- NexoPOS nos habla por `127.0.0.1`: los datos de la persona no salen del servidor.
- Reemplaza la decisión del 11/10 de que NexoPOS no envíe webhooks.

**Afecta** NexoTienda, NexoPOS (cargar la dirección y el secreto).

---

## Abiertas

| Tema | Estado |
|---|---|
| Quién es dueño del `storefrontSlug` | `PENDIENTE DE VALIDAR`. ClubPay lo pide a Nexo B2B; hoy lo sirve NexoPOS |
| QR de vinculación en el mostrador | Pedido a ClubPay. Ata **una ficha** a una persona, no un DNI — y por eso esquiva los clientes duplicados |

---

## DEC-023 — Los enlaces de la tienda abren la app, salvo los de quien está en el navegador

**Fecha** 2026-12-29 · **Estado** vigente

La app toma la portada, las fichas, las ofertas y los pedidos de `*.nexotienda.app`. No toma
`/entrar`, `/salir`, `/carrito`, `/libreta`, `/pedidos` ni `/app/…`: son parte de una compra que
empezó en el navegador, y si la app se los llevara, quien la tiene instalada no podría entrar
desde la web.

Los datos que prueban que la app es nuestra van por variable de entorno, no en el código. La
huella de la clave de desarrollo no se carga nunca: es pública, y con ella cualquiera podría
hacer una app que abra nuestros enlaces.

**No hay página propia para borrar la cuenta**: la cuenta es de ClubPay y se borra allá.

## DEC-024 — Para entrar, primero la app de ClubPay; si no está, el navegador

**Fecha** 2026-12-29 · **Estado** vigente; probada en un Android de verdad el 29/12 con ClubPay 1.15.0 · **Decidió** Germán

**Decisión.** «Identificarme con ClubPay» abre la app de ClubPay, la persona confirma con la huella y
vuelve, como Mercado Libre con Mercado Pago. Si no está instalada, o es una versión que no lo sabe
hacer, se abre el navegador como hasta ahora.

**Cómo.** Un enlace `https` de ClubPay, abierto **solo** en su app (`mobile/modules/otra-app`).
- **No un esquema propio** (`clubpay://`): cualquier app lo puede anotar, y ahí se pone una contraseña.
- **Con camino aparte**, `/app/entrar`: si su app se llevara `/entrar`, se llevaría también a quien
  compra en la web, y podría volver a otro navegador sin el carrito.

**Consecuencias.** La vuelta es la de siempre (DEC-021): pasa un instante por el navegador, y se entra
una vez por comercio.

**Afecta** NexoTienda y ClubPay.

## DEC-025 — Una sola dirección por comercio, también para llegar desde ClubPay

**Fecha** 2026-12-29 · **Estado** construida; falta que ClubPay cambie el enlace · **Decidió** Germán

**Decisión.** La dirección del comercio es `https://<slug>.nexotienda.app`, en WhatsApp, en redes y en
ClubPay. Con la app instalada abre la app en su catálogo; sin ella, la web. ClubPay le agrega
`?t=<token>` y la persona llega identificada.

**Motivo.** El comercio publica una sola dirección y no tiene que saber nada más. ClubPay usa hoy
`/entrar`, que no puede ser de la app (DEC-023): por ahí vuelve quien compra en la web.

**Consecuencias.**
- Reemplaza a `/abrir`, que existió unas horas y nadie llegó a usar.
- Solo cuenta un `t` con la forma exacta del token: las redes agregan sus propios parámetros.
- Quien ya entró en ese comercio desde la app sigue identificado 30 días. La primera vez entra al
  comprar, porque la sesión es de cada comercio (P3).
- La app le pasa el token a nuestra API sin el secreto de DEC-021. Ese secreto cuida lo que vuelve por
  `nexotienda://`, que cualquier app puede anotar; un enlace `https` comprobado solo lo abre la
  nuestra. Como en la web, el enlace alcanza para entrar: por eso dura dos minutos, sirve una vez y la
  pantalla dice de quién es la sesión.

## DEC-026 — La web ofrece abrir la app, y abajo dónde instalarla

**Fecha** 2026-12-29 · **Estado** construida · **Decidió** Germán

La portada, las fichas y las ofertas llevan «Abrir en la app» y los logos de Google Play y App Store.
**Se ve siempre.** Mientras la app no esté publicada, los logos dicen «Próximamente» y no llevan a
ningún lado: la página de una app sin publicar da error. `APP_EN_PLAY` y `APP_EN_APPSTORE` ponen los
enlaces.
- **Sin la app instalada**, el botón deja a la persona en la misma página, con un aviso. Con la app
  publicada, la lleva a Google Play.
- **No va en el carrito ni al pagar**: el carrito del navegador no pasa a la app.
- **En iPhone la abre el cartel de Safari**, no un botón nuestro: daría error a quien no la tiene.
  Aparece cuando la app esté en la App Store.

## DEC-027 — El inicio de la app es una portada del pueblo, y se abre en el pueblo donde estás

**Fecha** 2026-12-29 · **Estado** construida en la app · **Decidió** Germán

**Decisión.** La primera vez, la app pide la ubicación y entra directo al pueblo. El inicio muestra
los rubros con íconos, los comercios por su logo, una portada con las fotos de los comercios, las
ofertas vigentes y lugar para publicidades. El buscador de existencias sigue arriba de todo.

**Cambia** el énfasis de D11 («un buscador de existencias, no un marketplace»). Sigue en pie que están
solo los comercios que aceptaron aparecer.

**Cómo.**
- **La ubicación no sale del teléfono.** La API manda dónde queda cada pueblo y la cuenta se hace ahí.
  Se pide solo la aproximada. Sin permiso, o a más de 15 km de todo pueblo, se elige de la lista.
- **Si después estás en otro pueblo, se ofrece**; no se cambia solo.
- **Dónde queda cada pueblo** sale de Georef mientras NexoPOS no lo mande. Con dos localidades del
  mismo nombre en la provincia no se elige ninguna.
- **Los rubros se agrupan acá** (`compartido/rubros.ts`) a partir del texto de NexoPOS. Se muestran
  solo los que hay, y un comercio puede estar en más de uno. La lista la edita Nexo B2B, así que lo
  que no se reconoce va a «Otros».
- **Sin logo van las iniciales**, no un logo inventado.
- **La foto del pueblo y las publicidades se cargan en Nexo B2B**, que maneja los pueblos, los slugs y
  las altas, y vende las publicidades. Llegan por NexoPOS, como todo (DEC-003). Pedido en
  `a-nexob2b/portada-y-publicidades-del-pueblo.md` y `a-nexopos/portada-del-pueblo.md`. Mientras no
  vengan, no se ve ningún hueco.
- **Una publicidad siempre dice que lo es**, y no cambia el orden de los comercios ni de la búsqueda.
  Antes de la primera hay que declararla en las tiendas de apps y revisar `/privacidad`, que hoy
  promete que no hay publicidad de terceros.
