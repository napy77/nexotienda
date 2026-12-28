import { ChefHat, HelpCircle } from 'lucide-react';
import type { Availability } from '@/lib/nexopos/types';
import { availabilityLabel } from '@compartido/disponibilidad';

const TONE: Record<string, string> = {
  ok: 'text-neutral-500',
  warn: 'text-amber-700 font-medium',
  off: 'text-red-700 font-medium',
  unknown: 'text-neutral-500 italic',
};

export function AvailabilityNote({ availability }: { availability: Availability }) {
  const { text, tone } = availabilityLabel(availability);
  return (
    <p className={`mt-0.5 flex items-center gap-1 text-[10px] ${TONE[tone]}`}>
      {availability.policy === 'declared' && <ChefHat className="h-3 w-3" />}
      {availability.policy === 'unknown' && <HelpCircle className="h-3 w-3" />}
      <span>{text}</span>
    </p>
  );
}
