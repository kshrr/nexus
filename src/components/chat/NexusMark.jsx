import { cn } from '@/lib/cn';
import nexusN from '@/assets/brand/nexus-n.webp';

/** The Nexus N, used as the advisor's mark wherever it speaks. It is the brand, not a persona. */
export function NexusMark({ className }) {
  return (
    <span className={cn('nx-mark', className)} aria-hidden="true">
      <img src={nexusN} alt="" />
    </span>
  );
}

export default NexusMark;
