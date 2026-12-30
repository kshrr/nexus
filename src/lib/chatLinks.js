/**
 * Links from the advisor into the app.
 *
 * Only pages Nexus actually has can be linked, and only by a plain path: no query,
 * no fragment, no other host. The same rule is applied by the server before a reply is
 * stored (supabase/functions/_shared/chat-context.ts), so a reply can never send a
 * student somewhere unexpected.
 */

/** Matches a page of this app, e.g. /scholarships or /courses/<id>. */
export const APP_PATH =
  /^\/(?:scholarships|courses|careers|recommendations|dashboard|saved|profile|find-your-path|login|register)(?:\/[A-Za-z0-9._~-]+)*\/?$/;

export function isAppPath(value) {
  const path = String(value ?? '').trim();
  return APP_PATH.test(path) && !path.includes('..');
}

/** The pages the advisor can offer as a button, with the words that suggest each. */
const PAGES = [
  {
    to: '/scholarships',
    label: 'Browse scholarships',
    words: /scholarship|biasiswa|funding|sponsor|pinjaman|loan/i,
  },
  {
    to: '/courses',
    label: 'Browse courses',
    words: /\bcourses?\b|universit|diploma|degree|foundation|matriculation|kursus/i,
  },
  { to: '/careers', label: 'Browse careers', words: /\bcareers?\b|job|profession|kerjaya/i },
  {
    to: '/recommendations',
    label: 'Open my recommendations',
    words: /recommend|cadangan|match/i,
  },
  {
    to: '/find-your-path/results',
    label: 'See my interest results',
    words: /holland|riasec|interest (profile|assessment|results)|minat/i,
  },
  {
    to: '/find-your-path/academic',
    label: 'Open academic analysis',
    words: /\bgrades?\b|spm result|exam result|strengths|subject/i,
  },
  { to: '/saved', label: 'Open saved items', words: /\bsaved\b|bookmark/i },
  { to: '/profile', label: 'Edit my profile', words: /\bprofile\b|profil/i },
];

/**
 * Split a reply into text and links. `[label](/path)` to a page of the app becomes a link;
 * `[label](https://…)` is kept as an external link only if the server's filter let it
 * through (it already removed every host outside its allowlist). Anything else stays text.
 *
 * @returns {{ type: 'text', text: string }
 *   | { type: 'app', label: string, to: string }
 *   | { type: 'external', label: string, href: string }}[]
 */
export function splitMessage(text) {
  const out = [];
  const pattern = /\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let match;
  const value = String(text ?? '');
  while ((match = pattern.exec(value))) {
    const [whole, label, target] = match;
    if (match.index > last) out.push({ type: 'text', text: value.slice(last, match.index) });
    if (isAppPath(target)) out.push({ type: 'app', label, to: target });
    else if (/^https:\/\//i.test(target)) out.push({ type: 'external', label, href: target });
    else out.push({ type: 'text', text: label });
    last = match.index + whole.length;
  }
  if (last < value.length) out.push({ type: 'text', text: value.slice(last) });
  return out;
}

/**
 * Buttons to offer under a reply, from what it talks about: at most two, and none for a
 * page the reply already links to.
 *
 * @param {string} text
 * @param {{ signedIn?: boolean }} options  signed-out visitors are not offered pages that
 *   need an account.
 */
export function suggestLinks(text, { signedIn = true } = {}) {
  const value = String(text ?? '');
  const already = new Set(
    splitMessage(value)
      .filter((p) => p.type === 'app')
      .map((p) => p.to)
  );
  const needsAccount = new Set([
    '/recommendations',
    '/find-your-path/results',
    '/find-your-path/academic',
    '/saved',
    '/profile',
  ]);
  return PAGES.filter(
    (page) =>
      page.words.test(value) && !already.has(page.to) && (signedIn || !needsAccount.has(page.to))
  )
    .slice(0, 2)
    .map(({ to, label }) => ({ to, label }));
}
