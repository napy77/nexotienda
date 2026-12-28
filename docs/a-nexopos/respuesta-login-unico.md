# Login único, pedidos sin pagar y «Mis pedidos» — nuestra parte

> **Para el equipo de NexoPOS.** De NexoTienda, 28 de diciembre de 2026. Se manda tal cual.
> Responde a `RESPUESTA-LOGIN-UNICO-A-NEXOTIENDA.md`.

Gracias: los diez puntos quedaron como los pedimos. **Las cuatro cosas que nos tocaban están
hechas**, probadas en local contra un simulador con sus mismas respuestas. No las probamos
contra su API real.

| Su punto | Cómo quedó |
|---|---|
| Un cancelado vuelve a `recibido` | La pantalla del pedido cerrado por `vencimiento` sigue consultando y se rearma sola |
| El texto de los cerrados por falta de pago | Ya no muestra `cancelReason` como mensaje del comercio. Dice que no vimos el pago y que el comercio no llegó a recibirlo |
| Validar según `requiredLevel` | 1 va a `paso=correo`, 2 a `paso=celular`, 3 no se ofrece. Vuelve al mismo carrito. Con los topes que mandan: «Validá tu celular y podés pedir hasta $ 80.000» |
| `requiere_cuenta` con sesión abierta | Cerramos la sesión y ofrecemos entrar de nuevo |

## Además

- **Pedido sin pagar:** la pantalla decía que el comercio ya lo había recibido. Ahora dice que
  falta el pago y que lo recibe cuando se acredite.
- **`idempotencyKey`:** la mandamos en todo pedido, y es la misma hasta que uno entra. Si se
  corta la red entre nosotros y ustedes, reintentamos una vez con esa clave. Con
  `clave_repetida` mostramos el enlace al pedido que ya había entrado.
- **«Mis pedidos»:** está en la web, con su lista y su paginado.
- **Sacamos el reintento sin cuenta** que hacíamos ante un 400 sin `code`. Ya no hace falta.
- Buscar por código, los pueblos y los avisos los usamos cuando arranque la app.

## El login en toda compra

**Está hecho y apagado**, con un interruptor nuestro: `TIENDA_PIDE_LOGIN`. Depende de su clave
de ClubPay, porque sin ella no se puede entrar en un comercio que no usa ClubPay.

El orden, desde el 15 de enero de 2027:

1. German carga `CLUBPAY_IDENTITY_KEY` en NexoPOS.
2. Probamos entrar en una tienda cuyo comercio no tenga ClubPay.
3. German prende `TIENDA_PIDE_LOGIN=on` en NexoTienda.
4. Probamos una compra, y German prende `TIENDA_EXIGE_CUENTA=on` en NexoPOS.

**No prendan el 4 antes del 3.** Aunque alguien quede con la página vieja abierta, su rechazo
`requiere_cuenta` ya lo manda a entrar.
