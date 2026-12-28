# Cómo entra la app de NexoTienda con ClubPay

> **Para el equipo de ClubPay.** De NexoTienda, 28 de diciembre de 2026. Se manda tal cual.

La app de NexoTienda ya sabe entrar con la cuenta de ClubPay. **No cambia el contrato**: usa las
mismas páginas que la web. Lo probamos contra un ClubPay simulado, no contra el de verdad.

## Qué van a ver llegar

| Página | `volver` |
|---|---|
| `/entrar` | `https://<slug>.nexotienda.app/app/ingreso?reto=<43 caracteres>` |
| `/cuenta?paso=…` | `https://<slug>.nexotienda.app/app/validado` |

Se abren en el navegador del teléfono, no dentro de la app.

## Una cosa para confirmar

Que al volver de `/entrar` conserven el `?reto=` entero dentro del `volver`:
`https://<slug>.nexotienda.app/entrar?t=<token>&volver=%2Fapp%2Fingreso%3Freto%3D…`.
Si se pierde, la persona entra en la web y no en la app.

## Dos cosas para más adelante

1. **Una sola entrada para todas las tiendas.** Hoy la persona pasa por ClubPay una vez en cada
   comercio. Queremos que la app entre una sola vez, sin que ningún comercio pueda cruzar a la
   persona con otro.
2. **Entrar con Apple.** En `/entrar` vimos solo Google. Apple suele pedir otra opción equivalente
   para publicar una app que entra con Google. Hace falta antes de publicar en iPhone, no ahora.
