import type { Order } from '../../../compartido/nexopos/types';
import type { BaseDeAvisos, Resultado } from './base';
import type { Correo } from './expo';
import { terminado, textoDelAviso } from './texto';

/** Más viejo que esto ya no es noticia. */
const VIGENCIA_HORAS = 12;

/**
 * Mira los pedidos con novedades y les avisa a los teléfonos que los siguen.
 *
 * El evento solo dice «mirá este pedido»: qué se avisa sale de cómo está **ahora**. Así da lo
 * mismo que lleguen repetidos o desordenados. Un evento queda pendiente hasta que se pudo
 * mirar el pedido y mandar el aviso; si algo falla, se vuelve a probar en la vuelta siguiente.
 */
export function avisador({
  base,
  correo,
  getOrder,
}: {
  base: BaseDeAvisos;
  correo: Correo;
  getOrder: (code: string) => Promise<Order | null>;
}) {
  async function mirar(code: string, eventos: string[]) {
    // Casi todos los pedidos son de la web, y a esos no los sigue ningún teléfono.
    if (await base.alguienLoSigue(code)) {
      const o = await getOrder(code);
      if (o) {
        await avisar(code, o);
        if (terminado(o)) await base.cerrar(code);
      }
    }
    await base.darPorVistos(eventos);
  }

  async function avisar(code: string, o: Order) {
    const texto = textoDelAviso(o);
    if (!texto) return;
    const destinos = await base.aQuienAvisar(code, o.status);
    if (destinos.length === 0) return;
    const tickets = await correo.mandar(
      destinos.map((d) => ({ to: d.token, ...texto, data: { slug: o.storeSlug, code } })),
    );
    const muertos: string[] = [];
    const resultados = destinos.map((d, i): Resultado => {
      const t = tickets[i];
      if (t.status === 'ok') return { deviceId: d.deviceId, ticket: t.id };
      const error = t.details?.error ?? t.message ?? 'error';
      if (error === 'DeviceNotRegistered') muertos.push(d.deviceId);
      else console.error('[nexotienda-api] Expo no aceptó un aviso', error, t.message);
      return { deviceId: d.deviceId, error };
    });
    await base.anotarAvisos(code, o.status, resultados);
    if (muertos.length) await base.tokensMuertos(muertos);
  }

  async function mirarRecibos() {
    const pendientes = await base.recibosPorMirar();
    if (pendientes.length === 0) return;
    const recibos = await correo.recibos(pendientes.map((p) => p.ticket));
    const vistos = pendientes.filter((p) => recibos[p.ticket]);
    const errorDe = (ticket: string) => {
      const r = recibos[ticket];
      return r.status === 'error' ? (r.details?.error ?? r.message ?? 'error') : undefined;
    };
    await base.anotarRecibos(vistos.map((p) => ({ ticket: p.ticket, error: errorDe(p.ticket) })));
    const muertos = vistos.filter((p) => errorDe(p.ticket) === 'DeviceNotRegistered');
    if (muertos.length) await base.tokensMuertos(muertos.map((p) => p.deviceId));
    for (const p of vistos) {
      const error = errorDe(p.ticket);
      // Acá aparece, por ejemplo, que faltan las credenciales de Google o de Apple.
      if (error && error !== 'DeviceNotRegistered') {
        console.error('[nexotienda-api] un aviso no llegó', error, recibos[p.ticket].message);
      }
    }
  }

  async function vuelta() {
    for (const { code, eventos } of await base.pendientes(VIGENCIA_HORAS)) {
      try {
        await mirar(code, eventos);
      } catch (e) {
        // Uno que falla no frena a los demás.
        console.error('[nexotienda-api] no se pudo avisar de un pedido; se reintenta', e);
      }
    }
  }

  let enCurso: Promise<void> | null = null;
  let otraVez = false;

  /** De a una vuelta por vez: dos juntas avisarían doble. */
  function trabajar(): Promise<void> {
    if (enCurso) {
      otraVez = true;
      return enCurso;
    }
    enCurso = (async () => {
      do {
        otraVez = false;
        await vuelta();
      } while (otraVez);
    })()
      .catch((e) => console.error('[nexotienda-api] los avisos no pudieron trabajar', e))
      .finally(() => {
        enCurso = null;
      });
    return enCurso;
  }

  return {
    trabajar,
    mirarRecibos,
    /** Lo que quedó pendiente al reiniciar o al fallar, los recibos y la limpieza. */
    arrancar() {
      const quejarse = (e: unknown) => console.error('[nexotienda-api] avisos', e);
      void trabajar();
      setInterval(() => void trabajar(), 30_000).unref();
      setInterval(() => mirarRecibos().catch(quejarse), 5 * 60_000).unref();
      setInterval(() => base.limpiar().catch(quejarse), 6 * 3600_000).unref();
    },
  };
}

export type Avisador = ReturnType<typeof avisador>;
