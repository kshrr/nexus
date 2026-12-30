import { useEffect, useId, useRef, useState } from 'react';

/**
 * A small (?) that explains something on hover, keyboard focus or tap. Escape closes it.
 * The explanation is also the button's description, so screen readers get it too.
 *
 * `align="start"` opens it towards the right (for a tip near the left edge of the page) and
 * `wide` makes room for a longer explanation.
 */
export function InfoTip({ label, children, align = 'end', wide = false }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [quiet, setQuiet] = useState(false); // closed by a click: ignore hover until the pointer leaves
  const root = useRef(null);
  // Tapping anywhere else closes it, including where a button does not take focus on click.
  useEffect(() => {
    if (!open) return undefined;
    const away = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  return (
    <span
      ref={root}
      className={`rail-tip${open ? ' is-open' : ''}${quiet ? ' is-quiet' : ''}${align === 'start' ? ' is-align-start' : ''}${wide ? ' is-wide' : ''}`}
      onMouseLeave={() => setQuiet(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') setOpen(false);
      }}
    >
      <button
        type="button"
        className="rail-tip-button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={id}
        onClick={() => {
          setQuiet(open);
          setOpen(!open);
        }}
        onBlur={() => setOpen(false)}
      >
        ?
      </button>
      <span id={id} role="tooltip" className="rail-tip-pop">
        {children}
      </span>
    </span>
  );
}

export default InfoTip;
