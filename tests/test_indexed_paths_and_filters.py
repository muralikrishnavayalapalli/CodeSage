"""Sources use repository paths, and every filter field has a Qdrant index."""

from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from qdrant_client.models import Modifier

from app.ingestion import embed_store
from app.ingestion.chunker import chunk_repo

FILTER_FIELDS = {"repo", "generation", "file_path"}


def test_chunks_store_the_path_inside_the_repository(tmp_path):
    folder = tmp_path / "codesage-ingest-x" / "owner" / "repo"
    (folder / "app" / "api").mkdir(parents=True)
    (folder / "app" / "api" / "routes.py").write_text("def chat():\n    return 1\n", encoding="utf-8")
    (folder / "README.md").write_text("hello", encoding="utf-8")
    assert {c.file_path for c in chunk_repo(str(folder))} == {"app/api/routes.py", "README.md"}


@pytest.fixture
def client(monkeypatch):
    fake = MagicMock()
    monkeypatch.setattr(embed_store, "client", fake)
    return fake


def _indexed(client):
    return {call.kwargs["field_name"] for call in client.create_payload_index.call_args_list}


def test_new_collection_gets_all_filter_indexes(client):
    client.collection_exists.return_value = False
    embed_store.ensure_collection("new")
    assert _indexed(client) == FILTER_FIELDS
    assert {c.kwargs["field_schema"] for c in client.create_payload_index.call_args_list} == {"keyword"}


def test_existing_collection_gets_only_the_missing_indexes(client):
    client.collection_exists.return_value = True
    client.get_collection.return_value = SimpleNamespace(
        payload_schema={"repo": object()},
        config=SimpleNamespace(
            params=SimpleNamespace(
                vectors={"dense": SimpleNamespace(size=embed_store.settings.embedding_dimensions)},
                sparse_vectors={"sparse": SimpleNamespace(modifier=Modifier.IDF)},
            )
        ),
    )
    embed_store.ensure_collection("old")
    assert _indexed(client) == {"generation", "file_path"}
    client.recreate_collection.assert_not_called()
