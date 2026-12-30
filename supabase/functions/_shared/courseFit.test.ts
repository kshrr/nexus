import { describe, expect, it } from 'vitest';
import {
  CAREER_FIT_LIMIT,
  COURSE_FIT_LIMIT,
  COURSE_FIT_PER_FIELD,
  evaluateCourses,
  fitCareers,
  fitCourses,
  interestOverlap,
  mergeCourses,
} from './courseFit.ts';
import type { CatalogCareer, CatalogCourse, StudentFacts } from './rules.ts';

const course = (
  id: string,
  field: string,
  university = 'Universiti A',
  pathway = 'degree'
): CatalogCourse => ({
  id,
  name: `Course ${id}`,
  field_of_study: field,
  university_name: university,
  pathway_type: pathway,
  duration_months: 48,
  entry_requirements: '',
});

const NAMES = {
  MATH: 'Mathematics',
  BI: 'English',
  BM: 'Bahasa Melayu',
  PHYSICS: 'Physics',
  BIOLOGY: 'Biology',
  CHEMISTRY: 'Chemistry',
  SEJARAH: 'Sejarah',
  PM: 'Pendidikan Moral',
  SCIENCE: 'Science',
};

function facts(overrides: Partial<StudentFacts> = {}): StudentFacts {
  return {
    hollandCode: 'IEC',
    scores: { R: 5, I: 20, A: 6, S: 8, E: 15, C: 12 },
    subjectStrengths: {},
    subjectDomains: {},
    subjectPoints: {
      MATH: 6, // B+
      BI: 5, // B
      BM: 5,
      PHYSICS: 4, // C+
      SCIENCE: 4,
      SEJARAH: 4,
      PM: 3,
    },
    subjectNames: NAMES,
    educationLevel: 'spm',
    careerGoal: null,
    targetIndustry: null,
    ...overrides,
  };
}

const fieldOf = (r: { detail: unknown }) => (r.detail as CatalogCourse).field_of_study;
const uniOf = (r: { detail: unknown }) => (r.detail as CatalogCourse).university_name;

describe('interest overlap', () => {
  it('scores 1 for the same letters in the same order and 0 for none', () => {
    expect(interestOverlap('ICR', 'ICR').score).toBe(1);
    expect(interestOverlap('ASE', 'RIC').score).toBe(0);
  });
  it('counts a shared letter more when it is high in both lists', () => {
    expect(interestOverlap('IEC', 'ICR').score).toBeGreaterThan(
      interestOverlap('EIC', 'RIC').score
    );
  });
});

describe('course fit: interest and results together', () => {
  it('suggests courses the student has the interest and results for, with reasons', () => {
    const out = fitCourses(facts(), [
      course('cs', 'Computer Science'),
      course('biz', 'Business and Economics'),
    ]);
    expect(out.map((r) => r.target_id).sort()).toEqual(['biz', 'cs']);
    const cs = out.find((r) => r.target_id === 'cs')!;
    expect(cs.rule_id).toBe('COURSE-FIT');
    const text = cs.reasons.map((r) => `${r.satisfied ? 'met' : 'not met'} ${r.text}`).join('\n');
    expect(text).toContain('met Interests: you share I and C with Computer Science');
    expect(text).toContain('Mathematics: B+');
    expect(cs.reasons.every((r) => r.satisfied)).toBe(true);
  });

  it('leaves out a course whose subject requirements are clearly not met', () => {
    // Medicine needs strong Biology and Chemistry; this student has neither.
    const out = fitCourses(facts({ hollandCode: 'ISR' }), [course('med', 'Medicine')]);
    expect(out).toEqual([]);
  });

  it('leaves out a course when the interests do not match, however good the grades', () => {
    const out = fitCourses(facts({ hollandCode: 'ASE' }), [course('eng', 'Engineering')]);
    expect(out).toEqual([]);
  });

  it('keeps a course that is close (half the subject checks met) and shows what is missing', () => {
    // Engineering: Mathematics B meets the first need; Physics C is below the second (C+).
    const closeFacts = facts({
      hollandCode: 'RIC',
      subjectPoints: { MATH: 5, PHYSICS: 3, BI: 4, BM: 4, SEJARAH: 3, PM: 3 },
    });
    const out = fitCourses(closeFacts, [course('eng', 'Engineering')]);
    expect(out).toHaveLength(1);
    const reasons = out[0].reasons;
    expect(reasons.some((r) => !r.satisfied && /Physics/.test(r.text))).toBe(true);
    expect(reasons.some((r) => r.satisfied && /Mathematics/.test(r.text))).toBe(true);
  });

  it('asks for fewer credits and slightly lower grades for a diploma', () => {
    const f = facts({
      hollandCode: 'ICR',
      subjectPoints: { MATH: 3, BI: 3, BM: 3 },
    });
    expect(
      fitCourses(f, [course('d', 'Computer Science', 'Universiti A', 'diploma')])
    ).toHaveLength(1);
    expect(fitCourses(f, [course('g', 'Computer Science', 'Universiti A', 'degree')])).toEqual([]);
  });

  it('still suggests interest matches before any results exist, and says they are unchecked', () => {
    const out = fitCourses(facts({ subjectPoints: {} }), [course('cs', 'Computer Science')]);
    expect(out).toHaveLength(1);
    const last = out[0].reasons[out[0].reasons.length - 1];
    expect(last.satisfied).toBe(false);
    expect(last.text).toMatch(/add your exam results/i);
  });

  it('ranks courses best first and numbers them', () => {
    const strong = facts({
      subjectPoints: { MATH: 8, BI: 7, BM: 7, PHYSICS: 7, SEJARAH: 5, PM: 5 },
    });
    const out = fitCourses(strong, [course('cs', 'Computer Science'), course('law', 'Law')]);
    expect(out.map((r) => r.rank)).toEqual([1, 2]);
    expect(out[0].match_score).toBeGreaterThanOrEqual(out[1].match_score);
  });

  it('spreads results across fields and universities, and caps the list', () => {
    const many: CatalogCourse[] = [];
    for (let i = 0; i < 30; i += 1) many.push(course(`cs${i}`, 'Computer Science', `Uni ${i % 5}`));
    for (let i = 0; i < 30; i += 1) {
      many.push(course(`b${i}`, 'Business and Economics', `Uni ${i % 5}`));
    }
    const out = fitCourses(facts(), many);
    const cs = out.filter((r) => fieldOf(r) === 'Computer Science');
    expect(cs).toHaveLength(COURSE_FIT_PER_FIELD);
    expect(new Set(cs.map(uniOf)).size).toBe(COURSE_FIT_PER_FIELD);
    expect(out.length).toBeLessThanOrEqual(COURSE_FIT_LIMIT);
  });

  it('is repeatable and ignores catalogue order', () => {
    const list = [
      course('a', 'Computer Science', 'Uni 1'),
      course('b', 'Business and Economics', 'Uni 2'),
      course('c', 'Accounting', 'Uni 3'),
    ];
    const a = fitCourses(facts(), list);
    const b = fitCourses(facts(), [...list].reverse());
    expect(b.map((r) => r.target_id)).toEqual(a.map((r) => r.target_id));
    expect(JSON.stringify(fitCourses(facts(), list))).toBe(JSON.stringify(a));
  });

  it('skips a field Nexus has no interest profile for', () => {
    expect(fitCourses(facts(), [course('x', 'Underwater Basket Weaving')])).toEqual([]);
  });
});

describe('merging with rule-based courses', () => {
  const rec = (id: string, score: number, rule: string) => ({
    target_id: id,
    match_score: score,
    rank: 1,
    rule_id: rule,
    reasons: [],
    detail: course(id, 'Engineering'),
  });
  it('keeps the higher score for a course in both lists and ranks again', () => {
    const merged = mergeCourses(
      [rec('x', 60, 'R-ENG-01'), rec('y', 90, 'R-ENG-01')],
      [rec('x', 80, 'COURSE-FIT')]
    );
    expect(merged.map((r) => [r.target_id, r.match_score, r.rank])).toEqual([
      ['y', 90, 1],
      ['x', 80, 2],
    ]);
  });
});

describe('stream: an accounting-stream student', () => {
  const accounting = facts({
    hollandCode: 'CEI',
    subjectPoints: { PRINSIP_AKAUN: 7, EKONOMI: 6, BM: 7, BI: 7, SCIENCE: 7, MATH: 5, SEJARAH: 5 },
    subjectNames: { ...NAMES, PRINSIP_AKAUN: 'Prinsip Perakaunan', EKONOMI: 'Ekonomi' },
  });
  const withType = (c: CatalogCourse, type: string) => ({ ...c, institution_type: type });

  it('is not offered a public-university engineering degree without Physics, Add Maths or Chemistry', () => {
    const out = fitCourses({ ...accounting, hollandCode: 'RIC' }, [
      withType(course('eng-pub', 'Engineering', 'Universiti Awam'), 'public'),
    ]);
    expect(out).toEqual([]);
  });

  it('still sees a private or diploma route, with the missing subject shown', () => {
    const out = fitCourses({ ...accounting, hollandCode: 'RIC' }, [
      withType(course('eng-pvt', 'Engineering', 'Kolej Swasta'), 'private'),
      withType(course('eng-dip', 'Engineering', 'Universiti Awam', 'diploma'), 'public'),
    ]);
    expect(out.map((r) => r.target_id).sort()).toEqual(['eng-dip', 'eng-pvt']);
    const gap = out[0].reasons.find((r) => !r.satisfied && /Physics/.test(r.text));
    expect(gap?.text).toMatch(/not in your results/);
  });

  const careers: CatalogCareer[] = [
    { id: 'acct', name: 'Accountant', field: 'Business & Finance', riasec_profile: 'CEI' },
    { id: 'civ', name: 'Civil Engineer', field: 'Engineering', riasec_profile: 'RIC' },
    { id: 'doc', name: 'Medical Doctor', field: 'Healthcare', riasec_profile: 'ISR' },
  ];
  const catalog = [
    withType(course('acc1', 'Accounting', 'Universiti Awam'), 'public'),
    withType(course('biz1', 'Business and Economics', 'Universiti Awam'), 'public'),
    withType(course('eng1', 'Engineering', 'Universiti Awam'), 'public'),
    withType(course('med1', 'Medicine', 'Universiti Awam'), 'public'),
  ];

  it('is recommended Accountant, and not Civil Engineer or Doctor, because careers follow courses', () => {
    const out = fitCareers(careers, evaluateCourses(accounting, catalog));
    expect(out.map((r) => r.target_id)).toEqual(['acct']);
    expect(out[0].rule_id).toBe('CAREER-FIT');
    const text = out[0].reasons.map((r) => r.text).join(' | ');
    // short, rule-style reasons: the interests and the subject results, not the credit count
    expect(text).toContain('Conventional interests');
    expect(text).toMatch(/Solid results in Mathematics \(B\)/);
    expect(text).not.toMatch(/credits|Reached through/);
    expect(out[0].match_score).toBeGreaterThan(0);
  });

  it('suggests no career when no course in its fields fits', () => {
    expect(fitCareers(careers, evaluateCourses(accounting, [catalog[2], catalog[3]]))).toEqual([]);
    expect(CAREER_FIT_LIMIT).toBeGreaterThan(0);
  });
});

describe('careers with their own course links', () => {
  const named = (id: string, name: string, field: string, pathway = 'degree'): CatalogCourse => ({
    ...course(id, field, 'Universiti Awam', pathway),
    name,
  });
  const creative = facts({
    hollandCode: 'AER',
    subjectPoints: { BI: 7, BM: 7, MATH: 5, SEJARAH: 5, PM: 6, SCIENCE: 6 },
  });
  const business = facts({
    hollandCode: 'ECI',
    subjectPoints: { BI: 7, BM: 7, MATH: 6, SEJARAH: 5, PM: 6, SCIENCE: 6 },
  });
  const slugs: CatalogCareer[] = [
    { id: 'chef', slug: 'chef', name: 'Chef', field: 'Creative & Design', riasec_profile: 'ERC' },
    {
      id: 'arch',
      slug: 'architect',
      name: 'Architect',
      field: 'Creative & Design',
      riasec_profile: 'AIR',
    },
    {
      id: 'mkt',
      slug: 'marketing-manager',
      name: 'Marketing Manager',
      field: 'Business & Finance',
      riasec_profile: 'EC',
    },
    {
      id: 'fin',
      slug: 'financial-analyst',
      name: 'Financial Analyst',
      field: 'Business & Finance',
      riasec_profile: 'CEI',
    },
  ];

  it('does not recommend Chef from a design or architecture course', () => {
    const catalog = [named('d1', 'Bachelor of Industrial Design', 'Design')];
    const ids = fitCareers(slugs, evaluateCourses(creative, catalog)).map((r) => r.target_id);
    // The theme (Creative & Design) used to be enough for Chef; now it needs a culinary course.
    expect(ids).not.toContain('chef');
  });

  it('recommends Chef from a culinary diploma filed under Creative Arts', () => {
    const catalog = [named('c1', 'Diploma in Culinary Arts', 'Creative Arts', 'diploma')];
    const ids = fitCareers(slugs, evaluateCourses(creative, catalog)).map((r) => r.target_id);
    expect(ids).toContain('chef');
  });

  it('recommends a business career only when a matching course fits', () => {
    const generalBusiness = [
      named('b1', 'Bachelor of Business Administration', 'Business and Economics'),
    ];
    const noMatch = fitCareers(slugs, evaluateCourses(business, generalBusiness)).map(
      (r) => r.target_id
    );
    expect(noMatch).not.toContain('mkt');
    expect(noMatch).not.toContain('fin');

    const marketing = [named('b2', 'Bachelor in Marketing', 'Business and Economics')];
    const ids = fitCareers(slugs, evaluateCourses(business, marketing)).map((r) => r.target_id);
    expect(ids).toContain('mkt');
    expect(ids).not.toContain('fin');
  });

  it('still uses the theme for a career that has no links of its own', () => {
    const unlinked: CatalogCareer[] = [
      {
        id: 'x',
        slug: 'astronaut',
        name: 'Astronaut',
        field: 'Business & Finance',
        riasec_profile: 'ECI',
      },
    ];
    const catalog = [named('b1', 'Bachelor of Business Administration', 'Business and Economics')];
    expect(
      fitCareers(unlinked, evaluateCourses(business, catalog)).map((r) => r.target_id)
    ).toEqual(['x']);
  });
});
