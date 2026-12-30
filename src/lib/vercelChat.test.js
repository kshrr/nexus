import { afterEach, describe, expect, it, vi } from 'vitest';

const auth = vi.hoisted(() => ({ getUser: vi.fn(), client: {} }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { getUser: auth.getUser }, ...auth.client }),
}));

import chat, { fetchGeminiWithRetry, upstreamFailure } from '../../api/chat.ts';

afterEach(() => {
  vi.unstubAllEnvs();
  auth.getUser.mockReset();
  auth.client = {};
});

const request = (message) =>
  new Request('https://nexus.example/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });

describe('/api/chat', () => {
  it('rejects blank questions before contacting Supabase', async () => {
    const response = await chat.fetch(request('   '));
    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('EMPTY_MESSAGE');
  });

  it('enforces both the message and request limits', async () => {
    const messageResponse = await chat.fetch(request('a'.repeat(1001)));
    expect(messageResponse.status).toBe(400);
    expect((await messageResponse.json()).error.code).toBe('MESSAGE_TOO_LONG');

    const bodyResponse = await chat.fetch(request('a'.repeat(4096)));
    expect(bodyResponse.status).toBe(413);
    expect((await bodyResponse.json()).error.code).toBe('MESSAGE_TOO_LONG');
  });

  it('requires a signed-in caller', async () => {
    const response = await chat.fetch(request('What does my result mean?'));
    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe('UNAUTHENTICATED');
  });

  it('passes the bearer token to Supabase for validation', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-test-anon');
    auth.getUser.mockResolvedValue({ data: { user: null }, error: new Error('invalid token') });
    const response = await chat.fetch(
      new Request('https://nexus.example/api/chat', {
        method: 'POST',
        headers: { Authorization: 'Bearer test.jwt.token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Hello' }),
      })
    );
    expect(auth.getUser).toHaveBeenCalledWith('test.jwt.token');
    expect(response.status).toBe(401);
  });

  describe('slow or missing Gemini models', () => {
    const sseOk = () =>
      new Response('data: {"candidates":[]}\n\n', {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream' },
      });
    /** A fetch that never answers until it is aborted, like a stalled model. */
    const hangs = (_url, init) =>
      new Promise((_, reject) => {
        init.signal.addEventListener('abort', () =>
          reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
        );
      });

    afterEach(() => vi.unstubAllGlobals());

    it('moves to the fallback model when the main model does not start in time', async () => {
      vi.stubEnv('GEMINI_API_KEY', 'test-key');
      const fetchMock = vi.fn().mockImplementationOnce(hangs).mockResolvedValueOnce(sseOk());
      vi.stubGlobal('fetch', fetchMock);

      const result = await fetchGeminiWithRetry('{}', { startTimeoutMs: 20 });

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(fetchMock.mock.calls[0][0]).toContain('/models/gemini-3.6-flash:');
      expect(fetchMock.mock.calls[1][0]).toContain('/models/gemini-3.5-flash-lite:');
      expect(result.model).toBe('gemini-3.5-flash-lite');
      expect(result.response.ok).toBe(true);
    });

    it('moves to the fallback model when the main model name is not found', async () => {
      vi.stubEnv('GEMINI_API_KEY', 'test-key');
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce(new Response('{}', { status: 404 }))
        .mockResolvedValueOnce(sseOk());
      vi.stubGlobal('fetch', fetchMock);

      const result = await fetchGeminiWithRetry('{}', { startTimeoutMs: 1000 });

      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(result.model).toBe('gemini-3.5-flash-lite');
    });

    it('gives up when the fallback model also stalls', async () => {
      vi.stubEnv('GEMINI_API_KEY', 'test-key');
      vi.stubGlobal('fetch', vi.fn().mockImplementation(hangs));
      await expect(fetchGeminiWithRetry('{}', { startTimeoutMs: 20 })).rejects.toThrow();
    });
  });

  describe('retrieval', () => {
    const SCHOLARSHIP = '11111111-1111-4111-8111-111111111111';
    const chunk = {
      source_type: 'scholarship',
      source_id: SCHOLARSHIP,
      title: 'Program Penajaan Nasional (JPA)',
      content: 'Scholarship / Biasiswa: Program Penajaan Nasional',
      url: 'https://www.jpa.gov.my/ppn',
      similarity: 0.8,
    };

    /** A caller-scoped Supabase client: every table read resolves to empty data. */
    function signedIn({ allowed = true, chunks = [chunk], rpcError = null } = {}) {
      const query = () => {
        const result = { data: [], count: 0, error: null };
        const builder = {
          select: () => builder,
          eq: () => builder,
          in: () => builder,
          order: () => builder,
          limit: () => builder,
          maybeSingle: () => Promise.resolve({ data: null, error: null }),
          insert: () => Promise.resolve({ error: null }),
          then: (resolve, reject) => Promise.resolve(result).then(resolve, reject),
        };
        return builder;
      };
      const rpc = vi.fn(async (name) => {
        if (name === 'consume_rate_limit') return { data: { allowed }, error: null };
        if (name === 'match_knowledge_chunks')
          return { data: rpcError ? null : chunks, error: rpcError };
        throw new Error(`unexpected rpc ${name}`);
      });
      auth.client = { rpc, from: vi.fn(query) };
      auth.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
      vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
      vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-test-anon');
      vi.stubEnv('GEMINI_API_KEY', 'test-key');
      return rpc;
    }

    const reply = `Program Penajaan Nasional is for SPM leavers. [Program Penajaan Nasional](/scholarships/${SCHOLARSHIP})`;
    const geminiStream = () =>
      new Response(
        `data: ${JSON.stringify({
          candidates: [{ content: { parts: [{ text: reply }] }, finishReason: 'STOP' }],
        })}\n\n`,
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
      );
    const embedding = () =>
      new Response(JSON.stringify({ embedding: { values: Array(768).fill(0.01) } }), {
        status: 200,
      });

    function stubFetch({ embed = embedding } = {}) {
      const fetchMock = vi.fn(async (url) => {
        if (String(url).includes(':embedContent')) return embed();
        if (String(url).includes(':streamGenerateContent')) return geminiStream();
        throw new Error(`unexpected fetch ${url}`);
      });
      vi.stubGlobal('fetch', fetchMock);
      return fetchMock;
    }
    const ask = (message = 'Apa itu PPN?') =>
      chat.fetch(
        new Request('https://nexus.example/api/chat', {
          method: 'POST',
          headers: { Authorization: 'Bearer test.jwt.token', 'Content-Type': 'application/json' },
          body: JSON.stringify({ message }),
        })
      );
    const systemPrompt = (fetchMock) => {
      const call = fetchMock.mock.calls.find(([url]) =>
        String(url).includes(':streamGenerateContent')
      );
      return JSON.parse(call[1].body).systemInstruction.parts[0].text;
    };
    const events = async (response) =>
      (await response.text())
        .split('\n\n')
        .filter(Boolean)
        .map((frame) => JSON.parse(frame.replace(/^data: /, '')));

    afterEach(() => vi.unstubAllGlobals());

    it('grounds the answer in retrieved sources and streams the cited reply', async () => {
      const rpc = signedIn();
      const fetchMock = stubFetch();
      const response = await ask();
      expect(response.status).toBe(200);
      const frames = await events(response);
      expect(frames.at(-1)).toEqual({ done: true, message: reply });

      const prompt = systemPrompt(fetchMock);
      expect(prompt).toContain(
        `Source 1: Program Penajaan Nasional (JPA)\nPage: /scholarships/${SCHOLARSHIP}`
      );
      expect(prompt).toMatch(/answer only from those sources/);
      const match = rpc.mock.calls.find(([name]) => name === 'match_knowledge_chunks');
      expect(match[1]).toMatchObject({ match_count: 5 });
    });

    it('checks the rate limit before spending an embedding call', async () => {
      signedIn({ allowed: false });
      const fetchMock = stubFetch();
      const response = await ask();
      expect(response.status).toBe(429);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it.each([
      ['the embedding call fails', { embed: () => new Response('{}', { status: 503 }) }, {}],
      ['match_knowledge_chunks fails', {}, { rpcError: { message: 'relation does not exist' } }],
      ['nothing relevant is found', {}, { chunks: [] }],
    ])('falls back to the original prompt when %s', async (_label, fetchOptions, clientOptions) => {
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      signedIn(clientOptions);
      const fetchMock = stubFetch(fetchOptions);
      const response = await ask();
      expect(response.status).toBe(200);
      expect((await events(response)).at(-1)).toMatchObject({ done: true });
      const prompt = systemPrompt(fetchMock);
      expect(prompt).not.toContain('<sources>');
      expect(prompt).toMatch(/none of them are in your context/);
    });
  });

  it('imports its TypeScript files with .js specifiers, which Vercel can load', async () => {
    const { readFileSync } = await import('node:fs');
    for (const file of ['api/chat.ts', 'supabase/functions/chat/system-prompt.ts']) {
      const source = readFileSync(file, 'utf8');
      const relative = [...source.matchAll(/from '(\.{1,2}\/[^']+)'/g)].map((m) => m[1]);
      expect(relative.length).toBeGreaterThan(0);
      for (const specifier of relative) expect(specifier, `${file}: ${specifier}`).toMatch(/\.js$/);
    }
  });

  it('includes the upstream status in the operator detail', async () => {
    const body = await upstreamFailure(500, 'gemini-3.6-flash').json();
    expect(body.error.code).toBe('AI_UNAVAILABLE');
    expect(body.error.detail).toBe('Gemini responded 500 for model gemini-3.6-flash');
  });

  it('shows a friendly message when Gemini returns 429', async () => {
    const response = upstreamFailure(429);
    expect(response.status).toBe(429);
    expect((await response.json()).error).toEqual({
      code: 'RATE_LIMITED',
      message: "You've reached the message limit for now. Try again in an hour.",
    });
  });
});
