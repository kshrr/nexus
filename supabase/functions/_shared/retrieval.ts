/**
 * Retrieval for the chat assistant (supabase/migrations/0047, scraper/knowledge.py).
 *
 *   question -> gemini-embedding-2 (768 dims) -> match_knowledge_chunks -> numbered sources
 *
 * Retrieval is an addition, never a dependency: every failure here (no key,
 * a slow or failing embedding call, an RPC error, a malformed row) returns
 * no sources, and the chat then behaves exactly as it did before retrieval
 * existed. Nothing here throws.
 *
 * The RPC runs under the caller's JWT, so 0047's read policy decides which
 * chunks are visible: only those of records published right now.
 *
 * Chunks hold structured fields only (scraper/knowledge.py), and that text is
 * still treated as untrusted: angle brackets are removed so a chunk cannot
 * close the <sources> block, and each one is bounded in length.
 */

export const EMBEDDING_MODEL = 'gemini-embedding-2';
export const EMBEDDING_DIMENSIONS = 768;
export const RETRIEVAL_MATCH_COUNT = 5;
/**
 * Cosine-similarity floor. Below it a chunk is treated as unrelated to the
 * question, so a general question ("what does my Holland code mean?") gets no
 * sources. Set from docs/rag-evaluation.md (2026-12-26): correct records
 * scored 0.798 or more, off-topic controls 0.689 or less; 0.74 is the middle
 * of that gap.
 */
export const RETRIEVAL_MIN_SIMILARITY = 0.74;
/** The embedding call gets this long before the chat goes on without sources. */
export const EMBED_TIMEOUT_MS = 3000;
const MAX_SOURCE_CHARS = 1500;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Source {
  n: number;
  sourceType: 'scholarship' | 'course';
  sourceId: string;
  title: string;
  content: string;
  /** The record's page in Nexus — what the assistant cites. */
  page: string;
  similarity: number;
}

/** gemini-embedding-2 takes a text prefix instead of task_type (Google's embeddings guide). */
export function queryText(question: string): string {
  return `task: search result | query: ${question}`;
}

type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

export class RetrievalError extends Error {}

/** Embed the student's question. Throws RetrievalError; retrieveSources catches it. */
export async function embedQuestion(
  question: string,
  {
    apiKey,
    fetchImpl = fetch,
    timeoutMs = EMBED_TIMEOUT_MS,
  }: { apiKey: string; fetchImpl?: FetchLike; timeoutMs?: number }
): Promise<number[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:embedContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          content: { parts: [{ text: queryText(question) }] },
          outputDimensionality: EMBEDDING_DIMENSIONS,
        }),
        signal: controller.signal,
      }
    );
  } catch {
    throw new RetrievalError(
      controller.signal.aborted ? 'embedding timed out' : 'embedding unreachable'
    );
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new RetrievalError(`embedding responded ${response.status}`);
  let values: unknown;
  try {
    values = (await response.json())?.embedding?.values;
  } catch {
    throw new RetrievalError('embedding body was not JSON');
  }
  if (
    !Array.isArray(values) ||
    values.length !== EMBEDDING_DIMENSIONS ||
    !values.every((v) => typeof v === 'number' && Number.isFinite(v))
  ) {
    throw new RetrievalError('embedding had the wrong shape');
  }
  return values as number[];
}

/** Remove anything that could open or close a prompt block, and bound the length. */
function neutralise(text: unknown, limit: number): string {
  return String(text ?? '')
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '')
    .trim()
    .slice(0, limit);
}

/** Rows from match_knowledge_chunks, validated and numbered. Bad rows are dropped. */
export function toSources(rows: unknown): Source[] {
  if (!Array.isArray(rows)) return [];
  const sources: Source[] = [];
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    const type = r.source_type;
    const id = String(r.source_id ?? '');
    if ((type !== 'scholarship' && type !== 'course') || !UUID.test(id)) continue;
    const title = neutralise(r.title, 300);
    const content = neutralise(r.content, MAX_SOURCE_CHARS);
    if (!title || !content) continue;
    sources.push({
      n: sources.length + 1,
      sourceType: type,
      sourceId: id.toLowerCase(),
      title,
      content,
      page: `/${type === 'scholarship' ? 'scholarships' : 'courses'}/${id.toLowerCase()}`,
      similarity: Number(r.similarity) || 0,
    });
    if (sources.length === RETRIEVAL_MATCH_COUNT) break;
  }
  return sources;
}

interface RpcClient {
  rpc: (
    name: string,
    args: Record<string, unknown>
  ) => PromiseLike<{ data: unknown; error: unknown }>;
}

/**
 * The top published chunks for this question, or [] if retrieval is not
 * possible for any reason. Logs a reason code only — never the question.
 */
export async function retrieveSources(
  client: RpcClient,
  question: string,
  {
    apiKey,
    fetchImpl,
    timeoutMs,
    minSimilarity = RETRIEVAL_MIN_SIMILARITY,
  }: { apiKey: string; fetchImpl?: FetchLike; timeoutMs?: number; minSimilarity?: number }
): Promise<Source[]> {
  if (!apiKey) return [];
  try {
    const embedding = await embedQuestion(question, { apiKey, fetchImpl, timeoutMs });
    const { data, error } = await client.rpc('match_knowledge_chunks', {
      query_embedding: JSON.stringify(embedding),
      match_count: RETRIEVAL_MATCH_COUNT,
      min_similarity: minSimilarity,
    });
    if (error) throw new RetrievalError('match_knowledge_chunks failed');
    return toSources(data);
  } catch (error) {
    const reason = error instanceof RetrievalError ? error.message : 'unexpected error';
    console.warn('[chat] retrieval unavailable; answering without sources', { reason });
    return [];
  }
}

/** The numbered <sources> block for the system prompt. */
export function renderSourcesBlock(sources: Source[]): string {
  return sources
    .map((s) => `Source ${s.n}: ${s.title}\nPage: ${s.page}\n${s.content}`)
    .join('\n\n');
}
