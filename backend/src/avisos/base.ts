import type { Pool } from 'pg';

export interface Destino {
  deviceId: string;
  token: string;
}

export interface Resultado {
  deviceId: string;
  ticket?: string;
  error?: string;
}

/** Lo que se guarda para avisar. Todo el SQL está acá. */
export function baseDeAvisos(pool: Pool) {
  return {
    /** Alta y actualización. `false` si ese teléfono existe y la clave no es la suya. */
    async anotarTelefono(t: {
      id: string;
      secretHash: string;
      token: string | null;
      platform: string;
      version: string | null;
    }): Promise<boolean> {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const { rowCount } = await client.query(
          `INSERT INTO devices (id, secret_hash, platform, app_version) VALUES ($1, $2, $3, $4)
           ON CONFLICT (id) DO UPDATE
             SET platform = excluded.platform, app_version = excluded.app_version, seen_at = now()
             WHERE devices.secret_hash = excluded.secret_hash`,
          [t.id, t.secretHash, t.platform, t.version],
        );
        if (rowCount) {
          // El mismo teléfono con la app reinstalada: si quedara en los dos, avisaría doble.
          await client.query('UPDATE devices SET expo_token = NULL WHERE expo_token = $2 AND id <> $1', [
            t.id,
            t.token,
          ]);
          await client.query('UPDATE devices SET expo_token = $2 WHERE id = $1', [t.id, t.token]);
        }
        await client.query('COMMIT');
        return !!rowCount;
      } catch (e) {
        await client.query('ROLLBACK').catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },

    async esElTelefono(id: string, secretHash: string): Promise<boolean> {
      const { rowCount } = await pool.query('SELECT 1 FROM devices WHERE id = $1 AND secret_hash = $2', [
        id,
        secretHash,
      ]);
      return !!rowCount;
    },

    async olvidarTelefono(id: string): Promise<void> {
      await pool.query('DELETE FROM devices WHERE id = $1', [id]);
    },

    /** `status` es el que la persona está viendo: ese no hace falta avisárselo. */
    async seguir(deviceId: string, code: string, status: string): Promise<void> {
      await pool.query(
        `WITH f AS (
           INSERT INTO order_follows (device_id, order_code) VALUES ($1, $2)
           ON CONFLICT (device_id, order_code) DO UPDATE SET closed_at = NULL
           RETURNING device_id, order_code
         )
         INSERT INTO notifications (device_id, order_code, status)
         SELECT device_id, order_code, $3 FROM f
         ON CONFLICT DO NOTHING`,
        [deviceId, code, status],
      );
    },

    async dejarDeSeguir(deviceId: string, code: string): Promise<void> {
      await pool.query('DELETE FROM order_follows WHERE device_id = $1 AND order_code = $2', [
        deviceId,
        code,
      ]);
    },

    /** `false` si ese evento ya había llegado: NexoPOS reintenta con el mismo id. */
    async anotarEvento(
      ev: { id: string; event: string; code: string; occurredAt: Date },
      hayQueMirarlo: boolean,
    ): Promise<boolean> {
      const { rowCount } = await pool.query(
        `INSERT INTO webhook_events (event_id, event, order_code, occurred_at, processed_at)
         VALUES ($1, $2, $3, $4, CASE WHEN $5::boolean THEN NULL ELSE now() END)
         ON CONFLICT (event_id) DO NOTHING`,
        [ev.id, ev.event, ev.code, ev.occurredAt, hayQueMirarlo],
      );
      return !!rowCount;
    },

    /** Los pedidos con novedades sin mirar. Lo viejo se da por visto: ya no es noticia. */
    async pendientes(vigenciaHoras: number): Promise<{ code: string; eventos: string[] }[]> {
      await pool.query(
        `UPDATE webhook_events SET processed_at = now()
          WHERE processed_at IS NULL AND occurred_at < now() - make_interval(hours => $1)`,
        [vigenciaHoras],
      );
      const { rows } = await pool.query<{ code: string; eventos: string[] }>(
        `SELECT order_code AS code, array_agg(event_id) AS eventos FROM webhook_events
          WHERE processed_at IS NULL GROUP BY order_code ORDER BY min(occurred_at) LIMIT 100`,
      );
      return rows;
    },

    async darPorVistos(eventos: string[]): Promise<void> {
      await pool.query('UPDATE webhook_events SET processed_at = now() WHERE event_id = ANY($1)', [eventos]);
    },

    async alguienLoSigue(code: string): Promise<boolean> {
      const { rowCount } = await pool.query('SELECT 1 FROM order_follows WHERE order_code = $1 LIMIT 1', [
        code,
      ]);
      return !!rowCount;
    },

    /** Los teléfonos que siguen el pedido y todavía no se enteraron de este estado. */
    async aQuienAvisar(code: string, status: string): Promise<Destino[]> {
      const { rows } = await pool.query<Destino>(
        `SELECT d.id AS "deviceId", d.expo_token AS token
           FROM order_follows f JOIN devices d ON d.id = f.device_id
          WHERE f.order_code = $1 AND d.expo_token IS NOT NULL
            AND NOT EXISTS (SELECT 1 FROM notifications n
                             WHERE n.device_id = f.device_id AND n.order_code = f.order_code
                               AND n.status = $2)`,
        [code, status],
      );
      return rows;
    },

    async anotarAvisos(code: string, status: string, rs: Resultado[]): Promise<void> {
      // Pudo dejar de seguirlo mientras salía: por eso se cruza con lo que sigue.
      await pool.query(
        `INSERT INTO notifications (device_id, order_code, status, ticket_id, error)
         SELECT r.device_id, $1, $2, r.ticket, r.error
           FROM unnest($3::uuid[], $4::text[], $5::text[]) AS r(device_id, ticket, error)
           JOIN order_follows f ON f.device_id = r.device_id AND f.order_code = $1
         ON CONFLICT DO NOTHING`,
        [code, status, rs.map((r) => r.deviceId), rs.map((r) => r.ticket ?? null), rs.map((r) => r.error ?? null)],
      );
    },

    async tokensMuertos(deviceIds: string[]): Promise<void> {
      await pool.query('UPDATE devices SET expo_token = NULL WHERE id = ANY($1)', [deviceIds]);
    },

    async cerrar(code: string): Promise<void> {
      await pool.query(
        'UPDATE order_follows SET closed_at = now() WHERE order_code = $1 AND closed_at IS NULL',
        [code],
      );
    },

    /** Expo tarda unos minutos en saber si el teléfono lo recibió. */
    async recibosPorMirar(): Promise<{ deviceId: string; ticket: string }[]> {
      const { rows } = await pool.query<{ deviceId: string; ticket: string }>(
        `SELECT device_id AS "deviceId", ticket_id AS ticket FROM notifications
          WHERE ticket_id IS NOT NULL AND checked_at IS NULL AND created_at < now() - interval '15 minutes'
          ORDER BY created_at LIMIT 300`,
      );
      return rows;
    },

    async anotarRecibos(rs: { ticket: string; error?: string }[]): Promise<void> {
      await pool.query(
        `UPDATE notifications n SET checked_at = now(), error = r.error
           FROM unnest($1::text[], $2::text[]) AS r(ticket, error) WHERE n.ticket_id = r.ticket`,
        [rs.map((r) => r.ticket), rs.map((r) => r.error ?? null)],
      );
    },

    /** Lo que ya no sirve se borra: no hace falta saber qué compró un teléfono hace un año. */
    async limpiar(): Promise<void> {
      await pool.query(`DELETE FROM order_follows
        WHERE closed_at < now() - interval '30 days' OR created_at < now() - interval '90 days'`);
      await pool.query(`DELETE FROM webhook_events WHERE received_at < now() - interval '30 days'`);
      await pool.query(`DELETE FROM devices WHERE seen_at < now() - interval '1 year'`);
      // Expo guarda los recibos un día: después de eso no se va a saber.
      await pool.query(`UPDATE notifications SET checked_at = now()
        WHERE ticket_id IS NOT NULL AND checked_at IS NULL AND created_at < now() - interval '1 day'`);
    },
  };
}

export type BaseDeAvisos = ReturnType<typeof baseDeAvisos>;
