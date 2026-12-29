# Paridad: qué hay en la web y qué en la app

**La web es la especificación.** Lo que la app hace, lo hace con las mismas reglas
(`compartido/`) y los mismos textos. Si la app necesita algo que la web no hace, es una
decisión de producto: se pregunta.

Última revisión: **2026-12-28**. «Sí» en la app quiere decir probado en el emulador de esa
plataforma, no publicado. La etapa 2, con comercios reales; la 3 y la 4, contra un NexoPOS, un ClubPay,
un Mercado Pago y un Expo simulados. En Android los avisos se probaron además con Expo y Google reales.

| Función | Web | Android | iPhone | Etapa |
|---|---|---|---|---|
| Elegir pueblo | No (es el subdominio) | Sí | Sí | 2 |
| Encontrar el pueblo por la ubicación | No (es el subdominio) | Sí | Sí | — |
| Inicio con rubros, logos, portada, ofertas y publicidades (DEC-027) | No todavía | Sí | Sí | — |
| Inicio: comercios y buscador del pueblo | Sí | Sí | Sí | 2 |
| Portada con campañas y estanterías | Sí | Sí | Sí | 2 |
| Góndolas, subrubros y búsqueda | Sí | Sí | Sí | 2 |
| Ficha con galería | Sí | Sí | Sí | 2 |
| Compartir producto o campaña | Sí | Sí, manda el enlace de la web | Sí, manda el enlace de la web | 2 |
| Página de campaña | Sí | Sí | Sí | 2 |
| Comercio con cartel y sin tienda publicada | Sí | Sí | Sí | 2 |
| Carrito por comercio | Sí, en el navegador | Sí, en el teléfono | Sí, en el teléfono | 2 |
| «Lo que solés llevar» | Sí | Sí | Sí | 2 |
| Comercio cerrado: encargar o bloquear | Sí | Sí | Sí | 2 |
| Lector de códigos de barras | No corresponde | Sí | Falta con cámara de verdad | 2 |
| Escribir el código a mano | No corresponde | Sí | Sí | 2 |
| Entrar con ClubPay | Sí; pedirlo en toda compra, apagado | Sí, igual | Sí, igual | 3 |
| Entrar con la app de ClubPay y la huella | No: la web usa la página | Sí | Hecho; falta la 1.15.0 en la App Store | 5 |
| «Ir a la tienda» desde ClubPay, ya identificado | Sí | Hecho; falta que ClubPay cambie el enlace | Igual, sin probar | 5 |
| Ofrecer la app desde la web | Hecho; los enlaces para instalarla, al publicar | No corresponde | No corresponde | 5 |
| Checkout: retiro, reparto, correo, topes y `code` | Sí | Sí | Sí | 3 |
| Mercado Pago y reintento | Sí | Sí | Sí | 3 |
| Seguimiento del pedido | Sí | Sí | Sí | 3 |
| Libreta: saldo, disponible, cierre | Sí | Sí | Sí | 3 |
| Mis pedidos de un comercio | Sí, con sesión | Sí, con sesión | Sí, con sesión | 3 |
| Mis pedidos de todos los comercios | No: cada tienda es un sitio aparte | Sí | Sí | 3 |
| Avisos del pedido | No corresponde | Sí | Hecho; falta la clave de Apple | 4 |
| Abrir la app desde un enlace de la tienda | No corresponde | Hecho; falta la firma de Play | Hecho; falta el Team ID | 5 |
| Privacidad y eliminar la cuenta | Sí | Sí | Sí | 5 |
| Emparejar otra pantalla | Sí | No corresponde | No corresponde | — |

## Diferencias a propósito

- **«Mis pedidos» del inicio junta los comercios donde la persona entró desde ese teléfono.**
  Los junta el teléfono, con una consulta por comercio. Ningún servidor los ve juntos (P3).
- **Después de reintentar un pago, la app no muestra el rechazo anterior** por hasta 20 segundos:
  dice que lo está confirmando. La web lo sigue mostrando hasta 15 segundos.
- **El lector, dentro de una tienda, busca solo en esa tienda.** Desde el pueblo dice quién lo tiene.
- **Un comercio que no aceptó aparecer en la página del pueblo** tampoco aparece en el inicio
  de la app: se llega por su enlace.
