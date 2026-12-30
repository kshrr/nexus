import { describe, expect, it } from 'vitest';
import { isAppPath, splitMessage, suggestLinks } from './chatLinks';

describe('isAppPath', () => {
  it('accepts the pages of the app', () => {
    for (const path of [
      '/scholarships',
      '/scholarships/abc-123',
      '/courses/9f2',
      '/careers',
      '/recommendations',
      '/find-your-path/results',
      '/saved',
      '/profile',
      '/login',
      '/register',
    ])
      expect(isAppPath(path)).toBe(true);
  });

  it('rejects anything else', () => {
    for (const path of [
      '/admin',
      '/admin/scholarships',
      '//evil.example.com',
      'https://evil.example.com',
      '/courses/../admin',
      '/scholarships?next=x',
      '/scholarships#top',
      'scholarships',
      '',
    ])
      expect(isAppPath(path)).toBe(false);
  });
});

describe('splitMessage', () => {
  it('turns a link to a page of the app into an app link', () => {
    expect(splitMessage('Try [Scholarships](/scholarships) now.')).toEqual([
      { type: 'text', text: 'Try ' },
      { type: 'app', label: 'Scholarships', to: '/scholarships' },
      { type: 'text', text: ' now.' },
    ]);
  });

  it('keeps an https link as an external link and drops an unknown path to its label', () => {
    const parts = splitMessage('[JPA](https://penajaan.jpa.gov.my/x) and [Secret](/admin)');
    expect(parts[0]).toEqual({
      type: 'external',
      label: 'JPA',
      href: 'https://penajaan.jpa.gov.my/x',
    });
    expect(parts.at(-1)).toEqual({ type: 'text', text: 'Secret' });
  });

  it('leaves plain text alone', () => {
    expect(splitMessage('Hello there')).toEqual([{ type: 'text', text: 'Hello there' }]);
    expect(splitMessage(undefined)).toEqual([]);
  });
});

describe('suggestLinks', () => {
  it('offers the page a reply talks about, at most two', () => {
    const links = suggestLinks('There are scholarships and courses and careers to look at.');
    expect(links).toHaveLength(2);
    expect(links[0]).toEqual({ to: '/scholarships', label: 'Browse scholarships' });
  });

  it('does not repeat a page the reply already links to', () => {
    expect(suggestLinks('See [Scholarships](/scholarships) for funding.')).toEqual([]);
  });

  it('does not offer account pages to a visitor who is not signed in', () => {
    expect(suggestLinks('Your recommendations show the reasons.', { signedIn: false })).toEqual([]);
    expect(suggestLinks('Your recommendations show the reasons.')[0].to).toBe('/recommendations');
  });

  it('offers nothing for small talk', () => {
    expect(suggestLinks('Happy to help!')).toEqual([]);
  });
});
