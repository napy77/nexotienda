import Constants from 'expo-constants';
import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import type { Telefono } from '@compartido/api/avisos';
import { avisos } from './api';
import { CLAVE_SEGUIDOS, guardar, leer } from './guardado';
import { seEstaMirando } from './pago';

/**
 * Los avisos del pedido.
 *
 * **Se avisa a un teléfono que sigue un pedido, no a una persona.** Nuestra API sabe el
 * código del pedido y a dónde mandar el aviso; no sabe de quién es ninguno de los dos.
 */

/** El proyecto de Expo. Sin él no hay avisos, y no se ofrecen. */
const PROYECTO: string | undefined = Constants.expoConfig?.extra?.eas?.projectId;
/** Para probar el recorrido sin proyecto de Expo. En la app publicada no existe. */
const DE_PRUEBA = __DEV__ ? process.env.EXPO_PUBLIC_AVISO_DE_PRUEBA : undefined;
const CANAL = 'pedidos';

interface Estado {
  /** Hay avisos en la API, y la persona no dijo que no. */
  sePuede: boolean;
  /** Código del pedido → comercio. */
  seguidos: Record<string, string>;
}

let estado: Estado = { sePuede: false, seguidos: {} };
let prendidos = false;
const oyentes = new Set<() => void>();

function poner(cambio: Partial<Estado>) {
  estado = { ...estado, ...cambio };
  oyentes.forEach((f) => f());
}

const cargados = leer<Record<string, string>>(CLAVE_SEGUIDOS).then((s) => {
  if (s && typeof s === 'object') poner({ seguidos: s });
});

function anotarSeguidos(seguidos: Record<string, string>) {
  // Los últimos 50: son para dejar de seguirlos al salir, no un historial.
  const ultimos = Object.fromEntries(Object.entries(seguidos).slice(-50));
  guardar(CLAVE_SEGUIDOS, ultimos);
  poner({ seguidos: ultimos });
}

Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    // Si está mirando ese pedido, la pantalla ya lo dice.
    const mostrar = !seEstaMirando(n.request.content.data?.code);
    return {
      shouldShowBanner: mostrar,
      shouldShowList: mostrar,
      shouldPlaySound: mostrar,
      shouldSetBadge: false,
    };
  },
});

const EN_CAJA = 'telefono';
let elTelefono: Promise<Telefono> | null = null;

/** Se inventa una vez y queda en el guardado seguro. */
function telefono(): Promise<Telefono> {
  elTelefono ??= (async () => {
    const guardado = await SecureStore.getItemAsync(EN_CAJA).catch(() => null);
    if (guardado) return JSON.parse(guardado) as Telefono;
    const bytes = await Crypto.getRandomBytesAsync(32);
    const nuevo = {
      id: Crypto.randomUUID(),
      clave: Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''),
    };
    await SecureStore.setItemAsync(EN_CAJA, JSON.stringify(nuevo));
    return nuevo;
  })();
  elTelefono.catch(() => {
    elTelefono = null;
  });
  return elTelefono;
}

async function tokenDeExpo(): Promise<string> {
  if (DE_PRUEBA) return DE_PRUEBA;
  return (await Notifications.getExpoPushTokenAsync({ projectId: PROYECTO })).data;
}

/** Con el permiso dado: le dice a la API a dónde mandar los avisos de este teléfono. */
async function anotar(): Promise<Telefono> {
  const t = await telefono();
  await avisos.anotar(t, {
    token: await tokenDeExpo(),
    platform: Platform.OS === 'ios' ? 'ios' : 'android',
    version: Constants.expoConfig?.version,
  });
  return t;
}

/** Al abrir la app, si la API tiene avisos. No pregunta nada. */
export async function arrancarAvisos() {
  if (prendidos || (!PROYECTO && !DE_PRUEBA)) return;
  prendidos = true;
  try {
    if (Platform.OS === 'android') {
      // Android no muestra nada sin un canal, y pide el permiso recién cuando hay uno.
      await Notifications.setNotificationChannelAsync(CANAL, {
        name: 'Tus pedidos',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }
    const permiso = await Notifications.getPermissionsAsync();
    poner({ sePuede: permiso.granted || permiso.canAskAgain });
    // La dirección del teléfono puede cambiar. Si no sigue nada, no hay para qué anotarlo.
    await cargados;
    if (permiso.granted && Object.keys(estado.seguidos).length > 0) await anotar();
    Notifications.addPushTokenListener(() => {
      if (Object.keys(estado.seguidos).length > 0) anotar().catch(() => {});
    });
  } catch (err) {
    console.warn('[nexotienda] los avisos no arrancaron', err);
  }
}

/** «Avisame»: pide el permiso si hace falta. */
export async function seguir(slug: string, code: string): Promise<'ok' | 'no_quiso' | 'fallo'> {
  try {
    let permiso = await Notifications.getPermissionsAsync();
    if (!permiso.granted) {
      permiso = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: false },
      });
    }
    if (!permiso.granted) {
      poner({ sePuede: permiso.canAskAgain });
      return 'no_quiso';
    }
    await avisos.seguir(await anotar(), code);
    await cargados;
    anotarSeguidos({ ...estado.seguidos, [code]: slug });
    return 'ok';
  } catch (err) {
    console.warn('[nexotienda] no se pudo seguir el pedido', err);
    return 'fallo';
  }
}

/** Quien ya aceptó una vez no tiene que tocar «Avisame» en cada pedido. */
export async function seguirSiYaDijoQueSi(slug: string, code: string) {
  if (!prendidos) return;
  const permiso = await Notifications.getPermissionsAsync().catch(() => null);
  if (permiso?.granted) await seguir(slug, code);
}

/** Al salir de la cuenta en un comercio: el teléfono puede quedar en otras manos. */
export async function dejarDeSeguir(slug: string) {
  await cargados;
  const suyos = Object.keys(estado.seguidos).filter((code) => estado.seguidos[code] === slug);
  if (suyos.length === 0) return;
  anotarSeguidos(Object.fromEntries(Object.entries(estado.seguidos).filter(([, s]) => s !== slug)));
  const t = await telefono();
  await Promise.all(suyos.map((code) => avisos.dejarDeSeguir(t, code).catch(() => {})));
}

/** Avisa que llegó algo de ese pedido con la app abierta. */
export function alLlegarUnAviso(code: string, hacer: () => unknown) {
  const oyente = Notifications.addNotificationReceivedListener((n) => {
    if (n.request.content.data?.code === code) void hacer();
  });
  return () => oyente.remove();
}

/** Tocar el aviso abre el pedido, también si la app estaba cerrada. */
export function useAvisoTocado(lista: boolean) {
  const router = useRouter();
  const tocado = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!lista || !tocado) return;
    const { slug, code } = tocado.notification.request.content.data ?? {};
    // Se olvida: si no, volver a armar la pantalla abriría el pedido otra vez.
    Notifications.clearLastNotificationResponse();
    if (typeof slug !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(slug)) return;
    if (typeof code !== 'string' || !/^[A-Za-z0-9-]{1,40}$/.test(code)) return;
    if (seEstaMirando(code)) return;
    router.push({ pathname: '/s/[slug]/pedido/[code]', params: { slug, code } });
  }, [lista, tocado, router]);
}

const escuchar = (f: () => void) => {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
};

export function useSeguido(code: string) {
  const e = useSyncExternalStore(escuchar, () => estado);
  return { sePuede: e.sePuede, seguido: code in e.seguidos };
}
