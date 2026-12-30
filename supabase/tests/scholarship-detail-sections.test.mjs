// scholarship_detail_sections(): readable page sections for published scholarships,
// served to students without exposing the admin-only staging table.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
await db.exec(await readFile(new URL('./auth-shim.sql', import.meta.url), 'utf8'));
for (const file of [
  '0002_core_tables.sql',
  '0003_reference_tables.sql',
  '0004_security_tables.sql',
  '0005_functions.sql',
  '0006_rls_policies.sql',
  '0007_seed_reference_data.sql',
  '0008_auth_consent.sql',
  '0009_seed_find_your_path.sql',
  '0010_scholarship_operations.sql',
  '0011_chat_rate_limit.sql',
  '0012_scraper_runs.sql',
  '0014_scholarship_discovery.sql',
  '0015_scholarship_discovery_operations.sql',
  '0044_scholarship_detail_sections.sql',
  '0045_scholarship_detail_sections_limits.sql',
]) {
  await db.exec(await readFile(new URL('../migrations/' + file, import.meta.url), 'utf8'));
}

const admin = (
  await db.query(`insert into auth.users(email) values ('sections-admin@test.nexus') returning id`)
).rows[0].id;
await db.query(`select grant_admin_by_email('sections-admin@test.nexus')`);

async function role(name, uid = '') {
  await db.exec('reset role');
  await db.query(`select set_config('request.jwt.claims',$1,false)`, [
    uid ? JSON.stringify({ sub: uid, role: name }) : '',
  ]);
  await db.exec(`set role ${name}`);
}
async function rpc(name, args) {
  return (
    await db.query(
      `select public.${name}(${args.map((_, i) => '$' + (i + 1)).join(',')}) value`,
      args
    )
  ).rows[0].value;
}

const SOURCE = 'https://www.example-foundation.org/awards/future';
const candidate = (key, sections) => ({
  identity_key: key,
  canonical_url: SOURCE,
  programme_key: key,
  record: {
    name: `Future award ${key}`,
    provider: 'Example Foundation',
    description: 'A scholarship for outstanding Malaysian students.',
    education_levels: ['spm'],
    field_of_study: [],
    deadline: null,
    application_link: null,
    status: 'active',
    source_url: SOURCE,
    detail_sections: sections,
  },
  criteria: [],
  evidence: { official_source: true },
  review_reasons: [],
  review_state: 'ready',
});

await role('service_role');
const staged = await rpc('scraper_stage_discovery', [
  candidate('docs', [
    { key: 'benefits', title: 'What it covers', items: ['Tuition fees', '  ', 7, 'Monthly allowance'] },
    { key: 'Bad Key!', title: 'How to apply', items: ['Apply online'] },
    { key: 'other', title: '', items: ['No title'] },
    { key: 'other', title: 'Empty', items: [] },
    { key: 'other', title: 'No items' },
    'not-an-object',
  ]),
]);
const unpublished = await rpc('scraper_stage_discovery', [
  candidate('draft', [{ key: 'other', title: 'Draft', items: ['Not published'] }]),
]);

await role('authenticated', admin);
const pub = await rpc('publish_scholarship_discovery', [staged.id, 1]);

await role('anon');
assert.deepEqual(await rpc('scholarship_detail_sections', [pub]), [
  { key: 'benefits', title: 'What it covers', items: ['Tuition fees', 'Monthly allowance'] },
  { key: 'other', title: 'How to apply', items: ['Apply online'] },
]);
console.log('PASS only well-formed sections are served, with blank items and bad keys cleaned');

assert.deepEqual(
  await rpc('scholarship_detail_sections', ['00000000-0000-0000-0000-000000000000']),
  []
);
await assert.rejects(db.query('select * from scholarship_discoveries'));
console.log('PASS anon reads sections through the function only, never the staging table');

await db.exec('reset role');
const draftScholarship = (
  await db.query('select scholarship_id from scholarship_discoveries where id=$1', [unpublished.id])
).rows[0].scholarship_id;
assert.equal(draftScholarship, null);

await db.query(`update scholarships set status='flagged' where id=$1`, [pub]);
await role('anon');
assert.deepEqual(await rpc('scholarship_detail_sections', [pub]), []);
await db.exec('reset role');
await db.query(`update scholarships set status='expired' where id=$1`, [pub]);
await role('anon');
assert.equal((await rpc('scholarship_detail_sections', [pub])).length, 2);
console.log('PASS flagged publications hide sections; expired ones keep them');

await db.exec('reset role');
await db.query(`update scholarship_discoveries set review_state='ignored' where id=$1`, [staged.id]);
await role('anon');
assert.deepEqual(await rpc('scholarship_detail_sections', [pub]), []);
console.log('PASS an ignored discovery serves no sections');
await db.close();
