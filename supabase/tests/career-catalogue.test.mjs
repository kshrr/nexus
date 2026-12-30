import assert from 'node:assert/strict';
import { careerDb, migration } from './career-db.mjs';

// 0043 adds sixteen careers that the course catalogue has courses for, with the same evidence
// structure as the 0019 and 0035 Malaysian content.
const SLUGS = [
  'chemical-engineer',
  'quantity-surveyor',
  'marketing-manager',
  'financial-analyst',
  'human-resources-officer',
  'supply-chain-manager',
  'public-relations-officer',
  'journalist',
  'interior-designer',
  'animator',
  'food-technologist',
  'chemist',
  'microbiologist',
  'statistician',
  'software-tester',
  'database-administrator',
];
const list = SLUGS.map((slug) => `'${slug}'`).join(',');

const db = await careerDb();
try {
  for (const name of [
    '0017_career_content_evidence.sql',
    '0018_reviewed_career_content.sql',
    '0019_malaysian_career_content.sql',
  ])
    await migration(db, name);
  const before = (await db.query('select count(*)::int n from careers')).rows[0].n;
  await migration(db, '0043_careers_matching_the_catalogue.sql');
  const added = (await db.query(`select * from careers where slug in (${list}) order by slug`))
    .rows;
  assert.equal(added.length, SLUGS.length);
  assert.equal(
    (await db.query('select count(*)::int n from careers')).rows[0].n,
    before + SLUGS.length
  );
  for (const c of added) {
    assert.ok(c.is_active, `${c.name} is active`);
    assert.ok(
      c.description.length > 40 && c.description.length < 220,
      `${c.name}: short description`
    );
    assert.equal(c.responsibilities.length, 3, `${c.name}: three duties`);
    assert.ok(c.required_skills.length >= 4, `${c.name}: skills`);
    for (const section of ['overview', 'responsibilities', 'skills', 'subjects', 'study_options']) {
      const review = c.content_review.sections[section];
      assert.ok(review.sources.length, `${c.name}: ${section} cites a source`);
      assert.ok(
        review.sources.every((s) => s.jurisdiction === 'Malaysia'),
        `${c.name}: ${section} uses Malaysian sources only`
      );
    }
    const interests = c.content_review.sections.interests;
    assert.deepEqual(
      interests.sources.map((s) => s.publisher),
      ['O*NET OnLine'],
      `${c.name}: O*NET only for interests`
    );
    assert.equal(c.reference_occupations[0].interest_code, c.riasec_profile);
    assert.equal(c.reference_occupations[0].interest_source_id, interests.sources[0].source_id);
  }
  const bySlug = Object.fromEntries(added.map((c) => [c.slug, c]));
  // The one regulated profession here says what could not be fully checked.
  assert.equal(bySlug['quantity-surveyor'].content_review.status, 'limited');
  assert.ok(bySlug['quantity-surveyor'].content_review.sections.study_options.limitations.length);
  assert.ok(
    bySlug['quantity-surveyor'].content_review.sections.study_options.sources.some((s) =>
      s.url.includes('bqsm.gov.my')
    )
  );
  assert.equal(bySlug['chemical-engineer'].content_review.status, 'source_checked');
  assert.equal(bySlug.statistician.riasec_profile, 'IC');
  assert.equal(bySlug.animator.riasec_profile, 'AR');

  // Replaying the migration, or an administrator-created career with one of the slugs, is left
  // untouched.
  await db.query(
    "update careers set description='Admin wording for chemists' where slug='chemist'"
  );
  await migration(db, '0043_careers_matching_the_catalogue.sql');
  assert.equal(
    (await db.query('select count(*)::int n from careers')).rows[0].n,
    before + SLUGS.length
  );
  assert.equal(
    (await db.query("select description from careers where slug='chemist'")).rows[0].description,
    'Admin wording for chemists'
  );
  console.log(
    'Sixteen catalogue-backed careers carry Malaysian sources, O*NET interests only, and replay safely.'
  );
} finally {
  await db.close();
}
