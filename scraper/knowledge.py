"""Index published scholarships and courses for chat retrieval.

    python -m scraper.knowledge            index (needs the service-role key and GEMINI_API_KEY)
    python -m scraper.knowledge --dry-run  read and plan only; no embedding, no writes

One short chunk per published record goes into public.knowledge_chunks
(supabase/migrations/0047). A chunk is re-embedded only when its content hash
changes; a chunk whose record is no longer published is deleted.

WHAT GOES INTO A CHUNK -- STRUCTURED FIELDS ONLY
  These chunks are sent to the chat model, so anything in them is something a
  compromised provider page could try to address the model with (V-01,
  architecture.md §12.2). Free-text descriptions and programme overviews are
  therefore left out. What remains -- names, provider, levels, fields, funding,
  deadline, eligibility lines, entry requirements -- is passed through
  sanitise.clean_text, which neutralises instruction-like patterns, and a
  record that still looks like an injection attempt is not indexed at all.

LINKS
  The chunk text holds no URL. The assistant cites the record's page inside
  Nexus (/scholarships/<id>, /courses/<id>), which the chat's link filter
  allows and which shows the official link. The official link is stored in the
  `url` column for reference.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
import time
from dataclasses import dataclass, field
from datetime import date

from .db import ScraperDbError, SupabaseClient, client_from_env, redact
from .embeddings import EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, Embedder, EmbeddingError, GeminiEmbedder
from .sanitise import SUSPICION_THRESHOLD, clean_text, clean_url

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

MAX_CONTENT = 3500  # the table allows 4,000
MAX_ENTRY_REQUIREMENTS = 1000  # also clean_text's default cap for an unlisted field
MAX_CRITERIA = 12
PAGE = 1000  # PostgREST's default maximum rows per response
WRITE_BATCH = 50
#: Chunks embedded and written together. Each batch is saved before the next
#: starts, so a rate limit or a crash keeps the work done so far and the next
#: run carries on (unchanged chunks are skipped by their content hash).
EMBED_BATCH = 20

LEVEL_NAMES = {
    "spm": "SPM",
    "stpm": "STPM",
    "stam": "STAM",
    "matriculation": "Matriculation",
    "foundation": "Foundation",
    "diploma": "Diploma",
    "degree": "Bachelor's degree",
}


def log(message: str) -> None:
    print(redact(message), flush=True)


@dataclass(frozen=True)
class Chunk:
    source_type: str
    source_id: str
    title: str
    content: str
    url: str | None

    @property
    def key(self) -> tuple[str, str]:
        return (self.source_type, self.source_id)

    def content_hash(self, model: str = EMBEDDING_MODEL, dimensions: int = EMBEDDING_DIMENSIONS) -> str:
        return chunk_hash(self, model, dimensions)


@dataclass
class Skipped:
    source_type: str
    source_id: str
    reason: str


# -----------------------------------------------------------------------------
# chunk building
# -----------------------------------------------------------------------------
def _clean(value, field_name: str, findings: list[str], limit: int | None = None) -> str | None:
    if value is None:
        return None
    text, found = clean_text(str(value), field_name)
    findings.extend(f for f in found if f != "over-length")
    if text and limit and len(text) > limit:
        text = text[:limit].rsplit(" ", 1)[0] + "…"
    return text


def _levels(values) -> str | None:
    names = [LEVEL_NAMES.get(str(v).lower(), str(v)) for v in values or [] if v]
    return ", ".join(dict.fromkeys(names)) or None


def _deadline(value) -> str:
    if not value:
        return "No fixed date (rolling or not published) / Tiada tarikh tetap"
    try:
        return date.fromisoformat(str(value)[:10]).strftime("%d %B %Y")
    except ValueError:
        return "No fixed date (rolling or not published) / Tiada tarikh tetap"


def _duration(months) -> str | None:
    try:
        months = int(months)
    except (TypeError, ValueError):
        return None
    if months <= 0:
        return None
    years = months / 12
    return f"{months} months (about {years:g} years)" if months % 12 else f"{months} months ({years:g} years)"


def _finish(lines: list[str], findings: list[str], source_type: str, source_id: str, title: str, url):
    if len(set(findings)) >= SUSPICION_THRESHOLD:
        return Skipped(source_type, source_id, "instruction-like text in the record")
    content = "\n".join(lines)
    if len(content) > MAX_CONTENT:
        content = content[:MAX_CONTENT].rsplit("\n", 1)[0]
    return Chunk(source_type, source_id, title[:300], content, clean_url(url) if url else None)


def scholarship_chunk(row: dict) -> Chunk | Skipped:
    """A published scholarship as a short, structured chunk (no description)."""
    findings: list[str] = []
    sid = str(row["id"])
    name = _clean(row.get("name"), "name", findings)
    provider = _clean(row.get("provider"), "provider", findings)
    if not name:
        return Skipped("scholarship", sid, "no name")

    lines = [f"Scholarship / Biasiswa: {name}"]
    if provider:
        lines.append(f"Provider / Penaja: {provider}")
    levels = _levels(row.get("education_levels"))
    if levels:
        lines.append(f"For students after / Untuk lepasan: {levels}")
    fields = [_clean(f, "label", findings) for f in row.get("field_of_study") or []]
    fields = [f for f in fields if f]
    if fields:
        lines.append(f"Fields of study / Bidang: {', '.join(dict.fromkeys(fields))}")
    funding = _clean(row.get("funding_amount"), "funding_amount", findings)
    if funding:
        lines.append(f"Funding / Tajaan: {funding}")
    lines.append(f"Application deadline / Tarikh tutup: {_deadline(row.get('deadline'))}")

    labels = []
    for criterion in row.get("scholarship_criteria") or []:
        label = _clean((criterion or {}).get("label"), "label", findings)
        if label and label not in labels:
            labels.append(label)
    if labels:
        lines.append("Eligibility / Syarat kelayakan:")
        lines.extend(f"- {label}" for label in labels[:MAX_CRITERIA])

    title = f"{name} ({provider})" if provider else name
    return _finish(lines, findings, "scholarship", sid, title, row.get("application_link") or row.get("source_url"))


def course_chunk(row: dict) -> Chunk | Skipped:
    """A published course as a short, structured chunk (no programme overview)."""
    findings: list[str] = []
    cid = str(row["id"])
    name = _clean(row.get("name"), "name", findings)
    university = row.get("universities") or {}
    uni_name = _clean(university.get("name"), "provider", findings)
    if not name:
        return Skipped("course", cid, "no name")

    lines = [f"Course / Kursus: {name}"]
    if uni_name:
        lines.append(f"University / Universiti: {uni_name}")
    if university.get("state"):
        lines.append(f"State / Negeri: {_clean(university.get('state'), 'label', findings)}")
    level = LEVEL_NAMES.get(str(row.get("pathway_type") or "").lower())
    if level:
        lines.append(f"Level / Peringkat: {level}")
    field_name = _clean(row.get("field_of_study"), "label", findings)
    if field_name:
        lines.append(f"Field of study / Bidang: {field_name}")
    duration = _duration(row.get("duration_months"))
    if duration:
        lines.append(f"Duration / Tempoh: {duration}")
    requirements = _clean(row.get("entry_requirements"), "entry_requirements", findings, MAX_ENTRY_REQUIREMENTS)
    if requirements:
        lines.append(f"Entry requirements / Syarat kemasukan: {requirements}")

    title = f"{name} ({uni_name})" if uni_name else name
    return _finish(lines, findings, "course", cid, title, row.get("source_url"))


def chunk_hash(chunk: Chunk, model: str = EMBEDDING_MODEL, dimensions: int = EMBEDDING_DIMENSIONS) -> str:
    """What the stored vector depends on. A change to any of it means re-embed."""
    payload = json.dumps(
        {
            "model": model,
            "dimensions": dimensions,
            "title": chunk.title,
            "content": chunk.content,
            "url": chunk.url,
        },
        sort_keys=True,
        ensure_ascii=False,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


# -----------------------------------------------------------------------------
# planning -- pure, so the "only re-embed what changed" rule is testable
# -----------------------------------------------------------------------------
@dataclass
class Plan:
    embed: list[Chunk] = field(default_factory=list)
    unchanged: int = 0
    delete_ids: list[str] = field(default_factory=list)
    kept_stale: int = 0


def plan_changes(
    chunks: list[Chunk],
    existing: list[dict],
    *,
    model: str = EMBEDDING_MODEL,
    dimensions: int = EMBEDDING_DIMENSIONS,
    read_types: set[str] | None = None,
) -> Plan:
    """Decide what to embed and what to delete.

    `existing` rows hold id, source_type, source_id and content_hash. A chunk is
    embedded when it is new or its hash differs. An existing row with no
    current chunk is deleted -- unless the read for that source type came back
    empty (`read_types` lacks it), which is far more likely a failed read than
    every record being unpublished at once; then the rows are kept and reported.
    """
    read_types = {c.source_type for c in chunks} if read_types is None else read_types
    current = {c.key: c for c in chunks}
    by_key = {(r["source_type"], str(r["source_id"])): r for r in existing}
    plan = Plan()
    for key, chunk in current.items():
        row = by_key.get(key)
        if row is not None and row.get("content_hash") == chunk_hash(chunk, model, dimensions):
            plan.unchanged += 1
        else:
            plan.embed.append(chunk)
    for key, row in by_key.items():
        if key in current:
            continue
        if key[0] in read_types:
            plan.delete_ids.append(str(row["id"]))
        else:
            plan.kept_stale += 1
    return plan


# -----------------------------------------------------------------------------
# database
# -----------------------------------------------------------------------------
SCHOLARSHIP_SELECT = (
    "id,name,provider,funding_amount,field_of_study,education_levels,deadline,"
    "application_link,source_url,scholarship_criteria(label)"
)
COURSE_SELECT = (
    "id,name,field_of_study,pathway_type,duration_months,entry_requirements,source_url,"
    "universities!inner(name,state,is_active)"
)


class KnowledgeDb:
    """Reads published records and writes chunks, through the scraper's client."""

    def __init__(self, client: SupabaseClient):
        self.client = client

    def _all(self, path: str, params: dict) -> list[dict]:
        rows: list[dict] = []
        offset = 0
        while True:
            page = self.client._request(
                "GET", path, params={**params, "order": "id", "limit": PAGE, "offset": offset}
            ).json()
            rows.extend(page)
            if len(page) < PAGE:
                return rows
            offset += PAGE

    # Published means what a student can see: 0047's read policy uses the same rules.
    def published_scholarships(self) -> list[dict]:
        return self._all("/scholarships", {"select": SCHOLARSHIP_SELECT, "status": "eq.active"})

    def published_courses(self) -> list[dict]:
        return self._all(
            "/courses",
            {"select": COURSE_SELECT, "is_active": "eq.true", "universities.is_active": "eq.true"},
        )

    def existing_chunks(self) -> list[dict]:
        return self._all("/knowledge_chunks", {"select": "id,source_type,source_id,content_hash"})

    def upsert(self, rows: list[dict]) -> None:
        for start in range(0, len(rows), WRITE_BATCH):
            self.client._request(
                "POST",
                "/knowledge_chunks",
                params={"on_conflict": "source_type,source_id"},
                headers={"Prefer": "resolution=merge-duplicates,return=minimal"},
                json=rows[start : start + WRITE_BATCH],
            )

    def delete(self, ids: list[str]) -> None:
        for start in range(0, len(ids), 40):
            chunk = ids[start : start + 40]
            self.client._request("DELETE", "/knowledge_chunks", params={"id": f"in.({','.join(chunk)})"})


# -----------------------------------------------------------------------------
# the run
# -----------------------------------------------------------------------------
@dataclass
class IndexStats:
    scholarships: int = 0
    courses: int = 0
    skipped: list[Skipped] = field(default_factory=list)
    embedded: int = 0
    unchanged: int = 0
    deleted: int = 0
    kept_stale: int = 0

    def summary(self) -> str:
        return (
            f"knowledge index: {self.scholarships} scholarships, {self.courses} courses read; "
            f"{self.embedded} embedded, {self.unchanged} unchanged, {self.deleted} deleted, "
            f"{len(self.skipped)} skipped, {self.kept_stale} stale kept"
        )


def build_chunks(scholarships: list[dict], courses: list[dict], stats: IndexStats) -> list[Chunk]:
    chunks: list[Chunk] = []
    for row in scholarships:
        result = scholarship_chunk(row)
        (chunks if isinstance(result, Chunk) else stats.skipped).append(result)
    for row in courses:
        result = course_chunk(row)
        (chunks if isinstance(result, Chunk) else stats.skipped).append(result)
    return chunks


class IndexInterrupted(RuntimeError):
    """Indexing stopped part-way. `stats` holds what was saved before it did."""

    def __init__(self, error: Exception, stats: "IndexStats"):
        super().__init__(str(error))
        self.stats = stats


def run_index(
    db: KnowledgeDb,
    embedder: Embedder | None,
    *,
    dry_run: bool = False,
    batch_size: int = EMBED_BATCH,
    pause: float = 0.0,
    sleep=time.sleep,
) -> IndexStats:
    stats = IndexStats()
    scholarships = db.published_scholarships()
    courses = db.published_courses()
    stats.scholarships, stats.courses = len(scholarships), len(courses)
    chunks = build_chunks(scholarships, courses, stats)
    read_types = {t for t, rows in (("scholarship", scholarships), ("course", courses)) if rows}

    model = embedder.model if embedder else EMBEDDING_MODEL
    dimensions = embedder.dimensions if embedder else EMBEDDING_DIMENSIONS
    plan = plan_changes(chunks, db.existing_chunks(), model=model, dimensions=dimensions, read_types=read_types)
    stats.unchanged, stats.kept_stale = plan.unchanged, plan.kept_stale

    if dry_run:
        stats.embedded, stats.deleted = len(plan.embed), len(plan.delete_ids)
        return stats
    if embedder is None:
        raise EmbeddingError("An embedder is required unless this is a dry run")

    for start in range(0, len(plan.embed), max(1, batch_size)):
        batch = plan.embed[start : start + max(1, batch_size)]
        if start and pause > 0:
            sleep(pause)
        try:
            vectors = embedder.embed_documents([(c.title, c.content) for c in batch])
            db.upsert(
                [
                    {
                        "source_type": c.source_type,
                        "source_id": c.source_id,
                        "title": c.title,
                        "content": c.content,
                        "url": c.url,
                        "embedding": vector,
                        "content_hash": chunk_hash(c, model, dimensions),
                        "embedding_model": model,
                    }
                    for c, vector in zip(batch, vectors, strict=True)
                ]
            )
        except (EmbeddingError, ScraperDbError) as error:
            raise IndexInterrupted(error, stats) from error
        stats.embedded += len(batch)
    if plan.delete_ids:
        db.delete(plan.delete_ids)
    stats.deleted = len(plan.delete_ids)
    return stats


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Index published scholarships and courses for chat retrieval")
    ap.add_argument("--dry-run", action="store_true", help="read and plan; no embedding and no writes")
    ap.add_argument("--batch-size", type=int, default=EMBED_BATCH, help=f"chunks per embed-and-save batch (default {EMBED_BATCH})")
    ap.add_argument("--pause", type=float, default=0.0, help="seconds to wait between batches, for a tight rate limit")
    args = ap.parse_args(argv)
    try:
        # A dry run only reads, which the public anon key allows (0047 serves
        # it published chunks only, so its delete count can be low); writing
        # needs the service-role key.
        db = KnowledgeDb(client_from_env(require_service_role=not args.dry_run))
        embedder = None if args.dry_run else GeminiEmbedder()
        stats = run_index(db, embedder, dry_run=args.dry_run, batch_size=args.batch_size, pause=args.pause)
    except IndexInterrupted as stop:
        log(f"knowledge index stopped: {stop}")
        log(
            f"  {stop.stats.embedded} chunks were embedded and saved before it stopped; "
            "run it again to carry on (saved chunks are skipped)."
        )
        return 1
    except (ScraperDbError, EmbeddingError) as error:
        log(f"knowledge index failed: {error}")
        return 1
    log(stats.summary())
    for skipped in stats.skipped:
        log(f"  skipped {skipped.source_type} {skipped.source_id}: {skipped.reason}")
    if stats.kept_stale:
        log("  a source type returned no published records, so its existing chunks were kept")
    if args.dry_run:
        log("DRY RUN: the counts above are what a real run would embed and delete; nothing was written.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
