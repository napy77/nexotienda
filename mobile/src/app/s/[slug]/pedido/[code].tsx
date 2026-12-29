import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  Bell,
  Check,
  CircleCheck,
  Clock,
  CreditCard,
  MessageCircleWarning,
  PackageCheck,
  RotateCcw,
  Truck,
  Undo2,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { OrderPublica } from '@compartido/compra';
import { money } from '@compartido/format';
import type { Store } from '@compartido/nexopos/types';
import { statusSteps } from '@compartido/orderStatus';
import { estadoDelPago, faltaElPago, huella, PAYMENT_LABEL } from '@compartido/pedido';
import { ConTienda } from '@/components/ConTienda';
import { IrALaTienda } from '@/components/IrALaTienda';
import { Aviso, Boton, Cargando, Contacto, Etiqueta, Falla, Panel } from '@/components/ui';
import { compra } from '@/lib/api';
import { alLlegarUnAviso, seguir, useSeguido } from '@/lib/avisos';
import { useDatos } from '@/lib/datos';
import { c } from '@/lib/estilo';
import { abrirPago, mirandoPedido } from '@/lib/pago';

export default function PantallaPedido() {
  const { slug, code } = useLocalSearchParams<{ slug: string; code: string }>();
  return (
    <ConTienda slug={slug} titulo={`Pedido ${code}`} sinCarrito sinPrecios>
      {(store) => <Pedido store={store} code={code} />}
    </ConTienda>
  );
}

/** Los tiempos de la web (`src/components/OrderLive.tsx`), que dice por qué son esos. */
const ACTIVO = 15_000;
const TRANQUILO = 45_000;
const AFLOJA_DESPUES_DE = 5 * 60_000;
const CONFIRMANDO = 2_500;
const CONFIRMANDO_DURANTE = 60_000;
/** Cuánto se tapa el rechazo anterior al volver de un reintento. */
const REINTENTO = 20_000;

function Pedido({ store, code }: { store: Store; code: string }) {
  const { datos: order, fallo, recargar } = useDatos(`pedido:${code}`, () => compra.pedido(code));
  const [tirando, setTirando] = useState(false);
  // Cuándo se empezó a esperar el pago: al llegar, y otra vez al volver de Mercado Pago.
  const [desde, setDesde] = useState(Date.now);

  useFocusEffect(
    useCallback(() => {
      mirandoPedido(code);
      return () => mirandoPedido(null);
    }, [code]),
  );
  useEffect(() => {
    const oyente = AppState.addEventListener('change', (e) => {
      if (e === 'active') setDesde(Date.now());
    });
    return () => oyente.remove();
  }, []);

  // El aviso llega antes que la próxima consulta: se mira en el momento.
  useEffect(() => alLlegarUnAviso(code, recargar), [code, recargar]);

  const terminal =
    !order ||
    (order.status === 'cancelado'
      ? // Cerrado por falta de pago puede reabrirse: si el pago entra después, vuelve.
        order.cancelledBy !== 'vencimiento'
      : order.status === 'entregado' && order.paymentStatus !== 'pendiente');
  const esperandoPago =
    !!order &&
    order.paymentMethod === 'online' &&
    (order.paymentStatus === 'pendiente' || order.paymentStatus === 'rechazado');
  useLatido({ activo: !terminal, esperandoPago, desde, pulso: order ? huella(order) : '', recargar });

  if (order === undefined) return fallo ? <Falla recargar={recargar} /> : <Cargando />;
  if (order === null) {
    return (
      <View style={{ padding: 16 }}>
        <Aviso titulo="No encontramos este pedido" texto="Fijate si el enlace está completo.">
          <Contacto store={store} />
        </Aviso>
      </View>
    );
  }

  return (
    <ScrollView
      contentContainerStyle={{ padding: 16, paddingBottom: 40, gap: 14 }}
      refreshControl={
        <RefreshControl
          refreshing={tirando}
          onRefresh={async () => {
            setTirando(true);
            await recargar();
            setTirando(false);
          }}
        />
      }
    >
      {fallo && (
        <Panel tono="ambar">
          <Text style={{ fontSize: 14, color: c.ambarFuerte }}>
            No pudimos actualizar. El pedido puede haber avanzado.
          </Text>
        </Panel>
      )}
      {order.status === 'cancelado' ? (
        <Cancelado store={store} order={order} />
      ) : (
        <Estado store={store} order={order} vivo={!terminal} />
      )}
      {!terminal && !faltaElPago(order) && <Avisame store={store} code={code} />}
      <Detalle
        store={store}
        order={order}
        desde={desde}
        alVolver={() => {
          setDesde(Date.now());
          void recargar();
        }}
      />
    </ScrollView>
  );
}

/**
 * El permiso se pide acá y porque la persona lo tocó: iPhone lo pregunta una sola vez, y al
 * abrir la app nadie sabe todavía para qué sería.
 */
function Avisame({ store, code }: { store: Store; code: string }) {
  const { sePuede, seguido } = useSeguido(code);
  const [pidiendo, setPidiendo] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (seguido) {
    return (
      <View style={[s.vivo, { justifyContent: 'center', marginTop: 0 }]}>
        <Bell size={14} color={c.texto3} />
        <Text style={{ fontSize: 13, color: c.texto3 }}>
          Te avisamos en este teléfono cuando haya novedades
        </Text>
      </View>
    );
  }
  if (!sePuede) return null;
  return (
    <View style={[s.tarjeta, { gap: 10 }]}>
      <Text style={s.texto}>
        ¿Te avisamos en el teléfono cuando {store.name} acepte tu pedido y cuando esté listo?
      </Text>
      {error && <Text style={{ fontSize: 14, color: c.rojo }}>{error}</Text>}
      <Boton
        icono={Bell}
        tono="blanco"
        disabled={pidiendo}
        onPress={async () => {
          setPidiendo(true);
          setError(null);
          if ((await seguir(store.slug, code)) === 'fallo') {
            setError('No pudimos prender los avisos. Probá de nuevo en un rato.');
          }
          setPidiendo(false);
        }}
      >
        Avisame
      </Boton>
    </View>
  );
}

/** Se pregunta solo con la pantalla a la vista, y se afloja si hace rato que no cambia nada. */
function useLatido({
  activo,
  esperandoPago,
  desde,
  pulso,
  recargar,
}: {
  activo: boolean;
  esperandoPago: boolean;
  desde: number;
  pulso: string;
  recargar: () => Promise<void>;
}) {
  const ultimoCambio = useRef(Date.now());
  useEffect(() => {
    ultimoCambio.current = Date.now();
  }, [pulso]);

  useFocusEffect(
    useCallback(() => {
      if (!activo) return;
      let turno: ReturnType<typeof setTimeout>;
      let vivo = true;
      const agendar = () => {
        const quieto = Date.now() - ultimoCambio.current > AFLOJA_DESPUES_DE;
        const apurado = esperandoPago && Date.now() - desde < CONFIRMANDO_DURANTE;
        turno = setTimeout(
          async () => {
            if (AppState.currentState === 'active') await recargar();
            if (vivo) agendar();
          },
          apurado ? CONFIRMANDO : quieto ? TRANQUILO : ACTIVO,
        );
      };
      agendar();
      return () => {
        vivo = false;
        clearTimeout(turno);
      };
    }, [activo, esperandoPago, desde, recargar]),
  );
}

function Estado({ store, order, vivo }: { store: Store; order: OrderPublica; vivo: boolean }) {
  const pasos = statusSteps(order);
  const sinPagar = faltaElPago(order);
  const actual = sinPagar ? -1 : pasos.findIndex((p) => p.key === order.status);

  return (
    <View style={s.tarjeta}>
      <Text accessibilityRole="header" style={s.titulo}>
        {sinPagar ? 'Falta el pago' : (pasos[Math.max(0, actual)]?.label ?? 'Tu pedido')}
      </Text>
      {sinPagar ? (
        <Text style={s.texto}>{store.name} lo recibe apenas se acredite.</Text>
      ) : order.status === 'recibido' ? (
        <Text style={s.texto}>
          {order.aRevisar
            ? `${store.name} va a confirmar tu pedido antes de prepararlo. Cuando lo acepte te dice para cuándo lo tiene.`
            : 'Todavía no lo aceptaron. Cuando lo hagan te dicen para cuándo lo tienen.'}
        </Text>
      ) : order.readyEstimate && order.status === 'aceptado' ? (
        <Text style={s.texto}>
          {store.name} lo tiene para {order.readyEstimate}.
        </Text>
      ) : null}

      <View style={{ gap: 14, marginTop: 10 }}>
        {pasos.map((p, i) => {
          const hecho = i <= actual;
          const Icono =
            p.key === 'entregado'
              ? PackageCheck
              : p.key === 'en_camino' || p.key === 'listo'
                ? Truck
                : Check;
          return (
            <View
              key={p.key}
              accessible
              accessibilityLabel={`${p.label}${hecho ? '' : ', todavía no'}`}
              style={{ flexDirection: 'row', gap: 12 }}
            >
              <View style={[s.bolita, hecho && { backgroundColor: c.azul }]}>
                {hecho ? <Icono size={16} color={c.blanco} /> : <Clock size={14} color={c.tenue} />}
              </View>
              <View style={{ flex: 1, justifyContent: 'center' }}>
                <Text style={{ fontSize: 14, fontWeight: '600', color: hecho ? c.negro : c.texto3 }}>
                  {p.label}
                </Text>
                {i === actual && p.hint ? (
                  <Text style={{ fontSize: 13, color: c.texto3 }}>{p.hint}</Text>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
      {vivo && (
        <View style={s.vivo}>
          <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: '#3b82f6' }} />
          <Text style={{ fontSize: 13, color: c.texto3 }}>Esta pantalla se actualiza sola</Text>
        </View>
      )}
    </View>
  );
}

/** Lo que se muestra grande es lo que escribió el comerciante, no un estado del sistema. */
function Cancelado({ store, order }: { store: Store; order: OrderPublica }) {
  const router = useRouter();
  const vencido = order.cancelledBy === 'vencimiento';
  // Mercado Pago sin pagar: el comercio nunca lo vio, y el motivo lo escribió el sistema.
  const sinPagar = vencido && order.paymentMethod === 'online' && order.paymentStatus !== 'pagado';

  return (
    <Panel tono="ambar">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <MessageCircleWarning size={17} color={c.ambar} />
        <Text style={{ fontSize: 15, fontWeight: '800', color: c.ambarFuerte }}>
          Pedido cancelado
        </Text>
      </View>
      {sinPagar ? (
        <Text style={s.grande}>
          Lo cerramos porque no vimos el pago a tiempo. {store.name} no llegó a recibirlo. Si pagaste
          recién, puede tardar un poco: cuando se acredite, el pedido se reabre solo.
        </Text>
      ) : order.cancelReason && !vencido ? (
        <>
          <Text style={{ fontSize: 14, color: c.ambarFuerte }}>{store.name} te dejó este mensaje:</Text>
          <Text style={s.mensaje}>{order.cancelReason}</Text>
        </>
      ) : vencido ? (
        <Text style={s.grande}>
          No llegamos a confirmarlo a tiempo y lo dimos de baja. Perdón por la vuelta — si querés,
          hablá directo con {store.name}.
        </Text>
      ) : (
        <Text style={s.grande}>{store.name} no pudo tomar este pedido.</Text>
      )}
      <Boton
        tono="negro"
        icono={RotateCcw}
        onPress={() => router.dismissTo({ pathname: '/s/[slug]', params: { slug: store.slug } })}
      >
        Volver a pedir
      </Boton>
      {order.paymentStatus === 'pagado' && (
        <Text style={{ fontSize: 13, lineHeight: 18, color: c.ambarFuerte }}>
          Ya habías pagado {order.code}. {store.name} te tiene que devolver ese importe; si no lo ves
          en unos días, hablales.
        </Text>
      )}
    </Panel>
  );
}

function Detalle({
  store,
  order,
  desde,
  alVolver,
}: {
  store: Store;
  order: OrderPublica;
  desde: number;
  alVolver: () => void;
}) {
  const pago = estadoDelPago(order);
  return (
    <View style={s.tarjeta}>
      <Text style={{ fontSize: 15, fontWeight: '700', color: c.negro }}>Lo que pediste</Text>
      {order.lines.map((l) => (
        <View key={l.productId} style={s.linea}>
          <Text style={{ width: 34, fontSize: 14, fontWeight: '700', color: c.texto3 }}>
            {l.quantity}×
          </Text>
          <Text style={{ flex: 1, fontSize: 14, color: c.texto }}>{l.name}</Text>
          <Text style={s.valor}>{money(l.unitPriceCents * l.quantity)}</Text>
        </View>
      ))}
      <View style={s.fila}>
        <Text style={s.texto}>{order.slotLabel}</Text>
        <Text style={s.valor}>{order.feeCents === 0 ? 'Sin cargo' : money(order.feeCents)}</Text>
      </View>
      {order.address ? (
        <View style={s.fila}>
          <Text style={s.texto}>Dirección</Text>
          <Text style={[s.valor, { flex: 1, textAlign: 'right' }]}>{order.address}</Text>
        </View>
      ) : null}
      <View style={s.fila}>
        <Text style={s.texto}>Pago</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text style={s.valor}>{PAYMENT_LABEL[order.paymentMethod]}</Text>
          {pago && <Etiqueta {...pago} />}
        </View>
      </View>
      <View style={[s.fila, s.total]}>
        <Text style={s.totalTexto}>Total</Text>
        <Text style={s.totalTexto}>{money(order.totalCents)}</Text>
      </View>

      <PrecioCambiado store={store} order={order} />
      {order.paymentMethod === 'online' && order.status !== 'cancelado' && (
        <PagoOnline order={order} desde={desde} alVolver={alVolver} />
      )}
      <Contacto store={store} />
      <IrALaTienda slug={store.slug} nombre={store.name} />
    </View>
  );
}

/** Que baje alcanza con decirlo. Que suba se muestra con todas las letras y con la salida. */
function PrecioCambiado({ store, order }: { store: Store; order: OrderPublica }) {
  const antes = order.expectedTotalCents;
  if (!order.priceChanged || antes === undefined || antes === order.totalCents) return null;
  if (order.totalCents < antes) {
    return (
      <Panel tono="verde">
        <Text style={{ fontSize: 14, lineHeight: 20, color: c.verdeFuerte }}>
          <Text style={{ fontWeight: '700' }}>Te salió más barato.</Text> Cuando lo mandaste decía{' '}
          {money(antes)} y quedó en {money(order.totalCents)}.
        </Text>
      </Panel>
    );
  }
  return (
    <Panel tono="ambar">
      <Text style={{ fontSize: 14, fontWeight: '700', color: c.ambarFuerte }}>El precio subió</Text>
      <Text style={{ fontSize: 14, lineHeight: 20, color: c.ambarFuerte }}>
        Cuando lo mandaste decía {money(antes)} y quedó en {money(order.totalCents)} —{' '}
        {money(order.totalCents - antes)} más. Puede que haya terminado una promoción.
        {order.status === 'recibido' &&
          ` ${store.name} todavía no lo aceptó: si no te sirve, decíselo con el botón de acá abajo.`}
      </Text>
    </Panel>
  );
}

/**
 * Cómo va el pago. "Pendiente" son dos cosas que desde acá no se distinguen: que se esté
 * acreditando, o que no haya pagado. El primer minuto se asume lo primero.
 */
function PagoOnline({
  order,
  desde,
  alVolver,
}: {
  order: OrderPublica;
  desde: number;
  alVolver: () => void;
}) {
  const [yendo, setYendo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [esperando, setEsperando] = useState(true);
  useEffect(() => {
    setEsperando(true);
    const t = setTimeout(() => setEsperando(false), CONFIRMANDO_DURANTE);
    return () => clearTimeout(t);
  }, [desde]);

  // Volvió de reintentar y todavía figura el rechazo de antes. Mostrarlo, con el botón al
  // lado, es invitar a pagar dos veces.
  const [reintento, setReintento] = useState(false);
  useEffect(() => {
    if (!reintento) return;
    const t = setTimeout(() => {
      // En Android esto corre mientras todavía está en Mercado Pago: al volver, empieza de nuevo.
      if (AppState.currentState === 'active') setReintento(false);
    }, REINTENTO);
    return () => clearTimeout(t);
  }, [reintento, desde]);

  async function pagar() {
    setError(null);
    setYendo(true);
    try {
      const r = await compra.pagar(order.code);
      if (r.ok) {
        await abrirPago(r.checkoutUrl);
        setReintento(true);
      }
      else if (!r.yaPagado) setError(r.error);
      alVolver();
    } catch {
      setError('No pudimos abrir Mercado Pago. Probá de nuevo en un momento.');
    } finally {
      setYendo(false);
    }
  }

  const confirmando = (
    <Panel tono="azul">
      <View style={s.renglon}>
        <ActivityIndicator size="small" color={c.azulFuerte} />
        <Text style={{ flex: 1, fontSize: 14, color: '#172554' }}>Estamos confirmando tu pago…</Text>
      </View>
    </Panel>
  );

  switch (order.paymentStatus) {
    case 'pagado':
      return (
        <Panel tono="verde">
          <View style={s.renglon}>
            <CircleCheck size={17} color="#047857" />
            <Text style={{ flex: 1, fontSize: 14, fontWeight: '600', color: c.verdeFuerte }}>
              ¡Listo! Recibimos tu pago.
            </Text>
          </View>
        </Panel>
      );
    case 'reembolsado':
      return (
        <Panel tono="gris">
          <View style={s.renglon}>
            <Undo2 size={17} color={c.texto} />
            <Text style={{ flex: 1, fontSize: 14, color: c.texto }}>
              Te devolvimos el pago. Vuelve a la misma cuenta con la que pagaste.
            </Text>
          </View>
        </Panel>
      );
    case 'rechazado':
      if (reintento) return confirmando;
      return (
        <Panel tono="rojo">
          {/* Lo redacta NexoPOS para el comprador. Se muestra tal cual. */}
          <Text style={{ fontSize: 14, fontWeight: '500', color: '#7f1d1d' }}>
            {order.paymentError ?? 'El pago no salió.'}
          </Text>
          {error && <Text style={s.error}>{error}</Text>}
          <Boton icono={RotateCcw} disabled={yendo} onPress={() => void pagar()}>
            {yendo ? 'Abriendo Mercado Pago…' : 'Intentar de nuevo'}
          </Boton>
        </Panel>
      );
    case 'pendiente':
      if (esperando) return confirmando;
      return (
        <Panel tono="ambar">
          <Text style={{ fontSize: 14, lineHeight: 20, color: c.ambarFuerte }}>
            Todavía no vemos el pago, y el comercio recibe el pedido recién cuando está pago. Si no se
            paga en dos horas, se cierra solo.
          </Text>
          {error && <Text style={s.error}>{error}</Text>}
          <Boton icono={CreditCard} disabled={yendo} onPress={() => void pagar()}>
            {yendo ? 'Abriendo Mercado Pago…' : 'Pagar con Mercado Pago'}
          </Boton>
        </Panel>
      );
    default:
      return null;
  }
}

const s = StyleSheet.create({
  tarjeta: {
    gap: 10,
    backgroundColor: c.blanco,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: c.borde,
    padding: 16,
  },
  titulo: { fontSize: 22, lineHeight: 27, fontWeight: '900', color: c.negro },
  texto: { fontSize: 14, lineHeight: 20, color: c.texto2 },
  grande: { fontSize: 16, lineHeight: 23, color: c.negro },
  mensaje: {
    borderLeftWidth: 4,
    borderLeftColor: '#fbbf24',
    paddingLeft: 14,
    fontSize: 18,
    lineHeight: 24,
    fontWeight: '600',
    color: c.negro,
  },
  bolita: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: c.gris2,
  },
  vivo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: c.gris2,
    paddingTop: 12,
    marginTop: 4,
  },
  linea: {
    flexDirection: 'row',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: c.gris2,
    paddingBottom: 10,
  },
  fila: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  valor: { fontSize: 14, fontWeight: '500', color: c.negro },
  total: { borderTopWidth: 1, borderTopColor: c.borde, paddingTop: 10 },
  totalTexto: { fontSize: 18, fontWeight: '800', color: c.negro },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  error: { fontSize: 14, color: c.rojoTexto },
});
