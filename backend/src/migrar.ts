import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { migrar } from './avisos/migrar';

/** Lo corre deploy.sh antes de reiniciar la API. */
const url = process.env.NEXOTIENDA_DATABASE_URL;
if (!url) {
  console.log('  sin NEXOTIENDA_DATABASE_URL: los avisos siguen apagados');
  process.exit(0);
}
const pool = new pg.Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 5_000 });
try {
  const carpeta = path.join(path.dirname(fileURLToPath(import.meta.url)), '../migrations');
  const hechas = await migrar(pool, carpeta);
  console.log(hechas.length ? `  migraciones: ${hechas.join(', ')}` : '  la base está al día');
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await pool.end();
}
