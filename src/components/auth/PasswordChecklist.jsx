import { passwordChecklist } from '@/lib/validation';
import { cn } from '@/lib/cn';

/** The live list of password rules, ticked off as the person types. */
export function PasswordChecklist({ value, className }) {
  return (
    <ul className={cn('space-y-1', className)} aria-label="What your new password needs">
      {passwordChecklist(value).map((rule) => (
        <li
          key={rule.label}
          className={cn('text-body-sm', rule.met ? 'text-pine-700' : 'text-ink-500')}
        >
          <span aria-hidden="true">{rule.met ? '✓' : '○'}</span> {rule.label}
        </li>
      ))}
    </ul>
  );
}

export default PasswordChecklist;
