# «Ir a la tienda» abre la app de NexoTienda

> **Para el equipo de ClubPay.** De NexoTienda, 29 de diciembre de 2026. Se manda tal cual.

**Primero, gracias:** Germán probó en su teléfono, con la 1.15.0 de verdad, el ingreso desde
NexoTienda. Anda de punta a punta.

Queda el camino inverso. En **Mis comercios → Ir a la tienda** se abre el navegador aunque la
persona tenga nuestra app.

## Por qué

El enlace es `https://<slug>.nexotienda.app/entrar?t=…`. En su respuesta nos decían que declaremos
ese camino como propio. No podemos: por `/entrar` vuelve también quien está comprando **en la web**, y
si la app se lo llevara perdería el carrito, que está en el navegador.

## Qué pedimos

Que «Ir a la tienda» use otro camino, `/abrir`:

```
https://<slug>.nexotienda.app/abrir?t=<token>
https://<slug>.nexotienda.app/abrir?t=<token>&ir=libreta
```

- Con nuestra app instalada, abre la app con la persona ya identificada.
- Sin la app, abre la web y hace lo mismo que `/entrar` hoy.
- El token es el mismo: dos minutos, un solo uso.

**Es un cambio del servidor.** La `url` ya la arma `POST /me/merchants/:id/tienda`, así que no hace
falta publicar otra versión de su app.

**Solo ese botón.** Lo que contesta `POST /me/tienda`, cuando la persona viene de la tienda con un
`volver`, tiene que seguir yendo a `/entrar`. Hoy los dos usan la misma variable,
`NEXOTIENDA_URL`: cambiarla sola rompería la compra en la web. Hace falta una dirección aparte para
el botón.

## Cuándo

**Después de que les avisemos que `/abrir` está publicado.** Antes daría una página de error.

## Cómo probarlo

`https://jure-hnos-srl.nexotienda.app/abrir`, sin token, tiene que llevar a la tienda de Jure. Con la
app, tocar «Ir a la tienda» y ver arriba el nombre de la persona.

Si la app todavía no se abre sola, en Android: Ajustes → Aplicaciones → NexoTienda → «Abrir de forma
predeterminada», y activar `*.nexotienda.app`. Con la versión de Google Play no hace falta.

## Qué necesitamos que contesten

Cuándo queda cambiado.
