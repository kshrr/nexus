# RAG retrieval evaluation

- **Date:** 2026-12-26 11:46 UTC
- **Embedding model:** `gemini-embedding-2`, 768 dimensions, query prefix `task: search result | query: …`
- **Search:** `match_knowledge_chunks`, cosine similarity, top 5, `min_similarity` 0, called with the public anon key (published records only)
- **Scope:** retrieval only; no answer is generated
- **Questions:** 30 with an expected record, 6 off-topic controls

## Results

| Measure | Result |
|---|---|
| Expected record ranked first (hit@1) | 29/30 (97%) |
| Expected record in the top 5 (hit@5) | 30/30 (100%) |
| Mean reciprocal rank | 0.983 |
| English: hit@1 / hit@5 | 14/15 (93%) / 15/15 (100%) |
| Bahasa Melayu: hit@1 / hit@5 | 15/15 (100%) / 15/15 (100%) |

## Similarity floor

Suggested `min_similarity`: **0.74**. At that floor 30/30 (100%) of the correct records found in the top 5 still pass, and 6/6 (100%) of the off-topic controls get no source. It sits in the middle of the gap between the highest-scoring control (0.689) and the lowest-scoring correct record (0.798).

`RETRIEVAL_MIN_SIMILARITY` in `supabase/functions/_shared/retrieval.ts` at the time of this run: 0.55. Set to **0.74** after this run.

## Per question

| Id | Lang | Expected | Rank | Similarity of expected | Best similarity |
|---|---|---|---|---|---|
| s01 | en | scholarship `dd270bbc` | 1 | 0.818 | 0.818 |
| s02 | ms | scholarship `379c07a9` | 1 | 0.803 | 0.803 |
| s03 | en | scholarship `919d7c99` | 1 | 0.833 | 0.833 |
| s04 | ms | scholarship `8b9528af` | 1 | 0.809 | 0.809 |
| s05 | en | scholarship `63cca8ca` | 1 | 0.812 | 0.812 |
| s06 | ms | scholarship `183872d5` | 1 | 0.812 | 0.812 |
| s07 | en | scholarship `52359b2d` | 1 | 0.830 | 0.830 |
| s08 | ms | scholarship `11faa598` | 1 | 0.798 | 0.798 |
| s09 | en | scholarship `bdced487` | 1 | 0.811 | 0.811 |
| s10 | ms | scholarship `4a8f4cdc` | 1 | 0.813 | 0.813 |
| s11 | en | scholarship `7bb25078` | 1 | 0.832 | 0.832 |
| s12 | ms | scholarship `f534cfff` | 1 | 0.835 | 0.835 |
| s13 | en | scholarship `15046815` | 1 | 0.875 | 0.875 |
| s14 | ms | scholarship `52c16a44` | 1 | 0.836 | 0.836 |
| s15 | en | scholarship `fa5345aa` | 1 | 0.851 | 0.851 |
| s16 | ms | scholarship `5807a1cd` | 1 | 0.805 | 0.805 |
| c01 | en | course `30b982d6` | 1 | 0.877 | 0.877 |
| c02 | ms | course `78a33640` | 1 | 0.798 | 0.798 |
| c03 | en | course `629ad629` | 2 | 0.804 | 0.809 |
| c04 | ms | course `8955e393` | 1 | 0.819 | 0.819 |
| c05 | en | course `84d2b488` | 1 | 0.867 | 0.867 |
| c06 | ms | course `18c29e31` | 1 | 0.845 | 0.845 |
| c07 | en | course `e70c36e2` | 1 | 0.879 | 0.879 |
| c08 | ms | course `74ba8537` | 1 | 0.822 | 0.822 |
| c09 | en | course `05a05a62` | 1 | 0.845 | 0.845 |
| c10 | ms | course `c64ebd58` | 1 | 0.807 | 0.807 |
| c11 | en | course `af4056d5` | 1 | 0.864 | 0.864 |
| c12 | ms | course `a6ae20e1` | 1 | 0.838 | 0.838 |
| c13 | en | course `2651cda3` | 1 | 0.850 | 0.850 |
| c14 | ms | course `61526d2d` | 1 | 0.866 | 0.866 |
| x01 | en | none (control) | — | — | 0.576 |
| x02 | ms | none (control) | — | — | 0.688 |
| x03 | en | none (control) | — | — | 0.559 |
| x04 | ms | none (control) | — | — | 0.689 |
| x05 | en | none (control) | — | — | 0.602 |
| x06 | ms | none (control) | — | — | 0.620 |
