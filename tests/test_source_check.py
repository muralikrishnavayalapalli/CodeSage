"""Models write sources in different ways. The check must accept all of them, and still find invented ones."""

import json

import pytest

from eval import retrieval_benchmark as bench

TIMED = {"file_path": "src/pkg/timed.py", "function_name": "unsign", "start_line": 100, "end_line": 156}
SIGNER = {"file_path": "src/pkg/signer.py", "function_name": "SigningAlgorithm", "start_line": 15, "end_line": 28}


@pytest.mark.parametrize(
    "answer, count, invented",
    [
        ("In `src/pkg/timed.py` the method does the check.\n\nIt computes the age (lines 138‑142).", 1, []),
        ("* **File:** `src/pkg/signer.py`\n* **Lines:** 15\u201128 compare both", 1, []),
        ("In `src/pkg/timed.py`: first (line 138), then (lines 144-149).", 2, []),
        ("See `signer.py` and `timed.py`. The compare is in lines 15-28.", 1, []),
        ("See `signer.py`. The test shows it (lines 120-130) [src/pkg/timed.py:120-130].", 2, []),
        ("In `src/pkg/timed.py` the check is made (lines 900-910).", 1, ["src/pkg/timed.py, lines 900-910"]),
        ("In `src/pkg/other.py` the check is made (lines 120-130).", 1, ["src/pkg/other.py, lines 120-130"]),
        ("See src/pkg/timed.py:90\u201195.", 1, ["src/pkg/timed.py:90\u201195"]),
        ("It is in `src/pkg/timed.py`.", 0, []),
        ("It has three lines 5 and no file.", 0, []),
    ],
)
def test_sources_are_read_like_a_person_reads_them(answer, count, invented):
    assert bench.check_sources(answer, [TIMED, SIGNER]) == (count, invented)


def test_saved_answers_can_be_checked_again_without_any_model(monkeypatch, tmp_path):
    row = {
        "id": "x", "question": "q", "repo_name": "o/r", "expected_route": "kb", "actual_route": "kb",
        "route_correct": True, "kb_grade": "good", "error": None, "expected_items": [{"file_path": TIMED["file_path"], "symbol": "unsign"}],
        "expected_answer": [], "retrieved_items": [TIMED], "source_count": 0, "invented_sources": [],
        "retrieval_metrics": {"@3": {"recall_at_k": 1.0, "precision_at_k": 0.3, "reciprocal_rank": 1.0}},
        "answer": "In `timed.py` it checks the age (lines 138-142).",
    }
    meta = {
        "generated_at": "2026-12-29T18:00:00+00:00", "git_commit_sha": "abc", "dataset_version": "2.1.0",
        "indexed_commit_sha": {"o/r": "c"}, "labels_fit_the_index": True, "embedding_model": "e",
        "router_model": "r", "grader_model": "g", "retrieval_top_k": 3, "evaluation_cutoffs": [3],
    }
    saved, out = tmp_path / "run.json", tmp_path / "again.json"
    saved.write_text(json.dumps({"metadata": meta, "summary": {}, "per_repository": {}, "results": [row]}), encoding="utf-8")
    before = saved.read_text(encoding="utf-8")
    monkeypatch.setattr(bench, "run_benchmark", lambda **_: pytest.fail("must not run"))
    monkeypatch.setattr("sys.argv", ["x", "--recheck", str(saved), "--out", str(out)])
    bench.main()
    report = json.loads(out.read_text(encoding="utf-8"))
    assert report["summary"]["passed"] == 1
    assert report["summary"]["answers_without_source"] == 0
    assert "| All | 1 | 0 | 0 | 100% |" in out.with_suffix(".md").read_text(encoding="utf-8")
    assert saved.read_text(encoding="utf-8") == before
