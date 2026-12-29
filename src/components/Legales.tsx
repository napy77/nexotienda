import { ELIMINAR_CUENTA, PRIVACIDAD } from '@compartido/legales';

/** Al pie de todas las páginas. */
export function Legales() {
  return (
    <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-500">
      <a className="underline hover:text-neutral-800" href={PRIVACIDAD}>
        Privacidad
      </a>
      <a className="underline hover:text-neutral-800" href={ELIMINAR_CUENTA}>
        Eliminar mi cuenta de ClubPay
      </a>
    </p>
  );
}
