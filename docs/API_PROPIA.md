# API de NexoTienda

La API que usan la app, entera, y la web, para el catálogo. Código en `backend/`; los clientes,
en `compartido/api/`. Le pregunta a NexoPOS, traduce y contesta. **Lo único que
guarda es para los avisos** (`DATABASE.md`).

`https://api.nexotienda.app/v1` desde internet · `http://127.0.0.1:3101/v1` desde la web.

| Endpoint | Qué devuelve |
|---|---|
| `GET /hosts/:sub` | Si es un comercio, un pueblo o una dirección que se mudó |
| `GET /towns` | Los pueblos con comercios para mostrar, con `lat` y `lon` si se pudo ubicar (Georef, del Estado; se guarda en memoria) |
| `GET /towns/:pueblo/stores` | Los comercios que aceptaron aparecer |
| `GET /towns/:pueblo/offers` | Las campañas vigentes de esos comercios, con hasta 10 productos cada una. Se guarda un minuto |
| `GET /towns/:pueblo/search?q=` | Quién tiene lo que se busca. Con `?ean=`, el código de barras exacto |
| `GET /stores/:slug` | El comercio |
| `GET /stores/:slug/logo` · `/banner` | La foto, cuando el comercio la subió |
| `GET /stores/:slug/home` | La portada entera: góndolas, campañas, destacados y sus productos |
| `GET /stores/:slug/pasillos` · `/campaigns` · `/highlights` | Cada parte, suelta |
| `GET /stores/:slug/products?pasillo&sub&q&limit&offset` | `{ items, total }`. Hasta 200 por página |
| `GET /stores/:slug/products?ean=` | El de ese código de barras exacto |
| `GET /stores/:slug/products?ids=1,2` | Esos productos, en ese orden |
| `GET /stores/:slug/products/:id` | Una ficha |
| `GET /stores/:slug/products/:id/images/:n` | Una foto de la ficha, cuando la subió el comercio |
| `GET /app/version` | `{ minima, avisos }`: la versión más vieja que sirve (`APP_VERSION_MINIMA`) y si hay avisos |

Los tipos son los de `compartido/nexopos/types.ts`. `/health`, fuera de `/v1`, dice si vive.

## Comprar (la app)

La sesión va en `Authorization: Bearer <sesión>` y vale para **un** comercio. Los tipos, en
`compartido/compra.ts`; el código, en `backend/src/compra.ts`.

| Endpoint | Sesión | Qué hace |
|---|---|---|
| `POST /stores/:slug/session` `{codigo, secreto}` o `{token}` | — | Canjea el ingreso por una sesión de 30 días. `{token}` es el de «Ir a la tienda» (DEC-025) |
| `GET /stores/:slug/account` | Opcional | La cuenta en ese comercio, si la sesión se cerró, y si se pide login |
| `POST /stores/:slug/orders` | Opcional | Hace el pedido. 201, o 409 con el motivo y el `code` de NexoPOS |
| `GET /stores/:slug/orders?cursor=` | Obligatoria | Mis pedidos |
| `GET /orders/:code` | — | El pedido, sin contacto ni dirección |
| `POST /orders/:code/checkout` | — | El link de Mercado Pago |

- **La cuenta de un pedido sale de la sesión.** Si el cuerpo trae otra, se ignora (DEC-017).
- **La dirección de vuelta de Mercado Pago la arma la API** con el slug; no la manda la app.
- **Códigos propios**: `ingreso_vencido`, `sin_sesion`, `sesion_cerrada`, `pedido_rechazado`,
  `ya_pagado`, `pago_no_disponible`.

## Avisar (la app)

Cada teléfono inventa un id y una clave, y manda la clave en `Authorization: Bearer`. El código, en
`backend/src/avisos/`.

| Endpoint | Qué hace |
|---|---|
| `PUT /devices/:id` `{token, platform, version}` | Anota el teléfono o actualiza su dirección de Expo |
| `DELETE /devices/:id` | Lo olvida, con todo lo suyo |
| `PUT` · `DELETE /devices/:id/orders/:code` | Seguir un pedido, o dejar de seguirlo |

Y una que no es de la app ni está bajo `/v1`: `POST /webhooks/nexopos`, a donde NexoPOS manda los
cambios. **Solo desde este servidor**: por internet contesta 404.

- **El evento dice «mirá este pedido» y nada más.** Qué se avisa sale de cómo está el pedido en ese
  momento. Por eso repetidos y desordenados dan lo mismo.
- **Se avisa** aceptado, listo, en camino y cancelado por el comercio. Nunca de plata (P2), y sin
  importes, productos ni motivos: se lee con el teléfono bloqueado.
- Si NexoPOS o Expo no contestan, se reintenta cada 30 segundos. Pasadas 12 horas ya no se avisa.
- Códigos propios: `telefono_desconocido`, `avisos_no_responden`.
- Sin `NEXOTIENDA_DATABASE_URL` o `NEXOPOS_WEBHOOK_SECRET` la API vende igual, y la app no ofrece avisos.

## Reglas

- **Desde internet solo se lee un comercio con la tienda publicada, y por su slug.**
  NexoPOS contesta el catálogo de cualquier id, publicado o no. La web usa `id:<id>`, que
  solo vale desde el mismo servidor.
- **Quién llama se sabe por `X-Real-IP`.** nginx lo pone siempre; si falta, es un proceso
  de este servidor. Por eso el puerto está atado a `127.0.0.1` y esa línea de nginx no se
  saca.
- **A la app las fotos le van por enlace.** NexoPOS manda las que sube el comercio metidas
  en los datos (`data:…;base64`): la lista de tres comercios pesaba 396 KB y ahora 2,5. A la
  web le van como vienen. El enlace lleva la huella (`?v=`), así que se guarda para siempre y
  cambia si cambia la foto. Se arma con `API_PUBLICA` (por omisión, `https://api.nexotienda.app`).
- **Freno por IP**, por minuto: 300 consultas, 60 búsquedas, 120 veces ver un pedido, y 30 ingresos,
  30 pedidos y 30 links de pago. A la web no se le cuenta.
- **Errores `{ error, code }`.** Se decide por `code`: `no_existe`, `demasiadas_consultas`
  (con `Retry-After`), `nexopos_no_responde` (502), `pedido_invalido`, `codigo_invalido`,
  `ruta_desconocida`.
- **Se agregan campos; no se quitan ni se renombran.** Va a haber apps viejas instaladas.
- **Los pedidos y las cuentas de la web no pasan por acá**: van directo a NexoPOS, con las mismas
  reglas (`compartido/servidor/`).

## Probar

```bash
cd backend
npm test
npm run dev      # necesita NEXOPOS_API_URL y las tres NEXOPOS_KEY_* en ../.env
```

Los tests de los avisos necesitan un PostgreSQL **descartable**, que vacían. Sin él se saltean:

```bash
initdb -D /tmp/pg-avisos -U prueba --auth=trust
pg_ctl -D /tmp/pg-avisos -o "-p 55432 -k /tmp" -w start
createdb -h 127.0.0.1 -p 55432 -U prueba avisos_test
TEST_DATABASE_URL=postgres://prueba@127.0.0.1:55432/avisos_test npm test
```
