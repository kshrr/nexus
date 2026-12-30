/**
 * Course fit: does a course match the student's interests, and do their results look strong
 * enough to enter it? Both halves are plain rules, no model.
 *
 *   interest  — how closely the student's Holland Code overlaps the typical interest profile of the
 *               course's field (FIELD_PROFILE below);
 *   academic  — whether the student's weighted subject averages meet general entry guidance for the
 *               field (FIELD_REQUIREMENTS) and the credit count the level of study usually asks for.
 *
 * A course is suggested only when the interest half is met and the academic half is met or close.
 * Every check is returned as a reason (met / not met) so the student can see exactly why.
 *
 * Both tables are Nexus's own guide, not an official classification and not a course's actual
 * entry rules. Each course's own requirements are shown on its page and must be checked there.
 */
import { careerCourseLinks, courseMatchesCareer } from './career-course-links.ts';
import type {
  CatalogCareer,
  CatalogCourse,
  Reason,
  Recommendation,
  StudentFacts,
} from './rules.ts';

export const COURSE_FIT_RULE_ID = 'COURSE-FIT';
export const COURSE_FIT_LIMIT = 12;
export const COURSE_FIT_PER_FIELD = 3;

/** Grade points at or above which a subject counts as a credit (C and better). */
export const CREDIT_POINTS = 3;
const LETTERS = ['G', 'E', 'D', 'C', 'C+', 'B', 'B+', 'A-', 'A', 'A+']; // index = points 0..9

/** Typical RIASEC profile of each catalogue course field, strongest letter first. */
export const FIELD_PROFILE: Record<string, string> = {
  Engineering: 'RIC',
  'Built Environment': 'RIE',
  Architecture: 'AIR',
  'Computer Science': 'ICR',
  'Data Science': 'ICR',
  Science: 'IRC',
  'Biomedical Science': 'IRS',
  Medicine: 'ISR',
  Dentistry: 'ISR',
  Pharmacy: 'ISC',
  Nursing: 'SIC',
  'Business and Economics': 'ECI',
  Accounting: 'CEI',
  Law: 'ESI',
  Education: 'SAE',
  'Communication and Media': 'AEI',
  'Creative Arts': 'AER',
  Design: 'AER',
  'Arts and Social Sciences': 'SAI',
  'Languages and Linguistics': 'AIS',
  'Islamic Studies': 'SIC',
  'Malay Studies': 'ASI',
  Counselling: 'SAI',
  'Sports and Exercise Sciences': 'RSI',
};

interface SubjectNeed {
  /** Any one of these subjects can meet the need; the student's best one is used. */
  any: string[];
  /** Weighted average points needed (A+ 9 … C 3). Lowered by one for diplomas. */
  min: number;
  label: string;
}

/** General entry guidance by field. A field not listed here needs only the credit count. */
export const FIELD_REQUIREMENTS: Record<string, SubjectNeed[]> = {
  Engineering: [
    { any: ['MATH'], min: 5, label: 'Mathematics' },
    {
      any: ['PHYSICS', 'ADD_MATH', 'CHEMISTRY'],
      min: 4,
      label: 'Physics, Additional Mathematics or Chemistry',
    },
  ],
  'Built Environment': [{ any: ['MATH'], min: 4, label: 'Mathematics' }],
  Architecture: [{ any: ['MATH'], min: 4, label: 'Mathematics' }],
  'Computer Science': [{ any: ['MATH'], min: 4, label: 'Mathematics' }],
  'Data Science': [{ any: ['MATH'], min: 5, label: 'Mathematics' }],
  Science: [
    { any: ['PHYSICS', 'CHEMISTRY', 'BIOLOGY', 'SCIENCE'], min: 4, label: 'a science subject' },
  ],
  'Biomedical Science': [
    { any: ['BIOLOGY'], min: 4, label: 'Biology' },
    { any: ['CHEMISTRY'], min: 4, label: 'Chemistry' },
  ],
  Medicine: [
    { any: ['BIOLOGY'], min: 7, label: 'Biology' },
    { any: ['CHEMISTRY'], min: 7, label: 'Chemistry' },
  ],
  Dentistry: [
    { any: ['BIOLOGY'], min: 7, label: 'Biology' },
    { any: ['CHEMISTRY'], min: 7, label: 'Chemistry' },
  ],
  Pharmacy: [
    { any: ['CHEMISTRY'], min: 6, label: 'Chemistry' },
    { any: ['BIOLOGY'], min: 5, label: 'Biology' },
  ],
  Nursing: [{ any: ['BIOLOGY', 'SCIENCE'], min: 4, label: 'Biology or Science' }],
  'Business and Economics': [{ any: ['MATH'], min: 3, label: 'Mathematics' }],
  Accounting: [{ any: ['MATH'], min: 4, label: 'Mathematics' }],
  Law: [{ any: ['BI'], min: 4, label: 'English' }],
  Education: [{ any: ['BM'], min: 4, label: 'Bahasa Melayu' }],
  'Communication and Media': [{ any: ['BI'], min: 4, label: 'English' }],
  'Languages and Linguistics': [{ any: ['BI', 'BM'], min: 4, label: 'English or Bahasa Melayu' }],
  'Islamic Studies': [{ any: ['PAI'], min: 4, label: 'Pendidikan Islam' }],
  'Malay Studies': [{ any: ['BM'], min: 4, label: 'Bahasa Melayu' }],
  Counselling: [{ any: ['BM'], min: 3, label: 'Bahasa Melayu' }],
  'Sports and Exercise Sciences': [
    { any: ['BIOLOGY', 'SCIENCE'], min: 3, label: 'Biology or Science' },
  ],
};

const POSITION_WEIGHT = [3, 2, 1];

/**
 * How closely the student's top three letters line up with a field's profile, 0 to 1. A shared
 * letter counts more when it sits high in both lists; the same three letters in the same order
 * score 1.
 */
export function interestOverlap(
  hollandCode: string,
  profile: string
): {
  score: number;
  shared: string[];
} {
  const mine = hollandCode.toUpperCase().slice(0, 3).split('');
  const theirs = profile.split('');
  let total = 0;
  let best = 0;
  const shared: string[] = [];
  theirs.forEach((letter, index) => {
    best += POSITION_WEIGHT[index] * POSITION_WEIGHT[index];
    const at = mine.indexOf(letter);
    if (at !== -1) {
      total += POSITION_WEIGHT[index] * POSITION_WEIGHT[at];
      shared.push(letter);
    }
  });
  return { score: best ? total / best : 0, shared };
}

const grade = (points: number) => LETTERS[Math.max(0, Math.min(9, Math.round(points)))];

/** What was checked for a course, kept so a career can show it in its own short wording. */
interface FitDetail {
  shared: string[];
  /** Null when the student has no results yet. */
  subjects: { name: string; value: number | null; min: number; ok: boolean }[] | null;
}

interface Candidate {
  course: CatalogCourse;
  score: number;
  satisfied: number;
  reasons: Reason[];
  detail: FitDetail;
}

const LETTER_NAMES: Record<string, string> = {
  R: 'Realistic',
  I: 'Investigative',
  A: 'Artistic',
  S: 'Social',
  E: 'Enterprising',
  C: 'Conventional',
};

function evaluate(facts: StudentFacts, course: CatalogCourse): Candidate | null {
  const profile = FIELD_PROFILE[course.field_of_study];
  if (!profile) return null;
  const interest = interestOverlap(facts.hollandCode, profile);
  if (interest.shared.length === 0 || interest.score < 0.2) return null;

  const reasons: Reason[] = [
    {
      condition: 'riasec_letter',
      satisfied: true,
      text: `Interests: you share ${interest.shared.join(' and ')} with ${course.field_of_study} (${profile.split('').join(' ')})`,
    },
  ];

  const points = facts.subjectPoints ?? {};
  const names = facts.subjectNames ?? {};
  const known = Object.keys(points).length > 0;
  let academic = 0.5; // unknown until results are added
  let satisfied = 1;
  let subjects: FitDetail['subjects'] = null;

  if (known) {
    const diploma = course.pathway_type === 'diploma';
    const creditsNeeded = diploma ? 3 : 5;
    const credits = Object.values(points).filter((p) => p >= CREDIT_POINTS).length;
    const creditOk = credits >= creditsNeeded;
    const needs = FIELD_REQUIREMENTS[course.field_of_study] ?? [];
    const results = needs.map((need) => {
      const min = Math.max(CREDIT_POINTS, need.min - (diploma ? 1 : 0));
      const best = need.any
        .filter((code) => points[code] != null)
        .map((code) => ({ code, value: points[code] }))
        .sort((a, b) => b.value - a.value)[0];
      return { need, min, best, ok: Boolean(best && best.value >= min) };
    });

    reasons.push({
      condition: 'education_level',
      satisfied: creditOk,
      text: `${creditsNeeded} credits at C or better: you have ${credits}`,
    });
    for (const result of results) {
      const subject = result.best
        ? (names[result.best.code] ?? result.best.code)
        : result.need.label;
      reasons.push({
        condition: 'subject_strength',
        satisfied: result.ok,
        text: result.best
          ? `${subject}: ${grade(result.best.value)} (aim for ${grade(result.min)} or better)`
          : `${result.need.label}: not in your results (aim for ${grade(result.min)} or better); some private colleges accept other routes`,
      });
    }

    // A stream that never sat a needed subject (an accounting-stream student and Physics, say) is
    // not offered a public-university degree in that field. Private colleges and diploma or
    // foundation routes often take other backgrounds, so those stay, with the gap shown.
    const publicDegree = course.institution_type === 'public' && course.pathway_type === 'degree';
    if (publicDegree && results.some((r) => !r.best)) return null;

    subjects = results.map((r) => ({
      name: r.best ? (names[r.best.code] ?? r.best.code) : r.need.label,
      value: r.best ? r.best.value : null,
      min: r.min,
      ok: r.ok,
    }));

    const checks = 1 + results.length;
    const met = (creditOk ? 1 : 0) + results.filter((r) => r.ok).length;
    // Suggest a course when the credit count is there and at least half the subject checks pass.
    if (
      !creditOk ||
      (results.length > 0 && results.filter((r) => r.ok).length < results.length / 2)
    ) {
      return null;
    }
    academic = met / checks;
    satisfied += met;
  } else {
    reasons.push({
      condition: 'education_level',
      satisfied: false,
      text: 'Entry requirements not checked yet: add your exam results on the Academic page',
    });
  }

  return {
    course,
    score: Math.round(100 * (0.5 * interest.score + 0.5 * academic)),
    satisfied,
    reasons,
    detail: { shared: interest.shared, subjects },
  };
}

/**
 * The best course fits: interest met and results met or close, spread across fields (at most
 * COURSE_FIT_PER_FIELD each) and, within a field, across universities. Deterministic.
 */
export function evaluateCourses(
  facts: StudentFacts,
  courses: CatalogCourse[]
): Map<string, Candidate[]> {
  const byField = new Map<string, Candidate[]>();
  for (const course of courses) {
    const candidate = evaluate(facts, course);
    if (!candidate) continue;
    const list = byField.get(course.field_of_study) ?? [];
    list.push(candidate);
    byField.set(course.field_of_study, list);
  }
  return byField;
}

export function fitCourses(facts: StudentFacts, courses: CatalogCourse[]): Recommendation[] {
  return selectCourseFits(evaluateCourses(facts, courses));
}

export function selectCourseFits(byField: Map<string, Candidate[]>): Recommendation[] {
  const order = (a: Candidate, b: Candidate) =>
    b.score - a.score ||
    (a.course.university_name ?? '').localeCompare(b.course.university_name ?? '') ||
    a.course.name.localeCompare(b.course.name) ||
    (a.course.id < b.course.id ? -1 : a.course.id > b.course.id ? 1 : 0);

  const picked: Candidate[] = [];
  for (const list of byField.values()) {
    list.sort(order);
    const universities = new Set<string>();
    const chosen: Candidate[] = [];
    for (const candidate of list) {
      if (chosen.length >= COURSE_FIT_PER_FIELD) break;
      const university = candidate.course.university_name ?? '';
      if (universities.has(university)) continue;
      universities.add(university);
      chosen.push(candidate);
    }
    for (const candidate of list) {
      if (chosen.length >= COURSE_FIT_PER_FIELD) break;
      if (!chosen.includes(candidate)) chosen.push(candidate);
    }
    picked.push(...chosen);
  }

  return picked
    .sort(
      (a, b) =>
        b.score - a.score ||
        a.course.field_of_study.localeCompare(b.course.field_of_study) ||
        order(a, b)
    )
    .slice(0, COURSE_FIT_LIMIT)
    .map((candidate, index) => ({
      target_id: candidate.course.id,
      match_score: candidate.score,
      rank: index + 1,
      rule_id: COURSE_FIT_RULE_ID,
      reasons: candidate.reasons,
      detail: candidate.course,
    }));
}

/**
 * Join the fit-based courses with any courses a documented rule recommends. A course in both lists
 * keeps its higher score; the combined list is ranked again and capped.
 */
export function mergeRecommendations(
  ruleBased: Recommendation[],
  fits: Recommendation[],
  limit = COURSE_FIT_LIMIT
): Recommendation[] {
  const best = new Map<string, Recommendation>();
  for (const item of [...ruleBased, ...fits]) {
    const existing = best.get(item.target_id);
    if (!existing || item.match_score > existing.match_score) best.set(item.target_id, item);
  }
  return [...best.values()]
    .sort(
      (a, b) =>
        b.match_score - a.match_score ||
        a.rule_id.localeCompare(b.rule_id) ||
        (a.target_id < b.target_id ? -1 : a.target_id > b.target_id ? 1 : 0)
    )
    .slice(0, limit)
    .map((item, index) => ({ ...item, rank: index + 1 }));
}

/**
 * Which catalogue course fields lead towards each career field. Careers follow the courses: a
 * career is suggested only when the student fits a course in a field that leads to it. Keys are
 * lower-case `careers.field` values; values are `courses.field_of_study` values.
 */
export const CAREER_FIELD_COURSE_FIELDS: Record<string, string[]> = {
  healthcare: ['Medicine', 'Nursing', 'Pharmacy', 'Biomedical Science', 'Dentistry'],
  'computing & technology': ['Computer Science', 'Data Science'],
  'creative & design': ['Creative Arts', 'Design', 'Architecture', 'Communication and Media'],
  engineering: ['Engineering', 'Built Environment'],
  'social sciences': [
    'Arts and Social Sciences',
    'Law',
    'Counselling',
    'Languages and Linguistics',
    'Communication and Media',
  ],
  'business & finance': ['Business and Economics', 'Accounting'],
  education: ['Education'],
  science: ['Science', 'Biomedical Science'],
};

export const CAREER_FIT_RULE_ID = 'CAREER-FIT';
export const CAREER_FIT_LIMIT = 8;

/**
 * Careers that follow the course recommendations. For each career, take the best course the
 * student fits in a field that leads to it; the career inherits that course's score and its checks
 * (interests, credits, subjects), so the card shows the same ticks and gaps. A career whose
 * fields hold no course the student fits is not suggested.
 */
export function fitCareers(
  careers: CatalogCareer[],
  byField: Map<string, Candidate[]>,
  limit = CAREER_FIT_LIMIT
): Recommendation[] {
  const results: Recommendation[] = [];
  for (const career of careers) {
    // A career with its own course links needs one of those courses; any other career falls back
    // to every course in the fields its theme leads to.
    const links = careerCourseLinks(career.slug);
    const own = links.courseTerms.length > 0;
    const fields = own
      ? [...byField.keys()]
      : (CAREER_FIELD_COURSE_FIELDS[career.field.toLowerCase()] ?? []);
    let best: Candidate | null = null;
    for (const field of fields) {
      for (const candidate of byField.get(field) ?? []) {
        if (own && !courseMatchesCareer(links, candidate.course)) continue;
        if (
          !best ||
          candidate.score > best.score ||
          (candidate.score === best.score && candidate.course.id < best.course.id)
        ) {
          best = candidate;
        }
      }
    }
    if (!best) continue;
    results.push({
      target_id: career.id,
      match_score: best.score,
      rank: 0,
      rule_id: CAREER_FIT_RULE_ID,
      reasons: careerReasons(best.detail),
      detail: career,
    });
  }
  return results
    .sort(
      (a, b) =>
        b.match_score - a.match_score ||
        (a.detail as CatalogCareer).name.localeCompare((b.detail as CatalogCareer).name) ||
        (a.target_id < b.target_id ? -1 : 1)
    )
    .slice(0, limit)
    .map((item, index) => ({ ...item, rank: index + 1 }));
}

export const mergeCourses = mergeRecommendations;

/**
 * The reasons shown on a career card, in the same short wording as the rule-based cards ("Strong
 * in Mathematics", "Investigative interests"). The career is chosen because a course fits, but
 * the card only lists the interests and subject results behind it.
 */
function careerReasons(detail: FitDetail): Reason[] {
  const reasons: Reason[] = detail.shared.map((letter) => ({
    condition: 'riasec_letter',
    satisfied: true,
    text: `${LETTER_NAMES[letter] ?? letter} interests`,
  }));
  if (!detail.subjects) {
    reasons.push({
      condition: 'subject_strength',
      satisfied: false,
      text: 'Results not checked yet: add your exam results on the Academic page',
    });
    return reasons;
  }
  for (const subject of detail.subjects) {
    reasons.push({
      condition: 'subject_strength',
      satisfied: subject.ok,
      text: !subject.ok
        ? subject.value == null
          ? `${subject.name}: not in your results`
          : `${subject.name}: ${grade(subject.value)} (aim for ${grade(subject.min)})`
        : subject.value != null && subject.value >= 7
          ? `Strong in ${subject.name}`
          : `Solid results in ${subject.name} (${grade(subject.value ?? 0)})`,
    });
  }
  return reasons;
}
