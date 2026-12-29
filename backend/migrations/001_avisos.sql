-- A qué teléfono avisarle de qué pedido. Nada más.
--
-- No hay cuentas, nombres, comercios ni importes, a propósito: se avisa «al teléfono que
-- sigue este pedido», no «a esta persona». El pedido vive en NexoPOS.

CREATE TABLE devices (
  id          uuid PRIMARY KEY,
  -- sha256 de una clave que inventó el teléfono: solo él cambia lo suyo.
  secret_hash text NOT NULL,
  -- Nulo cuando dejó de servir (desinstaló la app) o la persona apagó los avisos.
  expo_token  text UNIQUE,
  platform    text NOT NULL,
  app_version text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  seen_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE order_follows (
  device_id  uuid NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
  order_code text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- Cuándo terminó el pedido. A los 30 días se borra.
  closed_at  timestamptz,
  PRIMARY KEY (device_id, order_code)
);
CREATE INDEX order_follows_code ON order_follows (order_code);

-- El cuerpo que manda NexoPOS trae contacto y dirección: no se guarda.
CREATE TABLE webhook_events (
  event_id     text PRIMARY KEY,
  event        text NOT NULL,
  order_code   text NOT NULL,
  occurred_at  timestamptz NOT NULL,
  received_at  timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE INDEX webhook_events_pending ON webhook_events (occurred_at) WHERE processed_at IS NULL;

-- Una fila por estado avisado: es lo que impide avisar dos veces lo mismo.
CREATE TABLE notifications (
  device_id  uuid NOT NULL,
  order_code text NOT NULL,
  status     text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- El recibo de Expo, para saber después si llegó. Nulo si no se mandó.
  ticket_id  text,
  checked_at timestamptz,
  error      text,
  PRIMARY KEY (device_id, order_code, status),
  FOREIGN KEY (device_id, order_code) REFERENCES order_follows ON DELETE CASCADE
);
CREATE INDEX notifications_unchecked ON notifications (created_at)
  WHERE ticket_id IS NOT NULL AND checked_at IS NULL;
