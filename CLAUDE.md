# NexoTienda — instrucciones de sesión

Tienda online del comerciante de pueblo. **Web pública**, una por comercio, en su propio
subdominio, y **una app** para Android y iPhone que es la misma tienda (en construcción).

## Qué hace y qué no

Es **la vidriera**, no el sistema. No es dueña de nada del negocio: el catálogo, el stock, los
precios, los pedidos y las cuentas corrientes viven en **NexoPOS**; la identidad y la
libreta del comprador viven en **ClubPay**. NexoTienda lee, muestra y escribe contra
esas APIs.

En el ecosistema: **Nexo B2B** (catálogo maestro y mayoristas) → **NexoPOS** (el
sistema del comercio) → **NexoTienda** (su tienda online) · **ClubPay** (billetera y
fidelización; identidad del comprador).

## Stack

Next.js 16 (App Router) · React 19 · TypeScript · Tailwind 4 · systemd + nginx.
La API propia (`backend/`): Node + Express + PostgreSQL, SQL a mano. **La base es solo para los
avisos de la app**: nada del negocio ni de la persona va ahí (`docs/DATABASE.md`).
La web no usa base: cookies `httpOnly` y `localStorage`.

## Estructura

```
src/app/            rutas. Todo cuelga de /s/[sub]/ — el subdominio lo reescribe proxy.ts
src/components/     UI
src/lib/nexopos/    pedidos y cuentas (client.ts), datos de prueba (fixtures.ts) y de dónde se lee (index.ts)
compartido/         lo que usan la web, la API y la app: tipos, catálogo de NexoPOS, portada, cliente de la API, horario, carrito, cerrado, árbol, formato
  servidor/         solo para la web y la API: usa las claves. La app no lo importa nunca
backend/            la API propia, con su package.json. No importa nada de src/
mobile/             la app (Expo), con su package.json. Habla solo con nuestra API. No importa nada de src/
src/lib/*.ts        reglas de la web: libreta, session, slug. Las que usa la app están en compartido/
deploy/             scripts de despliegue y diagnóstico
docs/               documentación (ver abajo)
contexto/           PDFs de negocio. NO analizar salvo pedido explícito
```

## Reglas críticas que nunca se rompen

1. **Libro y riel, no balance (P1).** El acreedor es siempre el comercio. La plata va
   del comprador al comercio por el Mercado Pago **del comercio**, que el comercio
   conecta una sola vez en ClubPay. Nunca por una cuenta nuestra.
   **NexoTienda no integra Mercado Pago**: le pide el link a NexoPOS.
   **Y nunca marca nada como pagado**: lo confirma Mercado Pago o el comerciante.
2. **No somos cobradores (P2).** Nada de avisos de mora ni recordatorios escalados.
3. **Ningún comercio ve la deuda de un cliente con otro comercio (P3).** El
   `accountId` es de la **relación**, no de la persona. No existe una clave que
   identifique al comprador a través del pueblo.
4. **Describir no es calificar (P4).** Nada de scoring ni recomendaciones de riesgo.
5. **No afirmar lo que no se puede respaldar (P5).** Dato ausente se declara ausente.
   Nunca "nadie tiene X"; sí "no lo encontramos cargado".
6. **Un número equivocado con autoridad es peor que no tener número (P6).** Si un dato
   no vino, no se inventa ni se rellena con cero: no se muestra la línea.
7. **El precio y los totales los calcula NexoPOS.** Acá nunca se multiplica un
   descuento ni se suma una deuda.
8. **NexoTienda nunca autentica a nadie.** Recibe una prueba de ClubPay, la canjea del
   lado del servidor y abre una sesión. Sin contraseñas, sin usuarios propios. **Una
   sesión no es una libreta**: eso lo dice `creditEnabled` (CR-0003).
9. **NexoTienda no llama nunca a ClubPay directo.** La cadena es
   NexoTienda → NexoPOS → ClubPay.
10. **Español rioplatense**, concreto. No se le dice "crédito" al fiado ni "moroso" a
    nadie. El interlocutor es un almacenero de pueblo o su cliente.

El resto de las decisiones numeradas (`D1`–`D44`) vive en el documento fundacional y
está resumido en `docs/DECISIONS.md`.

## Antes de modificar algo

1. Leer este archivo.
2. Leer `docs/CURRENT_STATE.md`.
3. Leer **solo** los documentos relacionados con la tarea (tabla de abajo).
4. No recorrer el repositorio entero.
5. No analizar `node_modules`, `.next`, `tsconfig.tsbuildinfo`, `contexto/`, ni nada
   generado.
6. No leer otros proyectos del ecosistema salvo que la tarea sea una integración.

## Qué leer según la tarea

| Tarea | Documentos |
|---|---|
| Cualquiera | `CLAUDE.md` + `docs/CURRENT_STATE.md` |
| Tocar el contrato con NexoPOS | `docs/API_CONTRACTS.md`, `compartido/nexopos/types.ts` |
| Tocar nuestra API | `docs/API_PROPIA.md` |
| Tocar la app | `docs/PARIDAD.md`, `mobile/README.md` |
| Integraciones, quién manda qué | `docs/INTEGRATIONS.md` |
| Entender por qué algo es así | `docs/DECISIONS.md` |
| Estructura, flujos, componentes | `docs/ARCHITECTURE.md` |
| Datos, ids, ownership | `docs/DATABASE.md` |
| Desplegar, servidores, TLS | `docs/DEPLOYMENT.md` |
| Publicar la app en las tiendas | `docs/PUBLICACION.md` |
| Mandarle algo a otro equipo | `docs/README.md` y la carpeta `a-<equipo>/` |

## Cómo se trabaja

- **Despliegue manual.** Después de pushear, el comando va explícito en la respuesta:
  `sudo bash /opt/nexotienda/deploy/deploy.sh`. Pushear no es desplegar.
- **Verificar antes de afirmar.** `npm run lint` (es `tsc --noEmit`) y `npx next build`.
  Si se tocó `backend/` o `compartido/`, también `npm run lint` y `npm test` en `backend/`.
  Si se tocó `mobile/` o `compartido/`, `npm run lint` en `mobile/`.
  Si algo se puede comprobar con un `curl` o levantando el server, se comprueba.
- **Un archivo de `docs/a-*` tiene un solo destinatario** y se reenvía tal cual.
- Al terminar una tarea que cambie el estado del sistema, actualizar
  `docs/CURRENT_STATE.md` y, si corresponde, `docs/DECISIONS.md`.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
