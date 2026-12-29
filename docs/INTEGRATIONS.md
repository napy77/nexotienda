# Integraciones

## El mapa

```
Nexo B2B ──catálogo maestro──► NexoPOS ──todo──► NexoTienda
                                  │
                                  └──clave por comercio──► ClubPay
```

**NexoTienda habla con un solo sistema: NexoPOS.** Nunca llama a ClubPay ni a Nexo
B2B. Ver DEC-003 en `DECISIONS.md`.

---

## 1. NexoTienda ← NexoPOS · catálogo

- **Origen** NexoPOS · **Destino** NexoTienda · **Dirección** lectura
- **Datos** comercios, góndolas y su árbol, productos, precios, stock, campañas,
  destacados, búsqueda del pueblo
- **Owner** NexoPOS (y Nexo B2B detrás, para el producto canónico)
- **Método** HTTPS, `Authorization: Bearer <NEXOPOS_KEY_CATALOGO>`
- **Endpoints** `/v1/hosts/:sub`, `/v1/stores/:slug`, `/v1/stores/:id/pasillos`,
  `/v1/stores/:id/products` (con `pasillo`, `sub`, `q`, `limit`, `offset` o `ids`),
  `/v1/stores/:id/products/:pid`, `/v1/stores/:id/campaigns`,
  `/v1/stores/:id/highlights`, `/v1/towns/:slug/stores`, `/v1/towns/:slug/search`
- **Reglas**
  - Todo con `cache: 'no-store'`: el stock cambia con cada venta del mostrador.
  - **Nunca se pide el catálogo entero.** Delfín tiene ~7.000 productos.
  - Un 404 se traduce a `null`. Para endpoints de acción eso puede esconder una ruta
    que no existe, así que los de emparejar loguean explícitamente.
  - El adapter acepta formas viejas y nuevas para que un rollback del otro lado no
    tire la tienda.

## 2. NexoTienda → NexoPOS · pedidos

- **Dirección** escritura + lectura · **Clave** `NEXOPOS_KEY_PEDIDOS`
- **Endpoints** `POST /v1/orders`, `GET /v1/orders/:code`,
  `POST /v1/orders/:code/checkout` (ver §7). **`/payment` no se llama nunca** (ver §8)
- **Owner del pedido** NexoPOS. Aterriza como nota de venta, mismo stock, misma caja.
- **Reglas**
  - **Los totales los calcula NexoPOS.** Los nuestros son para mostrar.
  - Se manda `expectedTotalCents` —lo que la pantalla mostró— para que puedan avisar
    si el precio cambió. No para cobrar.
  - `contact` sin `accountId` es la mayoría de las ventas.
  - **Falta**: aviso al comerciante y vencimiento del pedido (D19).

## 3. NexoTienda → NexoPOS · cuentas corrientes

- **Dirección** lectura + escritura · **Clave** `NEXOPOS_KEY_CUENTAS`
- **Endpoints**
  - `GET /v1/cuentas/:accountId?storeId=` — estado de la cuenta
  - `POST /v1/cuentas/canjear` `{token, storeId}` — canje del handoff
  - `POST /v1/cuentas/emparejar` `{storeId, clientHint}` — abre un emparejamiento
  - `GET /v1/cuentas/emparejar/:requestId?storeId=` — sondeo
  - **No hay endpoint de pago de libreta**: la libreta se paga en ClubPay
- **Regla** la clave dice *qué endpoint*; el token dice *de quién*. La clave de
  `cuentas` sola no alcanza.

## 4. NexoPOS → ClubPay · el tramo que NexoTienda no toca

- **Origen** NexoPOS · **Destino** ClubPay · **Clave** la del comercio (una por
  comercio, que NexoPOS sí tiene y NexoTienda no)
- **Endpoints de ClubPay**
  - `POST /pos/tienda/sessions` `{token}` → `{account_id, external_id, persona}`
  - `POST /pos/tienda/emparejar` `{client_hint}` → `{request_id, code, expires_at}`
  - `GET /pos/tienda/emparejar/:request_id` → `{status, token?}`
- **Reglas**
  - El `GET` entrega el token **una sola vez**; el segundo dice `vencido`. No puede
    haber dos consultas en vuelo por el mismo `request_id`.
  - Un 404 de ClubPay **no debe reenviarse como 404 propio**: acusa al equipo
    equivocado. Va como 502 con mensaje.

## 5. ClubPay → comprador → NexoTienda · handoff

- **Dirección** el usuario trae una prueba
- **Cómo** en ClubPay, "Mis comercios" → el comercio → un botón abre
  `https://<slug>.nexotienda.app/entrar?t=<token>`, con `&ir=libreta` si el botón es
  "ver tu cuenta"
- **Token** un solo uso, dos minutos, atado a **la relación** (persona + comercio)
- **Reglas**
  - **Nunca un id en la URL.** Un id permanente en un link es una credencial que no
    vence nunca.
  - `Referrer-Policy: no-referrer` en `/entrar`: la tienda carga fotos de servidores
    ajenos y el navegador les contaría el token.
  - `ir` es **una llave de una lista fija**, nunca una URL. Aceptar una URL sería un
    redirector abierto con la marca de la tienda.
  - `volver` (CR-0003) es la excepción: lo trae quien salió del checkout a
    identificarse. Es un **camino** dentro de la tienda, validado en
    `compartido/identidad.ts` (`/` adelante, no `//` ni `\`, sin control, mismo host al
    resolverlo, no `/entrar`). Si no pasa, se ignora. Gana sobre `ir`.
  - **Una sesión es una persona identificada, no una libreta**: eso lo dice
    `creditEnabled` en la cuenta.

## 5 bis. NexoTienda → ClubPay (navegador) · identificarse para pagar en mano

- **Cuándo** con `orderRules.enabled`, sin sesión y pago al retirar/recibir que el
  nivel 0 no permite (o NexoPOS contestó `requiere_cuenta`/`nivel_insuficiente`).
- **Cómo** `window.location.assign` a `${CLUBPAY_WEB_URL}/entrar?volver=<URL completa
  del carrito>`. Es una navegación del comprador, **no una llamada nuestra a ClubPay**.
- **Lo que se conserva** el carrito (`localStorage`, de siempre) y un borrador con
  franja, forma de pago, dirección, nombre y teléfono (`localStorage`, vence en una
  hora, se borra al mandar el pedido). En otro navegador no viaja.
- **Vuelta** `https://<slug>.nexotienda.app/entrar?t=<token>&volver=<camino>`.
- **ClubPay solo acepta `volver` bajo `<slug>.nexotienda.app`** (confirmado el 13/10).
  Por eso el `proxy` redirige cualquier `/s/<slug>/…` pedido desde otro host —el del
  pueblo, el raíz— al subdominio del comercio: si no, quien llegaba desde la página del
  pueblo compraba bajo `morrison.nexotienda.app` y no podía volver.
  - **ClubPay necesita `storefrontSlug` y `storefrontPublished`** para armar ese link.
    Hoy falta y se carga a mano. El dueño de ese dato sería **Nexo B2B**.

## 5 ter. La app → ClubPay → la app

1. La app inventa un secreto y abre `${CLUBPAY_WEB_URL}/entrar?volver=` con
   `https://<slug>.nexotienda.app/app/ingreso?reto=<huella del secreto>`.
   **Antes prueba la app de ClubPay**, con el mismo `volver` y el camino `/app/entrar`. Si no está o
   no lo sabe abrir, sigue en el navegador (DEC-024).
2. ClubPay vuelve a `/entrar?t=<token>&volver=/app/ingreso?reto=…`. La web **no canjea**: cifra el
   token atado a esa huella y abre `nexotienda://entrar?codigo=…`.
3. La app manda el código y el secreto a `POST /v1/stores/:slug/session`. NexoPOS canjea el token.

- **Volver sin entrar** lleva a `/app/ingreso`, sin token: la app queda como estaba.
- **Validar el celular**: `/cuenta?paso=…&volver=https://<slug>.nexotienda.app/app/validado`. También
  prueba antes la app, con `/app/cuenta`.
- **Mercado Pago**: el `returnUrl` es `https://<slug>.nexotienda.app/app/pedido/<code>`.
- La app de ClubPay abre `/app/entrar` y `/app/cuenta` **desde la 1.15.0**. Al terminar de validar no
  vuelve sola: hay que tocar «Volver a <comercio>». El ingreso está probado en un Android de verdad
  (29/12); falta el iPhone.
- **Al revés, «Ir a la tienda» en ClubPay** (DEC-025): `https://<slug>.nexotienda.app/abrir?t=…`. La app
  manda ese token a `POST /v1/stores/:slug/session`; sin la app, la web hace lo mismo que `/entrar`.
  `PENDIENTE DE CLUBPAY`: hoy usa `/entrar` (`a-clubpay/ir-a-la-tienda-en-la-app.md`).

## 6. Emparejar dos pantallas (PC + teléfono)

- **Flujo** la computadora pide un código → la persona lo tipea en ClubPay → la
  computadora sondea → recibe el mismo token del handoff → canje normal
- **Dirección del código: nace en la computadora.** Al revés sería un OTP, y los OTP
  se roban por teléfono. Ver DEC-008.
- **`clientHint`** ("una computadora con Chrome") viaja pero **no es prueba de nada**:
  en un ataque lo escribe el atacante.

## 7. Cobro con Mercado Pago — vía NexoPOS, nunca directo

- **Decisión** (Germán, 11/10, ADR-0001 del ecosistema): el comercio conecta Mercado
  Pago **una sola vez, en ClubPay**, y ese vínculo se reutiliza en el mostrador y en
  la tienda. **NexoTienda no integra Mercado Pago**: no tiene credenciales, ni token,
  ni avisos de Mercado Pago.
- **Cadena** NexoTienda → NexoPOS → ClubPay → Mercado Pago.
- **Cuándo se ofrece** solo con `acceptsMercadoPago: true` en el `Store`. **Nunca con
  `acceptsOnlinePayment`**, que da `true` también con contra entrega.
- **Flujo**
  1. `POST /v1/orders` con `paymentMethod: "online"` (= Mercado Pago). Nace
     `paymentStatus: "pendiente"`. Si el comercio no lo acepta, 409.
  2. `POST /v1/orders/:code/checkout` `{returnUrl}` → `{checkoutUrl, expiresAt}`.
     **El importe no viaja.** Un solo link vivo por pedido; pedir otro da de baja el
     anterior. 409 «ya está pagado» se trata como éxito.
  3. Se redirige con `window.location.assign` (es otro sitio).
  4. Al volver, **se consulta `GET /v1/orders/:code`. La URL de vuelta no se mira**:
     `status=approved` lo puede escribir cualquiera.
  5. `pendiente` → "Estamos confirmando…" y sondeo cada 2,5 s el primer minuto;
     `rechazado` → `paymentError` tal cual + reintento; `reembolsado` → aviso.
- **`returnUrl`** completa y pública: `https://<slug>.nexotienda.app/pedido/<code>`. Si
  se entró sin subdominio (desarrollo), lleva `/s/<slug>`.
- **Los cambios de pago** también llegan por webhook (7 bis), y no avisan al teléfono.

## 7 bis. NexoPOS → NexoTienda · cambió un pedido

- **Cómo** `POST http://127.0.0.1:3101/webhooks/nexopos`, `Authorization: Bearer <secreto>`. Los dos
  corren en el mismo servidor, y así el cuerpo —trae contacto y dirección— no sale de la máquina.
- **Cuerpo** `{ event, event_id, occurred_at, order }`. Usamos `event_id`, `event`, `occurred_at` y
  `order.code`; lo demás se descarta y el pedido se vuelve a consultar.
- **Reintentos** los hace NexoPOS, con el mismo `event_id`, hasta doce. Lo que tenga más de tres días
  no lo manda.
- **Después** sale por Expo hacia Google o Apple. Expo ve el nombre del comercio, el texto y el código
  del pedido; no ve de quién es.
- **La web no los usa todavía**: sigue preguntando.

## 8. Quién confirma un pago

**Nunca NexoTienda.** No hay ningún método en el port para marcar algo como pagado.

| Medio | Quién confirma | Cómo |
|---|---|---|
| Mercado Pago | **Mercado Pago** | Le avisa a ClubPay → NexoPOS |
| Transferencia | **El comerciante, en NexoPOS** | Mira su banco |
| Efectivo | **El comerciante, en NexoPOS** | Lo recibe al entregar o al retirar |
| Libreta | **ClubPay** | El comprador paga ahí, con tarjeta, débito o Mercado Pago |

La tienda puede juntar evidencia —el alias de la transferencia, y a futuro el
comprobante— pero nunca dar el veredicto. Antes existía `POST /v1/orders/:code/payment`
llamado desde un sandbox que corría en producción, y un botón "Aprobar" podía dejar
pedidos y libretas pagados que nadie pagó.

## Riesgos

- **Todo depende de NexoPOS.** Si se cae, la tienda no tiene nada que mostrar.
- **Cadena de tres para la libreta.** Un fallo en el medio es difícil de atribuir: ya
  pasó y costó días. Por eso los errores tienen que decir de qué lado están.
- **El slug sin dueño claro** es hoy el único paso manual para publicar una tienda.
