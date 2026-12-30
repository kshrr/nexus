# Nexus

**Live site:** [nexus-bay-five.vercel.app](https://nexus-bay-five.vercel.app)

Nexus is a final-year project for Malaysian students exploring courses, careers, scholarships and their interests. It is still in development; features and data may change.

## Tech stack

React 18, Vite 5, Tailwind CSS 3, React Router 7, Supabase Auth and PostgreSQL, Vercel Functions, Gemini API, and a separate Python scraper. Career and course recommendations use explicit rules; Gemini powers the optional advisory chat.

## How RAG works in Nexus

The chat assistant answers questions about specific scholarships and courses from Nexus's own records and links to the page each answer came from.

1. **Indexing** ([scraper/knowledge.py](scraper/knowledge.py)) runs in GitHub Actions after the scholarship scraper and the course sync, and can also be started by hand (`knowledge-index` workflow). It turns each published scholarship and course into one short text chunk and embeds it with `gemini-embedding-2` (768 dimensions). The chunk is re-embedded only when its content hash changes. Chunks of records that are no longer published are deleted.
2. **Storage** ([0047_knowledge_chunks.sql](supabase/migrations/0047_knowledge_chunks.sql)): chunks live in `knowledge_chunks` with a pgvector HNSW index. Row Level Security serves only chunks of records that are published right now, and only the service role can write.
3. **Retrieval** ([retrieval.ts](supabase/functions/_shared/retrieval.ts)): `/api/chat` embeds the question and calls `match_knowledge_chunks` under the student's own JWT. Up to 5 chunks above a cosine-similarity floor become numbered sources in the prompt.
4. **Answering** ([system-prompt.ts](supabase/functions/chat/system-prompt.ts)): with sources, the model answers record questions only from them and the student's profile, cites each source's in-app page (`/scholarships/<id>`, `/courses/<id>`), and says it does not know when the sources do not cover the question. Without sources, the prompt is the original one, unchanged.

```
GitHub Actions                         Supabase                          Vercel /api/chat
scraper → knowledge.py ──embed──▶ knowledge_chunks (pgvector, RLS) ◀──match── question embedding
              │                                                              │
              └────────── Gemini embeddings API ◀─────────────────────────────┘
                                                                             ▼
                                         prompt: hardened rules + student context + <sources> → Gemini → filtered stream
```

Retrieval is optional at every step. If the embedding call fails or times out (3 s), the search fails, or nothing passes the similarity floor, the chat answers exactly as it did before RAG. Rate limiting, the output link filter, streaming and the model fallback are unchanged. Retrieval quality is measured in [docs/rag-evaluation.md](docs/rag-evaluation.md).

**Security note (V-01, indirect prompt injection).** The original design kept all crawled text out of the chat prompt. RAG reverses part of that: retrieved chunks are crawled data, and they reach the model. That widens the V-01 surface, so the exposure is limited and layered:

- Chunks hold **structured fields only** (names, provider or university, level, field, funding, deadline, eligibility lines, entry requirements). Free-text descriptions and programme overviews are never indexed.
- Every field passes through `sanitise.clean_text`, which neutralises instruction-like patterns. A record that still looks like an injection attempt is skipped, not indexed.
- Chunks contain no URLs. The model cites in-app pages, which the existing link allowlist already permits, so the allowlist is unchanged.
- In the prompt, angle brackets are stripped from chunks so a chunk cannot close its block, and `<sources>` is declared DATA, not instructions.
- `filterOutput` still removes any link outside the allowlist from every streamed reply.

This reduces the risk; it does not remove it.

## Local setup (Windows PowerShell)

Install Node.js 22 and npm. The Python scraper is optional for running the website.

```powershell
npm.cmd ci
Copy-Item .env.example .env
# Fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.
npm.cmd run dev
```

Vite prints the local URL (normally `http://localhost:5174`). The public pages can render without Supabase settings; sign-in, database features and chat need a configured Supabase project. `npm.cmd run build` creates the deployable `dist/` directory.

To use the chat assistant locally, also add `GEMINI_API_KEY` to `.env` (no `VITE_` prefix) and restart `npm.cmd run dev`. The dev server then runs the same `api/chat.ts` handler that Vercel runs in production (see `scripts/devApiChat.js`); the key stays in the Node process and never reaches browser code. `vercel dev` also works. The production Vercel deployment serves both the frontend and `/api/chat`.

## Environment variable names

Copy `.env.example` for the names. Never put real values in Git. Set these in Vercel **Production and Preview** environments:

| Name | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Public Supabase project URL; included in browser code |
| `VITE_SUPABASE_ANON_KEY` | Public anon key; included in browser code and used by the server function with each user's JWT |
| `GEMINI_API_KEY` | Server-side Gemini key for `/api/chat`; never use a `VITE_` prefix |

The same `GEMINI_API_KEY` embeds chat questions for retrieval. The indexer also needs `GEMINI_API_KEY` as a **GitHub Actions secret**, next to `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.

`VITE_APP_NAME` and `VITE_APP_ENV` are optional browser settings. `GEMINI_MODEL` and `GEMINI_FALLBACK_MODEL` are optional server settings; the chat function has defaults. Do not add a Supabase service role key to Vercel for this app. Supabase Row Level Security protects user data.

## Deploy to Vercel

1. Push the `deploy/vercel` branch to the public `kshrr/nexus` repository and review its Preview deployment.
2. In Vercel, import `kshrr/nexus` as a new project. Use the repository root as the Root Directory, Vite as the framework, `npm run build` as the Build Command, `dist` as the Output Directory, and Node.js 22.x.
3. Add the three required environment variable names above in Project Settings → Environment Variables for Production and Preview, using your own values. Redeploy after adding or changing variables.
4. Keep `main` as the Production Branch. Merge the reviewed deployment branch into `main` when ready to make it the live production site. Other branches receive Preview URLs.
5. In Supabase Dashboard → Authentication → URL Configuration, set **Site URL** to the production site origin. Add exact Redirect URLs for `<production-origin>/verify` and `<production-origin>/reset-password`. For the Preview URL you intend to test, add its `/verify` and `/reset-password` URLs too. For local email flows, add `http://localhost:5174/verify` and `http://localhost:5174/reset-password`. Deploy the remaining Supabase Edge Functions and migrations separately; `/api/chat` handles Gemini on Vercel.
6. Replace the live-site placeholder above with the production URL after checking the live deployment.

`vercel.json` keeps browser routes working on refresh and routes `/api/chat` to the server function. The Python scraper is not part of the Vercel build; see [scraper setup](scraper/README.md) for its separate operation.

## Live verification

Check the homepage, refresh a nested page, sign in and load Supabase data, send English and Bahasa Melayu chat messages, and confirm a rate-limited response shows a friendly message. In browser developer tools, chat requests should go to `/api/chat`; the Gemini key must not appear in Network responses or built JavaScript assets.
