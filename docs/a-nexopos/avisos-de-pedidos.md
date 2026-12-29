# Los avisos de pedidos: ya tenemos dónde recibirlos

> **Para el equipo de NexoPOS.** De NexoTienda, 28 de diciembre de 2026. Se manda tal cual.
> Contesta su `PEDIDO-WEBHOOKS-A-NEXOTIENDA.md`.

**No tienen que programar nada.** Son dos variables en el `.env` de su backend, y reiniciarlo:

```
NEXOTIENDA_WEBHOOK_URL=http://127.0.0.1:3101/webhooks/nexopos
NEXOTIENDA_WEBHOOK_SECRET=<se lo pasa Germán>
```

**Esperen el OK de Germán**: primero se despliega nuestra parte.

- **Es `127.0.0.1` a propósito.** Estamos en el mismo servidor, y así los datos de la persona no salen
  de la máquina. Por internet esa dirección contesta 404.
- **Contestamos 200 apenas lo guardamos**; el trabajo va después. Un `event_id` repetido también da 200.
- **Del pedido usamos solo el código**, y lo volvemos a consultar con `GET /v1/orders/:code`. No
  guardamos nombre, teléfono, dirección ni importes.
- **`order.pagado`, `order.pago_rechazado` y `order.reembolsado`** los recibimos y por ahora no le
  avisamos a nadie. Sigan mandándolos.
- **No hace falta vaciar la cola**: vimos que lo que tiene más de tres días ya no sale, y de nuestro
  lado lo que tiene más de doce horas no avisa.

## Cómo comprobarlo

Aceptar un pedido del comercio de prueba. En `webhook_outbox`, esa fila queda con `enviado_at` en unos
15 segundos. Si no, `ultimo_error` dice por qué: un 401 es el secreto.
