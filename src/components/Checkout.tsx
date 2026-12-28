'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Banknote,
  BookMarked,
  Clock,
  CreditCard,
  Landmark,
  Minus,
  Moon,
  Plus,
  Trash2,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { money } from '@/lib/format';
import { creditState } from '@/lib/credit';
import { anotarComprados } from '@/lib/historial';
import { openState, type OpenState } from '@/lib/horario';
import { closedPolicy } from '@/lib/cerrado';
import {
  pideIdentificarse,
  urlIdentificarse,
  urlValidar,
  type Validacion,
} from '@/lib/identidad';
import { cerrarIntento, claveDelIntento } from '@/lib/intento';
import type { MerchantAccount, PaymentMethod, Store } from '@/lib/nexopos/types';
import { placeOrderAction } from '@/app/actions';
import { useCart } from './CartProvider';
import { ContactButton } from './StoreShell';

const PAYMENT_UI: Record<
  PaymentMethod,
  { label: string; hint: string; icon: typeof Banknote }
> = {
  efectivo_entrega: {
    label: 'Al recibirlo o retirarlo',
    hint: 'Pagás en mano, sin nada más',
    icon: Banknote,
  },
  online: {
    label: 'Pagar con Mercado Pago',
    // "Con ClubPay, tarjeta o transferencia" era falso: online es Mercado Pago y nada
    // más, y la transferencia es otro medio que confirma el comerciante.
    hint: 'Te llevamos a Mercado Pago y volvés acá',
    icon: CreditCard,
  },
  transferencia: {
    label: 'Transferencia',
    hint: 'Te pasamos el alias del comercio',
    icon: Landmark,
  },
  cuenta_corriente: {
    label: 'Anotar en la libreta',
    hint: '',
    icon: BookMarked,
  },
};

/** La misma forma que acepta NexoPOS: `algo@algo.algo`. No prueba que exista. */
const TIENE_FORMA_DE_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Lo que la persona ya había cargado, guardado mientras va a identificarse a ClubPay.
 *
 * El carrito ya sobrevive solo (vive en `localStorage`), pero la franja, la dirección
 * y el teléfono no: volver de hacerse una cuenta y encontrar el formulario en blanco
 * es la forma más segura de que no termine el pedido. Va a `localStorage` y no a
 * `sessionStorage` porque el email de verificación se abre muchas veces en otra
 * pestaña. Vence en una hora y se borra al mandar el pedido: es el teléfono de
 * alguien, en su propio navegador, y no tiene por qué quedarse ahí.
 */
const BORRADOR_VIDA = 60 * 60_000;
type Borrador = {
  slotId: string;
  payment: PaymentMethod;
  address: string;
  name: string;
  phone: string;
  /** Opcional: un borrador de antes del correo no lo tiene. */
  email?: string;
  t: number;
};

function leerBorrador(key: string): Borrador | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const b = JSON.parse(raw) as Borrador;
    if (typeof b?.t !== 'number' || Date.now() - b.t > BORRADOR_VIDA) {
      window.localStorage.removeItem(key);
      return null;
    }
    return b;
  } catch {
    return null;
  }
}

export function Checkout({
  store,
  account,
  pideLogin,
  clubpayWeb,
}: {
  store: Store;
  account: MerchantAccount | null;
  /** Se entra con ClubPay en toda compra, se pague como se pague (DEC-018). */
  pideLogin: boolean;
  /** La web de ClubPay, para mandar a identificarse. Ver `lib/identidad.ts`. */
  clubpayWeb: string;
}) {
  const cart = useCart();
  const router = useRouter();
  const [slotId, setSlotId] = useState(store.slots[0]?.id ?? 'retiro');
  const [address, setAddress] = useState('');
  // Con sesión, nombre y teléfono salen de la cuenta y se pueden cambiar: es a quién
  // busca el comercio y a dónde le avisa. Si la cuenta no trae teléfono, se pide.
  const [name, setName] = useState(account?.displayName ?? '');
  const [phone, setPhone] = useState(account?.phone ?? '');
  // Opcional. NexoPOS lo guarda para mandar el ticket y los avisos del pedido.
  const [email, setEmail] = useState(account?.email ?? '');
  // NexoPOS contestó que este pedido necesita una cuenta. La vidriera puede estar
  // vieja y no haberlo dicho: el rechazo manda. Se guarda con qué forma de pago lo
  // pidió: que haga falta para pagar en mano no quiere decir que haga falta siempre.
  const [pideEntrar, setPideEntrar] = useState<PaymentMethod | null>(null);
  // La salida de un rechazo: validar el correo o el celular, o ver el pedido que ya
  // había entrado.
  const [validar, setValidar] = useState<{ paso: Validacion; oferta: string } | null>(null);
  const [yaEntro, setYaEntro] = useState<string | null>(null);
  const borradorKey = `nexotienda:borrador:${store.slug}`;
  // Dos cosas distintas y no se muestran igual: `error` es algo que el comprador
  // puede arreglar acá mismo —falta la dirección, falta el teléfono— y `falla` es
  // que el pedido no se pudo mandar, que él no puede resolver y necesita salida.
  const [error, setError] = useState<string | null>(null);
  const [falla, setFalla] = useState<string | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [pending, start] = useTransition();

  /*
    Si está abierto se calcula en el cliente y no en el servidor: el HTML de esta
    página se puede cachear o llegar tarde, y "abre en 3 horas" tiene que ser tres
    horas desde el reloj de quien está mirando. Arranca en `null` —que se trata como
    abierto— para que servidor y cliente rendericen lo mismo en la hidratación, y se
    revisa cada minuto porque alguien puede estar escribiendo la dirección justo a
    las 7:29.
  */
  const [horario, setHorario] = useState<OpenState | null>(null);
  useEffect(() => {
    const mirar = () => setHorario(openState(store));
    mirar();
    const t = setInterval(mirar, 60_000);
    return () => clearInterval(t);
  }, [store]);

  const cierre = closedPolicy(horario ?? { kind: 'abierto' }, cart.lines);
  const abre = horario?.kind === 'cerrado' ? horario : null;

  const slot = store.slots.find((s) => s.id === slotId);
  const freeShipping =
    store.freeDeliveryOverCents !== undefined && cart.subtotalCents >= store.freeDeliveryOverCents;
  const feeCents = slot?.kind === 'reparto' && !freeShipping ? (slot.feeCents ?? 0) : 0;
  const totalCents = cart.subtotalCents + feeCents;

  const credit = creditState(store, account, totalCents);

  // El default es el camino normal: comprar y pagar al recibirlo. La libreta nunca
  // viene preseleccionada.
  const methods = store.acceptedPayments.filter((m) => m !== 'cuenta_corriente');
  const [payment, setPayment] = useState<PaymentMethod>(methods[0] ?? 'efectivo_entrega');
  const showCredit = store.acceptedPayments.includes('cuenta_corriente');

  // Volvió de ClubPay: se deja todo como estaba. Lo del borrador gana sobre los
  // defaults, salvo nombre y teléfono si ahora hay cuenta y no había escrito nada.
  useEffect(() => {
    const b = leerBorrador(borradorKey);
    if (!b) return;
    if (store.slots.some((s) => s.id === b.slotId)) setSlotId(b.slotId);
    if (store.acceptedPayments.includes(b.payment)) setPayment(b.payment);
    setAddress(b.address);
    if (b.name) setName(b.name);
    if (b.phone) setPhone(b.phone);
    if (b.email) setEmail(b.email);
  }, [borradorKey, store]);

  /*
    Con las reglas del CR-0003 prendidas, quien no se identificó puede no poder pagar
    en mano. Se sabe antes de apretar nada —para el nivel 0 no hay que preguntarle a
    nadie— y se dice ahí mismo, al lado de la forma de pago. Con sesión no se
    adelanta nada: el nivel lo sabe NexoPOS, y si no alcanza, lo dice su rechazo.
  */
  const hayQueEntrar =
    !account &&
    (pideLogin ||
      pideEntrar === payment ||
      (payment === 'efectivo_entrega' &&
        pideIdentificarse(store.orderRules, slot?.kind ?? 'retiro')));
  const tomaMercadoPago = methods.includes('online');

  /** Se va a ClubPay y vuelve a esta misma pantalla, con todo como lo dejó. */
  function irAClubPay(url: (volver: string) => string) {
    try {
      const b: Borrador = { slotId, payment, address, name, phone, email, t: Date.now() };
      window.localStorage.setItem(borradorKey, JSON.stringify(b));
    } catch {
      // Sin almacenamiento se va igual: perder la franja es menos grave que no poder
      // identificarse.
    }
    // La URL completa de esta pantalla. ClubPay la reduce al camino y la devuelve.
    const volver = `${window.location.origin}${window.location.pathname}`;
    window.location.assign(url(volver));
  }

  const irAIdentificarse = () => irAClubPay((volver) => urlIdentificarse(clubpayWeb, volver));

  function elegirPago(m: PaymentMethod) {
    setPayment(m);
    // Lo que decía el rechazo era de la forma de pago anterior.
    setError(null);
    setValidar(null);
  }

  if (cart.ready && cart.lines.length === 0) {
    return (
      <div className="rounded-xl border border-neutral-200 bg-white p-10 text-center">
        <p className="text-sm font-semibold text-neutral-800">Tu carrito está vacío</p>
        <Link
          href={`/s/${store.slug}`}
          className="mt-3 inline-block text-sm font-semibold text-blue-700 hover:underline"
        >
          Volver a la tienda
        </Link>
      </div>
    );
  }

  function submit(yaConfirmo = false) {
    setError(null);
    setFalla(null);
    setValidar(null);
    setYaEntro(null);
    // Pasa por acá aunque el botón esté deshabilitado: el carrito puede haber
    // cambiado, o el comercio haber cerrado, entre que se pintó la pantalla y el clic.
    if (cierre.kind === 'bloqueado') return;
    // Antes que la confirmación de "está cerrado": ese sí se pregunta a la vuelta,
    // con el pedido ya listo para salir.
    if (hayQueEntrar) {
      irAIdentificarse();
      return;
    }
    if (cierre.kind === 'confirmar' && !yaConfirmo) {
      setConfirmando(true);
      return;
    }
    if (slot?.kind === 'reparto' && address.trim().length < 5) {
      setError('Necesitamos la dirección para llevártelo.');
      return;
    }
    // El comercio necesita poder avisarte, **también con sesión**: el teléfono de la
    // cuenta se precarga, pero puede no estar. Solo la libreta no lo pide, porque el
    // comercio ya te tiene en su ficha.
    const vaALaLibreta = payment === 'cuenta_corriente';
    if (!vaALaLibreta && (name.trim().length < 2 || phone.trim().length < 6)) {
      setError('Dejanos tu nombre y un teléfono para poder avisarte.');
      return;
    }
    // NexoPOS no frena un pedido por un correo mal escrito: lo descarta en silencio.
    // Por eso se revisa acá, que es donde la persona lo puede arreglar.
    const correo = email.trim();
    if (!vaALaLibreta && correo && !TIENE_FORMA_DE_CORREO.test(correo)) {
      setError('Revisá el correo, parece que le falta algo. Si no querés dejarlo, borralo.');
      return;
    }
    setConfirmando(false);
    start(async () => {
      const mandar = () => placeOrderAction(store.slug, {
        storeId: store.id,
        lines: cart.lines.map((l) => ({ productId: l.product.id, quantity: l.quantity })),
        slotId,
        address: slot?.kind === 'reparto' ? address.trim() : undefined,
        paymentMethod: payment,
        // Quién compra no se manda: lo pone el servidor, de la sesión.
        contact: vaALaLibreta
          ? undefined
          : { name: name.trim(), phone: phone.trim(), email: correo || undefined },
        // Lo que esta pantalla le mostró recién. No es para cobrar —eso lo calcula
        // NexoPOS— sino para que pueda avisar si no coincide.
        expectedTotalCents: totalCents,
        idempotencyKey: claveDelIntento(store.slug),
      });
      let res: Awaited<ReturnType<typeof placeOrderAction>>;
      try {
        res = await mandar();
      } catch {
        // Se cortó la conexión: el pedido pudo haber entrado o no, y no se afirma
        // ninguna de las dos (P5). Volver a apretar es seguro: va con la misma clave.
        setError(
          'Se cortó la conexión y no sabemos si tu pedido llegó. Probá de nuevo: si ya había entrado, no se repite.',
        );
        return;
      }
      if (!res.ok) {
        if (res.identificarse) setPideEntrar(payment);
        setValidar(res.validar ?? null);
        if (res.yaEntro) {
          setYaEntro(res.yaEntro);
          // Ese intento terminó: lo próximo que mande es otro pedido.
          cerrarIntento(store.slug);
        }
        if (res.corregible) setError(res.error);
        else setFalla(res.error);
        return;
      }
      // Antes de vaciarlo: lo que se llevó hoy es lo que va a querer la próxima vez.
      anotarComprados(store.slug, cart.lines.map((l) => l.product.id));
      cart.clear();
      cerrarIntento(store.slug);
      try {
        window.localStorage.removeItem(borradorKey);
      } catch {}
      if (res.checkoutUrl) {
        // Mercado Pago es otro sitio: `router.push` es navegación interna y no sirve.
        window.location.assign(res.checkoutUrl);
      } else {
        router.push(`/s/${store.slug}/pedido/${res.code}`);
      }
    });
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <section className="space-y-3">
        {cart.lines.map((l) => (
          <div
            key={l.product.id}
            className="flex items-center gap-3 rounded-xl border border-neutral-200 bg-white p-3"
          >
            {l.product.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={l.product.imageUrl}
                alt=""
                className="h-16 w-16 rounded-lg bg-neutral-50 object-contain"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-neutral-900">{l.product.name}</p>
              <p className="text-xs text-neutral-500">
                {money(l.product.priceCents)} / {l.product.unit}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                onClick={() => cart.bump(l.product.id, -1)}
                aria-label="Sacar uno"
                className="flex h-7 w-7 items-center justify-center rounded border border-neutral-300 bg-white hover:bg-neutral-50"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <span className="w-8 text-center text-sm font-bold">{l.quantity}</span>
              <button
                onClick={() => cart.bump(l.product.id, 1)}
                aria-label="Sumar uno"
                className="flex h-7 w-7 items-center justify-center rounded border border-neutral-300 bg-white hover:bg-neutral-50"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                onClick={() => cart.remove(l.product.id)}
                aria-label="Sacar del carrito"
                className="ml-1 flex h-7 w-7 items-center justify-center rounded text-neutral-400 hover:bg-neutral-100 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <p className="w-24 text-right text-sm font-bold text-neutral-900">
              {money(l.product.priceCents * l.quantity)}
            </p>
          </div>
        ))}
      </section>

      <aside className="space-y-4">
        {/*
          Lo primero que se ve, antes de elegir nada. Enterarse de que no se puede
          pedir después de cargar la dirección y el teléfono es la peor forma.
        */}
        {cierre.kind === 'bloqueado' && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-4">
            <div className="flex items-center gap-2">
              <Moon className="h-4 w-4 shrink-0 text-amber-700" />
              <p className="text-sm font-bold text-amber-900">
                {store.name} está cerrado
              </p>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-amber-900">
              {cierre.items.length === 1
                ? `${cierre.items[0].name} se hace en el momento`
                : `${cierre.items.map((i) => i.name).join(', ')} se hacen en el momento`}
              , así que no se puede encargar para después. {abre?.abreLabel ?? 'Volvé cuando abra'}.
            </p>
            <div className="mt-3 space-y-2">
              {cart.lines.length > cierre.items.length && (
                <button
                  onClick={() => cierre.items.forEach((i) => cart.remove(i.id))}
                  className="w-full rounded-lg bg-amber-900 py-2.5 text-sm font-bold text-white transition-colors hover:bg-amber-800"
                >
                  {cierre.items.length === 1 ? 'Sacarlo' : 'Sacarlos'} y seguir con el resto
                </button>
              )}
              <ContactButton store={store} className="w-full justify-center" />
            </div>
          </div>
        )}

        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-bold text-neutral-900">¿Cómo lo recibís?</h2>
          <div className="space-y-2">
            {store.slots.map((s) => (
              <label
                key={s.id}
                className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 ${
                  slotId === s.id ? 'border-blue-500 bg-blue-50' : 'border-neutral-200'
                }`}
              >
                <input
                  type="radio"
                  name="slot"
                  checked={slotId === s.id}
                  onChange={() => setSlotId(s.id)}
                  className="mt-0.5"
                />
                <span className="flex-1">
                  <span className="block text-sm font-semibold text-neutral-900">{s.label}</span>
                  <span className="block text-xs text-neutral-500">
                    {s.kind === 'retiro'
                      ? // El tiempo lo declara el comercio al aceptar (D18, D20).
                        'Te avisamos cuando esté listo'
                      : freeShipping
                        ? 'Envío sin cargo'
                        : money(s.feeCents ?? 0)}
                  </span>
                </span>
              </label>
            ))}
          </div>

          {slot?.kind === 'reparto' && (
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Calle y número"
              className="mt-3 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
            />
          )}
        </div>

        {payment !== 'cuenta_corriente' && !hayQueEntrar && (
          <div className="rounded-xl border border-neutral-200 bg-white p-4">
            <h2 className="mb-1 text-sm font-bold text-neutral-900">
              {account ? '¿A quién avisamos?' : '¿Quién sos?'}
            </h2>
            <p className="mb-3 text-xs text-neutral-500">
              Para que {store.name} pueda avisarte cuando esté listo.
            </p>
            <div className="space-y-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Tu nombre"
                autoComplete="name"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Teléfono"
                inputMode="tel"
                autoComplete="tel"
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Correo (opcional)"
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-blue-500"
              />
              <p className="text-xs text-neutral-500">
                Para que {store.name} pueda mandarte el ticket y avisarte cómo va tu
                pedido.
              </p>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-bold text-neutral-900">¿Cómo pagás?</h2>
          <div className="space-y-2">
            {methods.map((m) => {
              const ui = PAYMENT_UI[m];
              const Icon = ui.icon;
              return (
                <label
                  key={m}
                  className={`flex cursor-pointer items-start gap-2 rounded-lg border p-3 ${
                    payment === m ? 'border-blue-500 bg-blue-50' : 'border-neutral-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="pay"
                    checked={payment === m}
                    onChange={() => elegirPago(m)}
                    className="mt-0.5"
                  />
                  <Icon className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500" />
                  <span className="flex-1">
                    <span className="block text-sm font-semibold text-neutral-900">
                      {ui.label}
                    </span>
                    <span className="block text-xs text-neutral-500">
                      {m === 'transferencia' && store.transferAlias
                        ? `Alias ${store.transferAlias}`
                        : ui.hint}
                    </span>
                  </span>
                </label>
              );
            })}

            {/*
              La libreta se muestra siempre que el comercio la tome — grisada cuando
              no se puede, con el motivo. Esconderla no le enseña a nadie que existe.
            */}
            {showCredit && (
              <label
                className={`flex items-start gap-2 rounded-lg border p-3 ${
                  !credit.ok
                    ? 'border-neutral-200 bg-neutral-50'
                    : payment === 'cuenta_corriente'
                      ? 'cursor-pointer border-blue-500 bg-blue-50'
                      : 'cursor-pointer border-neutral-200'
                }`}
              >
                <input
                  type="radio"
                  name="pay"
                  disabled={!credit.ok}
                  checked={payment === 'cuenta_corriente'}
                  onChange={() => elegirPago('cuenta_corriente')}
                  className="mt-0.5"
                />
                <BookMarked
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    credit.ok ? 'text-emerald-600' : 'text-neutral-400'
                  }`}
                />
                <span className="flex-1">
                  <span
                    className={`block text-sm font-semibold ${
                      credit.ok ? 'text-neutral-900' : 'text-neutral-500'
                    }`}
                  >
                    Anotar en la libreta
                  </span>
                  {credit.ok ? (
                    account && account.availableCents !== null ? (
                      // "Disponible", nunca "tu límite" (D32). Sin límite no se
                      // muestra la línea: "sin límite" suena a premio.
                      <span className="block text-xs text-neutral-500">
                        Disponible: {money(account.availableCents)}
                      </span>
                    ) : (
                      <span className="block text-xs text-neutral-500">
                        Lo pagás en el cierre, como siempre
                      </span>
                    )
                  ) : (
                    <span className="mt-0.5 block text-xs text-neutral-600">
                      {credit.message}
                    </span>
                  )}
                </span>
              </label>
            )}
          </div>

          {/*
            El comercio pide identificarse para pagar en mano. Se dice qué pide y
            cuánto cuesta —un minuto, con el email— y la salida que no lo pide, si
            existe. No "por seguridad" ni "para protegerte": el que se protege es el
            comercio, y decirlo al revés es mentirle a quien está comprando.
          */}
          {hayQueEntrar && (
            <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 shrink-0 text-blue-700" />
                <p className="text-sm font-bold text-blue-950">
                  {pideLogin ? 'Entrá con tu cuenta de ClubPay' : 'Identificate con ClubPay'}
                </p>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-blue-950">
                {pideLogin ? (
                  <>
                    Así {store.name} sabe de quién es el pedido. Si no tenés cuenta, la creás
                    ahí mismo, sin instalar nada, y volvés acá con el carrito como lo dejaste.
                  </>
                ) : payment === 'efectivo_entrega' ? (
                  <>
                    Para pagar {slot?.kind === 'reparto' ? 'al recibirlo' : 'al retirarlo'},{' '}
                    {store.name} pide que te identifiques. Se hace con tu email, en un minuto,
                    y volvés acá con el carrito como lo dejaste.
                  </>
                ) : (
                  <>
                    Hace falta para hacer este pedido. Volvés acá con el carrito como lo
                    dejaste.
                  </>
                )}
              </p>
              {tomaMercadoPago && !pideLogin && payment === 'efectivo_entrega' && (
                <p className="mt-1.5 text-sm text-blue-950">
                  Si preferís no hacerlo, podés pagar con Mercado Pago.
                </p>
              )}
            </div>
          )}

          {/*
            Solo cuando hay una libreta bloqueada que explicar. Si el comercio no da
            fiado, no hay nada que explicar y el botón queda suelto: un "hablá con
            el comercio" sin motivo al lado de las formas de pago no se entiende, y
            encima ya hay uno en el pie.
          */}
          {showCredit && !credit.ok && credit.offerContact && (
            <div className="mt-3">
              <ContactButton store={store} className="w-full justify-center" />
            </div>
          )}
        </div>

        <div className="rounded-xl border border-neutral-200 bg-white p-4">
          <dl className="space-y-1 text-sm">
            <div className="flex justify-between">
              <dt className="text-neutral-600">Productos</dt>
              <dd className="font-medium">{money(cart.subtotalCents)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-neutral-600">Envío</dt>
              <dd className="font-medium">{feeCents === 0 ? 'Sin cargo' : money(feeCents)}</dd>
            </div>
            <div className="mt-2 flex justify-between border-t border-neutral-200 pt-2 text-base">
              <dt className="font-bold">Total</dt>
              <dd className="font-bold">{money(totalCents)}</dd>
            </div>
          </dl>

          {/* Algo que falta completar: se dice y ya, el botón está justo abajo. */}
          {error && <p className="mt-3 text-sm font-medium text-red-700">{error}</p>}

          {/*
            El comercio acepta este pedido de alguien con un dato más validado. Es una
            oferta y no un trámite: sacar productos sigue siendo una salida.
          */}
          {validar && (
            <div className="mt-3 rounded-lg border border-blue-200 bg-blue-50 p-3">
              <p className="text-sm leading-relaxed text-blue-950">
                {validar.oferta} Se hace en tu cuenta de ClubPay y volvés acá.
              </p>
              <button
                onClick={() =>
                  irAClubPay((volver) => urlValidar(clubpayWeb, validar.paso, volver))
                }
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-800"
              >
                <ShieldCheck className="h-4 w-4" />
                Validar mi {validar.paso}
              </button>
            </div>
          )}

          {yaEntro && (
            <Link
              href={`/s/${store.slug}/pedido/${encodeURIComponent(yaEntro)}`}
              className="mt-2 inline-block text-sm font-semibold text-blue-700 hover:underline"
            >
              Ver el pedido {yaEntro}
            </Link>
          )}

          {/*
            El pedido no salió. El carrito ya está armado y el nombre escrito:
            mandarlo a buscar el teléfono en ese momento es perder la venta. El botón
            es la misma válvula de escape de siempre — cuando el sistema no puede,
            que hablen las dos personas.
          */}
          {falla && (
            <div className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3">
              <p className="text-sm font-medium text-red-800">
                {falla} Podés encargárselo directo a {store.name}.
              </p>
              <div className="mt-3">
                <ContactButton store={store} className="w-full justify-center" />
              </div>
            </div>
          )}

          {/*
            Nada de esto impide mandar el pedido: son cosas de góndola y van a estar
            cuando el comercio abra. Pero que el pedido caiga a las once de la noche y
            nadie lo mire hasta la mañana tiene que ser una decisión de quien compra,
            no una sorpresa. Por eso el dato es cuánto falta —"en 9 horas" pesa
            distinto que "mañana a las 07:30"— y el sí queda escrito con todas las
            letras.
          */}
          {confirmando && cierre.kind === 'confirmar' && (
            <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 shrink-0 text-amber-700" />
                <p className="text-sm font-bold text-amber-900">
                  {store.name} está cerrado ahora
                </p>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-amber-900">
                {abre?.abreEn ? `Abre ${abre.abreEn}` : 'Abre más tarde'}
                {abre?.abreLabel ? ` (${abre.abreLabel.toLowerCase()})` : ''}. Si lo dejás
                encargado, lo van a ver al abrir.
              </p>
              <div className="mt-3 flex gap-2">
                <button
                  onClick={() => submit(true)}
                  disabled={pending}
                  className="flex-1 rounded-lg bg-amber-900 py-2.5 text-sm font-bold text-white transition-colors hover:bg-amber-800 disabled:opacity-60"
                >
                  Dejarlo encargado
                </button>
                <button
                  onClick={() => setConfirmando(false)}
                  className="rounded-lg border border-amber-300 bg-white px-4 py-2.5 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                >
                  Mejor no
                </button>
              </div>
            </div>
          )}

          <button
            onClick={() => submit()}
            disabled={pending || cierre.kind === 'bloqueado'}
            className="mt-4 w-full rounded-lg bg-blue-600 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {pending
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
          </button>
          <p className="mt-2 text-center text-[11px] text-neutral-500">
            {cierre.kind === 'confirmar'
              ? `${store.name} lo va a ver cuando abra. Te avisamos cuando lo acepte.`
              : `${store.name} tiene que aceptarlo. Te avisamos cuando lo haga.`}
          </p>
        </div>
      </aside>
    </div>
  );
}
