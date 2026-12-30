"""Hosted dense embeddings and lightweight lexical sparse vectors for CodeSage."""

from __future__ import annotations

import hashlib
import re
import threading
import time
from collections import Counter
from typing import Iterable

from google import genai
from google.genai import types

from app.config import settings
from app.ingestion.chunker import default_token_counter

_TOKEN_PATTERN = re.compile(r"[A-Za-z_][A-Za-z0-9_]*|[0-9]+|[^\W\s]", re.UNICODE)
# The free plan allows about 100 texts per minute, so a larger repository must wait.
LIMIT_WAIT_SECONDS = 65
LIMIT_TRIES = 6
_client = None
_client_lock = threading.Lock()


def get_client():
    """Create the Gemini client lazily so importing the API does not require a key."""
    global _client
    if _client is None:
        with _client_lock:
            if _client is None:
                if not settings.gemini_api_key:
                    raise RuntimeError("GEMINI_API_KEY is required for Gemini embeddings")
                _client = genai.Client(api_key=settings.gemini_api_key)
    return _client


def _wait_at_limit(call):
    """Repeat the call after a limit per minute. A limit per day needs a new day."""
    for attempt in range(1, LIMIT_TRIES + 1):
        try:
            return call()
        except Exception as exc:
            if getattr(exc, "code", None) != 429:
                raise
            if "PerDay" in str(exc):
                raise RuntimeError("The daily Gemini embedding limit is reached. Try again tomorrow.") from exc
            if attempt == LIMIT_TRIES:
                raise
            print(f"[embeddings] limit per minute reached, waiting {LIMIT_WAIT_SECONDS} seconds")
            time.sleep(LIMIT_WAIT_SECONDS)


def _embed(texts: list[str], task_type: str, wait: bool = False) -> list[list[float]]:
    if not texts:
        return []
    client = get_client()
    vectors: list[list[float]] = []
    batch_size = settings.embedding_batch_size
    for start in range(0, len(texts), batch_size):
        batch = texts[start : start + batch_size]

        def call():
            return client.models.embed_content(
                model=settings.embed_model,
                contents=batch,
                config=types.EmbedContentConfig(
                    task_type=task_type,
                    output_dimensionality=settings.embedding_dimensions,
                ),
            )

        response = _wait_at_limit(call) if wait else call()
        embeddings = getattr(response, "embeddings", None) or []
        if len(embeddings) != len(batch):
            raise RuntimeError(
                f"Gemini returned {len(embeddings)} embeddings for {len(batch)} inputs"
            )
        for item in embeddings:
            values = list(item.values)
            if len(values) != settings.embedding_dimensions:
                raise RuntimeError(
                    f"Gemini returned {len(values)} dimensions; "
                    f"expected {settings.embedding_dimensions}"
                )
            vectors.append(values)
    return vectors


def embed_documents(texts: list[str]) -> list[list[float]]:
    """Embed code chunks as retrieval documents. Waits when the limit per minute is reached."""
    return _embed(texts, "RETRIEVAL_DOCUMENT", wait=True)


def embed_query(text: str) -> list[float]:
    """Embed a user question as a retrieval query."""
    vectors = _embed([text], "RETRIEVAL_QUERY")
    return vectors[0]


def sparse_vector(text: str) -> tuple[list[int], list[float]]:
    """Create stable hashed lexical term IDs and term-frequency weights.

    Qdrant applies collection-level IDF. Hashing avoids maintaining a vocabulary
    between ingestion and query time; collisions are possible but uncommon.
    """
    counts = Counter(token.casefold() for token in _TOKEN_PATTERN.findall(text))
    hashed = {
        int.from_bytes(
            hashlib.blake2b(token.encode("utf-8"), digest_size=4).digest(), "big"
        ): float(count)
        for token, count in counts.items()
    }
    indices = sorted(hashed)
    return indices, [hashed[index] for index in indices]


def token_counter(text: str) -> int:
    """Use the chunker's lightweight estimator; no local embedding model is loaded."""
    return default_token_counter(text)
