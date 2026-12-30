import {
  DEFAULT_EXAM_WEIGHT,
  EXAM_PRESETS,
  EXAM_TYPE_LABELS,
  EXAM_WEIGHTS,
  GRADE_POINTS,
} from '../types/index.js';

/** Same cut-offs as compute_subject_strengths() in SQL (architecture.md §8.3). */
export const STRONG_FROM = 7;
export const AVERAGE_FROM = 4;

/** Strength band for an average in grade points. */
export function bandFor(points) {
  if (points == null) return null;
  if (points >= STRONG_FROM) return 'strong';
  if (points >= AVERAGE_FROM) return 'average';
  return 'weak';
}

/** `custom_<name>` key for an exam the student names themselves. */
export function customExamKey(label) {
  const slug = String(label)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return `custom_${slug || 'exam'}`;
}

/** Display name for an exam key, preset or custom. */
export function examLabel(key, labels = {}) {
  return labels[key] ?? EXAM_TYPE_LABELS[key] ?? key;
}

/** Preset exams first in school order, then custom exams in the order they were added. */
export function sortExams(keys) {
  const order = EXAM_PRESETS.map((preset) => preset.value);
  return [...keys].sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia === -1 && ib === -1) return 0;
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  });
}

const mean = (values) =>
  values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

/** How much an exam counts towards the overall average. */
export const examWeight = (key) => EXAM_WEIGHTS[key] ?? DEFAULT_EXAM_WEIGHT;

/**
 * The averages the page shows. Pure and rule-based, no model involved:
 *  - an exam's average is the mean of its grade points across subjects;
 *  - the overall average is a weighted mean of every grade entered: later exams count more (see
 *    EXAM_WEIGHTS: SPM Actual 4, SPM Trial 3, Form 5 mid-year 2, Form 4 exams 1), the same
 *    weighting the database uses for each subject's Strong / Average / Weak band.
 *
 * @param {string[]} codes subject codes shown
 * @param {Record<string, Record<string, string>>} grades subject -> exam -> grade
 * @param {string[]} examKeys exams shown
 */
export function summariseResults(codes, grades, examKeys) {
  const perExam = {};
  let weighted = 0;
  let weights = 0;
  let gradeCount = 0;
  for (const key of examKeys) {
    const points = codes
      .map((code) => GRADE_POINTS[grades[code]?.[key]])
      .filter((value) => value != null);
    perExam[key] = mean(points);
    for (const value of points) {
      weighted += value * examWeight(key);
      weights += examWeight(key);
    }
    gradeCount += points.length;
  }
  const overall = weights ? weighted / weights : null;
  return { perExam, overall, gradeCount, band: bandFor(overall) };
}
