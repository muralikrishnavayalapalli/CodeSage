"""The free Gemini plan has a limit per minute and a limit per day."""

from types import SimpleNamespace

import pytest

from app.ingestion import embeddings


class LimitError(Exception):
    code = 429


@pytest.fixture
def gemini(monkeypatch):
    waits, sizes = [], []

    def start(errors):
        """errors: call number -> exception"""
        def embed_content(model, contents, config):
            sizes.append(len(contents))
            if len(sizes) in errors:
                raise errors[len(sizes)]
            vector = SimpleNamespace(values=[0.0] * embeddings.settings.embedding_dimensions)
            return SimpleNamespace(embeddings=[vector] * len(contents))

        monkeypatch.setattr(embeddings, "get_client", lambda: SimpleNamespace(models=SimpleNamespace(embed_content=embed_content)))
        monkeypatch.setattr(embeddings.time, "sleep", waits.append)
        monkeypatch.setattr(embeddings.settings, "embedding_batch_size", 32)
        return waits, sizes

    return start


def test_indexing_waits_for_the_next_minute_and_loses_nothing(gemini):
    waits, sizes = gemini({4: LimitError("limit per minute")})
    assert len(embeddings.embed_documents(["code"] * 139)) == 139
    assert sizes == [32, 32, 32, 32, 32, 11]
    assert len(waits) == 1 and waits[0] > 60


def test_daily_limit_stops_at_once_with_a_clear_message(gemini):
    waits, sizes = gemini({1: LimitError("quotaId: EmbedContentRequestsPerDayPerUserPerProjectPerModel-FreeTier")})
    with pytest.raises(RuntimeError, match="daily Gemini embedding limit"):
        embeddings.embed_documents(["code"])
    assert waits == [] and len(sizes) == 1


def test_indexing_does_not_wait_forever(gemini):
    waits, _ = gemini({n: LimitError("limit") for n in range(1, 50)})
    with pytest.raises(LimitError):
        embeddings.embed_documents(["code"])
    assert len(waits) == embeddings.LIMIT_TRIES - 1


def test_a_question_never_waits(gemini):
    waits, _ = gemini({1: LimitError("limit per minute")})
    with pytest.raises(LimitError):
        embeddings.embed_query("How does it work?")
    assert waits == []


def test_other_errors_are_not_repeated(gemini):
    waits, sizes = gemini({1: ValueError("wrong model")})
    with pytest.raises(ValueError):
        embeddings.embed_documents(["code"])
    assert waits == [] and len(sizes) == 1
