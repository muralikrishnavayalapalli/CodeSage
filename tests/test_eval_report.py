"""The Markdown report must show each question, both answers, and a fair verdict."""

import pytest

from eval import retrieval_benchmark as bench
from eval.report import render_report, verdict


def _row(**changes):
    row = {
        "id": "x-1", "question": "How many owners?", "repo_name": "o/one", "expected_route": "kb",
        "route_correct": True, "kb_grade": "good", "error": None, "answer": None,
        "expected_items": [{"file_path": "a.py", "symbol": "alpha"}], "expected_answer": ["5 owners"],
        "retrieved_items": [{"file_path": "a.py", "function_name": "alpha", "start_line": 1, "end_line": 9}],
        "retrieval_metrics": {"@3": {"reciprocal_rank": 1.0}}, "source_count": 0, "invented_sources": [],
    }
    return row | changes


NO_ANSWER = {"expected_items": [], "expected_answer": [], "retrieval_metrics": {}}


@pytest.mark.parametrize(
    "changes, expected",
    [
        ({}, "Pass"),
        ({"retrieval_metrics": {"@3": {"reciprocal_rank": 0.0}}}, "Fail: right code not found"),
        ({"kb_grade": "weak"}, "Fail: right code found, but graded weak"),
        ({"route_correct": False}, "Fail: wrong route"),
        (NO_ANSWER | {"kb_grade": "weak"}, "Pass"),
        (NO_ANSWER | {"kb_grade": "good"}, "Fail: should have refused"),
        (NO_ANSWER | {"expected_route": "web", "kb_grade": None}, "Pass"),
        ({"answer": "See b.py:3.", "source_count": 1, "invented_sources": ["b.py:3"]}, "Fail: invented source"),
        ({"answer": "Five.", "source_count": 0}, "Fail: answer without source"),
        ({"error": "RuntimeError"}, "Error: RuntimeError"),
    ],
)
def test_verdict_says_why(changes, expected):
    assert verdict(_row(**changes)) == expected


def _report(*rows):
    return {
        "metadata": {
            "generated_at": "2026-12-29T18:00:00+00:00", "git_commit_sha": "abc", "dataset_version": "2.1.0",
            "indexed_commit_sha": {"o/one": "c1"}, "labels_fit_the_index": True, "embedding_model": "e",
            "router_model": "r", "grader_model": "g", "retrieval_top_k": 3,
        },
        "results": list(rows),
    }


def test_report_shows_question_expected_and_model_answer():
    text = render_report(_report(_row(answer="There are 5, see a.py:3.", source_count=1)))
    for part in ("How many owners?", "5 owners", "There are 5, see a.py:3.", "`a.py` alpha"):
        assert part in text


def test_percentage_leaves_out_questions_with_an_error():
    rows = [_row(), _row(kb_grade="weak"), _row(error="RuntimeError")]
    text = render_report(_report(*rows))
    assert "| All | 1 | 1 | 1 | 50% |" in text
    assert "not complete" in text


def test_answer_cannot_break_the_report():
    text = render_report(_report(_row(question="a | b\nc", answer="# Big title\n```py\nx = 1\n```\n</details>", source_count=1)))
    assert "a \\| b c" in text
    assert all(line.startswith(">") for line in text.splitlines() if "Big title" in line or "```" in line)


def test_benchmark_writes_the_report_next_to_the_json(monkeypatch, tmp_path):
    report = _report(_row()) | {"summary": {"errors": 0}, "per_repository": {}}
    monkeypatch.setattr(bench, "run_benchmark", lambda **_: report)
    monkeypatch.setattr("sys.argv", ["x", "--out", str(tmp_path / "r.json")])
    bench.main()
    assert "How many owners?" in (tmp_path / "r.md").read_text(encoding="utf-8")


def test_every_answerable_question_has_an_expected_answer():
    _, examples = bench.load_dataset(bench.DEFAULT_DATASET)
    assert not [e["id"] for e in examples if e["answerable"] and e["relevant_items"] and not e["required_answer_points"]]


def test_wrong_route_is_explained_without_advice_that_cannot_help():
    row = _row(**NO_ANSWER, route_correct=False, actual_route="web", kb_grade=None)
    text = render_report(_report(row))
    assert "none, it went to `web` instead of `kb`" in text
    assert "--answers" not in text


def test_missing_answer_still_points_to_the_option():
    assert "run again with `--answers`" in render_report(_report(_row()))
