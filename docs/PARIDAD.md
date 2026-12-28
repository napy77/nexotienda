# Paridad: qué hay en la web y qué en la app

**La web es la especificación.** Lo que la app hace, lo hace con las mismas reglas
(`compartido/`) y los mismos textos. Si la app necesita algo que la web no hace, es una
decisión de producto: se pregunta.

Última revisión: **2026-12-28**. «Sí» en la app quiere decir probado en el emulador de esa
plataforma con comercios reales, no publicado.

| Función | Web | Android | iPhone | Etapa |
|---|---|---|---|---|
| Elegir pueblo | No (es el subdominio) | Sí | Sí | 2 |
| Inicio: comercios y buscador del pueblo | Sí | Sí | Sí | 2 |
| Portada con campañas y estanterías | Sí | Sí | Sí | 2 |
| Góndolas, subrubros y búsqueda | Sí | Sí | Sí | 2 |
| Ficha con galería | Sí | Sí | Sí | 2 |
| Compartir producto o campaña | Sí | Sí, manda el enlace de la web | Sí, manda el enlace de la web | 2 |
| Página de campaña | Sí | Sí | Sí | 2 |
| Comercio con cartel y sin tienda publicada | Sí | Sí | Sí | 2 |
| Carrito por comercio | Sí, en el navegador | Sí, en el teléfono | Sí, en el teléfono | 2 |
| «Lo que solés llevar» | Sí | Se muestra; lo llena la etapa 3 | Se muestra; lo llena la etapa 3 | 2 |
| Comercio cerrado: encargar o bloquear | Sí | Avisa en el carrito | Avisa en el carrito | 2 |
| Lector de códigos de barras | No corresponde | Sí | Falta con cámara de verdad | 2 |
| Escribir el código a mano | No corresponde | Sí | Sí | 2 |
| Abrir los enlaces `https` de la web | — | No | No | 3 |
| Entrar con ClubPay | Hecho, apagado | No | No | 3 |
| Checkout: retiro, reparto, correo, topes y `code` | Sí | No | No | 3 |
| Mercado Pago y reintento | Sí | No | No | 3 |
| Seguimiento del pedido | Sí | No | No | 3 |
| Libreta: saldo, disponible, cierre | Sí | No | No | 3 |
| Mis pedidos | Hecho, se prende con el login | No | No | 3 |
| Avisos del pedido | No corresponde | No | No | 4 |
| Emparejar otra pantalla | Sí | No corresponde | No corresponde | — |

## Diferencias a propósito

- **El carrito de la app termina en un aviso** («Todavía no se puede mandar el pedido desde la
  app») y el botón para hablar con el comercio. Se reemplaza en la etapa 3.
- **El lector, dentro de una tienda, busca solo en esa tienda.** Desde el pueblo dice quién lo tiene.
- **Un comercio que no aceptó aparecer en la página del pueblo** tampoco aparece en el inicio
  de la app: se llega por su enlace.
