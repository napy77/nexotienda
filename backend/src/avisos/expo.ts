/** El servicio de Expo, que le habla a Google y a Apple. Las credenciales de ellos están allá. */
export interface Mensaje {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
}

export interface Ticket {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
}

export interface Correo {
  /** Un ticket por mensaje, en el mismo orden. */
  mandar(mensajes: Mensaje[]): Promise<Ticket[]>;
  recibos(ids: string[]): Promise<Record<string, Ticket>>;
}

/** El máximo que acepta Expo de una vez. */
const POR_VEZ = 100;

export function correoDeExpo({
  base = 'https://exp.host',
  token,
}: { base?: string; token?: string } = {}): Correo {
  async function pedir<T>(camino: string, cuerpo: unknown): Promise<T> {
    const res = await fetch(`${base}/--/api/v2/push/${camino}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(15_000),
    });
    const texto = await res.text();
    if (!res.ok) throw new Error(`Expo contestó ${res.status}: ${texto.slice(0, 300)}`);
    return (JSON.parse(texto) as { data: T }).data;
  }

  return {
    async mandar(mensajes) {
      const tickets: Ticket[] = [];
      for (let i = 0; i < mensajes.length; i += POR_VEZ) {
        const tanda = mensajes.slice(i, i + POR_VEZ).map((m) => ({
          ...m,
          sound: 'default',
          priority: 'high',
          channelId: 'pedidos',
          // Un teléfono apagado medio día no necesita enterarse de que estaba listo ayer.
          ttl: 12 * 3600,
        }));
        const r = await pedir<Ticket[]>('send', tanda);
        if (!Array.isArray(r) || r.length !== tanda.length) throw new Error('Expo contestó de menos');
        tickets.push(...r);
      }
      return tickets;
    },
    recibos: (ids) => pedir<Record<string, Ticket>>('getReceipts', { ids }),
  };
}
