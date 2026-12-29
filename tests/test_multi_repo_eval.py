"""The evaluation covers several repositories, and also questions without an answer."""

import json
from types import SimpleNamespace

import pytest

from eval import prepare_repos
from eval import retrieval_benchmark as bench

RIGHT = {"file_path": "a.py", "function_name": "alpha", "start_line": 10, "end_line": 20}


def _steps(grade="good", results=(RIGHT,), answer="See a.py:12-14."):
    return [
        {"router": {"route": "kb"}},
        {"retrieve_kb": {"kb_results": list(results)}},
        {"grade_kb": {"kb_grade": grade}},
        {"generate_kb" if grade == "good" else "fallback": {"answer": answer}},
    ]


@pytest.fixture
def run(monkeypatch, tmp_path):
    def start(plans, **options):
        """plans: question -> (repository, answerable, steps)"""
        rows = [{"_meta": {"repositories": [{"name": r, "commit": "c1", "language": "Python"} for r in ("o/one", "o/two")]}}]
        rows += [
            {"id": q, "question": q, "repo_name": repo, "expected_route": "kb", "answerable": ok,
             "relevant_items": [{"file_path": "a.py", "symbol": "alpha"}] if ok else []}
            for q, (repo, ok, _) in plans.items()
        ]
        path = tmp_path / "d.jsonl"
        path.write_text("\n".join(map(json.dumps, rows)), encoding="utf-8")
        graph = SimpleNamespace(stream=lambda state, stream_mode: iter(plans[state["question"]][2]))
        monkeypatch.setattr(bench, "agent_graph", graph)
        monkeypatch.setattr(bench, "indexed_commit", lambda repo: "c1")
        return bench.run_benchmark(dataset_path=path, pause=0, **options)

    return start


def test_each_repository_has_its_own_score(run):
    report = run({"q1": ("o/one", True, _steps()), "q2": ("o/two", True, _steps(results=()))})
    assert report["per_repository"]["o/one"]["recall@3"] == 1.0
    assert report["per_repository"]["o/two"]["recall@3"] == 0.0
    assert report["summary"]["recall@3"] == 0.5


def test_question_without_answer_should_be_refused_and_does_not_lower_the_search_score(run):
    report = run({
        "q1": ("o/one", True, _steps()),
        "q2": ("o/one", False, _steps(grade="weak")),
        "q3": ("o/one", False, _steps(grade="good")),
    })
    summary = report["summary"]
    assert summary["recall@3"] == 1.0
    assert (summary["no_answer_questions"], summary["no_answer_refused"]) == (2, 1)


def test_one_repository_can_be_chosen(run):
    report = run({"q1": ("o/one", True, _steps()), "q2": ("o/two", True, _steps())}, only_repo="o/two")
    assert [row["id"] for row in report["results"]] == ["q2"]


def test_unknown_repository_is_an_error(run):
    with pytest.raises(SystemExit, match="not in the dataset"):
        run({"q1": ("o/one", True, _steps())}, only_repo="o/three")


@pytest.mark.parametrize(
    "answer, invented",
    [
        ("See a.py:12-14.", []),
        ("See `a.py:10` and a.py, line 11.", []),
        ("See b.py:3-9.", ["b.py:3-9"]),
        ("See a.py:900-910.", ["a.py:900-910"]),
    ],
)
def test_invented_sources_are_found(run, answer, invented):
    report = run({"q1": ("o/one", True, _steps(answer=answer))}, answers=True)
    assert report["results"][0]["invented_sources"] == invented
    assert report["summary"]["answers_with_invented_source"] == len(invented)


def test_answer_without_any_source_is_counted(run):
    report = run({"q1": ("o/one", True, _steps(answer="It just works."))}, answers=True)
    assert report["summary"]["answers_without_source"] == 1


def test_evaluation_never_writes_into_the_collection_of_the_app(monkeypatch):
    monkeypatch.setattr(prepare_repos.settings, "collection_name", "codesage_gemini_768")
    with pytest.raises(SystemExit, match="its own collection"):
        prepare_repos.require_eval_collection()


def test_wrong_label_is_reported():
    chunks = [SimpleNamespace(file_path="a.py", function_name="alpha", parent_symbol=None)]
    example = {"id": "x", "relevant_items": [{"file_path": "a.py", "symbol": "beta"}]}
    assert prepare_repos.missing_labels(chunks, [example]) == ["x: a.py beta"]


def test_embedding_waits_after_a_full_limit_and_loses_nothing(monkeypatch):
    waits, calls = [], []
    monkeypatch.setattr(prepare_repos.time, "sleep", waits.append)

    def embed(texts):
        calls.append(len(texts))
        if len(calls) == 2:
            error = RuntimeError("limit")
            error.code = 429
            raise error
        return [[0.0]] * len(texts)

    assert len(prepare_repos.patient(embed)(["t"] * 120)) == 120
    assert calls == [50, 50, 50, 20] and len(waits) == 1


def test_dataset_covers_several_languages_and_questions_without_answer():
    meta, examples = bench.load_dataset(bench.DEFAULT_DATASET)
    names = {r["name"] for r in meta["repositories"]}
    assert {e["repo_name"] for e in examples} == names and len(names) >= 4
    assert {r["language"] for r in meta["repositories"]} == {"Python", "TypeScript", "Java"}
    assert len({e["id"] for e in examples}) == len(examples)
    for name in names:
        mine = [e for e in examples if e["repo_name"] == name]
        assert sum(e["answerable"] for e in mine) >= 7
        assert sum(not e["answerable"] and e["expected_route"] == "kb" for e in mine) >= 2
