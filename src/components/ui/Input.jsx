import { forwardRef, useId, useState } from 'react';
import { cn } from '@/lib/cn';

/**
 * Text entry. Always has a real <label for> — no placeholder-as-label anywhere.
 * Validate on blur, never on keystroke (ui-spec §2.2). Error text says what to do.
 *
 * @param {{
 *   label: string, hint?: string, error?: string | null, required?: boolean,
 *   className?: string
 * } & React.InputHTMLAttributes<HTMLInputElement>} props
 */
export const Input = forwardRef(
  ({ label, hint, error, required = false, className, id, type = 'text', ...rest }, ref) => {
    const autoId = useId();
    const inputId = id ?? autoId;
    // Password boxes get a show/hide button so a typo can be checked before submitting.
    const [shown, setShown] = useState(false);
    const isPassword = type === 'password';
    const hintId = hint ? `${inputId}-hint` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;

    return (
      <div className={cn('flex flex-col', className)}>
        <label htmlFor={inputId} className="text-caption font-medium text-ink-700 mb-1.5">
          {label}
          {required && <span className="text-ink-500 font-normal"> · Required</span>}
        </label>
        {hint && (
          <p id={hintId} className="text-body-sm text-ink-500 mb-1.5">
            {hint}
          </p>
        )}
        <div className="relative flex flex-col">
          <input
            ref={ref}
            id={inputId}
            type={isPassword && shown ? 'text' : type}
            required={required}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={cn(hintId, errorId) || undefined}
            className={cn(
              'h-12 rounded-input border bg-surface px-4 text-body text-ink-900',
              'transition-colors duration-120 ease-out-fast',
              'focus:outline-none focus:border-pine-700 focus:ring-[3px] focus:ring-pine-100',
              'disabled:bg-ink-100 disabled:text-ink-500',
              isPassword && 'pr-12',
              error ? 'border-rust-600' : 'border-ink-300'
            )}
            {...rest}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setShown((v) => !v)}
              aria-label={shown ? 'Hide password' : 'Show password'}
              aria-pressed={shown}
              className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-input text-ink-500 hover:text-ink-900 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-pine-100"
            >
              <svg
                viewBox="0 0 24 24"
                width="20"
                height="20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {shown && <path d="M4 4l16 16" />}
              </svg>
            </button>
          )}
        </div>
        {error && (
          <p id={errorId} role="alert" className="mt-1.5 text-body-sm text-rust-600">
            {error}
          </p>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';
export default Input;
