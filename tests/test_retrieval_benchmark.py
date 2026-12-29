"""The benchmark must measure the search, and nothing else."""

import json
from pathlib import Path

import pytest

from eval import retrieval_benchmark as bench

ROOT = Path(__file__).resolve().parents[1]
MAP = {"file_path": "REPO_MAP", "function_name": "", "start_line": 0, "end_line": 0}
RIGHT = {"file_path": "app/a.py", "function_name": "alpha", "start_line": 1, "end_line": 2}
WRONG = {"file_path": "app/b.py", "function_name": "beta", "start_line": 1, "end_line": 2}


class FakeGraph:
    """Plays fixed steps and remembers which of them were really used."""

    def __init__(self, steps):
        self.steps, self.used = steps, []

    def stream(self, state, stream_mode):
        for name, update in self.steps:
            self.used.append(name)
            if isinstance(update, Exception):
                raise update
            yield {name: update}


def _kb_steps(results, grade="good"):
    return [
        ("router", {"route": "kb"}),
        ("rewrite_query", {"rewritten_question": "q"}),
        ("retrieve_kb", {"kb_results": results}),
        ("grade_kb", {"kb_grade": grade}),
        ("generate_kb", {"answer": "a", "source": "kb"}),
    ]


@pytest.fixture
def run(monkeypatch, tmp_path):
    def start(steps, route="kb"):
        record = {
            "id": "x-1", "question": "q", "repo_name": "o/r", "expected_route": route,
            "relevant_items": [{"file_path": "app/a.py", "symbol": "alpha"}] if route == "kb" else [],
        }
        dataset = tmp_path / "data.jsonl"
        dataset.write_text(json.dumps(record) + "\n", encoding="utf-8")
        graph = FakeGraph(steps)
        monkeypatch.setattr(bench, "agent_graph", graph)
        monkeypatch.setattr(bench, "indexed_commit", lambda repo: "abc123")
        return bench.run_benchmark(dataset_path=dataset, pause=0), graph

    return start


def test_repository_map_takes_no_place_in_the_ranking(run):
    report, _ = run(_kb_steps([MAP, RIGHT]))
    assert report["summary"]["recall@1"] == 1.0
    assert report["results"][0]["retrieved_count"] == 1


def test_no_answer_is_written(run):
    _, graph = run(_kb_steps([RIGHT]))
    assert graph.used[-1] == "grade_kb"


def test_web_question_stops_after_the_router(run):
    report, graph = run([("router", {"route": "web"}), ("web_search", {"web_results": []})], route="web")
    assert graph.used == ["router"]
    assert report["summary"]["route_accuracy"] == 1.0


def test_too_strict_grader_becomes_visible(run):
    report, _ = run(_kb_steps([RIGHT], grade="weak"))
    assert report["results"][0]["kb_grade"] == "weak"
    assert report["summary"]["right_code_found"] == 1
    assert report["summary"]["right_code_found_but_graded_weak"] == 1


def test_wrong_code_that_is_graded_good_becomes_visible(run):
    report, _ = run(_kb_steps([WRONG], grade="good"))
    assert report["summary"]["right_code_missing_but_graded_good"] == 1


def test_failed_question_is_counted_and_not_scored_as_zero(run):
    report, _ = run([("router", RuntimeError("All LLM providers failed"))])
    assert report["summary"]["errors"] == 1
    assert "recall@3" not in report["summary"]
    assert report["results"][0]["error"] == "RuntimeError"


def test_report_names_the_commit_that_was_indexed(run):
    report, _ = run(_kb_steps([RIGHT]))
    assert report["metadata"]["indexed_commit_sha"] == {"o/r": "abc123"}


def test_repository_that_is_not_indexed_stops_the_run(monkeypatch):
    monkeypatch.setattr(bench, "_get_manifest_point", lambda repo, collection: None)
    with pytest.raises(SystemExit, match="not indexed"):
        bench.indexed_commit("o/r")


def test_dataset_uses_the_full_repository_name_and_real_symbols():
    from app.ingestion.chunker import chunk_file

    _, examples = bench.load_dataset(bench.DEFAULT_DATASET)
    assert all(e["repo_name"].count("/") == 1 for e in examples)
    mine = [e for e in examples if e["repo_name"] == "muralikrishnavayalapalli/codesage"]
    for item in (item for e in mine for item in e["relevant_items"]):
        chunks = chunk_file(str(ROOT / item["file_path"]))
        assert any(item["symbol"] in (c.function_name, c.parent_symbol) for c in chunks), item


def test_saved_result_is_not_ignored_by_git():
    lines = (ROOT / ".gitignore").read_text(encoding="utf-8").splitlines()
    assert "eval/results/codesage-retrieval.json" not in [line.strip() for line in lines]
