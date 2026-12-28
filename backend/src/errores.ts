/** Lo que se contesta a propósito: con su `code`, para que la app decida por él. */
export class Rechazo extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

export const noExiste = (que: string) => new Rechazo(404, 'no_existe', `No existe ${que}.`);
