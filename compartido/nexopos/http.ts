/** La llamada HTTP a NexoPOS y su error. La usan la web y nuestra API. */

/**
 * Un error de NexoPOS con su status y su cuerpo a mano.
 *
 * El mensaje sigue siendo legible en el log, pero quien necesite **decidir** según
 * la respuesta —el 409 "ya está pagado" no se trata igual que el 409 "este comercio
 * no cobra con Mercado Pago"— lo hace con `status` y `body`, no parseando un texto.
 */
export class NexoPosError extends Error {
  constructor(
    readonly status: number,
    readonly path: string,
    readonly body: string,
  ) {
    super(`NexoPOS respondió ${status} en ${path}${body ? ` — ${body.slice(0, 300)}` : ''}`);
  }

  private get json(): Record<string, unknown> | null {
    try {
      return JSON.parse(this.body);
    } catch {
      return null;
    }
  }

  /** El mensaje para el comprador, si NexoPOS mandó uno. Se muestra tal cual. */
  get mensaje(): string | null {
    const m = this.json?.error;
    return typeof m === 'string' && m.trim() ? m.trim() : null;
  }

  /**
   * El motivo, para decidir. **Se decide por esto y nunca por el texto**: el mensaje
   * es para el comprador y NexoPOS lo puede reescribir; el `code` es el contrato.
   * Un error sin `code` es uno sobre el que no hay nada que decidir: se muestra.
   */
  get code(): string | null {
    const c = this.json?.code;
    return typeof c === 'string' && c ? c : null;
  }

  /**
   * Un dato numérico que viaja con el rechazo —`maxTotalCents`, `requiredLevel`…—
   * para que la tienda arme su propio texto. Si no vino, `null`: no se inventa (P6).
   */
  dato(campo: string): number | null {
    const v = this.json?.[campo];
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  }

  /** Lo mismo para un dato de texto, como el `orderCode` de `clave_repetida`. */
  texto(campo: string): string | null {
    const v = this.json?.[campo];
    return typeof v === 'string' && v ? v : null;
  }
}

interface Llamada {
  base: string;
  clave: string;
  /** Cuánto esperar antes de darlo por caído. Sin esto, espera lo que sea. */
  esperaMs?: number;
}

/** Un 404 es `null`: no estar es una respuesta. Cualquier otro error se lanza. */
export async function llamar<T>(
  { base, clave, esperaMs }: Llamada,
  path: string,
  init?: RequestInit,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clave}`,
        ...init?.headers,
      },
      // El stock cambia con cada venta del mostrador: no lo cacheamos.
      cache: 'no-store',
      signal: esperaMs ? AbortSignal.timeout(esperaMs) : undefined,
    });
  } catch (e) {
    throw new Error(
      `No se pudo llegar a NexoPOS en ${base} — ${e instanceof Error ? e.message : e}`,
    );
  }
  if (res.status === 404) return null as T;
  if (!res.ok) {
    // El cuerpo suele decir qué pasó —"Clave inválida para esta parte de la API",
    // "La API de catalogo no está habilitada"— y sin él el 401 y el 503 se ven
    // iguales desde acá. Un error que no dice la causa cuesta una hora de más.
    const detalle = await res.text().catch(() => '');
    throw new NexoPosError(res.status, path, detalle);
  }
  return (await res.json()) as T;
}
