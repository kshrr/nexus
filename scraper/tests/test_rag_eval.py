"""Scoring for the retrieval evaluation. Fake retrieval results only: no API, no database."""
from __future__ import annotations

import json
from datetime import datetime, timezone

import pytest

from scraper.eval.run_rag_eval import (
    index_looks_empty,
    main,
    Question,
    Result,
    load_questions,
    render_report,
    retrieve,
    score,
    suggest_threshold,
)

A, B, C = (f"{d}" * 8 + "-1111-4111-8111-111111111111" for d in "abc")


def q(qid, expected, lang="en"):
    return Question(qid, f"question {qid}", lang, expected, "scholarship" if expected else None)


def rows(*pairs):
    return [{"source_id": sid, "source_type": "scholarship", "similarity": sim} for sid, sim in pairs]


def test_hits_at_one_and_five_and_mean_reciprocal_rank():
    results = [
        Result(q("1", A), rows((A, 0.9), (B, 0.6))),  # rank 1
        Result(q("2", B, "ms"), rows((A, 0.7), (B, 0.65))),  # rank 2
        Result(q("3", C), rows((A, 0.5), (B, 0.4))),  # miss
        Result(q("ctrl", None), rows((A, 0.3))),  # control: not scored
    ]
    s = score(results)
    assert (s.total, s.hit1, s.hit5) == (3, 1, 2)
    assert s.mrr == pytest.approx((1 + 0.5 + 0) / 3)
    assert s.by_language == {"en": {"total": 2, "hit1": 1, "hit5": 1}, "ms": {"total": 1, "hit1": 0, "hit5": 1}}
    assert s.misses == ["3"]


def test_only_the_top_five_count():
    six = rows((B, 0.9), (B, 0.8), (B, 0.7), (B, 0.6), (B, 0.55), (A, 0.5))
    assert Result(q("1", A), six).rank is None


def test_threshold_separates_real_matches_from_off_topic_questions():
    results = [
        Result(q("1", A), rows((A, 0.81))),
        Result(q("2", B), rows((B, 0.74))),
        Result(q("3", C), rows((C, 0.69))),
        Result(q("c1", None), rows((A, 0.52))),
        Result(q("c2", None), rows((B, 0.58))),
    ]
    t = suggest_threshold(results)
    assert 0.58 < t.value <= 0.69
    assert (t.kept_hits, t.total_hits, t.rejected_controls, t.total_controls) == (3, 3, 2, 2)


def test_threshold_sits_in_the_middle_of_the_gap_not_on_a_control():
    results = [
        Result(q("1", A), rows((A, 0.798))),
        Result(q("2", B), rows((B, 0.85))),
        Result(q("c1", None), rows((A, 0.689))),
        Result(q("c2", None), rows((B, 0.56))),
    ]
    t = suggest_threshold(results)
    assert t.value == 0.74
    assert (t.gap_low, t.gap_high) == (0.689, 0.798)
    assert (t.kept_hits, t.rejected_controls) == (2, 2)


def test_report_explains_the_gap():
    results = [Result(q("1", A), rows((A, 0.8))), Result(q("c", None), rows((B, 0.6)))]
    report = render_report(results, score(results), suggest_threshold(results), run_at=datetime(2026, 12, 25, tzinfo=timezone.utc), chat_floor=0.7)
    assert "**0.70**" in report
    assert "between the highest-scoring control (0.600) and the lowest-scoring correct record (0.800)" in report


def test_threshold_prefers_keeping_correct_sources_on_a_tie():
    results = [Result(q("1", A), rows((A, 0.6))), Result(q("c", None), rows((A, 0.65)))]
    assert suggest_threshold(results).value == 0.0


def test_no_threshold_without_any_correct_retrieval():
    assert suggest_threshold([Result(q("1", A), rows((B, 0.9)))]) is None


def test_report_holds_the_date_models_and_numbers():
    results = [Result(q("1", A), rows((A, 0.9))), Result(q("c", None), rows((B, 0.4)))]
    report = render_report(
        results,
        score(results),
        suggest_threshold(results),
        run_at=datetime(2026, 12, 25, 9, 30, tzinfo=timezone.utc),
        chat_floor=0.55,
    )
    for expected in (
        "2026-12-25 09:30 UTC",
        "`gemini-embedding-2`, 768 dimensions",
        "| Expected record ranked first (hit@1) | 1/1 (100%) |",
        "| Expected record in the top 5 (hit@5) | 1/1 (100%) |",
        "Suggested `min_similarity`: **",
        "at the time of this run: 0.55",
        "none (control)",
    ):
        assert expected in report


def test_questions_file_is_validated(tmp_path):
    path = tmp_path / "q.json"
    path.write_text(json.dumps({"questions": [{"id": "1", "question": "x", "language": "fr"}]}), encoding="utf-8")
    with pytest.raises(ValueError, match="language"):
        load_questions(path)
    path.write_text(
        json.dumps({"questions": [{"id": "1", "question": "x", "language": "en"}] * 2}), encoding="utf-8"
    )
    with pytest.raises(ValueError, match="unique"):
        load_questions(path)


def test_retrieval_uses_the_chat_query_prefix_and_no_similarity_floor():
    class Embedder:
        def embed_texts(self, texts):
            self.texts = texts
            return [[0.0] * 768 for _ in texts]

    class Client:
        def rpc(self, name, payload):
            self.call = (name, payload)
            return [{"source_id": A, "source_type": "course", "similarity": 0.7, "content": "x"}]

    embedder, client = Embedder(), Client()
    [result] = retrieve(client, embedder, [q("1", A)])
    assert embedder.texts == ["task: search result | query: question 1"]
    name, payload = client.call
    assert name == "match_knowledge_chunks"
    assert payload["match_count"] == 5 and payload["min_similarity"] == 0
    assert result.retrieved == [{"source_id": A, "source_type": "course", "similarity": 0.7}]


def test_the_real_questions_file_is_balanced_and_well_formed():
    import re

    questions = load_questions()
    answerable = [x for x in questions if x.expected_source_id]
    controls = [x for x in questions if not x.expected_source_id]
    assert len(answerable) == 30
    assert sum(x.language == "en" for x in answerable) == 15
    assert sum(x.language == "ms" for x in answerable) == 15
    assert len(controls) >= 4
    uuid = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")
    assert all(uuid.match(x.expected_source_id) for x in answerable)
    assert all(x.expected_source_type in ("scholarship", "course") for x in answerable)
    assert len({x.expected_source_id for x in answerable}) == 30, "each question targets a different record"


def test_an_empty_index_is_reported_as_such_not_as_a_zero_score():
    assert index_looks_empty([Result(q("1", A), []), Result(q("c", None), [])])
    assert not index_looks_empty([Result(q("1", A), []), Result(q("c", None), rows((B, 0.1)))])
    assert not index_looks_empty([])


def test_the_run_stops_without_writing_a_report_when_nothing_comes_back(tmp_path, monkeypatch, capsys):
    import scraper.eval.run_rag_eval as run

    report = tmp_path / "report.md"
    monkeypatch.setattr(run, "GeminiEmbedder", lambda: None)
    monkeypatch.setattr(run, "retrieve", lambda client, embedder, questions: [Result(x, []) for x in questions])
    monkeypatch.setenv("SUPABASE_URL", "https://example.supabase.co")
    monkeypatch.setenv("SUPABASE_ANON_KEY", "public-anon")
    assert main(["--report", str(report)]) == 2
    assert not report.exists()
    assert "index is empty" in capsys.readouterr().out
