"""When Groq is busy, another model answers. The report must not hide that."""

import json
from types import SimpleNamespace

import pytest

from eval import retrieval_benchmark as bench
from eval.report import render_report

HIT = {"file_path": "a.py", "function_name": "alpha", "start_line": 1, "end_line": 9}


@pytest.fixture
def run(monkeypatch, tmp_path):
    def start(groq_works):
        def call_groq(messages, temperature, model=None):
            if not groq_works:
                raise bench.llm_client_module.RateLimitError("busy")
            return "kb"

        client = bench.llm_client
        monkeypatch.setattr(client, "_call_groq", call_groq)
        monkeypatch.setattr(client, "_call_openrouter", lambda *a, **k: (_ for _ in ()).throw(bench.llm_client_module.RateLimitError("busy")))
        monkeypatch.setattr(client, "_call_gemini", lambda *a, **k: "kb")
        monkeypatch.setattr(bench.llm_client_module.time, "sleep", lambda seconds: None)

        def stream(state, stream_mode):
            yield {"router": {"route": client.chat([{"role": "user", "content": "q"}])}}
            yield {"retrieve_kb": {"kb_results": [HIT]}}
            yield {"grade_kb": {"kb_grade": "good"}}

        monkeypatch.setattr(bench, "agent_graph", SimpleNamespace(stream=stream))
        monkeypatch.setattr(bench, "indexed_commit", lambda repo: "c")
        path = tmp_path / "d.jsonl"
        record = {"id": "x", "question": "q", "repo_name": "o/r", "expected_route": "kb", "relevant_items": [{"file_path": "a.py", "symbol": "alpha"}]}
        path.write_text(json.dumps(record), encoding="utf-8")
        return bench.run_benchmark(dataset_path=path, pause=0)

    return start


def test_backup_model_is_reported(run):
    report = run(groq_works=False)
    assert report["results"][0]["backup_models"] == ["gemini"]
    assert report["summary"]["questions_with_backup_model"] == 1
    text = render_report(report)
    assert "1 of 1 questions used a backup model" in text
    assert "- **Backup model:** gemini" in text


def test_normal_run_has_no_warning(run):
    report = run(groq_works=True)
    assert report["results"][0]["backup_models"] == []
    assert report["summary"]["questions_with_backup_model"] == 0
    assert "backup model" not in render_report(report).lower()


def test_client_works_normally_after_the_run(run):
    before = bench.llm_client._call_gemini
    run(groq_works=False)
    assert bench.llm_client._call_gemini([], 0.0) == "kb"
    assert before is not None
