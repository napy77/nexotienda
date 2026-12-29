import { headers } from 'next/headers';
import { Smartphone } from 'lucide-react';
import { direccion, dondeSeBaja, enlaceAndroid, telefonoDe } from '@/lib/app';

/**
 * El pase del navegador a la app: abrirla en esta misma página, o instalarla.
 *
 * Va en las páginas que se comparten, no en el carrito ni en el pago: el carrito del navegador
 * no se pasa a la app, y ahí haría perder la compra.
 *
 * En iPhone el que la abre es el cartel del propio Safari (`apple-itunes-app`): es el único que
 * sabe si está instalada. Un botón nuestro daría un error a quien no la tiene.
 */
export async function AbrirEnLaApp({
  sub,
  camino,
  nombre,
}: {
  sub: string;
  /** El camino de esta página en su subdominio, con su búsqueda. */
  camino: string;
  nombre: string;
}) {
  const { play, apple } = dondeSeBaja();
  const telefono = telefonoDe((await headers()).get('user-agent') ?? '');
  const conPlay = telefono !== 'iphone' ? play : null;
  const conApple = telefono !== 'android' ? apple : null;
  if (!conPlay && !conApple) return null;

  const url = direccion(sub, camino);
  const bajar =
    'inline-flex items-center rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-semibold text-neutral-800 hover:bg-neutral-50';
  return (
    <aside aria-label="La app" className="border-b border-neutral-200 bg-white">
      {conApple && (
        <meta name="apple-itunes-app" content={`app-id=${conApple.id}, app-argument=${url}`} />
      )}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-sm text-neutral-700">
          <Smartphone className="h-5 w-5 shrink-0 text-neutral-500" />
          <span>
            <span className="font-semibold text-neutral-900">{nombre}</span> también está en la app
            NexoTienda
          </span>
        </p>
        {telefono === 'android' && conPlay && (
          <a
            href={enlaceAndroid(url, conPlay)}
            className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-neutral-700"
          >
            Abrir en la app
          </a>
        )}
        <div className={`flex flex-wrap items-center gap-2 ${telefono ? 'w-full' : ''}`}>
          {telefono && <span className="text-xs text-neutral-500">¿No la tenés?</span>}
          {conPlay && (
            <a href={conPlay} className={bajar}>
              Bajala de Google Play
            </a>
          )}
          {conApple && (
            <a href={conApple.url} className={bajar}>
              Bajala de la App Store
            </a>
          )}
        </div>
      </div>
    </aside>
  );
}
