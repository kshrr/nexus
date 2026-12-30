import { describe, expect, it } from 'vitest';
import { createPortfolioPdf } from './portfolioPdf';

const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==';
const JPEG =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

const riasec = {
  holland_code: 'IAS',
  realistic_score: 4,
  investigative_score: 22,
  artistic_score: 17,
  social_score: 15,
  enterprising_score: 8,
  conventional_score: 6,
  completed_at: '2026-10-10T00:00:00Z',
};
const profile = {
  full_name: 'Aisha Rahman',
  email: 'aisha@example.com',
  education_level: 'spm',
  birth_year: 2009,
  nationality: 'malaysian',
  career_goal: 'Become a data scientist',
  target_industry: 'Technology',
};
const strengths = [
  { name: 'Mathematics', strength: 'strong', averagePoints: 8, examCount: 3 },
  { name: 'Physics', strength: 'strong', averagePoints: 7.5, examCount: 3 },
  { name: 'English', strength: 'average', averagePoints: 5, examCount: 2 },
  { name: 'History', strength: 'weak', averagePoints: 2, examCount: 1 },
];
const academicGrades = {
  MATH: { form4_final: 'B', spm_trial: 'A-', spm_actual: 'A' },
  ENG: { form4_final: 'C+', spm_trial: 'B' },
};
const career = (n, extra = {}) => ({
  detail: { name: `Career ${n}`, field: 'Technology' },
  match_score: 90 - n,
  reasons: [
    { satisfied: true, text: `Strong in Mathematics ${n}` },
    { satisfied: true, text: 'Investigative interest' },
  ],
  ...extra,
});
const course = (n) => ({
  detail: { name: `Computer Science ${n}`, university_name: `Example University ${n}`, pathway_type: 'Bachelor' },
  match_score: 88 - n,
  reasons: [
    { satisfied: true, text: 'Mathematics grade meets the entry level' },
    { satisfied: true, text: 'Matches your Investigative interest' },
    { satisfied: false, text: 'Not shown because it is not met' },
  ],
});
const base = {
  profile,
  riasec,
  strengths,
  academicGrades,
  careers: [career(1), career(2)],
  secondaryCareers: [{ detail: { name: 'Research writer', field: 'Media' }, shared_letters: ['I', 'A'] }],
  courses: [course(1), course(2)],
  scholarships: [
    {
      name: 'Future Engineers Scholarship',
      provider: 'Example Foundation',
      deadline: null,
      checkable: 3,
      satisfied: 3,
      met: ['Malaysian citizen', 'Education level: SPM'],
    },
  ],
  generatedAt: '2026-10-11T00:00:00Z',
  now: new Date('2026-11-20T00:00:00Z'),
};

describe('portfolio PDF', () => {
  it('puts the personal details, interests, academics and recommendations in the document', () => {
    const pdf = createPortfolioPdf({ ...base, photo: { dataUrl: JPEG, width: 420, height: 560 } });
    const text = pdf.output();
    expect(text).toMatch(/^%PDF-/);
    for (const phrase of [
      'STUDENT PORTFOLIO',
      'Aisha Rahman',
      'SPM student',
      'aisha@example.com',
      'About 17 years old',
      'Malaysian',
      'Become a data scientist',
      'Technology',
      'IAS',
      'Investigative',
      '22/24',
      'Analysing, researching|analysing, researching',
      'My academic results',
      'Mathematics',
      'Computer Science 1',
      'Example University 1',
      'Mathematics grade meets the entry level',
      'Career 1',
      'Research writer',
      'Future Engineers Scholarship',
      'Malaysian citizen',
    ]) {
      expect(text).toMatch(new RegExp(phrase.replace(/[()]/g, '\\$&')));
    }
    // a requirement that is not met is never ticked
    expect(text).not.toContain('Not shown because it is not met');
    expect(text).not.toContain('undefined');
  });

  it('embeds the passport photo when there is one, and initials when there is not', () => {
    const withPhoto = createPortfolioPdf({ ...base, photo: { dataUrl: JPEG, width: 420, height: 560 } }).output();
    const without = createPortfolioPdf({ ...base, photo: null }).output();
    expect(withPhoto).toContain('/DCTDecode');
    expect(without).not.toContain('/DCTDecode');
    expect(without).toContain('(AR)');
  });

  it('shows the Nexus logo and university logos when supplied', () => {
    const pdf = createPortfolioPdf({
      ...base,
      assets: {
        nexusLogo: { dataUrl: PNG, width: 100, height: 30 },
        logos: { 'Example University 1': { dataUrl: PNG, width: 100, height: 60 } },
      },
    });
    expect(pdf.output()).toContain('/Subtype /Image');
  });

  it('keeps a typical portfolio to two pages', () => {
    const pdf = createPortfolioPdf({ ...base, photo: { dataUrl: JPEG, width: 420, height: 560 } });
    expect(pdf.internal.getNumberOfPages()).toBeLessThanOrEqual(2);
  });

  it('never goes past three pages, however much data there is', () => {
    const many = Array.from({ length: 40 }, (_, n) => n + 1);
    const pdf = createPortfolioPdf({
      ...base,
      strengths: many.map((n) => ({ name: `Subject ${n}`, strength: ['strong', 'average', 'weak'][n % 3], averagePoints: n % 10 })),
      careers: many.map((n) => career(n)),
      secondaryCareers: many.map((n) => ({ detail: { name: `Idea ${n}`, field: 'Misc' }, shared_letters: ['I'] })),
      courses: many.map((n) => course(n)),
      scholarships: many.map((n) => ({ name: `Award ${n}`, provider: 'Foundation', checkable: 2, satisfied: 2, met: ['A', 'B', 'C'] })),
      academicGrades: Object.fromEntries(many.map((n) => [`S${n}`, { form4_final: 'B', spm_trial: 'A', spm_actual: 'A+' }])),
    });
    expect(pdf.internal.getNumberOfPages()).toBeLessThanOrEqual(3);
    const text = pdf.output();
    // lists are trimmed to the best few, not dumped
    expect(text).toContain('Computer Science 1');
    expect(text).not.toContain('Computer Science 9');
  });

  it('says so honestly when there are no results, and invents nothing', () => {
    const text = createPortfolioPdf({
      profile: {},
      riasec: { holland_code: 'RIA' },
      careers: [],
      courses: [],
      now: new Date('2026-11-20T00:00:00Z'),
    }).output();
    expect(text).toContain('Name not provided');
    expect(text).toContain('No saved exam grades yet');
    expect(text).toContain('No course recommendations available yet');
    expect(text).toContain('No career recommendations available yet');
    expect(text).toContain('Complete score set unavailable');
    expect(text).not.toContain('undefined');
    expect(text).not.toContain('NaN');
  });

  it('does not print an age or nationality the student never gave', () => {
    const text = createPortfolioPdf({ ...base, profile: { full_name: 'Aisha Rahman' } }).output();
    expect(text).not.toContain('years old');
    expect(text).not.toContain('NATIONALITY');
    expect(text).not.toContain('household');
  });

  it('keeps the PDF to characters the standard fonts can print', () => {
    const text = createPortfolioPdf({
      ...base,
      profile: { ...profile, career_goal: 'Doctor – “healer” ✓ ≥ 3A' },
    }).output();
    expect(text).toContain('Doctor - "healer"');
    expect(text).not.toContain('✓');
  });

  it('labels a missing match score as nothing instead of 0%', () => {
    const text = createPortfolioPdf({
      ...base,
      careers: [{ detail: { name: 'Career awaiting score' }, match_score: null }],
    }).output();
    expect(text).toContain('Career awaiting score');
    expect(text).not.toContain('0% match');
  });
});
