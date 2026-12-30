import { describe, expect, it } from 'vitest';
import { parseSpmSlip } from './spmSlip';

const SUBJECTS = [
  { code: 'BM', name: 'Bahasa Melayu' },
  { code: 'BI', name: 'English' },
  { code: 'SEJARAH', name: 'Sejarah' },
  { code: 'MATH', name: 'Mathematics' },
  { code: 'ADD_MATH', name: 'Additional Mathematics' },
  { code: 'PHYSICS', name: 'Physics' },
  { code: 'CHEMISTRY', name: 'Chemistry' },
  { code: 'SCIENCE', name: 'Science' },
  { code: 'SAINS_KOMP', name: 'Computer Science' },
  { code: 'PM', name: 'Pendidikan Moral' },
  { code: 'PRINSIP_AKAUN', name: 'Prinsip Perakaunan' },
  { code: 'BArab', name: 'Bahasa Arab' },
  { code: 'PJPK', name: 'Pendidikan Jasmani dan Pendidikan Kesihatan' },
  { code: 'AL_SYARIAH', name: 'Pendidikan Syariah Islamiah' },
  { code: 'USUL_DIN', name: 'Usul Al-Din' },
];

const grades = (text) =>
  Object.fromEntries(parseSpmSlip(text, SUBJECTS).results.map((r) => [r.code, r.grade]));

describe('parseSpmSlip', () => {
  it('reads a slip with codes, names and descriptors', () => {
    const slip = `
      KEPUTUSAN SIJIL PELAJARAN MALAYSIA
      1103 BAHASA MELAYU A+ CEMERLANG TERTINGGI
      1119 BAHASA INGGERIS A CEMERLANG TINGGI
      1249 SEJARAH B+ KEPUJIAN TERTINGGI
      1449 MATEMATIK A- CEMERLANG
      3472 MATEMATIK TAMBAHAN C KEPUJIAN
      4531 FIZIK B KEPUJIAN TINGGI
      1225 PENDIDIKAN MORAL C+ KEPUJIAN ATAS
    `;
    expect(grades(slip)).toEqual({
      BM: 'A+',
      BI: 'A',
      SEJARAH: 'B+',
      MATH: 'A-',
      ADD_MATH: 'C',
      PHYSICS: 'B',
      PM: 'C+',
    });
  });

  it('prefers the descriptor when OCR garbles the letter grade', () => {
    expect(grades('1103 BAHASA MELAYU At CEMERLANG TERTINGGI')).toEqual({ BM: 'A+' });
    // "8" is a misread "B"; the descriptor settles it.
    expect(grades('4541 KIMIA 8 KEPUJIAN TINGGI')).toEqual({ CHEMISTRY: 'B' });
  });

  it('reads letter grades when no descriptor is printed', () => {
    expect(grades('Bahasa Melayu  A+\nMathematics: B\nEnglish (C)')).toEqual({
      BM: 'A+',
      MATH: 'B',
      BI: 'C',
    });
  });

  it('does not read a longer subject as a shorter one', () => {
    expect(grades('MATEMATIK TAMBAHAN A\nSAINS KOMPUTER B')).toEqual({
      ADD_MATH: 'A',
      SAINS_KOMP: 'B',
    });
  });

  it('reports subject lines without a readable grade, and ignores other text', () => {
    const { results, unread } = parseSpmSlip(
      'NAMA: SITI\nANGKA GILIRAN AB123\nSEJARAH ???\nJUMLAH MATA PELAJARAN 9',
      SUBJECTS
    );
    expect(results).toEqual([]);
    expect(unread).toEqual(['SEJARAH ???']);
  });

  it('keeps the first reading of a subject that appears twice', () => {
    expect(grades('BAHASA MELAYU A\nBAHASA MELAYU B')).toEqual({ BM: 'A' });
  });

  it('only returns subjects the app knows', () => {
    expect(grades('PENDIDIKAN SENI VISUAL A')).toEqual({});
  });

  describe('school report card (Bil / Mata Pelajaran / Markah / Gred)', () => {
    const EXPECTED = {
      BArab: 'A-',
      AL_SYARIAH: 'C',
      BI: 'D',
      BM: 'A-',
      MATH: 'C+',
      ADD_MATH: 'G',
      PRINSIP_AKAUN: 'A-',
      PJPK: 'A-',
      SEJARAH: 'A',
      SCIENCE: 'C+',
      USUL_DIN: 'A-',
    };

    it('reads every row of a Malay report card, with row numbers, [MA] tags and marks', () => {
      const card = `
        Bil Mata Pelajaran Markah Gred
        1. AL-LUGHAH AL-ARABIAH AL-MUASIRAH 75 A-
        2. AL-SYARIAH 54 C
        3. BAHASA INGGERIS [MA] 47 D
        4. BAHASA MELAYU [MA] 73 A-
        5. MATEMATIK [MA] 56 C+
        6. MATEMATIK TAMBAHAN 32 G
        7. PRINSIP AKAUN 78 A-
        8. PENDIDIKAN JASMANI & PENDIDIKAN KESIHATAN [MA] 78 A-
        9. SEJARAH [MA] 80 A
        10. SAINS [MA] 55 C+
        11. USUL AL-DIN 70 A-
        Bilangan Mata Pelajaran Daftar : 10
        Jumlah Markah : 620
        Gred Purata Pelajar : 4.1
      `;
      expect(grades(card)).toEqual(EXPECTED);
    });

    it('still reads names when OCR drops hyphens or the ampersand', () => {
      const card = [
        '1. AL LUGHAH AL ARABIAH AL MUASIRAH 75 A-',
        '8. PENDIDIKAN JASMANI DAN PENDIDIKAN KESIHATAN 78 A-',
        '2. AL SYARIAH 54 C',
      ].join(String.fromCharCode(10));
      expect(grades(card)).toEqual({ BArab: 'A-', PJPK: 'A-', AL_SYARIAH: 'C' });
    });

    it('works out the grade from the marks when the letter is unreadable', () => {
      const card = ['4. BAHASA MELAYU [MA] 73 ~', '6. MATEMATIK TAMBAHAN 32 ?'].join(
        String.fromCharCode(10)
      );
      expect(grades(card)).toEqual({ BM: 'A-', ADD_MATH: 'G' });
    });

    it('pairs subjects with a grade column when OCR reads the table by columns', () => {
      const columns = `
        AL-SYARIAH
        BAHASA INGGERIS [MA]
        BAHASA MELAYU [MA]
        C
        D
        A-
      `;
      expect(grades(columns)).toEqual({ AL_SYARIAH: 'C', BI: 'D', BM: 'A-' });
    });

    it('does not guess when the columns do not line up', () => {
      const text = ['AL-SYARIAH', 'BAHASA MELAYU [MA]', 'C'].join(String.fromCharCode(10));
      const result = parseSpmSlip(text, SUBJECTS);
      expect(result.results).toEqual([]);
      expect(result.unread).toHaveLength(2);
    });

    it('reads the blurred text OCR actually returned for a photo of this report card', () => {
      // Real output: "54 C" read as "4c", "56 C+" as "s6cr", a lost space, a lost minus sign.
      const nl = String.fromCharCode(10);
      const ocr = [
        'I. AL-LUGHAH AL-ARABIAH AL-MUASIRAH 75 A-',
        '2. AL-SYARIAH 4c',
        '3. BAHASA INGGERIS [MA] 47D',
        '4. BAHASAMELAYU [MA] BA',
        '5. MATEMATIK [MA] s6 cr',
        '6. MATEMATIK TAMBAHAN 2G',
        '7. PRINSIP AKAUN 78 A-',
        '8. PENDIDIKAN JASMANI & PENDIDIKAN KESIHATAN [MA] 78  A-',
        '9. SEJARAH [MA] 00 A',
        '10. SAINS [MA] ssc',
        '11. USUL AL-DIN 70 A',
      ].join(nl);
      const { results, unread } = parseSpmSlip(ocr, SUBJECTS);
      const read = Object.fromEntries(results.map((r) => [r.code, r.grade]));
      expect(read).toMatchObject({
        BArab: 'A-',
        AL_SYARIAH: 'C',
        BI: 'D',
        MATH: 'C+',
        ADD_MATH: 'G',
        PRINSIP_AKAUN: 'A-',
        PJPK: 'A-',
        SEJARAH: 'A',
        SCIENCE: 'C+',
        USUL_DIN: 'A-', // the minus was lost, the marks (70) restore it
      });
      // Bahasa Melayu is too blurred to read ("BA"): left for the student, not guessed.
      expect(read.BM).toBeUndefined();
      expect(unread.join(' ')).toMatch(/BAHASAMELAYU/);
    });
  });
});
