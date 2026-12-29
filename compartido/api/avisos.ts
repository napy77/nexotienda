/** El cliente de avisos de nuestra API. Lo usa la app. */
import { ApiError } from './cliente';

const e = encodeURIComponent;

/** El teléfono, para nuestra API: un id al azar y una clave que solo tiene él. */
export interface Telefono {
  id: string;
  clave: string;
}

export function clienteAvisos(base: string) {
  async function pedir(metodo: 'PUT' | 'DELETE', t: Telefono, camino = '', cuerpo?: object) {
    const path = `/devices/${e(t.id)}${camino}`;
    const res = await fetch(`${base}/v1${path}`, {
      method: metodo,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${t.clave}`,
        ...(cuerpo && { 'Content-Type': 'application/json' }),
      },
      body: cuerpo && JSON.stringify(cuerpo),
    });
    if (res.ok) return;
    const json = (await res.json().catch(() => null)) as { code?: string } | null;
    throw new ApiError(res.status, json?.code ?? null, path);
  }

  return {
    anotar: (t: Telefono, datos: { token: string; platform: 'ios' | 'android'; version?: string }) =>
      pedir('PUT', t, '', datos),
    seguir: (t: Telefono, code: string) => pedir('PUT', t, `/orders/${e(code)}`),
    dejarDeSeguir: (t: Telefono, code: string) => pedir('DELETE', t, `/orders/${e(code)}`),
  };
}
