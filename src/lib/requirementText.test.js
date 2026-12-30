import { describe, expect, it } from 'vitest';
import {
  cleanRequirementLabel,
  formatRequirementText,
  groupBullets,
  isNotOffered,
  requirementHighlights,
} from './requirementText';

describe('formatRequirementText', () => {
  it('rejoins one-word-per-line web text into a sentence', () => {
    const blocks = formatRequirementText(
      'Obtained at least\nGrade C\nin\nArabic Language\nand\nONE (1)\nof the following subject:\nPendidikan Islam\nTasawwur Islam'
    );
    expect(blocks).toEqual([
      { type: 'text', text: 'Obtained at least Grade C in Arabic Language' },
      { type: 'connector', word: 'and', text: 'and' },
      {
        type: 'list',
        lead: 'ONE (1) of the following subject',
        items: ['Pendidikan Islam', 'Tasawwur Islam'],
      },
    ]);
  });

  it('rejoins PDF hard wraps and hyphenated words', () => {
    const blocks = formatRequirementText(
      'Mendapat sekurang-kurangnya PNGK 2.50 pada\nperingkat STPM;\nLulus Peperiksaan STPM dengan sekurang-\nkurangnya Gred C;'
    );
    expect(blocks.map((b) => b.text)).toEqual([
      'Mendapat sekurang-kurangnya PNGK 2.50 pada peringkat STPM;',
      'Lulus Peperiksaan STPM dengan sekurang-kurangnya Gred C;',
    ]);
  });

  it('turns label/value lines into pairs and drops boilerplate', () => {
    const blocks = formatRequirementText(
      'IELTS:\nBand 4.0\nMUET:\nBand 3.0\nNote: All information is subject to change. Readers are responsible for verifying information.'
    );
    expect(blocks).toEqual([
      {
        type: 'pairs',
        items: [
          { label: 'IELTS', value: 'Band 4.0' },
          { label: 'MUET', value: 'Band 3.0' },
        ],
      },
    ]);
  });

  it('keeps every and/or/dan/atau as published, including repeated ones', () => {
    const blocks = formatRequirementText(
      'Pass Foundation from a recognised institution; OR\nPass STPM with Grade C in any 3 subjects\natau\nPass a recognised Diploma\ndan\nserta\nLulus MUET Band 2'
    );
    expect(blocks.map((b) => b.type)).toEqual([
      'text',
      'connector',
      'text',
      'connector',
      'text',
      'connector',
      'connector',
      'text',
    ]);
    expect(blocks.filter((b) => b.type === 'connector')).toEqual([
      { type: 'connector', word: 'or', text: 'OR' },
      { type: 'connector', word: 'or', text: 'atau' },
      { type: 'connector', word: 'and', text: 'dan' },
      { type: 'connector', word: 'and', text: 'serta' },
    ]);
  });

  it('keeps a leading or trailing connector', () => {
    const types = formatRequirementText('ATAU\nPass a recognised Diploma\nDAN').map((b) => b.type);
    expect(types).toEqual(['connector', 'text', 'connector']);
  });

  it('keeps a requirement that ends with a "for more information" pointer', () => {
    const blocks = formatRequirementText(
      'Pass Diploma in a related field; OR\nPossess an APEL.A certificate from MQA. For more information, please visit https://www.mmu.edu.my/apel-a\nAND\nA minimum of Band 4 in MUET.'
    );
    expect(blocks).toEqual([
      { type: 'text', text: 'Pass Diploma in a related field' },
      { type: 'connector', word: 'or', text: 'OR' },
      { type: 'text', text: 'Possess an APEL.A certificate from MQA.' },
      { type: 'connector', word: 'and', text: 'AND' },
      { type: 'text', text: 'A minimum of Band 4 in MUET.' },
    ]);
  });

  it('handles missing text', () => {
    expect(formatRequirementText(null)).toEqual([]);
  });
});

describe('labels and highlights', () => {
  it('gives short English route labels', () => {
    expect(cleanRequirementLabel('Lepasan Matrikulasi / Asasi')).toBe('Matriculation / Foundation');
    expect(cleanRequirementLabel('STPM Holder')).toBe('STPM');
    expect(cleanRequirementLabel('Syarat am universiti')).toBe('University general requirements');
    expect(cleanRequirementLabel('UNIFIED EXAMINATION CERTIFICATE (UEC)')).toBe(
      'Unified Examination Certificate (UEC)'
    );
    expect(cleanRequirementLabel('MUFY')).toBe('MUFY');
    expect(cleanRequirementLabel('GEC A-Level;')).toBe('GEC A-Level');
  });

  it('pulls key points out of English and Malay text', () => {
    const labels = requirementHighlights([
      'Mendapat sekurang-kurangnya PNGK 2.50 pada peringkat STPM. Mendapat sekurang-kurangnya Band 2.0 dalam Malaysian University English Test (MUET). Gred C dalam Fizik dan Kimia. Lulus temu duga.',
    ]).map((fact) => fact.label);
    expect(labels).toEqual([
      'Min. CGPA 2.50',
      'MUET Band 2.0',
      'Physics',
      'Chemistry',
      'Interview',
    ]);
  });

  it('does not count an English test as the English subject', () => {
    const labels = requirementHighlights('Pass SPM with 5 credits and IELTS 5.0').map(
      (f) => f.label
    );
    expect(labels).toEqual(['IELTS 5.0', '5 SPM credits']);
  });

  it('recognises an unoffered route', () => {
    expect(isNotOffered(' Not Offered ')).toBe(true);
    expect(isNotOffered('Not offered to international students before 2027')).toBe(false);
  });
});

describe('groupBullets', () => {
  const text = (value) => ({ type: 'text', text: value });
  it('bullets consecutive lines and nests short subject lines under the condition above', () => {
    const grouped = groupBullets([
      text('A pass in Matriculation / Foundation with CGPA 2.50'),
      text('Obtained a minimum of Grade C in Specialization Subject at Foundation Level'),
      text('Pendidikan Islam / Bahasa Arab / Tasawwur Islam'),
      text('Mathematics / Additional Mathematics'),
      text('English'),
      text('A minimum score of Band 2 in MUET'),
    ]);
    expect(grouped).toEqual([
      {
        type: 'bullets',
        items: [
          { text: 'A pass in Matriculation / Foundation with CGPA 2.50', sub: [] },
          {
            text: 'Obtained a minimum of Grade C in Specialization Subject at Foundation Level',
            sub: [
              'Pendidikan Islam / Bahasa Arab / Tasawwur Islam',
              'Mathematics / Additional Mathematics',
              'English',
            ],
          },
          { text: 'A minimum score of Band 2 in MUET', sub: [] },
        ],
      },
    ]);
  });

  it('keeps and/or pills between groups and leaves a single line as a paragraph', () => {
    const connector = { type: 'connector', word: 'or', text: 'ATAU' };
    const grouped = groupBullets([
      text('First condition'),
      text('Second condition'),
      connector,
      text('Only one'),
    ]);
    expect(grouped.map((b) => b.type)).toEqual(['bullets', 'connector', 'text']);
  });
});
