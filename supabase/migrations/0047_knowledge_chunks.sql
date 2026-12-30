-- =============================================================================
-- 0047_knowledge_chunks.sql
-- Retrieval for the chat assistant: one short, embedded text chunk per
-- published scholarship and course, so /api/chat can ground an answer in
-- Nexus's own records and cite the page each one came from.
--
-- WHAT A CHUNK HOLDS
--   Structured fields only (name, provider or university, level, field,
--   funding, deadline, eligibility lines, entry requirements). Free-text
--   descriptions and programme overviews are deliberately left out: crawled
--   prose is the V-01 indirect prompt-injection vector (architecture.md §12.2),
--   and these chunks are sent to the model. scraper/knowledge.py builds them.
--
-- WHO CAN DO WHAT
--   * read: anon and authenticated, but only chunks whose record is published
--     right now (an active scholarship; an active course at an active
--     university). A record that is unpublished disappears from retrieval at
--     once, before the indexer next runs and deletes its chunk.
--   * write: the service role only (the indexer in GitHub Actions). No write
--     privilege is granted to anon or authenticated, and there is no write
--     policy, so even an admin's browser session cannot write.
--
-- match_knowledge_chunks() is SECURITY INVOKER, so the read policy above
-- applies to every search it runs.
-- =============================================================================

-- Supabase provisions extensions in the `extensions` schema. The schema
-- statement is a no-op there and makes a from-scratch rebuild work.
create schema if not exists extensions;
grant usage on schema extensions to anon, authenticated, service_role;
create extension if not exists vector with schema extensions;

-- gemini-embedding-2 at 768 dimensions (a size Google recommends; the model
-- renormalises reduced sizes itself). HNSW indexes `vector` up to 2,000
-- dimensions, which the 3,072 default would exceed.
create table public.knowledge_chunks (
  id               uuid primary key default gen_random_uuid(),
  source_type      text not null check (source_type in ('scholarship', 'course')),
  source_id        uuid not null,
  title            text not null check (char_length(btrim(title)) between 1 and 300),
  content          text not null check (char_length(btrim(content)) between 1 and 4000),
  -- The official page the record came from. The assistant cites the in-app
  -- page (/scholarships/<id>, /courses/<id>) instead, which shows this link.
  url              text check (url is null or url like 'https://%'),
  embedding        extensions.vector(768) not null,
  -- sha256 of the chunk text and the embedding model: the indexer re-embeds
  -- only when this changes. Vectors from different models cannot be compared.
  content_hash     text not null check (content_hash ~ '^[0-9a-f]{64}$'),
  embedding_model  text not null check (char_length(embedding_model) between 1 and 100),
  updated_at       timestamptz not null default now(),
  unique (source_type, source_id)
);

comment on table public.knowledge_chunks is
  'One embedded chunk per published scholarship or course, for chat retrieval. Written by the indexer (service role) only.';

create index idx_knowledge_chunks_embedding
  on public.knowledge_chunks using hnsw (embedding extensions.vector_cosine_ops);

create trigger trg_knowledge_chunks_updated_at
  before update on public.knowledge_chunks
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- RLS — same shape as the reference tables (0006), minus every write path.
-- -----------------------------------------------------------------------------
alter table public.knowledge_chunks enable row level security;
revoke all on public.knowledge_chunks from public, anon, authenticated;
grant select on public.knowledge_chunks to anon, authenticated;
grant select, insert, update, delete on public.knowledge_chunks to service_role;

create policy knowledge_chunks_select on public.knowledge_chunks
  for select using (
    case source_type
      when 'scholarship' then exists (
        select 1 from public.scholarships s
         where s.id = knowledge_chunks.source_id
           and s.status = 'active')
      when 'course' then exists (
        select 1 from public.courses c
          join public.universities u on u.id = c.university_id
         where c.id = knowledge_chunks.source_id
           and c.is_active
           and u.is_active)
      else false
    end
  );
-- No INSERT, UPDATE or DELETE policy: writes come from the service role,
-- which bypasses RLS, and nobody else holds the privilege.

-- -----------------------------------------------------------------------------
-- match_knowledge_chunks — the closest published chunks to a query embedding.
--
--   match_count     clamped to 1..20 (the chat asks for 5)
--   min_similarity  cosine similarity floor, 0..1. The default 0 returns the
--                   nearest chunks whatever their score, which the evaluation
--                   script needs; /api/chat passes its own tuned floor.
-- -----------------------------------------------------------------------------
create function public.match_knowledge_chunks(
  query_embedding extensions.vector(768),
  match_count     integer default 5,
  min_similarity  double precision default 0
) returns table (
  id          uuid,
  source_type text,
  source_id   uuid,
  title       text,
  content     text,
  url         text,
  similarity  double precision
)
language sql stable security invoker set search_path = public, extensions as $$
  select k.id, k.source_type, k.source_id, k.title, k.content, k.url,
         1 - (k.embedding <=> query_embedding) as similarity
    from public.knowledge_chunks k
   where 1 - (k.embedding <=> query_embedding) >= coalesce(min_similarity, 0)
   order by k.embedding <=> query_embedding
   limit least(greatest(coalesce(match_count, 5), 1), 20)
$$;

revoke all on function public.match_knowledge_chunks(extensions.vector, integer, double precision) from public;
grant execute on function public.match_knowledge_chunks(extensions.vector, integer, double precision)
  to anon, authenticated, service_role;
