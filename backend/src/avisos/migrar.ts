import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Pool } from 'pg';

/** Corre las migraciones que falten, en orden y cada una entera o nada. Devuelve cuáles. */
export async function migrar(pool: Pool, carpeta: string): Promise<string[]> {
  const client = await pool.connect();
  const hechas: string[] = [];
  try {
    // Dos deploys a la vez no pueden correr la misma.
    await client.query('SELECT pg_advisory_lock(3101)');
    await client.query(
      'CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())',
    );
    const { rows } = await client.query<{ name: string }>('SELECT name FROM migrations');
    const ya = new Set(rows.map((r) => r.name));
    const archivos = (await readdir(carpeta)).filter((f) => f.endsWith('.sql')).sort();
    for (const nombre of archivos) {
      if (ya.has(nombre)) continue;
      const sql = await readFile(path.join(carpeta, nombre), 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO migrations (name) VALUES ($1)', [nombre]);
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK');
        throw new Error(`Falló la migración ${nombre}`, { cause: e });
      }
      hechas.push(nombre);
    }
    return hechas;
  } finally {
    await client.query('SELECT pg_advisory_unlock(3101)').catch(() => {});
    client.release();
  }
}
