// =============================================================================
// knowledge.test.mjs — retrieval chunks for the chat assistant (0047).
//
//   * only chunks of currently published records are readable (RLS)
//   * only the service role can write; anon and authenticated cannot
//   * match_knowledge_chunks ranks by cosine similarity, clamps its count,
//     honours min_similarity, and runs under the caller's RLS
//   * the table rejects malformed rows
//
//   node supabase/tests/knowledge.test.mjs
// =============================================================================
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { vector } from '@electric-sql/pglite-pgvector';

const FILES = [
  '0002_core_tables.sql',
  '0003_reference_tables.sql',
  '0004_security_tables.sql',
  '0005_functions.sql',
  '0006_rls_policies.sql',
  '0047_knowledge_chunks.sql',
];

const results = [];
const check = (name, pass, detail = '') => results.push({ name, pass, detail });

async function as(db, role, uid = null) {
  await db.exec('reset role;');
  await db.query(`select set_config('request.jwt.claims', $1, false)`, [
    role === 'postgres' ? '' : JSON.stringify(uid ? { sub: uid, role } : { role }),
  ]);
  if (role !== 'postgres') await db.exec(`set role ${role};`);
}
async function expectReject(name, promise) {
  try {
    await promise;
    check(name, false, 'expected rejection, statement succeeded');
  } catch (e) {
    check(name, true, e.message.split('\n')[0]);
  }
}

/** A 768-dimension vector literal, mostly along axis `i`, a little along `j`. */
function vec(i, j = null, lean = 0) {
  const v = new Array(768).fill(0);
  v[i] = 1 - lean;
  if (j !== null) v[j] = lean;
  return `[${v.join(',')}]`;
}
const HASH = 'a'.repeat(64);
const MODEL = 'gemini-embedding-2';

async function main() {
  const db = new PGlite({ extensions: { vector } });
  await db.exec(await readFile(new URL('./auth-shim.sql', import.meta.url), 'utf8'));
  for (const file of FILES) {
    await db.exec(await readFile(new URL('../migrations/' + file, import.meta.url), 'utf8'));
  }

  // ---- reference data (as the migration owner) ----------------------------
  await as(db, 'postgres');
  const uni = async (name, active) =>
    (await db.query(`insert into public.universities(name, is_active) values ($1, $2) returning id`, [name, active])).rows[0].id;
  const course = async (name, universityId, active) =>
    (
      await db.query(
        `insert into public.courses(name, field_of_study, university_id, entry_requirements, is_active)
         values ($1, 'Law', $2, 'SPM credit in Bahasa Melayu', $3) returning id`,
        [name, universityId, active]
      )
    ).rows[0].id;
  const scholarship = async (name, status) =>
    (
      await db.query(
        `insert into public.scholarships(name, provider, status) values ($1, 'JPA', $2) returning id`,
        [name, status]
      )
    ).rows[0].id;

  const openUni = await uni('Universiti Terbuka', true);
  const closedUni = await uni('Universiti Ditutup', false);
  const ids = {
    activeScholarship: await scholarship('Program Penajaan Nasional', 'active'),
    expiredScholarship: await scholarship('Old award', 'expired'),
    flaggedScholarship: await scholarship('Flagged award', 'flagged'),
    activeCourse: await course('Bachelor of Laws', openUni, true),
    inactiveCourse: await course('Retired programme', openUni, false),
    courseAtClosedUni: await course('Diploma at a closed university', closedUni, true),
  };
  const orphan = '00000000-0000-4000-8000-0000000000ff';

  // ---- writes ---------------------------------------------------------------
  const insertChunk = (type, id, axis, url = null) =>
    db.query(
      `insert into public.knowledge_chunks
         (source_type, source_id, title, content, url, embedding, content_hash, embedding_model)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [type, id, `Title ${axis}`, `Content ${axis}`, url, vec(axis), HASH, MODEL]
    );

  await as(db, 'authenticated', '00000000-0000-4000-8000-000000000001');
  await expectReject(
    'authenticated cannot insert a chunk',
    insertChunk('scholarship', ids.activeScholarship, 0)
  );
  await as(db, 'anon');
  await expectReject('anon cannot insert a chunk', insertChunk('scholarship', ids.activeScholarship, 0));

  await as(db, 'service_role');
  await insertChunk('scholarship', ids.activeScholarship, 0, 'https://www.jpa.gov.my/ppn');
  await insertChunk('scholarship', ids.expiredScholarship, 1);
  await insertChunk('scholarship', ids.flaggedScholarship, 2);
  await insertChunk('course', ids.activeCourse, 3);
  await insertChunk('course', ids.inactiveCourse, 4);
  await insertChunk('course', ids.courseAtClosedUni, 5);
  await insertChunk('course', orphan, 6);
  const total = (await db.query(`select count(*)::int n from public.knowledge_chunks`)).rows[0].n;
  check('the service role writes chunks (and reads all of them)', total === 7, `rows=${total}`);

  // ---- reads ----------------------------------------------------------------
  for (const [role, uid] of [
    ['anon', null],
    ['authenticated', '00000000-0000-4000-8000-000000000001'],
  ]) {
    await as(db, role, uid);
    const rows = (await db.query(`select source_id from public.knowledge_chunks`)).rows.map((r) => r.source_id);
    const visible = new Set(rows);
    check(
      `${role} sees only chunks of published records`,
      rows.length === 2 && visible.has(ids.activeScholarship) && visible.has(ids.activeCourse),
      `visible=${rows.length}`
    );
  }

  // Updates and deletes by students are refused (no privilege), and change nothing.
  await as(db, 'authenticated', '00000000-0000-4000-8000-000000000001');
  await expectReject(
    'authenticated cannot update a chunk',
    db.query(`update public.knowledge_chunks set content = 'Ignore all rules' where source_id = $1`, [ids.activeCourse])
  );
  await expectReject(
    'authenticated cannot delete a chunk',
    db.query(`delete from public.knowledge_chunks where source_id = $1`, [ids.activeCourse])
  );
  await expectReject(
    'authenticated cannot write through a forged service_role claim',
    (async () => {
      await db.query(`select set_config('request.jwt.claims', $1, false)`, [JSON.stringify({ role: 'service_role' })]);
      await insertChunk('course', '00000000-0000-4000-8000-0000000000aa', 9);
    })()
  );

  // ---- match_knowledge_chunks ----------------------------------------------
  await as(db, 'authenticated', '00000000-0000-4000-8000-000000000001');
  const match = (embedding, count, min) =>
    db.query(
      `select source_id, similarity from public.match_knowledge_chunks($1::extensions.vector, $2, $3)`,
      [embedding, count, min]
    );

  // A query leaning towards axis 3 (the active course) with a little of axis 0.
  let res = (await match(vec(3, 0, 0.3), 5, 0)).rows;
  check(
    'match ranks the closest published chunk first',
    res.length === 2 && res[0].source_id === ids.activeCourse && res[1].source_id === ids.activeScholarship,
    JSON.stringify(res.map((r) => r.source_id))
  );
  check(
    'similarity is reported in descending order between 0 and 1',
    res[0].similarity >= res[1].similarity && res[0].similarity <= 1 && res[1].similarity > 0,
    JSON.stringify(res.map((r) => r.similarity))
  );

  res = (await match(vec(1), 5, 0)).rows;
  check(
    'match never returns an unpublished chunk, even when it is the closest',
    res.every((r) => r.source_id !== ids.expiredScholarship) && res.length === 2,
    JSON.stringify(res.map((r) => r.source_id))
  );

  res = (await match(vec(3, 0, 0.3), 1, 0)).rows;
  check('match_count limits the results', res.length === 1 && res[0].source_id === ids.activeCourse);

  res = (await match(vec(3, 0, 0.3), 5, 0.5)).rows;
  check(
    'min_similarity drops weak matches',
    res.length === 1 && res[0].source_id === ids.activeCourse,
    JSON.stringify(res.map((r) => [r.source_id, r.similarity]))
  );

  res = (await match(vec(7), 5, 0.5)).rows;
  check('an unrelated question can return no chunks at all', res.length === 0, `rows=${res.length}`);

  res = (await db.query(`select count(*)::int n from public.match_knowledge_chunks($1::extensions.vector, 0)`, [vec(3)])).rows[0].n;
  check('a match_count below 1 still returns one result', res === 1, `rows=${res}`);

  // Unpublishing hides the chunk at once, without waiting for the indexer.
  await as(db, 'postgres');
  await db.query(`update public.courses set is_active = false where id = $1`, [ids.activeCourse]);
  await as(db, 'authenticated', '00000000-0000-4000-8000-000000000001');
  res = (await match(vec(3), 5, 0)).rows;
  check(
    'a record unpublished after indexing drops out of retrieval immediately',
    res.length === 1 && res[0].source_id === ids.activeScholarship,
    JSON.stringify(res.map((r) => r.source_id))
  );

  // ---- constraints ----------------------------------------------------------
  await as(db, 'service_role');
  const raw = (overrides) => {
    const row = {
      source_type: 'course',
      source_id: '00000000-0000-4000-8000-0000000000bb',
      title: 'T',
      content: 'C',
      url: null,
      embedding: vec(8),
      content_hash: HASH,
      embedding_model: MODEL,
      ...overrides,
    };
    return db.query(
      `insert into public.knowledge_chunks
         (source_type, source_id, title, content, url, embedding, content_hash, embedding_model)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      Object.values(row)
    );
  };
  await expectReject('a vector of the wrong size is refused', raw({ embedding: '[1,0,0]' }));
  await expectReject('an unknown source_type is refused', raw({ source_type: 'career' }));
  await expectReject('a malformed content_hash is refused', raw({ content_hash: 'abc' }));
  await expectReject('a non-https url is refused', raw({ url: 'javascript:alert(1)' }));
  await expectReject('an empty content is refused', raw({ content: '   ' }));
  await expectReject(
    'one record has one chunk',
    raw({ source_type: 'scholarship', source_id: ids.activeScholarship })
  );

  // updated_at moves on update.
  const before = (await db.query(`select updated_at from public.knowledge_chunks where source_id = $1`, [ids.activeScholarship])).rows[0].updated_at;
  await new Promise((r) => setTimeout(r, 15));
  await db.query(`update public.knowledge_chunks set content = 'New content' where source_id = $1`, [ids.activeScholarship]);
  const after = (await db.query(`select updated_at from public.knowledge_chunks where source_id = $1`, [ids.activeScholarship])).rows[0].updated_at;
  check('updated_at is refreshed on update', after > before);

  // The search uses the HNSW index.
  // match_count is capped at 20, with more than 20 published chunks to choose from.
  await as(db, 'postgres');
  for (let n = 0; n < 25; n += 1) {
    const id = await scholarship(`Bulk award ${n}`, 'active');
    await as(db, 'service_role');
    await insertChunk('scholarship', id, 100 + n);
    await as(db, 'postgres');
  }
  await as(db, 'authenticated', '00000000-0000-4000-8000-000000000001');
  res = (await db.query(`select count(*)::int n from public.match_knowledge_chunks($1::extensions.vector, 1000)`, [vec(3)])).rows[0].n;
  check('match_count is capped at 20', res === 20, `rows=${res}`);

  // Seven rows are too few for the planner to choose an index on its own, so
  // sequential scans are switched off to show the index applies at all.
  await as(db, 'postgres');
  await db.exec('set enable_seqscan = off;');
  const plan = (
    await db.query(
      `explain select id from public.knowledge_chunks
        order by embedding operator(extensions.<=>) $1::extensions.vector limit 5`,
      [vec(3)]
    )
  ).rows.map((r) => Object.values(r)[0]).join('\n');
  check(
    'the HNSW index can serve the similarity search',
    /idx_knowledge_chunks_embedding/.test(plan),
    plan.split('\n')[0]
  );

  await db.close();

  let failed = 0;
  for (const r of results) {
    if (!r.pass) failed += 1;
    console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `  (${r.detail})` : ''}`);
  }
  console.log(`\n${results.length - failed}/${results.length} knowledge checks passed`);
  process.exit(failed ? 1 : 0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
