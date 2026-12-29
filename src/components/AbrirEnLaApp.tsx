import { headers } from 'next/headers';
import { Smartphone } from 'lucide-react';
import { direccion, dondeSeBaja, enlaceAndroid, SIN_APP, telefonoDe } from '@/lib/app';

/**
 * El pase del navegador a la app: abrirla en esta misma página, y abajo dónde instalarla.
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
  const url = direccion(sub, camino);

  return (
    <aside aria-label="La app" className="border-b border-neutral-200 bg-white">
      {apple && telefono !== 'android' && (
        <meta name="apple-itunes-app" content={`app-id=${apple.id}, app-argument=${url}`} />
      )}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3">
        <p className="flex min-w-0 flex-1 items-center gap-2 text-sm text-neutral-700">
          <Smartphone className="h-5 w-5 shrink-0 text-neutral-500" />
          <span>
            <span className="font-semibold text-neutral-900">{nombre}</span> también está en la app
            NexoTienda
          </span>
        </p>
        {telefono === 'android' && (
          <a
            href={enlaceAndroid(url, play ?? `${url}#${SIN_APP}`)}
            className="rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-neutral-700"
          >
            Abrir en la app
          </a>
        )}
        <div className={`flex gap-2 ${telefono ? 'w-full' : ''}`}>
          <Bajar tienda="Google Play" logo={<LogoPlay />} href={play} />
          <Bajar tienda="App Store" logo={<LogoApple />} href={apple?.url ?? null} />
        </div>
        {/* Sin JavaScript: el navegador lo muestra cuando el botón vuelve con `#sin-app`. */}
        <p
          id={SIN_APP}
          className="hidden w-full scroll-mt-40 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 target:block"
        >
          Este teléfono todavía no tiene la app. Mientras tanto podés comprar acá mismo.
        </p>
      </div>
    </aside>
  );
}

function Bajar({
  tienda,
  logo,
  href,
}: {
  tienda: string;
  logo: React.ReactNode;
  /** `null` mientras la app no esté publicada ahí. */
  href: string | null;
}) {
  const clase =
    'flex flex-1 items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2 text-left leading-tight sm:flex-none';
  const adentro = (
    <>
      {logo}
      <span className="whitespace-nowrap">
        <span className="block text-[11px] text-neutral-600">
          {href ? 'Instalala desde' : 'Próximamente en'}
        </span>
        <span className="block text-sm font-bold text-neutral-900">{tienda}</span>
      </span>
    </>
  );
  return href ? (
    <a href={href} className={`${clase} bg-white hover:bg-neutral-50`}>
      {adentro}
    </a>
  ) : (
    <span className={`${clase} bg-neutral-50`}>{adentro}</span>
  );
}

function LogoPlay() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0" aria-hidden="true">
      <path fill="#00a0ff" d="M3.6 1.8 13.8 12 3.6 22.2c-.4-.2-.6-.6-.6-1.1V2.9c0-.5.2-.9.6-1.1z" />
      <path fill="#00c853" d="M3.6 1.8c.4-.2.8-.2 1.2.1l12.4 6.7L13.8 12z" />
      <path fill="#ff3a44" d="M3.6 22.2c.4.2.8.2 1.2-.1l12.4-6.7L13.8 12z" />
      <path fill="#ffd400" d="m17.2 8.6 3.9 2.2c.9.5.9 1.9 0 2.4l-3.9 2.2L13.8 12z" />
    </svg>
  );
}

function LogoApple() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6 shrink-0 text-neutral-900" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"
      />
    </svg>
  );
}
