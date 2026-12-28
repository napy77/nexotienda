import type { Store } from './nexopos/types';

/** Cómo se habla con el comercio: WhatsApp si lo cargó, si no el teléfono. */
export function contactoDe(
  store: Pick<Store, 'phone' | 'whatsapp'>,
): { href: string; esWhatsapp: boolean } | null {
  const wa = store.whatsapp?.replace(/\D/g, '');
  if (wa) return { href: `https://wa.me/54${wa}`, esWhatsapp: true };
  return store.phone ? { href: `tel:${store.phone}`, esWhatsapp: false } : null;
}
