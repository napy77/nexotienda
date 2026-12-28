import type { NextFunction, Request, Response } from 'express';

/**
 * La IP de quien consulta desde afuera, o `null` si es un proceso de este servidor.
 *
 * El puerto está atado a 127.0.0.1: desde internet solo se llega por nginx, que **siempre**
 * pone `X-Real-IP` y pisa el que mande el cliente. Si no está, el que llama es la web.
 */
export function ipDeAfuera(req: Request): string | null {
  return req.get('x-real-ip') ?? null;
}

const VENTANA_MS = 60_000;

/**
 * Tantas consultas por minuto y por IP. A la web no se le cuenta: todo el pueblo entra
 * por ella desde la misma dirección.
 *
 * En memoria: es un solo proceso, y reiniciar la cuenta al desplegar no le hace mal a nadie.
 */
export function freno(porMinuto: number) {
  let vence = 0;
  let cuentas = new Map<string, number>();

  return (req: Request, res: Response, next: NextFunction) => {
    const ip = ipDeAfuera(req);
    if (!ip) return next();
    const ahora = Date.now();
    if (ahora >= vence) {
      cuentas = new Map();
      vence = ahora + VENTANA_MS;
    }
    const van = (cuentas.get(ip) ?? 0) + 1;
    cuentas.set(ip, van);
    if (van <= porMinuto) return next();
    res
      .status(429)
      .set('Retry-After', String(Math.ceil((vence - ahora) / 1000)))
      .json({ error: 'Son muchas consultas seguidas. Esperá un minuto.', code: 'demasiadas_consultas' });
  };
}
