import { describe, it, expect } from 'vitest';
import {
  validateEmail,
  validatePassword,
  validateFullName,
  validateNickname,
  passwordChecklist,
} from './validation';

describe('validateEmail', () => {
  it('accepts a well-formed address', () => {
    expect(validateEmail('kauthar@example.com')).toBeNull();
  });
  it.each(['', '  ', 'not-an-email', 'a@b', 'a@b.', '@x.com'])('rejects %j', (value) => {
    expect(validateEmail(value)).toBeTruthy();
  });
});

describe('validatePassword — policy: 8+ chars, upper, lower, number, special', () => {
  it('accepts a compliant password', () => {
    expect(validatePassword('Nexus#2026')).toBeNull();
  });
  it('rejects short passwords', () => {
    expect(validatePassword('Nx#2')).toMatch(/8 characters/i);
  });
  it('names exactly what is missing', () => {
    expect(validatePassword('nexus#2026')).toBe('Add an uppercase letter.');
    expect(validatePassword('NEXUS#2026')).toBe('Add a lowercase letter.');
    expect(validatePassword('Nexus#Password')).toBe('Add a number.');
    expect(validatePassword('Nexus2026x')).toBe('Add a special character.');
    expect(validatePassword('nexuspassword')).toBe(
      'Add an uppercase letter, a number and a special character.'
    );
  });
  it('asks for a password when empty', () => {
    expect(validatePassword('')).toMatch(/enter a password/i);
  });
});

describe('validateFullName', () => {
  it('accepts a normal name', () => {
    expect(validateFullName('Kauthar Mohd Suhair')).toBeNull();
  });
  it('rejects empty', () => {
    expect(validateFullName('   ')).toBeTruthy();
  });
  it('rejects > 120 chars', () => {
    expect(validateFullName('a'.repeat(121))).toBeTruthy();
  });
});

describe('validateNickname', () => {
  it('accepts a first name or a nickname', () => {
    expect(validateNickname('Aisha')).toBeNull();
    expect(validateNickname('  Kak Long  ')).toBeNull();
  });
  it('asks for something to call the student by', () => {
    expect(validateNickname('   ')).toBe('Tell us what to call you.');
  });
  it('rejects more than 40 characters', () => {
    expect(validateNickname('a'.repeat(41))).toBeTruthy();
    expect(validateNickname('a'.repeat(40))).toBeNull();
  });
});

describe('passwordChecklist', () => {
  it('tracks each requirement independently', () => {
    expect(passwordChecklist('Abcd#123').every((r) => r.met)).toBe(true);
    expect(passwordChecklist('abc').map((r) => r.met)).toEqual([false, false, true, false, false]);
    expect(passwordChecklist('ABCDEFGH1').map((r) => r.met)).toEqual([
      true,
      true,
      false,
      true,
      false,
    ]);
  });
});
