# Login único con ClubPay, niveles, y lo que necesita la app

> **Para el equipo de NexoPOS.** De NexoTienda, 27 de diciembre de 2026. Se manda tal cual.
> Decidido por German. Leímos su código en `e25811d` y `7a158d1`.

## La idea

Al cerrar un pedido, **pague como pague**, la persona entra con su cuenta de ClubPay o la crea.
El pedido llega con su nombre, correo y teléfono. Es solo autenticación: **el comercio no
necesita tener nada de ClubPay**. Su clave queda para QR, descuentos, puntos y libreta.

La cadena no cambia: NexoTienda → NexoPOS → ClubPay.

## Parte 1 — El login (lo primero)

### 1. Una sola clave para identificar

Hoy `POST /v1/cuentas/canjear` usa `commerces.clubpay_api_key` y contesta 409 si falta. Pedimos
que use **una clave de plataforma de NexoPOS**, la misma para todas las tiendas. Se la pedimos
a ClubPay en paralelo, con tres operaciones:

| Operación | Cuándo |
|---|---|
| Avisar una tienda: id, slug, nombre y si está publicada | Al publicar, despublicar o cambiar el slug o el nombre. Y una vez para todas las que ya están publicadas |
| Canjear el ingreso | En `POST /v1/cuentas/canjear` |
| Consultar el nivel de una cuenta | Al recibir el pedido |

- **También el nivel.** `identidadDe()` usa la clave del comercio y, si no hay, devuelve nivel
  0. Con el login nuevo, en esos comercios nadie pasaría del nivel 0.
- **La respuesta de `/v1/cuentas/canjear` no cambia** para nosotros.
- `asignarNumeroCliente` puede seguir como está donde el comercio tiene ClubPay, y no hacerse
  donde no tiene: sin libreta ni puntos no hay movimientos que emparejar.

### 2. Los niveles y los valores de ejemplo

El celular validado por WhatsApp pasa a ser el **nivel 2** de ClubPay. Los valores de ejemplo
nuevos de `reglas-pedidos.ts`:

| Nivel | Qué validó | Productos | Monto |
|---|---|---|---|
| 0 | Nada: solo tiene cuenta | 10 | $20.000 |
| 1 | Correo | 20 | $40.000 |
| 2 | Correo y celular | 100 | $80.000 |
| 3 | DNI con foto y cara (no existe todavía) | Sin tope | $160.000 |

El nivel 0 pasa de no poder pagar en mano a poder, para retiro y reparto. Lo demás sigue igual:
la revisión de cuentas nuevas, el retiro previo para pagar al recibir, y que cada comercio
prende y ajusta sus reglas.

**Cuidado con el orden.** Con el nivel 0 habilitado, hoy un pedido **sin cuenta** entra:
`evaluarPedido` solo exige cuenta si el mínimo es mayor que 0, y nuestra tienda mira ese mismo
nivel para decidir si pide identificarse. **No cambien el ejemplo del nivel 0 antes de que la
tienda pida login en todo pedido.**

### 3. Decir qué nivel alcanza

En `excede_tope_monto` y `excede_tope_productos`, sumar `requiredLevel`: el nivel más bajo que
aceptaría **ese** pedido, según las reglas del comercio, y su tope. Si ninguno alcanza, sin el
campo. Con eso ofrecemos «Validá tu celular y podés pedir hasta $80.000» y la persona vuelve al
mismo carrito. Sin eso, solo le podemos decir que saque productos.

### 4. No aceptar pedidos sin cuenta

Cuando la tienda ya pida login en todos lados, `POST /v1/orders` sin `accountId` tiene que
rechazarse con `requiere_cuenta`, con cualquier forma de pago. **Es el último paso**: antes, la
web deja de vender. `contact` sigue viajando como hoy, porque la persona puede corregir el
teléfono para ese pedido.

## Parte 2 — Pedidos sin pagar y «Mis pedidos»

### 5. El pedido de Mercado Pago sin pagar no se le muestra al comerciante

Decisión de German: sin pago, el pedido no se terminó de enviar. Hoy aparece y se puede aceptar.

- No tiene que aparecer en la pantalla, ni en la app, ni en `/api/erp/v1/pedidos`, ni avisar,
  hasta que `payment_status` sea `pagado`.
- **El comprador sí lo ve**, con «Falta pagarlo» y el botón para reintentar. O sea que
  `GET /v1/orders/:code` y `/checkout` siguen igual.
- Los que nunca se pagan se cierran solos. El plazo lo proponen ustedes. Si el pago llega
  después del cierre, el comerciante tiene que enterarse: hay plata cobrada.
- **A la libreta, al retirar y al recibir** entran directo, como hoy.

### 6. La lista de pedidos de una persona

`GET /v1/cuentas/:accountId/pedidos?storeId=`, del más nuevo al más viejo y por páginas. De
cada uno: código, fecha, estado, estado del pago, total y forma de entrega. **Solo los de ese
comercio** (P3). Es para «Mis pedidos», en la web y en la app.

## Parte 3 — Para la app

| # | Pedido | Para |
|---|---|---|
| 7 | Buscar por código exacto: `GET /v1/stores/:id/products?ean=`, y lo mismo en el pueblo | Lector de códigos |
| 8 | Lista de pueblos con comercios que aceptaron aparecer | Elegir pueblo |
| 9 | Clave de repetición en `POST /v1/orders` | Que un corte de red no cree dos pedidos |
| 10 | Vaciar la cola vieja de avisos antes de cargar nuestra URL | Viene acumulando desde septiembre |

`order.pago_rechazado` lo vamos a recibir, pero por ahora no le avisamos a nadie.

## Orden

1. ClubPay publica las operaciones con clave de plataforma.
2. NexoPOS avisa las tiendas, y canjea y consulta el nivel por ahí (punto 1).
3. NexoTienda pide login en todo pedido.
4. NexoPOS cambia el ejemplo del nivel 0 (punto 2) y deja de aceptar pedidos sin cuenta (punto 4).

Los puntos 3, 5 y 6 no dependen de ClubPay: pueden salir cuando quieran. El 7 y el 8 son lo
primero que necesita la app.
