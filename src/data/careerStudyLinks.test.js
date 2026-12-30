import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CAREER_ROUTES } from '@/data/careerRoutes';
import { CAREER_STUDY_LINKS, careerStudyLinks, courseMatchesCareer } from '@/data/careerStudyLinks';
import { FIELD_PROFILE } from '../../supabase/functions/_shared/courseFit.ts';

describe('career course links', () => {
  it('give every career a link, and every link a career', () => {
    expect(Object.keys(CAREER_STUDY_LINKS).sort()).toEqual(Object.keys(CAREER_ROUTES).sort());
  });

  it('only use course fields the catalogue and the recommendation engine know', () => {
    for (const [slug, links] of Object.entries(CAREER_STUDY_LINKS)) {
      expect(links.studyFields.length, slug).toBeGreaterThan(0);
      expect(links.courseTerms.length, slug).toBeGreaterThan(0);
      for (const field of links.studyFields)
        expect(FIELD_PROFILE, `${slug}: ${field}`).toHaveProperty(field);
      for (const term of links.courseTerms) expect(term, slug).toBe(term.toLowerCase());
    }
  });

  it('cover every career added by the migrations', () => {
    for (const file of ['0035_more_careers.sql', '0043_careers_matching_the_catalogue.sql']) {
      const sql = readFileSync(`supabase/migrations/${file}`, 'utf8');
      const slugs = [...sql.matchAll(/"slug":"([a-z-]+)"/g)].map((m) => m[1]);
      expect(slugs.length, file).toBeGreaterThan(0);
      for (const slug of slugs) expect(CAREER_STUDY_LINKS, `${file}: ${slug}`).toHaveProperty(slug);
    }
  });

  it('match a course by name and field, or any foundation programme with a matching name', () => {
    const chef = careerStudyLinks('chef');
    expect(
      courseMatchesCareer(chef, {
        name: 'Diploma in Culinary Arts',
        field_of_study: 'Creative Arts',
      })
    ).toBe(true);
    expect(
      courseMatchesCareer(chef, { name: 'Bachelor of Industrial Design', field_of_study: 'Design' })
    ).toBe(false);
    // right name, wrong field
    const marketing = careerStudyLinks('marketing-manager');
    expect(
      courseMatchesCareer(marketing, {
        name: 'Bachelor in Marketing Technology',
        field_of_study: 'Computer Science',
      })
    ).toBe(false);
    const civil = careerStudyLinks('civil-engineer');
    expect(
      courseMatchesCareer(civil, {
        name: 'Foundation in Engineering',
        field_of_study: 'Science',
        pathway_type: 'foundation',
      })
    ).toBe(true);
    expect(careerStudyLinks('astronaut')).toEqual({ studyFields: [], courseTerms: [] });
  });
});
