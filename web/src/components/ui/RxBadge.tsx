import { Pill } from 'lucide-react';
import { cn } from '@/lib/utils';

/** "Rx" pill marking prescription-only products. */
export function RxBadge({
  className,
  filled,
}: {
  className?: string;
  /** Solid background (for overlaying images); otherwise translucent. */
  filled?: boolean;
}) {
  return (
    <span
      title="Prescription required"
      className={cn(
        'inline-flex items-center gap-1 rounded-full border border-destructive/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-destructive',
        filled
          ? 'bg-card/95 shadow-sm backdrop-blur'
          : 'bg-destructive/10',
        className,
      )}
    >
      <Pill className="h-3 w-3" />
      Rx
    </span>
  );
}