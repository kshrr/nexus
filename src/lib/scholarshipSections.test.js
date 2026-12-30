import { expect, it } from 'vitest';
import { prepareSections } from './scholarshipSections';

const sections = [
  { key: 'about', title: 'About', items: ['A scholarship for bright students in Malaysia.'] },
  { key: 'eligibility', title: 'Syarat Umum', items: ['Warganegara Malaysia', 'Warganegara Malaysia'] },
  { key: 'other', title: 'Bidang Pengajian', items: ['Kejuruteraan', 'Perubatan'] },
  { key: 'other', title: 'Empty after cleaning', items: ['  '] },
];

it('keeps the page order and drops repeated lines', () => {
  const result = prepareSections(sections, null);
  expect(result.map((s) => s.title)).toEqual(['About', 'Syarat Umum', 'Bidang Pengajian']);
  expect(result[1].items).toEqual(['Warganegara Malaysia']);
});

it('drops sections that become empty', () => {
  expect(prepareSections(sections, null).some((s) => s.title === 'Empty after cleaning')).toBe(false);
});

it('does not repeat the description the overview card already shows', () => {
  const result = prepareSections(sections, 'A scholarship for bright students in Malaysia. More.');
  expect(result.map((s) => s.title)).toEqual(['Syarat Umum', 'Bidang Pengajian']);
});

it('copes with no sections', () => {
  expect(prepareSections(undefined, null)).toEqual([]);
});
