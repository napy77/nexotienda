import { cantidad, money } from './format';
import type { Campaign, MerchantAccount, Pasillo, Store } from './nexopos/types';

/**
 * La barra de motivos para comprar acá.
 *
 * Dos reglas.
 *
 * **La primera: siempre llena, nunca con un hueco.** Una barra de tres con dos
 * tarjetas y un vacío a la derecha no se lee como "este comercio no reparte", se lee
 * como que la página está a medio cargar. Así que se arma una lista de candidatas y
 * se toman las que entran.
 *
 * **La segunda, y es la que manda: solo entra lo que se puede respaldar.** Rellenar
 * con "la mejor calidad" o "atención personalizada" es gratis, y por eso no vale
 * nada; acá encima es peligroso, porque en un pueblo el que lee conoce al del
 * mostrador y sabe si es cierto. Todas las de abajo salen de un dato del comercio:
 * sus franjas de reparto, sus campañas vigentes, sus góndolas contadas, sus medios de
 * pago. Si un comercio no da para tres, muestra dos y no pasa nada — antes que
 * inventar la tercera.
 *
 * Lo que tampoco hacemos es prometer un tiempo (D20). El prototipo decía "retirá en
 * 15 min": una promesa nuestra sobre el trabajo de otro, y el día que hay cola
 * quedamos mal los dos.
 */
export interface Ventaja {
  key: 'reparto' | 'retiro' | 'libreta' | 'ofertas' | 'catalogo' | 'pagos' | 'verificado';
  title: string;
  text: string;
}

export function ventajas({
  store,
  account = null,
  campaigns = [],
  pasillos = [],
}: {
  store: Store;
  account?: MerchantAccount | null;
  campaigns?: Campaign[];
  pasillos?: Pasillo[];
}): Ventaja[] {
  const reparto = store.slots.filter((s) => s.kind === 'reparto');
  const retiro = store.slots.filter((s) => s.kind === 'retiro');
  const props: Ventaja[] = [];

  /*
    El camión sale de tener franjas de reparto, no de tener envío gratis. Estaban
    atados, y el que reparte cobrando siempre —que es la mayoría— se quedaba sin
    camión y sin que la tienda dijera en ningún lado que lleva a domicilio.
  */
  if (reparto.length > 0) {
    const franjas = reparto.map((s) => s.label.replace(/^Reparto /, '')).join(' o ');
    props.push({
      key: 'reparto',
      title: 'Te lo llevamos a tu casa',
      text:
        store.freeDeliveryOverCents !== undefined
          ? `Sin cargo desde ${money(store.freeDeliveryOverCents)}. ${franjas}.`
          : `${franjas}. En ${store.town} y la zona que reparte ${store.name}.`,
    });
  }

  if (retiro.length > 0 || reparto.length === 0) {
    props.push({
      key: 'retiro',
      title: 'Encargá y pasá a retirarlo',
      text: 'Te avisamos cuando esté listo, sin hacer cola.',
    });
  }

  if (store.allowsCredit) {
    // Entrar con ClubPay ya no es tener libreta (CR-0003): sin `creditEnabled` se
    // muestra lo mismo que a quien no entró.
    const libreta = account?.creditEnabled ? account : null;
    props.push({
      key: 'libreta',
      title: libreta ? 'Tu libreta con este comercio' : 'Acá se puede comprar en la libreta',
      text: !libreta
        ? 'El fiado de siempre, anotado y a la vista. Se abre en el mostrador.'
        : libreta.availableCents !== null
          ? // "Disponible", nunca "tu límite" (D32). Sin límite no se muestra: "sin
            // límite" suena a premio y es solo cómo funciona el cuaderno.
            `Disponible ${money(libreta.availableCents)}. Cierra el ${libreta.closingDay}.`
          : `Cierra el ${libreta.closingDay} de cada mes.`,
    });
  }

  // --- De acá para abajo, relleno. Todo contado, nada adjetivado. ---

  const enOferta = new Set(campaigns.flatMap((c) => c.productIds)).size;
  if (enOferta > 0) {
    props.push({
      key: 'ofertas',
      title: `${cantidad(enOferta)} ${enOferta === 1 ? 'producto en oferta' : 'productos en oferta'}`,
      text:
        campaigns.length === 1
          ? `${campaigns[0].name}, mientras dure.`
          : `En ${campaigns.length} promociones que están corriendo ahora.`,
    });
  }

  const productos = pasillos.reduce((a, p) => a + (p.productCount ?? 0), 0);
  if (productos >= 60 && pasillos.length >= 2) {
    props.push({
      key: 'catalogo',
      title: `${cantidad(productos)} productos cargados`,
      text: `Repartidos en ${pasillos.length} góndolas. Buscá por nombre o entrá por la que quieras.`,
    });
  }

  const otrosMedios = store.acceptedPayments.filter(
    (m) => m === 'online' || m === 'transferencia',
  );
  if (otrosMedios.length > 0) {
    props.push({
      key: 'pagos',
      title: 'Pagás como te quede cómodo',
      // "online" es Mercado Pago y nada más. Decir "tarjeta" prometía algo que la
      // tienda no ofrece por su cuenta: la tarjeta, si la hay, la elige el comprador
      // adentro de Mercado Pago.
      text:
        otrosMedios.length === 2
          ? 'Efectivo al recibirlo, transferencia o Mercado Pago.'
          : otrosMedios[0] === 'transferencia'
            ? 'Efectivo al recibirlo o por transferencia.'
            : 'Efectivo al recibirlo o con Mercado Pago.',
    });
  }

  if (store.verified) {
    props.push({
      key: 'verificado',
      title: 'Es la tienda del comercio',
      text: `${store.name} la administra desde su propio sistema. Los precios y el stock son los suyos.`,
    });
  }

  return props.slice(0, 3);
}
