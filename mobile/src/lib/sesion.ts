import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { ApiError } from '@compartido/api/cliente';
import {
  APP_DE_CLUBPAY,
  tokenDeClubPay,
  urlEnSuApp,
  urlIdentificarse,
  urlValidar,
  type Validacion,
} from '@compartido/identidad';
import { abrirEnSuApp } from '../../modules/otra-app';
import { api, compra, enLaWeb } from './api';
import { CLAVE_SESIONES, guardar, leer } from './guardado';
import { abrirEnNavegador } from './navegador';

/**
 * Entrar con ClubPay, desde la app.
 *
 * **Se entra en cada comercio, como en la web**: no hay una sesión de NexoTienda. La app
 * abre ClubPay —su app si está, si no el navegador; nunca ve la contraseña— y vuelve con un código
 * que solo sirve junto con un secreto que no salió de este teléfono. Nuestra API lo cambia
 * por la sesión de ese comercio.
 */
export interface Abierta {
  slug: string;
  /** Cómo se llama el comercio, para «Mis pedidos». */
  tienda: string;
  /** De quién es, para mostrarlo: los teléfonos se comparten. */
  nombre: string;
  /** Cuándo entró. Distingue una sesión de la siguiente sin nombrar el token. */
  desde: number;
  token: string;
}

/** `vencio`: volvió con algo que ya no servía. `caduca`: la que había dejó de valer. */
type Aviso = 'vencio' | 'caduca' | 'sin_conexion';

interface Estado {
  /** `false` mientras se lee lo guardado: todavía no se sabe si entró. */
  lista: boolean;
  abiertas: Abierta[];
  avisos: Record<string, Aviso | undefined>;
  /** El comercio cuyo ingreso se está terminando. */
  abriendo: string | null;
}

let estado: Estado = { lista: false, abiertas: [], avisos: {}, abriendo: null };
const oyentes = new Set<() => void>();

function poner(cambio: Partial<Estado>) {
  estado = { ...estado, ...cambio };
  oyentes.forEach((f) => f());
}

const enCaja = (slug: string) => `sesion.${slug}`;
const EN_CURSO = 'ingreso';

/** Quién entró se guarda aparte del token: el guardado seguro no se puede recorrer. */
const cargadas = leer<Omit<Abierta, 'token'>[]>(CLAVE_SESIONES).then(async (lista) => {
  const abiertas = await Promise.all(
    (Array.isArray(lista) ? lista : []).map(async (x) => ({
      ...x,
      token: await SecureStore.getItemAsync(enCaja(x.slug)).catch(() => null),
    })),
  );
  poner({ lista: true, abiertas: abiertas.filter((x): x is Abierta => x.token !== null) });
});

function anotar(abiertas: Abierta[]) {
  guardar(CLAVE_SESIONES, abiertas.map(({ token: _, ...x }) => x));
}

const sinEste = (slug: string) => estado.abiertas.filter((x) => x.slug !== slug);

export function salir(slug: string, aviso?: Aviso) {
  const abiertas = sinEste(slug);
  SecureStore.deleteItemAsync(enCaja(slug)).catch(() => {});
  anotar(abiertas);
  poner({ abiertas, avisos: { ...estado.avisos, [slug]: aviso } });
}

interface EnCurso {
  slug: string;
  tienda: string;
  secreto: string;
  /** La pantalla de donde salió, por si el sistema cerró la app mientras tanto. */
  volver: string;
}

/** Se guarda y no queda solo en memoria: Android puede cerrar la app mientras se entra. */
const anotarEnCurso = (x: EnCurso) => SecureStore.setItemAsync(EN_CURSO, JSON.stringify(x));

async function leerEnCurso(): Promise<EnCurso | null> {
  try {
    return JSON.parse((await SecureStore.getItemAsync(EN_CURSO)) ?? 'null') as EnCurso | null;
  } catch {
    return null;
  }
}

/**
 * Primero la app de ClubPay, que entra con la huella; si no se puede, el navegador.
 *
 * La vuelta llega como enlace (`+native-intent`), menos en el navegador del iPhone, que la da
 * como respuesta.
 */
async function irYVolver(url: string) {
  if (await abrirEnSuApp(urlEnSuApp(url), APP_DE_CLUBPAY).catch(() => false)) return;
  if (Platform.OS === 'android') {
    await abrirEnNavegador(url);
    return;
  }
  const r = await WebBrowser.openAuthSessionAsync(url, 'nexotienda://');
  if (r.type === 'success') await terminarIngreso(r.url);
}

export async function entrar(
  store: { slug: string; name: string },
  clubpayWeb: string,
  volver: string,
) {
  const bytes = await Crypto.getRandomBytesAsync(32);
  const secreto = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const huella = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, secreto, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  const reto = huella.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await anotarEnCurso({ slug: store.slug, tienda: store.name, secreto, volver });
  poner({ avisos: { ...estado.avisos, [store.slug]: undefined } });
  await irYVolver(urlIdentificarse(clubpayWeb, enLaWeb(store.slug, `/app/ingreso?reto=${reto}`)));
}

/** A validar el correo o el celular. Vuelve sin nada: la sesión de acá sigue abierta. */
export async function validar(
  store: { slug: string; name: string },
  clubpayWeb: string,
  paso: Validacion,
  volver: string,
) {
  await anotarEnCurso({ slug: store.slug, tienda: store.name, secreto: '', volver });
  await irYVolver(urlValidar(clubpayWeb, paso, enLaWeb(store.slug, '/app/validado')));
}

let ultimaVuelta: string | null = null;

/**
 * Lo que trajo la vuelta de ClubPay. Devuelve la pantalla de donde se había salido.
 *
 * El ingreso en curso se borra antes de canjear: el código sirve una sola vez, y la misma
 * vuelta puede llegar dos veces.
 */
export async function terminarIngreso(url: string): Promise<string | null> {
  const enCurso = await leerEnCurso();
  if (!enCurso) return ultimaVuelta;
  ultimaVuelta = enCurso.volver;
  await SecureStore.deleteItemAsync(EN_CURSO).catch(() => {});
  const codigo = /[?&]codigo=([A-Za-z0-9_-]+)/.exec(url)?.[1];
  // Sin código volvió sin entrar, o venía de validar algo.
  if (codigo && enCurso.secreto) {
    void canjear(enCurso.slug, enCurso.tienda, { codigo, secreto: enCurso.secreto });
  }
  return enCurso.volver;
}

let ultimoToken: string | null = null;

/**
 * «Ir a la tienda» desde ClubPay: la dirección de siempre del comercio, con el ingreso en `?t=`.
 * Devuelve la pantalla, o `null` si es un enlace común. La tienda se abre igual aunque el ingreso
 * falle: para mirar no hace falta.
 */
export function llegarDeClubPay(url: string): string | null {
  const m = /^https:\/\/([a-z0-9-]+)\.nexotienda\.app\/?\?([^#]*)/i.exec(url);
  if (!m) return null;
  const slug = m[1].toLowerCase();
  const q = new URLSearchParams(m[2]);
  const token = tokenDeClubPay(q.get('t'));
  if (!token) return null;
  // El mismo enlace puede llegar dos veces, y el token sirve una.
  if (token !== ultimoToken) {
    ultimoToken = token;
    void (async () => {
      const store = await api.getStore(slug).catch(() => null);
      await canjear(slug, store?.name ?? slug, { token });
    })();
  }
  return q.get('ir') === 'libreta' ? `/s/${slug}/libreta` : `/s/${slug}`;
}

async function canjear(
  slug: string,
  tienda: string,
  prueba: Parameters<typeof compra.abrirSesion>[1],
) {
  poner({ abriendo: slug });
  try {
    const r = await compra.abrirSesion(slug, prueba);
    await cargadas;
    await SecureStore.setItemAsync(enCaja(slug), r.sesion);
    const abiertas = [
      ...sinEste(slug),
      { slug, tienda, nombre: r.displayName, desde: Date.now(), token: r.sesion },
    ];
    anotar(abiertas);
    poner({ abiertas, avisos: { ...estado.avisos, [slug]: undefined } });
  } catch (err) {
    console.warn('[nexotienda] no se pudo abrir la sesión', err);
    const aviso = err instanceof ApiError && err.status === 401 ? 'vencio' : 'sin_conexion';
    await cargadas;
    // Android puede volver a dar el enlace con que se abrió la app, ya usado. Si la sesión sigue
    // abierta no hay nada que avisar: la pantalla dice de quién es.
    if ('token' in prueba && estado.abiertas.some((x) => x.slug === slug)) return;
    poner({ avisos: { ...estado.avisos, [slug]: aviso } });
  } finally {
    poner({ abriendo: null });
  }
}

const escuchar = (f: () => void) => {
  oyentes.add(f);
  return () => {
    oyentes.delete(f);
  };
};

export const useSesiones = () => useSyncExternalStore(escuchar, () => estado);

export function useSesion(slug: string) {
  const e = useSesiones();
  return {
    lista: e.lista,
    sesion: e.abiertas.find((x) => x.slug === slug) ?? null,
    aviso: e.avisos[slug],
    abriendo: e.abriendo === slug,
  };
}
