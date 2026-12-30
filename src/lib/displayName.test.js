import { describe, expect, it } from 'vitest';
import { displayName } from './format';

describe('displayName', () => {
  it('uses the nickname the student chose', () => {
    expect(displayName({ nickname: ' Aisha ', full_name: 'Nur Aisha binti Abdul Rahman' })).toBe(
      'Aisha'
    );
  });

  it('falls back to the first name from sign-up', () => {
    expect(displayName({ nickname: null, full_name: 'Nur Aisha binti Abdul Rahman' })).toBe('Nur');
    expect(displayName({ nickname: '   ', full_name: 'Amir Hamzah' })).toBe('Amir');
  });

  it('never shows the database placeholder as a name', () => {
    expect(displayName({ full_name: 'New user' }, { email: 'sam@example.com' })).toBe('sam');
    expect(displayName({ full_name: 'New user' })).toBe('');
  });

  it('falls back to the start of the email, then to nothing', () => {
    expect(displayName({}, { email: 'farah.n@example.com' })).toBe('farah.n');
    expect(displayName(null, null)).toBe('');
  });
});
