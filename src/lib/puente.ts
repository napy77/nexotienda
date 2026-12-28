import { NextResponse } from 'next/server';

/**
 * La página que devuelve a la app a quien salió de ella a ClubPay o a Mercado Pago.
 *
 * Los dos vuelven a una dirección `https` de la tienda y no saben de `nexotienda://`. Es una
 * página y no un redirect porque el navegador puede negarse a abrir una app sin que la
 * persona toque nada: ahí queda el botón.
 *
 * `destino` lo arma siempre nuestro código, nunca viene de la dirección.
 */
export function puenteALaApp(destino: string, enLaWeb?: string): NextResponse {
  const url = `nexotienda://${destino}`;
  const html = `<!doctype html>
<html lang="es-AR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Volver a NexoTienda</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-content: center; gap: 14px;
         padding: 24px; background: #ffe600; color: #171717; text-align: center;
         font: 600 17px/1.4 system-ui, sans-serif; }
  a { color: inherit; }
  .boton { padding: 14px 24px; border-radius: 10px; background: #171717; color: #fff;
           text-decoration: none; }
</style>
<p>Volviendo a la app…</p>
<a class="boton" href="${url}">Volver a NexoTienda</a>
${enLaWeb ? `<a href="${enLaWeb}">Seguir en el navegador</a>` : ''}
<script>location.replace(${JSON.stringify(url)})</script>
</html>`;
  return new NextResponse(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  });
}
