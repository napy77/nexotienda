import { clienteApi } from '@compartido/api/cliente';
import { client } from './client';
import { fixtures } from './fixtures';
import type { NexoPosPort } from './types';

/**
 * De dónde salen los datos. Ningún componente sabe de esto.
 *
 * | `NEXOPOS_API_URL` | `NEXOTIENDA_API_URL` | Lee de |
 * |---|---|---|
 * | vacía | — | fixtures |
 * | puesta | vacía | NexoPOS, directo |
 * | puesta | puesta | nuestra API el catálogo; NexoPOS los pedidos y las cuentas |
 *
 * Volver atrás es vaciar la segunda y reiniciar.
 */
function elegir(): NexoPosPort {
  if (!process.env.NEXOPOS_API_URL) return fixtures;
  const api = process.env.NEXOTIENDA_API_URL;
  return api ? { ...client, ...clienteApi(api, { desdeElServidor: true }) } : client;
}

export const nexopos: NexoPosPort = elegir();

export * from './types';
