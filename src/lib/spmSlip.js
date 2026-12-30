/**
 * Read subject grades out of OCR text from an SPM result slip.
 *
 * Pure and conservative: a line counts only when it names a known subject AND
 * carries a readable grade. Nothing is saved from here — the caller puts the
 * results into the grade table for the student to check first.
 *
 * Grades are read from the official descriptor when present ("CEMERLANG
 * TERTINGGI" survives OCR better than "A+"), otherwise from the letter grade
 * that follows the subject name.
 */

/** subjects.code -> names as printed on slips (Malay first) and in English. */
export const SUBJECT_ALIASES = {
  ADD_MATH: ['MATEMATIK TAMBAHAN', 'ADDITIONAL MATHEMATICS'],
  BM: ['BAHASA MELAYU', 'BAHASA MALAYSIA'],
  BI: ['BAHASA INGGERIS', 'ENGLISH'],
  SEJARAH: ['SEJARAH', 'HISTORY'],
  MATH: ['MATEMATIK', 'MATHEMATICS'],
  PHYSICS: ['FIZIK', 'PHYSICS'],
  CHEMISTRY: ['KIMIA', 'CHEMISTRY'],
  BIOLOGY: ['BIOLOGI', 'BIOLOGY'],
  SAINS_KOMP: ['SAINS KOMPUTER', 'COMPUTER SCIENCE'],
  SCIENCE: ['SAINS', 'SCIENCE'],
  PAI: ['PENDIDIKAN ISLAM', 'ISLAMIC EDUCATION'],
  PM: ['PENDIDIKAN MORAL', 'MORAL EDUCATION'],
  GEOGRAFI: ['GEOGRAFI', 'GEOGRAPHY'],
  EKONOMI: ['EKONOMI', 'ECONOMICS'],
  PERNIAGAAN: ['PERNIAGAAN', 'BUSINESS'],
  PRINSIP_AKAUN: ['PRINSIP PERAKAUNAN', 'PRINSIP AKAUN', 'PRINCIPLES OF ACCOUNTING'],
  ICT: ['TEKNOLOGI MAKLUMAT DAN KOMUNIKASI', 'INFORMATION AND COMMUNICATION TECHNOLOGY'],
  REKA_CIPTA: ['REKA CIPTA'],
  PSV: ['PENDIDIKAN SENI VISUAL', 'VISUAL ART EDUCATION'],
  BC: ['BAHASA CINA', 'CHINESE LANGUAGE'],
  BT: ['BAHASA TAMIL', 'TAMIL LANGUAGE'],
  BArab: [
    'AL-LUGHAH AL-ARABIAH AL-MUASIRAH',
    'BAHASA ARAB KOMUNIKASI',
    'BAHASA ARAB TINGGI',
    'BAHASA ARAB',
    'ARABIC LANGUAGE',
  ],
  PJPK: [
    'PENDIDIKAN JASMANI & PENDIDIKAN KESIHATAN',
    'PENDIDIKAN JASMANI DAN KESIHATAN',
    'PENDIDIKAN JASMANI',
    'PJPK',
  ],
  AL_SYARIAH: ['PENDIDIKAN SYARIAH ISLAMIAH', 'PENDIDIKAN SYARIAH ISLAM', 'AL-SYARIAH', 'SYARIAH'],
  USUL_DIN: ['PENDIDIKAN USUL AL-DIN', 'USUL AL-DIN', 'USULUDDIN'],
  TASAWWUR: ['TASAWWUR ISLAM'],
  AL_QURAN_SUNNAH: ['PENDIDIKAN AL-QURAN DAN AS-SUNNAH', 'PENDIDIKAN AL-QURAN & AS-SUNNAH'],
  KESUSASTERAAN_MELAYU: ['KESUSASTERAAN MELAYU KOMUNIKATIF', 'KESUSASTERAAN MELAYU'],
  LITERATURE_ENGLISH: ['LITERATURE IN ENGLISH', 'KESUSASTERAAN INGGERIS'],
};

/** Official SPM grade descriptors, most specific first. */
const DESCRIPTORS = [
  ['CEMERLANG TERTINGGI', 'A+'],
  ['CEMERLANG TINGGI', 'A'],
  ['CEMERLANG', 'A-'],
  ['KEPUJIAN TERTINGGI', 'B+'],
  ['KEPUJIAN TINGGI', 'B'],
  ['KEPUJIAN ATAS', 'C+'],
  ['KEPUJIAN', 'C'],
  ['LULUS ATAS', 'D'],
  ['LULUS', 'E'],
  ['GAGAL', 'G'],
];

const LETTER = /(?:^|[\s:|(])(A\+|A-|B\+|C\+|[ABCDEG])(?=$|[\s|)])/;

function normalise(line) {
  return line
    .toUpperCase()
    .replace(/[‐-―−]/g, '-') // dash variants
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Subject names compare without hyphens, "&" or "AND", so "AL-LUGHAH AL-ARABIAH" and
 * "AL LUGHAH AL ARABIAH", or "JASMANI & PENDIDIKAN" and "JASMANI DAN PENDIDIKAN", match alike.
 * A grade such as "A-" keeps its hyphen: only a hyphen between two letters is removed.
 */
function canon(text) {
  return text
    .replace(/([A-Z])-(?=[A-Z])/g, '$1 ')
    .replace(/&/g, ' DAN ')
    .replace(/\bAND\b/g, 'DAN')
    .replace(/\s+/g, ' ')
    .trim();
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** SPM bands by percentage, used when a report card prints marks but the grade is unreadable. */
export function gradeFromMarks(marks) {
  if (marks > 100 || marks < 0) return null;
  if (marks >= 90) return 'A+';
  if (marks >= 80) return 'A';
  if (marks >= 70) return 'A-';
  if (marks >= 65) return 'B+';
  if (marks >= 60) return 'B';
  if (marks >= 55) return 'C+';
  if (marks >= 50) return 'C';
  if (marks >= 45) return 'D';
  if (marks >= 40) return 'E';
  return 'G';
}

const DIGIT_LOOKALIKE = { S: '5', O: '0', I: '1', L: '1', B: '8', Z: '2' };
const VALID_GRADES = new Set(['A+', 'A', 'A-', 'B+', 'B', 'C+', 'C', 'D', 'E', 'G']);

/**
 * Read what follows a subject name on a report card when OCR has blurred it: "54 CC" (the "+" read
 * as a second C), "47D" (no space), "S6 C+" (a 5 read as S), "2G". The marks, when readable, settle
 * the +/- that OCR tends to drop. Returns null rather than guess when the tail is ambiguous.
 *
 * @param {string} after text after the subject name (already upper-cased and normalised)
 * @returns {string | null}
 */
function readTail(after) {
  const tail = after.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').trim(); // drop tags such as [MA]
  const lead = tail.match(/^[:|\s]*([0-9SOILBZ]{2,3})(?=\s|[A-Z]|$)/);
  const marks = lead
    ? Number([...lead[1]].map((char) => DIGIT_LOOKALIKE[char] ?? char).join(''))
    : null;
  const fromMarks = marks != null && marks <= 100 ? gradeFromMarks(marks) : null;
  const rest = lead ? tail.slice(lead[0].length).trim() : tail;
  const printed = rest.match(/([A-Z]{1,2})\s*([+-])?\s*$/);
  let base = null;
  if (printed) {
    const [, letters] = printed;
    if (letters.length === 1) base = letters;
    else if (letters[0] === letters[1]) base = letters[0];
  }
  if (base && !VALID_GRADES.has(base)) base = null;
  if (base) {
    const signed = printed[2] ? base + printed[2] : null;
    if (signed && VALID_GRADES.has(signed)) return signed;
    return fromMarks && fromMarks[0] === base ? fromMarks : base;
  }
  return fromMarks;
}

const GRADE_ONLY = /^(?:A\+|A-|B\+|C\+|[ABCDEG])$/;
const MARK_ONLY = /^\d{1,3}$/;

/**
 * @param {string} text  raw OCR output
 * @param {{ code: string, name: string }[]} [subjects]  known subjects (only these codes are returned)
 * @returns {{ results: { code: string, grade: string, line: string }[], unread: string[] }}
 */
export function parseSpmSlip(text, subjects = []) {
  const known = subjects.length ? new Set(subjects.map((s) => s.code)) : null;
  const aliases = [];
  for (const [code, names] of Object.entries(SUBJECT_ALIASES)) {
    if (known && !known.has(code)) continue;
    for (const name of names) aliases.push([name, code]);
  }
  for (const s of subjects) {
    if (!SUBJECT_ALIASES[s.code] && s.name) aliases.push([s.name.toUpperCase(), s.code]);
  }
  // Longest name first: "MATEMATIK TAMBAHAN" before "MATEMATIK", "SAINS KOMPUTER" before "SAINS".
  const matchers = aliases
    .map(([name, code]) => [canon(normalise(name)), code])
    .sort((a, b) => b[0].length - a[0].length)
    .map(([name, code]) => [
      name,
      code,
      // Spaces between words are optional, because OCR sometimes glues them ("BAHASAMELAYU").
      new RegExp(`(^|[^A-Z])${name.split(' ').map(escapeRegExp).join('\\s*')}(?![A-Z])`),
    ]);

  const results = [];
  const unread = [];
  const seen = new Set();
  // Report cards are sometimes read column by column: names first, then marks, then grades.
  const waiting = [];
  const looseGrades = [];
  const looseMarks = [];
  const add = (code, grade, line) => {
    if (seen.has(code)) return;
    seen.add(code);
    results.push({ code, grade, line });
  };
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = canon(normalise(raw));
    if (!line) continue;
    const hit = matchers.find(([, , pattern]) => pattern.test(line));
    if (!hit) {
      const tokens = line.split(' ');
      if (tokens.every((token) => GRADE_ONLY.test(token))) looseGrades.push(...tokens);
      else if (tokens.every((token) => MARK_ONLY.test(token)))
        looseMarks.push(...tokens.map(Number));
      continue;
    }
    const [, code, pattern] = hit;
    const found = pattern.exec(line);
    const after = line.slice(found.index + found[0].length);
    const descriptor = DESCRIPTORS.find(([word]) => after.includes(word));
    const letter = after.match(LETTER);
    // A report card prints "75 A-". A cleanly printed letter is used as it is; a garbled tail
    // ("54 CC", "47D", "S6 C") is read from its marks and letter together.
    const tail = readTail(after);
    // A bare letter ("A") is refined by readable marks ("70" means A-), which OCR keeps better.
    const refined =
      letter && tail && !/[+-]/.test(letter[1]) && tail[0] === letter[1][0] ? tail : letter?.[1];
    const grade = descriptor ? descriptor[1] : (refined ?? tail);
    if (!grade) {
      if (!seen.has(code)) waiting.push({ code, raw: raw.trim() });
      continue;
    }
    add(code, grade, raw.trim());
  }
  // Subjects whose grades were read as separate columns: pair them up in order, only when the
  // counts agree, so a misaligned column can never put a grade on the wrong subject.
  const pending = waiting.filter((item) => !seen.has(item.code));
  const columns = looseGrades.length === pending.length ? looseGrades : null;
  const marksColumn = looseMarks.length === pending.length ? looseMarks.map(gradeFromMarks) : null;
  const paired = columns ?? marksColumn;
  pending.forEach((item, index) => {
    if (paired?.[index]) add(item.code, paired[index], item.raw);
    else unread.push(item.raw);
  });
  return { results, unread };
}
