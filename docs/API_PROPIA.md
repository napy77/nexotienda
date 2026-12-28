# API de NexoTienda

La API de lectura que usan la web y la app. Código en `backend/`; el cliente, en
`compartido/api/cliente.ts`. **No guarda nada**: lee de NexoPOS, traduce y contesta.

`https://api.nexotienda.app/v1` desde internet · `http://127.0.0.1:3101/v1` desde la web.

| Endpoint | Qué devuelve |
|---|---|
| `GET /hosts/:sub` | Si es un comercio, un pueblo o una dirección que se mudó |
| `GET /towns` | Los pueblos con comercios para mostrar |
| `GET /towns/:pueblo/stores` | Los comercios que aceptaron aparecer |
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
| `GET /app/version` | `{ minima }`, de `APP_VERSION_MINIMA` |

Los tipos son los de `compartido/nexopos/types.ts`. `/health`, fuera de `/v1`, dice si vive.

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
- **Freno por IP**: 300 consultas por minuto y 60 búsquedas. A la web no se le cuenta.
- **Errores `{ error, code }`.** Se decide por `code`: `no_existe`, `demasiadas_consultas`
  (con `Retry-After`), `nexopos_no_responde` (502), `pedido_invalido`, `codigo_invalido`,
  `ruta_desconocida`.
- **Se agregan campos; no se quitan ni se renombran.** Va a haber apps viejas instaladas.
- Pedidos, cuentas y sesión **no pasan por acá**: llegan en la etapa 3.

## Probar

```bash
cd backend
npm test
npm run dev      # necesita NEXOPOS_API_URL y NEXOPOS_KEY_CATALOGO en ../.env
```
