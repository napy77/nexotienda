import { useRouter } from 'expo-router';
import {
  Banknote,
  BookMarked,
  Clock,
  CreditCard,
  Landmark,
  ShieldCheck,
  UserCheck,
  type LucideIcon,
} from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { closedPolicy } from '@compartido/cerrado';
import { envio, queFalta, type CuentaEnTienda, type PlaceResult } from '@compartido/compra';
import { creditState } from '@compartido/credit';
import { money } from '@compartido/format';
import { openState } from '@compartido/horario';
import { pideIdentificarse } from '@compartido/identidad';
import type { PaymentMethod, Store } from '@compartido/nexopos/types';
import { PAYMENT_OPCION } from '@compartido/pedido';
import { compra } from '@/lib/api';
import { seguirSiYaDijoQueSi } from '@/lib/avisos';
import { useCarrito } from '@/lib/carrito';
import { c } from '@/lib/estilo';
import { borrar, claveBorrador, guardar, leer } from '@/lib/guardado';
import { anotarComprados, cerrarIntento, claveDelIntento } from '@/lib/intento';
import { abrirPago } from '@/lib/pago';
import { entrar, salir, useSesion, validar } from '@/lib/sesion';
import { Boton, Campo, Contacto, Panel } from './ui';

const ICONO: Record<PaymentMethod, LucideIcon> = {
  efectivo_entrega: Banknote,
  online: CreditCard,
  transferencia: Landmark,
  cuenta_corriente: BookMarked,
};

/** Lo cargado, por si el sistema cierra la app mientras la persona está en ClubPay. */
const BORRADOR_VIDA = 60 * 60_000;
type Borrador = {
  slotId: string;
  payment: PaymentMethod;
  address: string;
  name: string;
  phone: string;
  email: string;
  t: number;
};

/**
 * Cerrar el pedido. Es el checkout de la web (`src/components/Checkout.tsx`): mismas reglas,
 * mismo orden y mismos textos. Si cambia uno, cambia el otro.
 */
export function Checkout({ store, cuenta }: { store: Store; cuenta: CuentaEnTienda }) {
  const router = useRouter();
  const carrito = useCarrito(store.slug);
  const { sesion, abriendo } = useSesion(store.slug);
  const { account, pideLogin, clubpayWeb } = cuenta;
  const esta = `/s/${store.slug}/carrito`;

  const [slotId, setSlotId] = useState(store.slots[0]?.id ?? 'retiro');
  const [address, setAddress] = useState('');
  // `null` es que no lo tocó: vale lo de la cuenta, que puede llegar después.
  const [nombre, setNombre] = useState<string | null>(null);
  const [telefono, setTelefono] = useState<string | null>(null);
  const [correo, setCorreo] = useState<string | null>(null);
  const name = nombre ?? account?.displayName ?? '';
  const phone = telefono ?? account?.phone ?? '';
  const email = correo ?? account?.email ?? '';

  // NexoPOS contestó que este pedido necesita una cuenta. La vidriera puede estar vieja:
  // el rechazo manda, y vale para la forma de pago con que se pidió.
  const [pideEntrar, setPideEntrar] = useState<PaymentMethod | null>(null);
  const [rechazo, setRechazo] = useState<Extract<PlaceResult, { ok: false }> | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [mandando, setMandando] = useState(false);
  // El botón se apaga recién al repintar: dos toques seguidos entrarían los dos.
  const enViaje = useRef(false);

  const horario = openState(store);
  const cierre = closedPolicy(horario, carrito.lines);
  const abre = horario.kind === 'cerrado' ? horario : null;

  const slot = store.slots.find((x) => x.id === slotId);
  const { feeCents, bonificado } = envio(store, slot, carrito.subtotalCents);
  const totalCents = carrito.subtotalCents + feeCents;
  const credit = creditState(store, account, totalCents);

  // La libreta nunca viene preseleccionada.
  const methods = store.acceptedPayments.filter((m) => m !== 'cuenta_corriente');
  const [payment, setPayment] = useState<PaymentMethod>(methods[0] ?? 'efectivo_entrega');
  const showCredit = store.acceptedPayments.includes('cuenta_corriente');

  useEffect(() => {
    void leer<Borrador>(claveBorrador(store.slug)).then((b) => {
      if (!b || typeof b.t !== 'number') return;
      borrar(claveBorrador(store.slug));
      if (Date.now() - b.t > BORRADOR_VIDA) return;
      if (store.slots.some((x) => x.id === b.slotId)) setSlotId(b.slotId);
      if (store.acceptedPayments.includes(b.payment)) setPayment(b.payment);
      setAddress(b.address);
      if (b.name) setNombre(b.name);
      if (b.phone) setTelefono(b.phone);
      if (b.email) setCorreo(b.email);
    });
    // Una sola vez, al abrir la pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hayQueEntrar =
    !account &&
    (pideLogin ||
      pideEntrar === payment ||
      (payment === 'efectivo_entrega' && pideIdentificarse(store.orderRules, slot?.kind ?? 'retiro')));
  const tomaMercadoPago = methods.includes('online');
  const vaALaLibreta = payment === 'cuenta_corriente';

  function irAClubPay(ir: () => Promise<void>) {
    const b: Borrador = { slotId, payment, address, name, phone, email, t: Date.now() };
    guardar(claveBorrador(store.slug), b);
    // A la vuelta puede haber cambiado: lo que diga el rechazo ya no vale.
    setRechazo(null);
    void ir().catch((err) => {
      console.warn('[nexotienda] no se pudo abrir ClubPay', err);
      setRechazo({ ok: false, corregible: true, error: 'No pudimos abrir ClubPay. Probá de nuevo.' });
    });
  }

  function elegirPago(m: PaymentMethod) {
    setPayment(m);
    // Lo que decía el rechazo era de la forma de pago anterior.
    setRechazo(null);
  }

  async function mandar(yaConfirmo = false) {
    setRechazo(null);
    // Pasa por acá aunque el botón esté apagado: el comercio puede haber cerrado recién.
    if (cierre.kind === 'bloqueado' || enViaje.current) return;
    // Antes que "está cerrado": eso se pregunta a la vuelta, con el pedido listo para salir.
    if (hayQueEntrar) {
      irAClubPay(() => entrar(store, clubpayWeb, esta));
      return;
    }
    if (cierre.kind === 'confirmar' && !yaConfirmo) {
      setConfirmando(true);
      return;
    }
    const falta = queFalta({ slotKind: slot?.kind, payment, address, name, phone, email });
    if (falta) {
      setRechazo({ ok: false, corregible: true, error: falta });
      return;
    }
    setConfirmando(false);
    enViaje.current = true;
    setMandando(true);
    try {
      const r = await compra.comprar(store.slug, sesion?.token ?? null, {
        lines: carrito.lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
        slotId,
        address: slot?.kind === 'reparto' ? address.trim() : undefined,
        paymentMethod: payment,
        contact: vaALaLibreta
          ? undefined
          : { name: name.trim(), phone: phone.trim(), email: email.trim() || undefined },
        // Lo que esta pantalla mostró. No es para cobrar: es para poder avisar si no coincide.
        expectedTotalCents: totalCents,
        idempotencyKey: await claveDelIntento(store.slug),
      });
      if (!r.ok) {
        if (r.cerrarSesion) salir(store.slug, 'caduca');
        if (r.identificarse) setPideEntrar(payment);
        // Ese intento terminó: lo próximo que mande es otro pedido.
        if (r.yaEntro) cerrarIntento(store.slug);
        setRechazo(r);
        return;
      }
      await anotarComprados(store.slug, carrito.lines.map((l) => l.product.id));
      cerrarIntento(store.slug);
      borrar(claveBorrador(store.slug));
      router.replace({
        pathname: '/s/[slug]/pedido/[code]',
        params: { slug: store.slug, code: r.code },
      });
      void carrito.vaciar();
      void seguirSiYaDijoQueSi(store.slug, r.code);
      // Encima del pedido: al cerrar Mercado Pago, queda a la vista.
      if (r.checkoutUrl) await abrirPago(r.checkoutUrl).catch(() => {});
    } catch (err) {
      console.warn('[nexotienda] no se pudo mandar el pedido', err);
      // Pudo haber entrado o no, y no se afirma ninguna de las dos (P5). Va con la misma clave.
      setRechazo({
        ok: false,
        corregible: true,
        error:
          'Se cortó la conexión y no sabemos si tu pedido llegó. Probá de nuevo: si ya había entrado, no se repite.',
      });
    } finally {
      enViaje.current = false;
      setMandando(false);
    }
  }

  return (
    <>
      <View style={s.tarjeta}>
        <Text style={s.titulo}>¿Cómo lo recibís?</Text>
        {store.slots.map((x) => (
          <Opcion
            key={x.id}
            elegida={slotId === x.id}
            onPress={() => setSlotId(x.id)}
            titulo={x.label}
            detalle={
              x.kind === 'retiro'
                ? 'Te avisamos cuando esté listo'
                : bonificado
                  ? 'Envío sin cargo'
                  : money(x.feeCents ?? 0)
            }
          />
        ))}
        {slot?.kind === 'reparto' && (
          <Campo
            value={address}
            onChangeText={setAddress}
            placeholder="Calle y número"
            autoComplete="street-address"
            textContentType="fullStreetAddress"
          />
        )}
      </View>

      {!vaALaLibreta && !hayQueEntrar && (
        <View style={s.tarjeta}>
          <Text style={s.titulo}>{account ? '¿A quién avisamos?' : '¿Quién sos?'}</Text>
          <Text style={s.chico}>Para que {store.name} pueda avisarte cuando esté listo.</Text>
          <Campo
            value={name}
            onChangeText={setNombre}
            placeholder="Tu nombre"
            autoComplete="name"
            textContentType="name"
          />
          <Campo
            value={phone}
            onChangeText={setTelefono}
            placeholder="Teléfono"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
          />
          <Campo
            value={email}
            onChangeText={setCorreo}
            placeholder="Correo (opcional)"
            keyboardType="email-address"
            autoComplete="email"
            textContentType="emailAddress"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Text style={s.chico}>
            Para que {store.name} pueda mandarte el ticket y avisarte cómo va tu pedido.
          </Text>
        </View>
      )}

      <View style={s.tarjeta}>
        <Text style={s.titulo}>¿Cómo pagás?</Text>
        {methods.map((m) => (
          <Opcion
            key={m}
            icono={ICONO[m]}
            elegida={payment === m}
            onPress={() => elegirPago(m)}
            titulo={PAYMENT_OPCION[m].label}
            detalle={
              m === 'transferencia' && store.transferAlias
                ? `Alias ${store.transferAlias}`
                : PAYMENT_OPCION[m].hint
            }
          />
        ))}
        {/* Apagada y con el motivo cuando no se puede: esconderla no le enseña a nadie que existe. */}
        {showCredit && (
          <Opcion
            icono={ICONO.cuenta_corriente}
            elegida={vaALaLibreta}
            apagada={!credit.ok}
            onPress={() => elegirPago('cuenta_corriente')}
            titulo={PAYMENT_OPCION.cuenta_corriente.label}
            detalle={
              !credit.ok
                ? credit.message
                : account && account.availableCents !== null
                  ? `Disponible: ${money(account.availableCents)}`
                  : 'Lo pagás en el cierre, como siempre'
            }
          />
        )}

        {hayQueEntrar && (
          <Panel tono="azul">
            <View style={s.renglon}>
              <UserCheck size={16} color={c.azulFuerte} />
              <Text style={[s.panelTitulo, { color: '#172554' }]}>
                {pideLogin ? 'Entrá con tu cuenta de ClubPay' : 'Identificate con ClubPay'}
              </Text>
            </View>
            <Text style={[s.panelTexto, { color: '#172554' }]}>
              {pideLogin
                ? `Así ${store.name} sabe de quién es el pedido. Si no tenés cuenta, la creás ahí mismo, sin instalar nada, y volvés acá con el carrito como lo dejaste.`
                : payment === 'efectivo_entrega'
                  ? `Para pagar ${slot?.kind === 'reparto' ? 'al recibirlo' : 'al retirarlo'}, ${store.name} pide que te identifiques. Se hace con tu email, en un minuto, y volvés acá con el carrito como lo dejaste.`
                  : 'Hace falta para hacer este pedido. Volvés acá con el carrito como lo dejaste.'}
            </Text>
            {tomaMercadoPago && !pideLogin && payment === 'efectivo_entrega' && (
              <Text style={[s.panelTexto, { color: '#172554' }]}>
                Si preferís no hacerlo, podés pagar con Mercado Pago.
              </Text>
            )}
          </Panel>
        )}
        {showCredit && !credit.ok && credit.offerContact && <Contacto store={store} />}
      </View>

      <View style={s.tarjeta}>
        <Renglon nombre="Productos" valor={money(carrito.subtotalCents)} />
        <Renglon nombre="Envío" valor={feeCents === 0 ? 'Sin cargo' : money(feeCents)} />
        <View style={s.total}>
          <Text style={s.totalTexto}>Total</Text>
          <Text style={s.totalTexto}>{money(totalCents)}</Text>
        </View>

        {rechazo?.corregible && (
          <Text accessibilityLiveRegion="polite" style={s.error}>
            {rechazo.error}
          </Text>
        )}

        {/* Es una oferta y no un trámite: sacar productos sigue siendo una salida. */}
        {rechazo?.validar && (
          <Panel tono="azul">
            <Text style={[s.panelTexto, { color: '#172554' }]}>
              {rechazo.validar.oferta} Se hace en tu cuenta de ClubPay y volvés acá.
            </Text>
            <Boton
              icono={ShieldCheck}
              onPress={() => {
                const { paso } = rechazo.validar!;
                irAClubPay(() => validar(store, clubpayWeb, paso, esta));
              }}
            >
              Validar mi {rechazo.validar.paso}
            </Boton>
          </Panel>
        )}

        {rechazo?.yaEntro && (
          <Boton
            tono="blanco"
            onPress={() =>
              router.push({
                pathname: '/s/[slug]/pedido/[code]',
                params: { slug: store.slug, code: rechazo.yaEntro! },
              })
            }
          >
            Ver el pedido {rechazo.yaEntro}
          </Boton>
        )}

        {/* No salió y no lo puede arreglar: que hablen las dos personas. */}
        {rechazo && !rechazo.corregible && (
          <Panel tono="rojo">
            <Text accessibilityLiveRegion="polite" style={[s.panelTexto, { color: '#991b1b' }]}>
              {rechazo.error} Podés encargárselo directo a {store.name}.
            </Text>
            <Contacto store={store} />
          </Panel>
        )}

        {confirmando && cierre.kind === 'confirmar' && (
          <Panel tono="ambar">
            <View style={s.renglon}>
              <Clock size={16} color={c.ambar} />
              <Text style={[s.panelTitulo, { color: c.ambarFuerte }]}>
                {store.name} está cerrado ahora
              </Text>
            </View>
            <Text style={[s.panelTexto, { color: c.ambarFuerte }]}>
              {abre?.abreEn ? `Abre ${abre.abreEn}` : 'Abre más tarde'}
              {abre?.abreLabel ? ` (${abre.abreLabel.toLowerCase()})` : ''}. Si lo dejás encargado, lo
              van a ver al abrir.
            </Text>
            <Boton tono="ambar" disabled={mandando} onPress={() => void mandar(true)}>
              Dejarlo encargado
            </Boton>
            <Boton tono="blanco" onPress={() => setConfirmando(false)}>
              Mejor no
            </Boton>
          </Panel>
        )}

        {!confirmando && (
          <Boton
            disabled={mandando || abriendo || cierre.kind === 'bloqueado'}
            onPress={() => void mandar()}
          >
            {abriendo
              ? 'Abriendo tu sesión…'
              : mandando
                ? 'Mandando…'
                : cierre.kind === 'bloqueado'
                  ? 'Comercio cerrado'
                  : hayQueEntrar
                    ? pideLogin
                      ? 'Entrar con ClubPay'
                      : 'Identificarme con ClubPay'
                    : cierre.kind === 'confirmar'
                      ? 'Dejar el pedido encargado'
                      : 'Hacer el pedido'}
          </Boton>
        )}
        <Text style={[s.chico, { textAlign: 'center' }]}>
          {cierre.kind === 'confirmar'
            ? `${store.name} lo va a ver cuando abra. Te avisamos cuando lo acepte.`
            : `${store.name} tiene que aceptarlo. Te avisamos cuando lo haga.`}
        </Text>
      </View>
    </>
  );
}

function Renglon({ nombre, valor }: { nombre: string; valor: string }) {
  return (
    <View style={s.fila}>
      <Text style={{ fontSize: 14, color: c.texto2 }}>{nombre}</Text>
      <Text style={{ fontSize: 14, fontWeight: '500', color: c.negro }}>{valor}</Text>
    </View>
  );
}

function Opcion({
  titulo,
  detalle,
  elegida,
  apagada = false,
  icono: Icono,
  onPress,
}: {
  titulo: string;
  detalle: string;
  elegida: boolean;
  apagada?: boolean;
  icono?: LucideIcon;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: elegida, disabled: apagada }}
      accessibilityLabel={`${titulo}. ${detalle}`}
      disabled={apagada}
      onPress={onPress}
      style={[s.opcion, elegida && s.elegida, apagada && { backgroundColor: c.gris }]}
    >
      <View style={[s.redondo, elegida && { borderColor: c.azul }]}>
        {elegida && <View style={s.punto} />}
      </View>
      {Icono && <Icono size={17} color={apagada ? c.tenue : c.texto2} style={{ marginTop: 1 }} />}
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '600', color: apagada ? c.texto3 : c.negro }}>
          {titulo}
        </Text>
        {detalle ? <Text style={s.chico}>{detalle}</Text> : null}
      </View>
    </Pressable>
  );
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
  titulo: { fontSize: 15, fontWeight: '700', color: c.negro },
  chico: { fontSize: 13, lineHeight: 18, color: c.texto3 },
  opcion: {
    flexDirection: 'row',
    gap: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: c.borde,
    padding: 12,
  },
  elegida: { borderColor: '#3b82f6', backgroundColor: c.azulClaro },
  redondo: {
    width: 18,
    height: 18,
    marginTop: 1,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: c.tenue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: c.azul },
  renglon: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  panelTitulo: { flexShrink: 1, fontSize: 15, fontWeight: '700' },
  panelTexto: { fontSize: 14, lineHeight: 20 },
  fila: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  total: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: c.borde,
    paddingTop: 10,
  },
  totalTexto: { fontSize: 18, fontWeight: '800', color: c.negro },
  error: { fontSize: 14, lineHeight: 20, fontWeight: '500', color: c.rojoTexto },
});
