# La cuenta de ClubPay como login único de NexoTienda

> **Para el equipo de ClubPay.** De NexoTienda, 27 de diciembre de 2026. Se manda tal cual.
> Decidido por German. Se apoya en el ADR-0002 y cambia dos cosas del CR-0003.

## La idea

**La cuenta de ClubPay es la cuenta de todo el ecosistema:** un solo lugar, propio y hecho por
ClubPay, donde la persona crea su cuenta, entra, valida sus datos y los administra. Las demás
aplicaciones le preguntan a ClubPay quién es, y nada más.

Sirve de ejemplo cómo lo resuelve Google: una sola cuenta para todos sus productos, y una
página aparte para administrarla. Es solo una comparación: no hay que integrar nada de Google.

No hace falta tener la app ni la billetera activa. Tampoco hace falta que el **comercio**
tenga algo de ClubPay.

En NexoTienda queda así:

1. La persona mira y arma el carrito sin cuenta.
2. Al cerrar el pedido, pague como pague, la mandamos a `/entrar`. Entra o crea la cuenta.
3. Vuelve al carrito, y el pedido sale con su nombre, correo y teléfono.
4. Si el pedido supera lo que el comercio acepta para su nivel, la mandamos a validar el
   celular, y vuelve al mismo carrito.

## Qué hay que cambiar

### 1. Que el login no dependa del comercio

Hoy NexoPOS canjea el ingreso en `POST /pos/tienda/sessions` con la clave **de ese comercio**.
Si el comercio no la tiene, nadie puede entrar en su tienda. Esa clave tiene que quedar solo
para QR, descuentos, puntos y libreta.

Pedimos tres operaciones con **una sola clave de plataforma, la de NexoPOS**. Los nombres
son una propuesta:

| Operación | Manda NexoPOS | Devuelve ClubPay |
|---|---|---|
| Avisar una tienda | Id de la tienda, slug, nombre y si está publicada | — |
| Canjear el ingreso | Token e id de la tienda | Identificador, nombre, correo, teléfono, `verification_level` |
| Consultar una cuenta | Identificador e id de la tienda | `verification_level` actual, o 404 |

- **El aviso de la tienda** reemplaza, para el login, al `PUT /pos/storefront`. Con eso
  `/entrar` reconoce todas las tiendas publicadas y sabe qué nombre mostrar. La lista de
  direcciones permitidas sigue siendo cerrada.
- **Esa clave solo sirve para identidad.** No puede cobrar, ni aplicar descuentos, ni ver
  libretas o movimientos.
- **El token sigue igual:** un solo uso, dos minutos, y vale para una sola tienda.
- **El identificador es distinto en cada comercio**, para que nadie pueda cruzar a una
  persona entre comercios (P3). No tiene que cambiar si la tienda cambia de slug ni si el
  comercio activa ClubPay más adelante.
- **Donde ya hay un `account_id`, tiene que ser el mismo.** Si no, se duplican clientes y se
  pierden libretas.

### 2. Dejar entrar con el correo sin validar

Hoy `POST /me/tienda` contesta 403 sin nivel 1. Pedimos que **tener cuenta alcance para
entrar**: validar no es obligatorio, sube hasta cuánto se puede comprar. Cada comercio decide
cuánto acepta en cada nivel, incluido el 0.

### 3. Que el celular validado sea el nivel 2

Sabemos que ya empezaron con la validación por WhatsApp. Lo que necesitamos de eso:

- **`verification_level: 2` = correo y celular validados.** Hoy, por DEC-035, validar el
  celular no cambia el nivel; quedaba para definirlo con nosotros, y es esto.
- **Que se pueda hacer desde la web**, para quien no tiene la app.
- **Si la persona cambia el celular, vuelve a nivel 1** hasta validar el nuevo.
- El nivel 3 (DNI con foto y cara) queda para más adelante. Siempre comparamos con `>=`.

### 4. La página de la cuenta

Una página web donde la persona administre su cuenta. Lo mínimo para nosotros:

- Sus datos: nombre, correo, celular.
- **Validar el correo y validar el celular.**
- Cambiar la contraseña, cerrar sesiones y dar de baja la cuenta.

Y un enlace directo a cada validación, que vuelva a donde estaba. Por ejemplo:

```
https://www.clubpay.com.ar/cuenta?paso=celular&volver=<URL del carrito, codificada>
```

La dirección la eligen ustedes. `volver` sigue la misma regla que en `/entrar`. **Para esta
vuelta no hace falta un token**: la sesión de la tienda sigue abierta y NexoPOS consulta el
nivel al recibir el pedido.

### 5. El texto de «Vas a identificarte ante…»

Según su documento del 13 de octubre, esa pantalla le dice a la persona que el comercio **no**
va a ver su correo. Ahora el comercio recibe **nombre, correo y teléfono**, porque los
necesita para preparar el pedido y avisar. El texto tiene que decirlo antes de que
`TIENDA_CONTACTO` se prenda. El DNI sigue sin salir de ClubPay.

## Lo que les pedimos confirmar

1. **¿Meta ya aprobó la verificación del negocio y la plantilla del código**
   (`clubpay_verificacion_telefono`)? En la última copia de sus documentos que tenemos
   estaban en revisión, y es algo aparte de que WhatsApp ya mande y reciba.
2. **¿Cuántas cuentas se pueden validar con el mismo celular?** Sin un límite, un solo
   teléfono valida cuentas inventadas sin fin. Tiene que contemplar familias que comparten.
3. **¿El DNI sigue siendo obligatorio para crear la cuenta?** El ADR-0002 dice que sí. No
   pedimos cambiarlo, pero es el dato que más puede frenar a alguien en medio de una compra.

## Para la app de NexoTienda, más adelante

No frena nada de lo anterior. Va acá para que lo tengan en cuenta al diseñar:

- Una sesión de tipo `tienda`, distinta de la del socio, que solo sirva para identificarse
  ante una tienda. Acceso corto, renovación que rota en cada uso, y cierre a distancia.
- Que `/entrar` pueda volver a nuestra app (`app.nexotienda`), con código de un solo uso y PKCE.
- El token suelto en `POST /me/tienda`, además de la `url` armada.
- Apple en la web `/entrar`, o no mostrar Google cuando se entra desde nuestra app en iPhone.

## Orden

1. ClubPay publica las operaciones del punto 1, sin sacar las de hoy.
2. NexoPOS avisa todas sus tiendas y pasa a canjear por ahí.
3. NexoTienda empieza a pedir login en todo pedido.

Hasta el paso 3, la web sigue vendiendo como ahora. El celular (punto 3) y la página de la
cuenta (punto 4) pueden salir antes o después.
