"""Gemini embeddings for chat retrieval (supabase/migrations/0047).

MODEL
  gemini-embedding-2 at 768 dimensions. Google's embeddings guide recommends
  768, 1536 or 3072 and says this model renormalises reduced sizes itself, so
  no normalisation happens here. 768 keeps the column inside pgvector's
  2,000-dimension HNSW limit.

  gemini-embedding-2 does not take a task_type field. The guide asks for text
  prefixes instead, used the same way every time:
      documents  "title: {title} | text: {content}"
      queries    "task: search result | query: {question}"
  api/chat.ts builds the query prefix the same way. Vectors from a different
  model or prefix are not comparable, so the model name is part of each
  chunk's content hash and a change re-embeds everything.

CREDENTIALS
  GEMINI_API_KEY is read from the environment only (GitHub Actions secret in
  CI). It travels in the x-goog-api-key header, never in a URL, and is never
  included in a log line or an error message.
"""
from __future__ import annotations

import math
import os
import re
import time
from typing import Protocol, Sequence

import requests

from .db import redact

EMBEDDING_MODEL = "gemini-embedding-2"
EMBEDDING_DIMENSIONS = 768
API_ROOT = "https://generativelanguage.googleapis.com/v1beta"
TIMEOUT = 60
#: Texts per batchEmbedContents call. Small enough to stay well inside the
#: request size limit with 4,000-character chunks.
BATCH_SIZE = 50
_RETRY_STATUSES = {429, 500, 502, 503, 504}
#: Longest single wait for a rate limit, whatever Gemini asks for.
MAX_RETRY_WAIT = 90.0
_SAFE_QUOTA = re.compile(r"^[A-Za-z0-9_.\-/]{1,120}$")
_DELAY = re.compile(r"^(\d+(?:\.\d+)?)s$")


class EmbeddingError(RuntimeError):
    """An embedding request failed. The message is already redacted."""


class Embedder(Protocol):
    model: str
    dimensions: int

    def embed_documents(self, items: Sequence[tuple[str, str]]) -> list[list[float]]: ...


def document_text(title: str, content: str) -> str:
    return f"title: {title or 'none'} | text: {content}"


def query_text(question: str) -> str:
    return f"task: search result | query: {question}"


def _check_vector(values, dimensions: int) -> list[float]:
    if not isinstance(values, list) or len(values) != dimensions:
        size = len(values) if isinstance(values, list) else type(values).__name__
        raise EmbeddingError(f"Gemini returned an embedding of size {size}, expected {dimensions}")
    out = []
    for value in values:
        if not isinstance(value, (int, float)) or not math.isfinite(value):
            raise EmbeddingError("Gemini returned a non-numeric embedding value")
        out.append(float(value))
    return out


def rate_limit_details(response) -> tuple[str | None, float | None]:
    """(quota id, seconds to wait) from a 429 answer, if Gemini gave them.

    Only these two fields are read: the quota id names the limit (per minute
    or per day) and the delay says how long to wait. Neither echoes the
    request. Anything else in the body is ignored, and a quota id that is not
    a plain identifier is dropped rather than printed.
    """
    quota = delay = None
    try:
        body = response.json()
    except ValueError:
        body = None
    details = ((body or {}).get("error") or {}).get("details") if isinstance(body, dict) else None
    for detail in details if isinstance(details, list) else []:
        if not isinstance(detail, dict):
            continue
        kind = str(detail.get("@type", ""))
        if kind.endswith("QuotaFailure"):
            for violation in detail.get("violations") or []:
                if isinstance(violation, dict):
                    quota = violation.get("quotaId") or violation.get("quotaMetric") or quota
        elif kind.endswith("RetryInfo"):
            match = _DELAY.match(str(detail.get("retryDelay", "")))
            if match:
                delay = float(match.group(1))
    if delay is None:
        try:
            delay = float(getattr(response, "headers", {}).get("Retry-After"))
        except (TypeError, ValueError):
            delay = None
    if quota is not None and not _SAFE_QUOTA.match(str(quota)):
        quota = None
    return quota, delay


class GeminiEmbedder:
    """batchEmbedContents client with bounded retries."""

    def __init__(
        self,
        api_key: str | None = None,
        *,
        model: str = EMBEDDING_MODEL,
        dimensions: int = EMBEDDING_DIMENSIONS,
        session: requests.Session | None = None,
        sleep=time.sleep,
        attempts: int = 6,
    ):
        key = api_key if api_key is not None else os.environ.get("GEMINI_API_KEY", "")
        if not key:
            raise EmbeddingError(
                "GEMINI_API_KEY is not set. Indexing needs it; use --dry-run to preview without it."
            )
        self.model = model
        self.dimensions = dimensions
        self._session = session or requests.Session()
        self._session.headers.update({"x-goog-api-key": key, "Content-Type": "application/json"})
        self._sleep = sleep
        self._attempts = attempts

    def _post(self, path: str, body: dict) -> dict:
        url = f"{API_ROOT}/models/{self.model}:{path}"
        for attempt in range(self._attempts):
            try:
                response = self._session.post(url, json=body, timeout=TIMEOUT)
            except requests.RequestException as exc:
                if attempt == self._attempts - 1:
                    raise EmbeddingError(redact(f"Gemini {path} failed: {exc}")) from None
            else:
                if response.status_code < 400:
                    try:
                        return response.json()
                    except ValueError:
                        raise EmbeddingError(f"Gemini {path} returned a body that is not JSON") from None
                wait = min(30.0, 2.0 * 2**attempt)
                if response.status_code == 429:
                    quota, delay = rate_limit_details(response)
                    named = f" (quota {quota})" if quota else ""
                    if quota and "perday" in quota.lower():
                        # Waiting seconds cannot help with a daily quota.
                        raise EmbeddingError(
                            f"Gemini daily quota reached{named} for model {self.model}. "
                            "Run again after it resets, or raise the quota in Google AI Studio."
                        )
                    if attempt == self._attempts - 1:
                        raise EmbeddingError(
                            f"Gemini {path} -> HTTP 429 for model {self.model}{named}: still rate limited "
                            f"after {self._attempts} attempts"
                        )
                    wait = min(MAX_RETRY_WAIT, max(wait, delay or 0.0))
                elif response.status_code not in _RETRY_STATUSES or attempt == self._attempts - 1:
                    # The body can echo the request; only the status is reported.
                    raise EmbeddingError(f"Gemini {path} -> HTTP {response.status_code} for model {self.model}")
                self._sleep(wait)
                continue
            self._sleep(min(30.0, 2.0 * 2**attempt))
        raise EmbeddingError(f"Gemini {path} gave no answer")  # pragma: no cover

    def _request(self, text: str) -> dict:
        return {
            "model": f"models/{self.model}",
            "content": {"parts": [{"text": text}]},
            "outputDimensionality": self.dimensions,
        }

    def embed_texts(self, texts: Sequence[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for start in range(0, len(texts), BATCH_SIZE):
            batch = list(texts[start : start + BATCH_SIZE])
            data = self._post("batchEmbedContents", {"requests": [self._request(t) for t in batch]})
            embeddings = data.get("embeddings") if isinstance(data, dict) else None
            if not isinstance(embeddings, list) or len(embeddings) != len(batch):
                raise EmbeddingError("Gemini returned a different number of embeddings than requested")
            vectors.extend(_check_vector((e or {}).get("values"), self.dimensions) for e in embeddings)
        return vectors

    def embed_documents(self, items: Sequence[tuple[str, str]]) -> list[list[float]]:
        return self.embed_texts([document_text(title, content) for title, content in items])

    def embed_query(self, question: str) -> list[float]:
        return self.embed_texts([query_text(question)])[0]
