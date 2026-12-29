# «Ir a la tienda» abre la app de NexoTienda

> **Para el equipo de ClubPay.** De NexoTienda, 29 de diciembre de 2026. Se manda tal cual.
> Si les llegó una versión que hablaba de `/abrir`, esta la reemplaza.

**Primero, gracias:** Germán probó en su teléfono, con la 1.15.0 de verdad, el ingreso desde
NexoTienda. Anda de punta a punta.

Queda el camino inverso. En **Mis comercios → Ir a la tienda** se abre el navegador aunque la
persona tenga nuestra app.

## Por qué

El enlace es `https://<slug>.nexotienda.app/entrar?t=…`. En su respuesta nos decían que declaremos
ese camino como propio. No podemos: por `/entrar` vuelve también quien está comprando **en la web**, y
si la app se lo llevara perdería el carrito, que está en el navegador.

## Qué pedimos

Que «Ir a la tienda» use la dirección de siempre del comercio, sin `/entrar`:

```
https://<slug>.nexotienda.app/?t=<token>
https://<slug>.nexotienda.app/?t=<token>&ir=libreta
```

- Con nuestra app instalada, abre la app con la persona ya identificada.
- Sin la app, abre la web y hace lo mismo que `/entrar` hoy.
- El token es el mismo: 43 caracteres, dos minutos, un solo uso.

**Es un cambio del servidor.** La `url` ya la arma `POST /me/merchants/:id/tienda`, así que no hace
falta publicar otra versión de su app.

**Solo ese botón.** Lo que contesta `POST /me/tienda`, cuando la persona viene de la tienda con un
`volver`, tiene que seguir yendo a `/entrar`. Hoy los dos usan la misma variable,
`NEXOTIENDA_URL`: cambiarla sola rompería la compra en la web. Hace falta una dirección aparte para
el botón.

## Cuándo

**Después de que les avisemos que está publicado.** Antes abre la tienda, pero sin identificar a la
persona.

## Cómo probarlo

Tocar «Ir a la tienda» y ver arriba el nombre de la persona, con la app y sin ella. La app se abre
sola cuando está instalada desde Google Play.

## Qué necesitamos que contesten

Cuándo queda cambiado.
