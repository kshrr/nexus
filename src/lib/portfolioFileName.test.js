import { describe, expect, it } from 'vitest';
import { portfolioFileName } from './portfolioFileName';

describe('portfolioFileName', () => {
  it('uses the nickname when there is one', () => {
    expect(portfolioFileName({ nickname: 'Ahmad', full_name: 'Ahmad bin Ali' })).toBe(
      'Nexus Ahmad Portfolio.pdf'
    );
  });
  it('falls back to the first word of the full name', () => {
    expect(portfolioFileName({ nickname: '', full_name: 'Nur Aisyah binti Omar' })).toBe(
      'Nexus Nur Portfolio.pdf'
    );
  });
  it('drops characters a file name cannot hold', () => {
    expect(portfolioFileName({ nickname: 'A/h:m*a?d\\' })).toBe('Nexus Ahmad Portfolio.pdf');
  });
  it('still names the file when there is no name', () => {
    expect(portfolioFileName(null)).toBe('Nexus Portfolio.pdf');
    expect(portfolioFileName({ nickname: ' ', full_name: '' })).toBe('Nexus Portfolio.pdf');
  });
});
