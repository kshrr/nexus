import { describe, expect, it } from 'vitest';
import { bandFor, customExamKey, sortExams, summariseResults } from './academicAverage';

describe('academic averages', () => {
  it('averages grade points per exam and, weighted towards later exams, overall', () => {
    const grades = {
      MATH: { form4_final: 'A', spm_trial: 'B' }, // 8, 5
      BM: { form4_final: 'C', spm_trial: 'A-' }, // 3, 7
    };
    const out = summariseResults(['MATH', 'BM'], grades, [
      'form4_final',
      'spm_trial',
      'spm_actual',
    ]);
    expect(out.perExam.form4_final).toBe(5.5);
    expect(out.perExam.spm_trial).toBe(6);
    expect(out.perExam.spm_actual).toBeNull();
    // Form 4 final counts 1, SPM trial counts 3: (8 + 3 + 3 * (5 + 7)) / (1 + 1 + 3 + 3)
    expect(out.overall).toBe(5.875);
    expect(out.gradeCount).toBe(4);
    expect(out.band).toBe('average');
  });

  it('lets the latest results count most', () => {
    const grades = { MATH: { form4_mid: 'D', spm_actual: 'A' } }; // 2 then 8
    const out = summariseResults(['MATH'], grades, ['form4_mid', 'spm_actual']);
    expect(out.overall).toBe(6.8); // (2 * 1 + 8 * 4) / 5, not the plain mean 5
    expect(
      summariseResults(['MATH'], { MATH: { spm_actual: 'A', spm_trial: 'C' } }, [
        'spm_trial',
        'spm_actual',
      ]).overall
    ).toBeCloseTo((3 * 3 + 8 * 4) / 7, 6);
  });

  it('has no average until a grade is entered', () => {
    const out = summariseResults(['MATH'], {}, ['spm_actual']);
    expect(out.overall).toBeNull();
    expect(out.band).toBeNull();
  });

  it('uses the same bands as the database rule', () => {
    expect(bandFor(7)).toBe('strong');
    expect(bandFor(6.99)).toBe('average');
    expect(bandFor(4)).toBe('average');
    expect(bandFor(3.9)).toBe('weak');
  });

  it('builds a safe key for a custom exam and keeps school order', () => {
    expect(customExamKey('Percubaan Negeri 2025!')).toBe('custom_percubaan_negeri_2025');
    expect(customExamKey('???')).toBe('custom_exam');
    expect(sortExams(['custom_a', 'spm_actual', 'form4_mid'])).toEqual([
      'form4_mid',
      'spm_actual',
      'custom_a',
    ]);
  });
});
