// Turns scraped entry-requirement text into readable blocks.
//
// University pages and PDFs arrive with hard line wraps, one word per line,
// stand-alone "dan / atau / OR" lines and repeated boilerplate. The wording is
// kept as published (it is the official requirement); only the layout changes,
// plus short English labels for route names and section headings.

const CONNECTORS = { and: 'and', or: 'or', dan: 'and', atau: 'or', serta: 'and', 'and/or': 'or' };
const BULLET = /^\s*(?:[•●·▪◦‣*–-]|\(?[a-z]\)|\(?[ivx]+\))\s+/i;
const NUMBERED = /^\s*\d{1,2}[.)]\s+/;
// Sentences that only tell the reader to check elsewhere; the page already says so once.
const BOILERPLATE = [
  /all information is subject to change/i,
  /readers are responsible/i,
  /entry requirements serve as a guideline/i,
  /^\*?note\s*:?\s*$/i,
  /for (?:more|further) (?:information|details)/i,
  /please (?:refer|visit)/i,
  /visit (?:here|our)/i,
];
// A line ending in one of these words continues on the next line.
const OPEN_ENDING =
  /(?:\b(?:at least|least|in|of|the|a|an|with|minimum|any|for|to|from|by|on|at|dalam|pada|mata|untuk|dengan|bagi|daripada|di|ke|yang|sekurang-kurangnya)|[,/(&-])$/i;

function connectorOf(line) {
  return (
    CONNECTORS[
      line
        .trim()
        .replace(/[;,.:]$/, '')
        .toLowerCase()
    ] ?? null
  );
}

/**
 * Remove only the boilerplate sentences from a line, so a real requirement that
 * ends with "For more information, please visit …" is kept.
 */
function stripBoilerplate(line) {
  if (!BOILERPLATE.some((pattern) => pattern.test(line))) return line;
  return line
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence && !BOILERPLATE.some((pattern) => pattern.test(sentence)))
    .join(' ');
}

/** Rejoin lines that a PDF or web page wrapped in the middle of a sentence. */
function joinWrappedLines(lines) {
  // Text copied from a PDF is wrapped at a fixed width: a long line without closing
  // punctuation is then the first half of a sentence even when the next starts in capitals.
  const widest = Math.max(0, ...lines.map((line) => line.length));
  const pdfWrapped = widest >= 30 && widest <= 110;
  const out = [];
  for (const raw of lines) {
    const bullet = BULLET.test(raw);
    const line = raw.replace(BULLET, '').trim();
    const prev = out[out.length - 1];
    const startsLower = /^[a-z(]/.test(line);
    const canJoin =
      prev &&
      !bullet &&
      !connectorOf(line) &&
      !connectorOf(prev.text) &&
      !/[.;:!?]$/.test(prev.text) &&
      (startsLower ||
        OPEN_ENDING.test(prev.text) ||
        (pdfWrapped && prev.rawLength >= widest * 0.75));
    if (canJoin) {
      prev.text = prev.text.endsWith('-') ? prev.text + line : `${prev.text} ${line}`;
      prev.rawLength = raw.length;
    } else {
      out.push({ text: line, bullet, rawLength: raw.length });
    }
  }
  return out;
}

/**
 * Move a trailing "…; OR" / "…, and" onto its own connector line. Runs before lines
 * are rejoined, and only after ";" or "," so a wrapped "… and" mid-sentence is kept.
 */
function splitTrailingConnectors(lines) {
  const out = [];
  for (const line of lines) {
    const match = line.match(/^(.*\S)\s*[;,]\s*(and|or|dan|atau)$/i);
    if (match && match[1].length > 20) out.push(match[1], match[2]);
    else out.push(line);
  }
  return out;
}

const isShortItem = (text) => text.length <= 140 && !/[.;]$/.test(text);

/**
 * @returns {Array<
 *   | { type: 'text', text: string }
 *   | { type: 'connector', word: 'and' | 'or', text: string }  // text as published, e.g. "atau"
 *   | { type: 'list', lead: string | null, items: string[] }
 *   | { type: 'pairs', items: { label: string, value: string }[] }
 * >}
 */
export function formatRequirementText(text) {
  if (typeof text !== 'string') return [];
  const rawLines = text
    .split(/\r?\n/)
    .map((line) => stripBoilerplate(line.replace(/\s+/g, ' ').trim()))
    .filter(Boolean)
    .map((line) => line.replace(NUMBERED, '• '));
  const lines = joinWrappedLines(splitTrailingConnectors(rawLines));

  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    const { text: line, bullet } = lines[i];
    const word = connectorOf(line);
    if (word) {
      // Every "dan / atau / AND / OR" is kept exactly as published: it tells the
      // student whether a condition is required as well or is an alternative.
      blocks.push({ type: 'connector', word, text: line.replace(/[;,.:]$/, '').trim() });
      continue;
    }
    if (line.endsWith(':')) {
      const items = [];
      let j = i + 1;
      while (
        j < lines.length &&
        !connectorOf(lines[j].text) &&
        !lines[j].text.endsWith(':') &&
        (lines[j].bullet || isShortItem(lines[j].text))
      )
        items.push(lines[j++].text.replace(/[;,]$/, ''));
      const lead = line.replace(/:$/, '').trim();
      const nextIsLead = j >= lines.length || lines[j].text.endsWith(':');
      if (items.length === 1 && lead.length <= 40 && nextIsLead) {
        const last = blocks[blocks.length - 1];
        const pair = { label: lead, value: items[0] };
        if (last?.type === 'pairs') last.items.push(pair);
        else blocks.push({ type: 'pairs', items: [pair] });
      } else if (items.length) {
        blocks.push({ type: 'list', lead, items });
      } else {
        blocks.push({ type: 'text', text: line });
      }
      i = j - 1;
      continue;
    }
    if (bullet) {
      const last = blocks[blocks.length - 1];
      const item = line.replace(/[;,]$/, '');
      if (last?.type === 'list' && last.bullets) last.items.push(item);
      else blocks.push({ type: 'list', lead: null, items: [item], bullets: true });
      continue;
    }
    blocks.push({ type: 'text', text: line });
  }
  return blocks.map(({ bullets: _bullets, ...block }) => block);
}

export function isNotOffered(text) {
  return typeof text === 'string' && /^\s*not offered\.?\s*$/i.test(text);
}

const LABELS = [
  [/^lepasan\s+/i, ''],
  [/\s+(?:holders?|category)$/i, ''],
  [/^syarat am universiti$/i, 'University general requirements'],
  [/^keperluan khas program$/i, 'Programme requirements'],
  [/^setaraf$/i, 'Equivalent'],
  [/\bsetaraf\b/gi, 'Equivalent'],
  [/\bmatrikulasi\b/gi, 'Matriculation'],
  [/\basasi\b/gi, 'Foundation'],
  [/\bkelayakan\b/gi, 'Qualification'],
];

function titleCase(value) {
  // Only shouty multi-word labels ("SIJIL PELAJARAN MALAYSIA (SPM)"); "MUFY" stays.
  if (value !== value.toUpperCase() || !/[A-Z]{4,}\s+[A-Z]{4,}/.test(value)) return value;
  return value
    .toLowerCase()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .replace(/\((\w+)\)/g, (_, inner) => `(${inner.toUpperCase()})`)
    .replace(/\b(Spm|Stpm|Stam|Uec|Muet|Ielts|Toefl|Ib|Gce|Cgpa|Ipts|Kpm|Dvm|Apel)\b/g, (m) =>
      m.toUpperCase()
    );
}

/** Short English label for a route or heading, e.g. "Lepasan STPM" → "STPM". */
export function cleanRequirementLabel(label) {
  if (typeof label !== 'string') return '';
  let out = label
    .replace(/\s+/g, ' ')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/[;,:]+$/, '')
    .trim();
  for (const [pattern, replacement] of LABELS) out = out.replace(pattern, replacement);
  return titleCase(out.trim()) || 'General';
}

const SUBJECTS = [
  [
    'Additional Mathematics',
    /additional mathematics|matematik tambahan|add(?:itional)?\.? maths?/i,
  ],
  ['Mathematics', /\bmathematics\b|\bmatematik\b|\bmaths?\b/i],
  ['Physics', /\bphysics\b|\bfizik\b/i],
  ['Chemistry', /\bchemistry\b|\bkimia\b/i],
  ['Biology', /\bbiology\b|\bbiologi\b/i],
  ['English', /\benglish\b|bahasa inggeris/i],
  ['Bahasa Melayu', /bahasa melayu|bahasa malaysia/i],
  ['Sejarah', /\bsejarah\b|\bhistory\b/i],
  ['Arabic', /\barabic\b|bahasa arab/i],
];

/**
 * Key facts for a route, pulled from the published text:
 * minimum CGPA, English test bands, SPM credits, subjects named, interviews.
 * @returns {{ kind: string, label: string }[]}
 */
export function requirementHighlights(texts) {
  const all = (Array.isArray(texts) ? texts : [texts])
    .filter((t) => typeof t === 'string')
    .join('\n');
  if (!all.trim()) return [];
  const facts = [];
  const add = (kind, label) => {
    if (!facts.some((fact) => fact.label === label)) facts.push({ kind, label });
  };

  const cgpa = all.match(
    /(?:CGPA|PNGK|CPA)[^\d\n]{0,20}(\d\.\d{1,2})|(\d\.\d{2})\s*(?:CGPA|PNGK)/i
  );
  if (cgpa) add('grade', `Min. CGPA ${cgpa[1] ?? cgpa[2]}`);
  const muet =
    all.match(/MUET[^\n]{0,40}?Band\s*(\d(?:\.\d)?)/i) ??
    all.match(/Band\s*(\d(?:\.\d)?)[^\n]{0,60}?(?:MUET|Malaysian University English Test)/i) ??
    all.match(
      /(?:Tahap|Band)\s*(\d(?:\.\d)?)\s*\)?\s*(?:dalam|in)\s*(?:the\s*)?(?:MUET|Malaysian University English Test)/i
    );
  if (muet) add('english', `MUET Band ${muet[1]}`);
  const ielts = all.match(/IELTS[^\d\n]{0,30}(\d(?:\.\d)?)/i);
  if (ielts) add('english', `IELTS ${ielts[1]}`);
  const credits = all.match(/(\d+)\s*(?:credits?|kepujian)/i);
  if (credits && Number(credits[1]) <= 10) add('credits', `${credits[1]} SPM credits`);
  // English tests are not the English subject.
  const subjectText = all.replace(
    /malaysian university english test|english language (?:testing|test|competency|requirements?)/gi,
    ''
  );
  for (const [name, pattern] of SUBJECTS) {
    if (pattern.test(subjectText)) {
      if (name === 'Mathematics' && facts.some((f) => f.label === 'Additional Mathematics')) {
        // "Additional Mathematics" also matches "Mathematics"; keep both only when plain Mathematics appears on its own.
        if (!/(?<!additional\s)\bmathematics\b|\bmatematik\b(?!\s+tambahan)/i.test(subjectText))
          continue;
      }
      add('subject', name);
    }
  }
  if (/\binterview\b|temu ?duga/i.test(all)) add('other', 'Interview');
  if (/colou?r[- ]?blind|buta warna/i.test(all)) add('other', 'No colour blindness');
  if (/malaysian citizen|warganegara malaysia/i.test(all)) add('other', 'Malaysian citizens');
  return facts;
}

const SENTENCE_START =
  /^(?:a|an|the|obtain(?:ed)?|pass(?:ed)?|possess|hold|have|must|minimum|at least|candidates?|students?|malaysian|mendapat|lulus|memiliki|memenuhi|telah|bagi|calon)\b/i;

/** A short subject line ("English", "Physics / Chemistry") belongs under the condition above it. */
function isSubItem(text) {
  if (SENTENCE_START.test(text) || /[.;:]$/.test(text)) return false;
  const words = text.split(/\s+/).length;
  return text.includes(' / ') ? words <= 40 : words <= 3;
}

/**
 * Group consecutive plain lines into one bullet list, nesting short subject lines
 * under the condition before them. Connector pills (and/or/dan/atau) stay between
 * groups, and a single line stays a plain paragraph.
 */
export function groupBullets(blocks) {
  const out = [];
  let run = [];
  const flush = () => {
    if (run.length === 1) out.push(run[0]);
    else if (run.length) {
      const items = [];
      for (const block of run) {
        const text = block.text.replace(/\s*[;,]$/, '');
        const last = items[items.length - 1];
        if (last && isSubItem(text)) last.sub.push(text);
        else items.push({ text, sub: [] });
      }
      out.push({ type: 'bullets', items });
    }
    run = [];
  };
  for (const block of blocks) {
    if (block.type === 'text') run.push(block);
    else {
      flush();
      out.push(block);
    }
  }
  flush();
  return out;
}
