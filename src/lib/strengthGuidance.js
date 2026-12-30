/**
 * Plain-language help for reading the academic page: what a strong subject can lead towards, and
 * how to say who is strong and who needs work in one sentence.
 *
 * The fields are broad directions to explore, not entry requirements; each course states its own.
 */

/** Subject domain (see the `subjects` table) → the kind of courses it often leads towards. */
export const DOMAIN_FIELDS = {
  mathematics: 'engineering, computing, finance and science courses',
  science: 'science, health and engineering courses',
  technical: 'computing and technology courses',
  languages: 'education, communication and law courses',
  humanities: 'law, education and social science courses',
  commerce: 'business, accounting and finance courses',
  arts: 'design and creative courses',
  religious: 'Islamic studies and education courses',
};

/** @param {string | null | undefined} domain @returns {string | null} */
export function fieldsFor(domain) {
  return (domain && DOMAIN_FIELDS[domain]) || null;
}

/** "A", "A and B", "A, B and C". @param {string[]} items */
export function joinNames(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/**
 * One sentence about the student's strongest and weakest subjects.
 * @param {{ name: string, strength: 'strong' | 'average' | 'weak' }[]} strengths
 */
export function strengthSentence(strengths) {
  if (!strengths.length) return 'Add your grades to see your strongest subjects.';
  const strong = strengths.filter((s) => s.strength === 'strong').map((s) => s.name);
  const weak = strengths.filter((s) => s.strength === 'weak').map((s) => s.name);
  const lead = strong.length
    ? `Strongest in ${joinNames(strong.slice(0, 3))}.`
    : 'No subject has reached the Strong band yet. Your interests still offer pathways to explore.';
  return weak.length ? `${lead} Room to grow in ${joinNames(weak)}.` : lead;
}
