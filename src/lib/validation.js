/**
 * Client-side form validation helpers (UX feedback only — never trusted;
 * enforcement is server-side per architecture.md §1.2).
 *
 * Password policy: min 8 chars with an uppercase letter, a lowercase letter, a number and a
 * special character (architecture.md §5.1 / D-36, tightened in December 2026).
 */

/** @param {string} value @returns {string | null} error message or null */
export function validateEmail(value) {
  const v = value.trim();
  if (!v) return 'Enter your email address.';
  // Intentionally permissive; the real check is the verification email.
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) {
    return 'Enter an email address like name@example.com';
  }
  return null;
}

/** @param {string} value @returns {string | null} */
export function validatePassword(value) {
  if (!value) return 'Enter a password.';
  const missing = passwordChecklist(value).filter((rule) => !rule.met);
  if (!missing.length) return null;
  if (value.length < 8) return 'Use at least 8 characters.';
  return (
    'Add ' +
    missing
      .map((rule) => rule.need)
      .join(', ')
      .replace(/, ([^,]*)$/, ' and $1') +
    '.'
  );
}

/** @param {string} value @returns {string | null} */
export function validateFullName(value) {
  const v = value.trim();
  if (!v) return 'Enter your full name.';
  if (v.length > 120) return 'That name is too long.';
  return null;
}

/** @param {string} value @returns {string | null} */
export function validateNickname(value) {
  const v = value.trim();
  if (!v) return 'Tell us what to call you.';
  if (v.length > 40) return 'Keep it to 40 characters or fewer.';
  return null;
}

/**
 * Live password requirement checklist (ui-spec §3.2: "a hint is actionable, a meter is
 * judgemental"). `need` finishes the sentence "Add ..." in validatePassword.
 * @param {string} value
 * @returns {{ label: string, need: string, met: boolean }[]}
 */
export function passwordChecklist(value) {
  return [
    { label: 'At least 8 characters', need: 'at least 8 characters', met: value.length >= 8 },
    { label: 'An uppercase letter (A-Z)', need: 'an uppercase letter', met: /[A-Z]/.test(value) },
    { label: 'A lowercase letter (a-z)', need: 'a lowercase letter', met: /[a-z]/.test(value) },
    { label: 'A number (0-9)', need: 'a number', met: /[0-9]/.test(value) },
    {
      label: 'A special character (! @ # $ ...)',
      need: 'a special character',
      met: /[^A-Za-z0-9\s]/.test(value),
    },
  ];
}

/**
 * Year of birth is optional. A blank value is fine; anything else must be a plausible year.
 * @param {string | number | null | undefined} value @returns {string | null}
 */
export function validateBirthYear(value, now = new Date()) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  if (!/^\d{4}$/.test(text)) return 'Enter a four-digit year, like 2008.';
  const year = Number(text);
  if (year < 1950 || year > now.getFullYear() - 10) return 'Enter the year you were born.';
  return null;
}
