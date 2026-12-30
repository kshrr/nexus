import { describe, expect, it } from 'vitest';
import { fieldsFor, joinNames, strengthSentence } from './strengthGuidance';

describe('joinNames', () => {
  it('reads like a sentence', () => {
    expect(joinNames([])).toBe('');
    expect(joinNames(['Maths'])).toBe('Maths');
    expect(joinNames(['Maths', 'English'])).toBe('Maths and English');
    expect(joinNames(['Maths', 'English', 'Physics'])).toBe('Maths, English and Physics');
  });
});

describe('fieldsFor', () => {
  it('names the kind of courses a subject domain leads towards', () => {
    expect(fieldsFor('technical')).toMatch(/computing/);
    expect(fieldsFor('mathematics')).toMatch(/engineering/);
  });
  it('says nothing for a domain it does not know', () => {
    expect(fieldsFor('astrology')).toBeNull();
    expect(fieldsFor(null)).toBeNull();
  });
});

describe('strengthSentence', () => {
  const s = (name, strength) => ({ name, strength });
  it('names the strongest subjects and the ones with room to grow', () => {
    expect(
      strengthSentence([s('Maths', 'strong'), s('Physics', 'average'), s('Biology', 'weak')])
    ).toBe('Strongest in Maths. Room to grow in Biology.');
  });
  it('keeps to the three strongest', () => {
    expect(
      strengthSentence([s('A', 'strong'), s('B', 'strong'), s('C', 'strong'), s('D', 'strong')])
    ).toBe('Strongest in A, B and C.');
  });
  it('is kind when nothing is strong yet', () => {
    expect(strengthSentence([s('A', 'average')])).toMatch(/interests still offer pathways/);
  });
  it('asks for grades when there are none', () => {
    expect(strengthSentence([])).toBe('Add your grades to see your strongest subjects.');
  });
});
