"""Retrieval-only evaluation for the chat assistant.

    python -m scraper.eval.run_rag_eval --env-file .env

Runs every question in rag_questions.json through the same retrieval the chat
uses -- gemini-embedding-2 query embedding, then match_knowledge_chunks with
match_count 5 -- and reports how often the expected record came back first
(hit@1) and in the top five (hit@5). No answer is generated.

The RPC is called with the public anon key, so it sees what a signed-in
student's chat sees: chunks of published records only (0047's read policy).
It is called with min_similarity 0, so every score is visible; the script then
suggests a similarity floor from the scores of the correct matches and of the
off-topic control questions (which no record should answer).

Results go to docs/rag-evaluation.md. The script prints counts and record ids
only; it never prints a key.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path

from ..db import SupabaseClient, redact
from ..embeddings import EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, GeminiEmbedder, query_text

HERE = Path(__file__).resolve().parent
QUESTIONS = HERE / "rag_questions.json"
REPORT = HERE.parents[1] / "docs" / "rag-evaluation.md"
TOP_K = 5

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")


# -----------------------------------------------------------------------------
# questions
# -----------------------------------------------------------------------------
@dataclass(frozen=True)
class Question:
    id: str
    question: str
    language: str  # 'en' or 'ms'
    expected_source_id: str | None  # None for an off-topic control question
    expected_source_type: str | None = None


def load_questions(path: Path = QUESTIONS) -> list[Question]:
    data = json.loads(path.read_text(encoding="utf-8"))
    questions = []
    for item in data["questions"]:
        if item["language"] not in ("en", "ms"):
            raise ValueError(f"{item['id']}: language must be en or ms")
        questions.append(
            Question(
                item["id"],
                item["question"],
                item["language"],
                item.get("expected_source_id"),
                item.get("expected_source_type"),
            )
        )
    ids = [q.id for q in questions]
    if len(ids) != len(set(ids)):
        raise ValueError("question ids must be unique")
    return questions


# -----------------------------------------------------------------------------
# scoring -- pure, so it is tested without the API or the database
# -----------------------------------------------------------------------------
@dataclass
class Result:
    question: Question
    retrieved: list[dict]  # [{source_id, source_type, similarity}], best first

    @property
    def rank(self) -> int | None:
        """1-based position of the expected record, or None if it is not in the top five."""
        for i, row in enumerate(self.retrieved[:TOP_K], start=1):
            if str(row["source_id"]) == self.question.expected_source_id:
                return i
        return None

    @property
    def top_similarity(self) -> float | None:
        return float(self.retrieved[0]["similarity"]) if self.retrieved else None

    @property
    def expected_similarity(self) -> float | None:
        for row in self.retrieved[:TOP_K]:
            if str(row["source_id"]) == self.question.expected_source_id:
                return float(row["similarity"])
        return None


@dataclass
class Scores:
    total: int = 0
    hit1: int = 0
    hit5: int = 0
    mrr: float = 0.0
    by_language: dict[str, dict[str, int]] = field(default_factory=dict)
    misses: list[str] = field(default_factory=list)


def score(results: list[Result]) -> Scores:
    """hit@1, hit@5 and mean reciprocal rank over the answerable questions."""
    s = Scores()
    reciprocal = 0.0
    for r in results:
        if r.question.expected_source_id is None:
            continue
        s.total += 1
        lang = s.by_language.setdefault(r.question.language, {"total": 0, "hit1": 0, "hit5": 0})
        lang["total"] += 1
        rank = r.rank
        if rank is None:
            s.misses.append(r.question.id)
            continue
        s.hit5 += 1
        lang["hit5"] += 1
        reciprocal += 1 / rank
        if rank == 1:
            s.hit1 += 1
            lang["hit1"] += 1
    s.mrr = reciprocal / s.total if s.total else 0.0
    return s


@dataclass
class Threshold:
    value: float
    kept_hits: int  # answerable questions whose correct record still passes
    total_hits: int
    rejected_controls: int  # control questions left with no source at all
    total_controls: int
    gap_low: float | None = None  # highest control score below the floor
    gap_high: float | None = None  # lowest correct-record score above it


def suggest_threshold(results: list[Result]) -> Threshold | None:
    """The similarity floor that best separates real matches from off-topic questions.

    Candidates are every observed score (rounded to 0.01). For each, count the
    correct records that still pass and the control questions whose best chunk
    falls below it; pick the floor with the most of both. That floor is then
    moved to the middle of the gap between the highest rejected control and
    the lowest kept correct record, so neither side sits right on the edge
    (a floor 0.001 above a control lets a slightly reworded off-topic question
    through). Among ties the lowest is taken before centring -- losing a
    correct source costs a student more than an extra
    loosely related one, which the prompt tells the model to ignore.
    """
    hits = [r.expected_similarity for r in results if r.question.expected_source_id and r.expected_similarity is not None]
    controls = [r.top_similarity for r in results if r.question.expected_source_id is None and r.top_similarity is not None]
    if not hits:
        return None
    candidates = sorted({round(v, 2) for v in hits + controls} | {0.0})
    best = None
    for t in candidates:
        kept = sum(1 for h in hits if h >= t)
        rejected = sum(1 for c in controls if c < t)
        key = (kept + rejected, -t)
        if best is None or key > best[0]:
            best = (key, Threshold(t, kept, len(hits), rejected, len(controls)))
    chosen = best[1]
    below = [c for c in controls if c < chosen.value]
    above = [h for h in hits if h >= chosen.value]
    if below and above:
        lower, upper = max(below), min(above)
        mid = round((lower + upper) / 2, 2)
        if lower < mid <= upper:
            chosen = Threshold(mid, chosen.kept_hits, chosen.total_hits, chosen.rejected_controls, chosen.total_controls, lower, upper)
    return chosen


def index_looks_empty(results: list[Result]) -> bool:
    """With min_similarity 0 the search returns the nearest chunks whatever their
    score, so a non-empty, visible index always returns something. Nothing for
    every question means there is nothing to search, which must not be
    reported as a 0% score."""
    return bool(results) and all(not r.retrieved for r in results)


# -----------------------------------------------------------------------------
# the report
# -----------------------------------------------------------------------------
def pct(n: int, d: int) -> str:
    return f"{n}/{d} ({100 * n / d:.0f}%)" if d else "0/0"


def render_report(results: list[Result], scores: Scores, threshold: Threshold | None, *, run_at: datetime, chat_floor: float | None) -> str:
    controls = [r for r in results if r.question.expected_source_id is None]
    lines = [
        "# RAG retrieval evaluation",
        "",
        f"- **Date:** {run_at.strftime('%Y-%m-%d %H:%M UTC')}",
        f"- **Embedding model:** `{EMBEDDING_MODEL}`, {EMBEDDING_DIMENSIONS} dimensions, query prefix `task: search result | query: …`",
        "- **Search:** `match_knowledge_chunks`, cosine similarity, top 5, `min_similarity` 0, called with the public anon key (published records only)",
        "- **Scope:** retrieval only; no answer is generated",
        f"- **Questions:** {scores.total} with an expected record, {len(controls)} off-topic controls",
        "",
        "## Results",
        "",
        "| Measure | Result |",
        "|---|---|",
        f"| Expected record ranked first (hit@1) | {pct(scores.hit1, scores.total)} |",
        f"| Expected record in the top 5 (hit@5) | {pct(scores.hit5, scores.total)} |",
        f"| Mean reciprocal rank | {scores.mrr:.3f} |",
    ]
    for lang, label in (("en", "English"), ("ms", "Bahasa Melayu")):
        b = scores.by_language.get(lang)
        if b:
            lines.append(f"| {label}: hit@1 / hit@5 | {pct(b['hit1'], b['total'])} / {pct(b['hit5'], b['total'])} |")

    lines += ["", "## Similarity floor", ""]
    if threshold:
        lines += [
            f"Suggested `min_similarity`: **{threshold.value:.2f}**. At that floor "
            f"{pct(threshold.kept_hits, threshold.total_hits)} of the correct records found in the top 5 still pass, and "
            f"{pct(threshold.rejected_controls, threshold.total_controls)} of the off-topic controls get no source.",
        ]
        if threshold.gap_low is not None and threshold.gap_high is not None:
            lines[-1] += (
                f" It sits in the middle of the gap between the highest-scoring control ({threshold.gap_low:.3f}) "
                f"and the lowest-scoring correct record ({threshold.gap_high:.3f})."
            )
    else:
        lines.append("No correct record was retrieved, so no floor can be suggested.")
    if chat_floor is not None:
        lines += ["", f"`RETRIEVAL_MIN_SIMILARITY` in `supabase/functions/_shared/retrieval.ts` at the time of this run: {chat_floor:.2f}."]

    lines += ["", "## Per question", "", "| Id | Lang | Expected | Rank | Similarity of expected | Best similarity |", "|---|---|---|---|---|---|"]
    for r in results:
        q = r.question
        expected = f"{q.expected_source_type or ''} `{q.expected_source_id[:8]}`" if q.expected_source_id else "none (control)"
        rank = "—" if q.expected_source_id is None else (str(r.rank) if r.rank else "miss")
        sim = f"{r.expected_similarity:.3f}" if r.expected_similarity is not None else "—"
        top = f"{r.top_similarity:.3f}" if r.top_similarity is not None else "—"
        lines.append(f"| {q.id} | {q.language} | {expected} | {rank} | {sim} | {top} |")
    lines.append("")
    return "\n".join(lines)


# -----------------------------------------------------------------------------
# the run
# -----------------------------------------------------------------------------
def load_env_file(path: str) -> None:
    """Set KEY=VALUE lines from a local env file without printing anything.
    Values already in the environment win."""
    for line in Path(path).read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key, value = key.strip(), value.strip().strip('"').strip("'")
        if key and value and key not in os.environ:
            os.environ[key] = value


def chat_floor() -> float | None:
    source = HERE.parents[1] / "supabase" / "functions" / "_shared" / "retrieval.ts"
    for line in source.read_text(encoding="utf-8").splitlines():
        if line.startswith("export const RETRIEVAL_MIN_SIMILARITY"):
            return float(line.split("=", 1)[1].strip().rstrip(";"))
    return None


def retrieve(client, embedder, questions: list[Question]) -> list[Result]:
    vectors = embedder.embed_texts([query_text(q.question) for q in questions])
    results = []
    for q, vector in zip(questions, vectors, strict=True):
        rows = client.rpc(
            "match_knowledge_chunks",
            {"query_embedding": json.dumps(vector), "match_count": TOP_K, "min_similarity": 0},
        ) or []
        results.append(Result(q, [{k: row[k] for k in ("source_id", "source_type", "similarity")} for row in rows]))
    return results


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Retrieval-only evaluation for the Nexus chat assistant")
    ap.add_argument("--env-file", help="read SUPABASE_URL / VITE_SUPABASE_URL, the anon key and GEMINI_API_KEY from this file")
    ap.add_argument("--questions", default=str(QUESTIONS))
    ap.add_argument("--report", default=str(REPORT))
    args = ap.parse_args(argv)
    if args.env_file:
        load_env_file(args.env_file)

    url = os.environ.get("SUPABASE_URL") or os.environ.get("VITE_SUPABASE_URL", "")
    anon = os.environ.get("SUPABASE_ANON_KEY") or os.environ.get("VITE_SUPABASE_ANON_KEY", "")
    try:
        client = SupabaseClient(url, anon, service_role=False)
        questions = load_questions(Path(args.questions))
        results = retrieve(client, GeminiEmbedder(), questions)
    except Exception as error:  # noqa: BLE001 -- reported, redacted, and the run stops
        print(redact(f"evaluation failed: {error}"), flush=True)
        return 1

    if index_looks_empty(results):
        print(
            "no question returned any chunk, not even the off-topic controls. That is not a retrieval score: "
            "the index is empty (has `python -m scraper.knowledge` run, without --dry-run?) or its rows are "
            "not visible to the anon key. The report was not written.",
            flush=True,
        )
        return 2

    scores = score(results)
    threshold = suggest_threshold(results)
    report = render_report(results, scores, threshold, run_at=datetime.now(timezone.utc), chat_floor=chat_floor())
    Path(args.report).write_text(report, encoding="utf-8")
    print(f"hit@1 {pct(scores.hit1, scores.total)}  hit@5 {pct(scores.hit5, scores.total)}  MRR {scores.mrr:.3f}")
    if threshold:
        print(f"suggested min_similarity {threshold.value:.2f}")
    if scores.misses:
        print("missed: " + ", ".join(scores.misses))
    print(f"report written to {args.report}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
