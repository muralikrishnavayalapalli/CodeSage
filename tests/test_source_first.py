"""Tests and documents repeat the words of a question. They must not push out the code itself."""

from types import SimpleNamespace

import pytest

from app.ingestion import embed_store as store


def _hit(path):
    return {"file_path": path}


def _paths(query, *paths, top_k=3):
    return [hit["file_path"] for hit in store._source_first([_hit(p) for p in paths], query, top_k)]


def test_tests_and_documents_share_one_place():
    found = _paths("how to pause", "test/basic.ts", "readme.md", "test/more.ts", "source/index.ts", "source/queue.ts")
    assert found == ["test/basic.ts", "source/index.ts", "source/queue.ts"]


def test_order_does_not_change_when_code_is_already_there():
    assert _paths("q", "a.py", "README.md", "b.py", "c.py") == ["a.py", "README.md", "b.py"]


def test_places_are_filled_when_there_is_not_enough_code():
    assert _paths("q", "README.md", "docs/a.md", "a.py") == ["README.md", "docs/a.md", "a.py"]


@pytest.mark.parametrize("query", ["Which tests cover pause?", "What does the README say?", "How do I install it?"])
def test_question_about_tests_or_documents_is_not_limited(query):
    assert _paths(query, "test/a.ts", "readme.md", "test/b.ts", "source/a.ts") == ["test/a.ts", "readme.md", "test/b.ts"]


@pytest.mark.parametrize(
    "path, supporting",
    [
        ("tests/test_a.py", True), ("test_a.py", True), ("pkg/a_test.py", True), ("web/a.test.tsx", True), ("a.spec.js", True),
        ("src/test/java/x/OwnerTests.java", True), ("src/__tests__/a.js", True), ("conftest.py", True), ("docs/guide.md", True),
        ("app/latest.py", False), ("src/contest.py", False), ("src/main/java/x/Owner.java", False), ("app/testing_tools.py", False),
    ],
)
def test_file_kinds(path, supporting):
    assert store._is_supporting_file(path) is supporting


def test_search_looks_at_more_candidates_and_returns_top_k(monkeypatch):
    paths = ["test/a.ts", "test/b.ts", "test/c.ts", "readme.md", "source/a.ts", "source/b.ts", "source/c.ts"]
    asked = {}

    def query_points(**options):
        asked.update(options)
        return SimpleNamespace(points=[
            SimpleNamespace(score=1.0, payload={"file_path": p, "function_name": "f", "start_line": 1, "end_line": 2, "content": ""})
            for p in paths
        ])

    monkeypatch.setattr(store, "_embed_query", lambda query: [0.0])
    monkeypatch.setattr(store, "client", SimpleNamespace(query_points=query_points))
    found = store.search("how to pause", "o/r", top_k=3, generation="g")
    assert [hit["file_path"] for hit in found] == ["test/a.ts", "source/a.ts", "source/b.ts"]
    assert asked["limit"] == 20 and all(part.limit == 20 for part in asked["prefetch"])
