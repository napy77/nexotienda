# Entrar a una tienda con la app de ClubPay y la huella

> **Para el equipo de ClubPay.** De NexoTienda, 29 de diciembre de 2026. Se manda tal cual.
> Pedido por Germán después de probar la app en su teléfono.

Hoy, al tocar «Identificarme con ClubPay» en la app de NexoTienda, se abre la página `/entrar` en el
navegador y hay que escribir el correo y la contraseña. Quien tiene ClubPay instalada espera lo mismo
que con Mercado Libre y Mercado Pago: que se abra la app, poner la huella y volver.

**El servidor no cambia.** `GET /me/tienda` y `POST /me/tienda` ya hacen todo. Falta la app.

## Cómo queda

1. La app de NexoTienda abre, **en la app de ClubPay**:
   `https://www.clubpay.com.ar/app/entrar?volver=<la misma dirección que hoy va a /entrar>`
2. ClubPay pregunta «¿Entrar en Jure Hnos SRL como Juan Pérez?» y la persona confirma con la huella.
3. ClubPay llama a `POST /me/tienda` con ese `volver` y abre la `url` que le contesta.
4. NexoTienda sigue sola desde ahí.

Si ClubPay no está instalada, o es una versión anterior, abrimos `/entrar` en el navegador como hoy.
**Nuestra parte ya está hecha**: cuando publiquen la versión nueva, empieza a andar sola.

El camino es `/app/entrar` y no `/entrar` a propósito. Si la app se llevara `/entrar`, también se
llevaría a quien está comprando en la **web**, y podría volver a otro navegador, sin el carrito.
**No hace falta que exista esa página en la web.**

## Qué falta en la app de ClubPay

### 1. Recibir el enlace

**Android**, en `app.json`:

```json
"intentFilters": [
  {
    "action": "VIEW",
    "category": ["BROWSABLE", "DEFAULT"],
    "data": [
      { "scheme": "https", "host": "www.clubpay.com.ar", "path": "/app/entrar" },
      { "scheme": "https", "host": "clubpay.com.ar", "path": "/app/entrar" }
    ]
  }
]
```

Con eso alcanza. Nosotros llamamos a la app por su paquete, `com.linware.clubpay`: no hace falta
`autoVerify` ni publicar `assetlinks.json`.

**iPhone** necesita dos cosas:

- En `app.json`, dentro de `ios`:
  `"associatedDomains": ["applinks:www.clubpay.com.ar", "applinks:clubpay.com.ar"]`
- En la web, el archivo `/.well-known/apple-app-site-association`, servido como `application/json`,
  con `200` y sin redirección, **en los dos dominios**:

```json
{
  "applinks": {
    "details": [
      {
        "appIDs": ["<TEAM_ID>.com.linware.clubpay"],
        "components": [{ "/": "/app/entrar" }]
      }
    ]
  }
}
```

### 2. La pantalla

- **`GET /me/tienda?volver=…`** da el nombre del comercio y si hay algo para preguntar antes. Si el
  `volver` no es de una tienda, la API lo rechaza: se muestra el error y no se abre nada.
- **Siempre se pregunta**, con el nombre del comercio y el de la persona a la vista. Nunca se entra
  solo por haber recibido el enlace: lo puede mandar cualquiera.
- **La huella confirma.** Si el teléfono no tiene, alcanza con el botón.
- **Que sirva también para quien entra con Google o Apple.** Hoy la huella entra con el correo y la
  contraseña guardados, y ellos no los tienen. Con la sesión ya abierta, la huella puede solo
  confirmar.
- **Sin sesión abierta**, se entra como siempre y después se sigue con la tienda. Ojo: hoy la app
  manda al ingreso y de ahí al inicio, y el enlace se perdería.
- **`estado: "propuesta"`**: la misma pregunta que ya hace la web, con `propuesta: "si"` o `"no"`.
- **Cancelar** abre el `volver` tal como llegó, sin token. La app de NexoTienda queda como estaba.

### 3. La vuelta

Abrir la `url` de la respuesta **con `Linking.openURL`**, entera y sin tocarla. No con un navegador
adentro de ClubPay: desde ahí el salto a NexoTienda puede no andar. El token dura poco y sirve una
vez, así que no se guarda ni se registra.

## Si quieren sumarlo: validar el correo y el celular

Para `/cuenta?paso=correo|celular&volver=…` la app de NexoTienda hace lo mismo: prueba primero
`/app/cuenta` en su app. Si agregan ese camino a la lista, puede llevar a las pantallas que ya
tienen. Al terminar se abre el `volver`, sin token. Si no lo agregan, sigue en el navegador.

## Cómo probarlo

En Android, con la versión nueva instalada y sin necesitar la app de NexoTienda:

```bash
adb shell "am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -p com.linware.clubpay -d 'https://www.clubpay.com.ar/app/entrar?volver=https%3A%2F%2Fjure-hnos-srl.nexotienda.app%2Fapp%2Fingreso%3Freto%3DAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'"
```

Tiene que preguntar por Jure Hnos SRL. Al confirmar abre la tienda, que en esta prueba no llega a
entrar porque el `reto` es inventado. La ida y vuelta entera se prueba desde la app de NexoTienda.

## Qué necesitamos que contesten

1. Si lo toman y en qué versión sale.
2. Si suman también `/app/cuenta`.
