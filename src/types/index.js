/**
 * Shared type definitions (JSDoc) and enumerations.
 *
 * The project is JavaScript, matching the folder structure in architecture.md §2
 * (`.jsx` / `.js`). Types are expressed as JSDoc typedefs so editors still give
 * completion and checking without a TypeScript build step.
 *
 * Enumerations are the canonical values from architecture.md §3.9.
 */

// --- Enumerations (architecture.md §3.9) -------------------------------------

/** @typedef {'student' | 'admin'} Role */
export const ROLES = /** @type {const} */ (['student', 'admin']);

/** @typedef {'spm' | 'stpm' | 'stam' | 'matriculation' | 'foundation' | 'diploma'} EducationLevel */
export const EDUCATION_LEVELS = /** @type {const} */ ([
  'spm',
  'stpm',
  'stam',
  'matriculation',
  'foundation',
  'diploma',
]);

/** Human labels for the profile wizard radio cards (ui-spec §3.4 step 2). */
export const EDUCATION_LEVEL_LABELS = Object.freeze({
  spm: 'SPM',
  stpm: 'STPM',
  stam: 'STAM',
  matriculation: 'Matriculation',
  foundation: 'Foundation',
  diploma: 'Diploma',
});

/** @typedef {'form4_mid' | 'form4_final' | 'form5_mid' | 'spm_trial' | 'spm_actual' | string} ExamType */
/** Optional, self-declared (migration 0036 profiles.nationality). '' = not answered. */
export const NATIONALITY_OPTIONS = Object.freeze([
  { value: 'malaysian', label: 'Malaysian' },
  { value: 'non_malaysian', label: 'Not Malaysian' },
  { value: '', label: 'Prefer not to say' },
]);

/** Optional, self-declared (migration 0039 profiles.household_income_band). '' = not answered. */
export const INCOME_BAND_OPTIONS = Object.freeze([
  { value: 'under_2500', label: 'Below RM2,500' },
  { value: '2500_5000', label: 'RM2,500 – RM5,000' },
  { value: '5000_7500', label: 'RM5,001 – RM7,500' },
  { value: '7500_10000', label: 'RM7,501 – RM10,000' },
  { value: '10000_15000', label: 'RM10,001 – RM15,000' },
  { value: 'over_15000', label: 'Above RM15,000' },
  { value: '', label: 'Prefer not to say' },
]);

export const EXAM_TYPES = /** @type {const} */ (['form4_final', 'spm_trial', 'spm_actual']);

export const EXAM_TYPE_LABELS = Object.freeze({
  form4_mid: 'Form 4 Mid-year',
  form4_final: 'Form 4 Final',
  form5_mid: 'Form 5 Mid-year',
  spm_trial: 'SPM Trial',
  spm_actual: 'SPM Actual',
});

/**
 * How much each exam counts towards a subject's average: the latest results say the most. The
 * authoritative copy is the SQL function exam_weight(); a database test checks the two agree.
 * Any exam not listed here (one the student named) counts 2.
 */
export const EXAM_WEIGHTS = Object.freeze({
  spm_actual: 4,
  spm_trial: 3,
  form5_mid: 2,
  form4_final: 1,
  form4_mid: 1,
});
export const DEFAULT_EXAM_WEIGHT = 2;

/**
 * Exams a student can pick when adding results, oldest first, with the Malay name students know.
 * Anything else is a custom exam: key `custom_<name>`, label stored in academic_results.exam_label.
 */
export const EXAM_PRESETS = Object.freeze([
  { value: 'form4_mid', label: 'Form 4 Mid-year', malay: 'Pertengahan tahun Tingkatan 4' },
  { value: 'form4_final', label: 'Form 4 Final', malay: 'Akhir tahun Tingkatan 4' },
  { value: 'form5_mid', label: 'Form 5 Mid-year', malay: 'Pertengahan tahun Tingkatan 5' },
  { value: 'spm_trial', label: 'SPM Trial', malay: 'Percubaan SPM' },
  { value: 'spm_actual', label: 'SPM Actual', malay: 'Keputusan SPM sebenar' },
]);

/** @typedef {'A+' | 'A' | 'A-' | 'B+' | 'B' | 'C+' | 'C' | 'D' | 'E' | 'G'} Grade */
export const GRADES = /** @type {const} */ (['A+', 'A', 'A-', 'B+', 'B', 'C+', 'C', 'D', 'E', 'G']);

/**
 * Grade -> points, architecture.md §8.2 (D-06).
 *
 * The authoritative definition is the SQL function `grade_to_points()`; this
 * copy exists only so the trend chart can plot a numeric y-axis without a round
 * trip per point. `supabase/tests/findyourpath.test.mjs` asserts the two agree,
 * so they cannot drift.
 */
export const GRADE_POINTS = Object.freeze({
  'A+': 9,
  A: 8,
  'A-': 7,
  'B+': 6,
  B: 5,
  'C+': 4,
  C: 3,
  D: 2,
  E: 1,
  G: 0,
});

/** @typedef {'strong' | 'average' | 'weak'} SubjectStrength */
/** @typedef {'R' | 'I' | 'A' | 'S' | 'E' | 'C'} RiasecLetter */
export const RIASEC_LETTERS = /** @type {const} */ (['R', 'I', 'A', 'S', 'E', 'C']);

export const RIASEC_DIMENSIONS = Object.freeze({
  R: 'Realistic',
  I: 'Investigative',
  A: 'Artistic',
  S: 'Social',
  E: 'Enterprising',
  C: 'Conventional',
});

// --- Domain entities (subset — architecture.md §3) --------------------------

/**
 * @typedef {Object} Profile
 * @property {string} id
 * @property {string} full_name
 * @property {string | null} [nickname]
 * @property {string} email
 * @property {Role} role
 * @property {EducationLevel | null} education_level
 * @property {string | null} career_goal
 * @property {string | null} target_industry
 * @property {string | null} [nationality]
 * @property {number | null} [birth_year]
 * @property {string | null} [household_income_band]
 * @property {boolean} profile_completed
 * @property {string} created_at
 * @property {string} updated_at
 */

/**
 * @typedef {Object} AuthUser
 * @property {string} id
 * @property {string | undefined} email
 */

/**
 * @typedef {Object} AuthState
 * @property {import('@supabase/supabase-js').Session | null} session
 * @property {AuthUser | null} user
 * @property {Profile | null} profile
 * @property {Role | null} role
 * @property {boolean} loading   true until the first session check resolves
 * @property {boolean} isAuthenticated
 */

export {};
