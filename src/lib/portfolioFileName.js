const BANNED = ['\\', '/', ':', '*', '?', '"', '<', '>', '|'];

/**
 * The saved file's name: "Nexus Ahmad Portfolio.pdf". It uses what the student likes to be called
 * (nickname) and otherwise the first word of their full name, so a long name stays short.
 * Characters Windows and macOS do not allow in file names are dropped.
 *
 * @param {{ nickname?: string | null, full_name?: string | null } | null | undefined} profile
 */
export function portfolioFileName(profile) {
  const clean = (text) =>
    Array.from(String(text ?? ''))
      .filter((ch) => ch.charCodeAt(0) >= 32 && !BANNED.includes(ch))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
  const name = clean(profile?.nickname) || clean(profile?.full_name).split(' ')[0];
  return name ? `Nexus ${name} Portfolio.pdf` : 'Nexus Portfolio.pdf';
}
