'use client';

import { UserCheck } from 'lucide-react';
import { urlIdentificarse } from '@/lib/identidad';

/** Va a ClubPay a entrar o crear la cuenta, y vuelve a la pantalla de donde salió. */
export function EntrarConClubPay({ clubpayWeb }: { clubpayWeb: string }) {
  return (
    <button
      onClick={() =>
        window.location.assign(
          urlIdentificarse(clubpayWeb, `${window.location.origin}${window.location.pathname}`),
        )
      }
      className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-blue-700"
    >
      <UserCheck className="h-4 w-4" />
      Entrar con ClubPay
    </button>
  );
}
