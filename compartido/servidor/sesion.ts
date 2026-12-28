import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

/** Cuánto dura una sesión, en la cookie de la web y en el teléfono. */
export const DIAS = 30;

export interface Sesion {
  accountId: string;
  /** De qué comercio es la cuenta. Una sesión de uno no abre la de otro. */
  storeId: string;
  displayName: string;
  /** El `linkedAt` que tenía el vínculo cuando se abrió la sesión. Ver `libreta.ts`. */
  linkedAt?: string;
}

const texto = (v: object) => Buffer.from(JSON.stringify(v), 'utf8');

/**
 * Lo que sella la sesión de una persona en un comercio.
 *
 * Las claves se **derivan** de la clave de `cuentas` en vez de pedir una variable nueva: es
 * la que protege los mismos datos, y sin ella la libreta no funciona igual. Así no existe el
 * despliegue al que le falta la variable, y la web y la API se entienden sin configurar nada.
 * Rotar esa clave cierra todas las sesiones.
 *
 * Sin clave ninguna sesión vale.
 */
export function selladoCon(claveDeCuentas: string | undefined) {
  const derivar = (para: string) => {
    if (!claveDeCuentas) return null;
    return Buffer.from(hkdfSync('sha256', claveDeCuentas, 'nexotienda', para, 32));
  };
  const deSesion = derivar('sesion-de-libreta');
  const deIngreso = derivar('ingreso-de-la-app');

  const firma = (cuerpo: string, clave: Buffer) =>
    createHmac('sha256', clave).update(cuerpo).digest();

  return {
    /**
     * Va `<JSON en base64url>.<firma>`. No está cifrado: lo de adentro no es secreto para
     * quien la tiene. Pero **la firma es obligatoria**: nada impide que alguien mande la que
     * quiera, y el `accountId` es correlativo. El vencimiento va adentro porque el de la
     * cookie lo aplica el navegador, no nosotros.
     */
    firmarSesion(s: Sesion): string {
      if (!deSesion) throw new Error('Falta NEXOPOS_KEY_CUENTAS: no se puede firmar la sesión.');
      const exp = Date.now() + DIAS * 24 * 60 * 60 * 1000;
      const cuerpo = texto({ ...s, exp }).toString('base64url');
      return `${cuerpo}.${firma(cuerpo, deSesion).toString('base64url')}`;
    },

    leerSesion(raw: string, storeId: string): Sesion | null {
      if (!deSesion) return null;
      const [cuerpo, firmada, ...resto] = raw.split('.');
      if (!cuerpo || !firmada || resto.length) return null;

      // La firma antes que el contenido: lo que no firmamos nosotros no se interpreta.
      const esperada = firma(cuerpo, deSesion);
      const recibida = Buffer.from(firmada, 'base64url');
      if (recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) return null;

      try {
        const s = JSON.parse(Buffer.from(cuerpo, 'base64url').toString('utf8'));
        if (typeof s?.accountId !== 'string' || s.storeId !== storeId) return null;
        if (typeof s.exp !== 'number' || s.exp <= Date.now()) return null;
        return {
          accountId: s.accountId,
          storeId: s.storeId,
          displayName: s.displayName ?? '',
          linkedAt: s.linkedAt,
        };
      } catch {
        return null;
      }
    },

    /**
     * El token de ClubPay, guardado para que solo lo pueda usar la app que lo pidió.
     *
     * A la app se vuelve por `nexotienda://`, y en Android cualquier otra app puede anotarse
     * para recibir esa dirección. Por eso el token no viaja a la vista —va cifrado— y va
     * atado al `reto`: abrirlo pide el secreto que lo generó, que no salió del teléfono.
     */
    cerrarIngreso(token: string, reto: string): string {
      if (!deIngreso) throw new Error('Falta NEXOPOS_KEY_CUENTAS: no se puede volver a la app.');
      const iv = randomBytes(12);
      const c = createCipheriv('aes-256-gcm', deIngreso, iv);
      const cifrado = Buffer.concat([c.update(texto({ token, reto })), c.final()]);
      return Buffer.concat([iv, c.getAuthTag(), cifrado]).toString('base64url');
    },

    /** `null` si no es nuestro, o si quien lo trae no es quien lo pidió. */
    abrirIngreso(codigo: string, secreto: string): string | null {
      if (!deIngreso) return null;
      try {
        const b = Buffer.from(codigo, 'base64url');
        const d = createDecipheriv('aes-256-gcm', deIngreso, b.subarray(0, 12), {
          authTagLength: 16,
        });
        d.setAuthTag(b.subarray(12, 28));
        const claro = Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
        const { token, reto } = JSON.parse(claro) as { token: string; reto: string };
        return createHash('sha256').update(secreto).digest('base64url') === reto ? token : null;
      } catch {
        return null;
      }
    },
  };
}
