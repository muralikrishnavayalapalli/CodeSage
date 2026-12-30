"""Run labelled retrieval evaluation against the existing CodeSage LangGraph.

Usage (after eval.prepare_repos):
    python -m eval.retrieval_benchmark --out eval/results/all.json
    python -m eval.retrieval_benchmark --repo owner/name     only one repository
    python -m eval.retrieval_benchmark --answers             also check the sources in answers

The runner uses the existing graph with its real LLM, Gemini and Qdrant. It
stops each question after the grade, so no answer is written: that saves quota.
A question about the repository needs three LLM requests and one embedding.
With --answers it needs one more request.
"""
from __future__ import annotations

import argparse
import contextlib
import json
import re
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.agent import llm_client as llm_client_module
from app.agent.graph import agent_graph
from app.agent.llm_client import llm_client
from app.agent.nodes import KB_TOP_K
from app.config import settings
from app.ingestion.embed_store import _get_manifest_point
from eval.report import render_report, verdict
from eval.retrieval_metrics import evaluate_example_retrieval

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DATASET = Path(__file__).with_name("dataset.jsonl")

# A source is a file and a line. Models write "a.py:12-14", or name the file first
# and the lines later, such as "In a.py ... (lines 12-14)".
_NUMBERS = r"(\d+)(?:\s*[-\u2010-\u2013]\s*L?(\d+))?"
SOURCE = re.compile(
    r"([\w./\\-]+\.(?:py|jsx?|tsx?|java|md))\b(?:[`*]*(?::\s*L?|#L|,?\s*\(?lines?\s+)" + _NUMBERS + ")?"
    r"|\blines?[:*\s]+" + _NUMBERS,
    re.IGNORECASE,
)


def load_dataset(path: Path) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    metadata: dict[str, Any] = {}
    examples: list[dict[str, Any]] = []
    with path.open("r", encoding="utf-8") as handle:
        for line_number, line in enumerate(handle, start=1):
            if not line.strip():
                continue
            record = json.loads(line)
            if "_meta" in record:
                if metadata:
                    raise ValueError("Dataset must contain at most one _meta record")
                metadata = record["_meta"]
            else:
                required = {"id", "question", "repo_name", "expected_route", "relevant_items"}
                missing = required - record.keys()
                if missing:
                    raise ValueError(
                        f"Dataset line {line_number} is missing fields: {sorted(missing)}"
                    )
                examples.append(record)
    if not examples:
        raise ValueError(f"No evaluation examples found in {path}")
    return metadata, examples


def _git_commit_sha() -> str | None:
    try:
        return subprocess.check_output(
            ["git", "rev-parse", "HEAD"], cwd=ROOT, text=True, stderr=subprocess.DEVNULL
        ).strip()
    except (OSError, subprocess.CalledProcessError):
        return None


def indexed_commit(repo_name: str) -> str | None:
    """Return the commit that is in the index. Stop if there is no index."""
    manifest = _get_manifest_point(repo_name, settings.collection_name)
    if manifest is None:
        raise SystemExit(
            f"{repo_name} is not indexed in '{settings.collection_name}'. Add it first, then run this again."
        )
    return manifest.get("commit_sha")


@contextlib.contextmanager
def _note_backup_models():
    """Collect the providers that answered instead of Groq."""
    used: list[str] = []
    originals = {name: getattr(llm_client, f"_call_{name}") for name in ("openrouter", "gemini")}

    def noted(name, call):
        def run(*args, **kwargs):
            answer = call(*args, **kwargs)
            if name not in used:
                used.append(name)
            return answer

        return run

    try:
        for name, call in originals.items():
            setattr(llm_client, f"_call_{name}", noted(name, call))
        yield used
    finally:
        for name, call in originals.items():
            setattr(llm_client, f"_call_{name}", call)


def _run_question(question: str, repo_name: str, answers: bool) -> dict[str, Any]:
    """Run the graph up to the grade, or up to the answer, and return the collected state."""
    state: dict[str, Any] = {}
    start = {"question": question, "repo_name": repo_name, "history": []}
    for step in agent_graph.stream(start, stream_mode="updates"):
        for name, update in step.items():
            state.update(update or {})
            if name == "router" and state.get("route") != "kb":
                return state
            if name == "grade_kb" and not (answers and state.get("kb_grade") == "good"):
                return state
            if name == "generate_kb":
                return state
    return state


def check_sources(answer: str, retrieved: list[dict[str, Any]]) -> tuple[int, list[str]]:
    """Count the sources in an answer and return those that the model never received."""
    matches = list(SOURCE.finditer(answer))
    files = [match[1].replace("\\", "/").removeprefix("./") for match in matches if match[1]]
    count, invented, latest = 0, [], files[:1]

    def received(path: str, first: int, last: int) -> bool:
        return any(
            ("/" + item["file_path"].replace("\\", "/").lower()).endswith("/" + path)
            and item["start_line"] <= last
            and first <= item["end_line"]
            for item in retrieved
        )

    for match in matches:
        if match[1]:
            latest = [match[1].replace("\\", "/").removeprefix("./")]
            start, end, candidates = match[2], match[3], latest
        else:  # only lines: they can belong to any file that the answer names
            start, end, candidates = match[4], match[5], files
        if not start or not candidates:
            continue
        count += 1
        if not any(received(path.lower(), int(start), int(end or start)) for path in candidates):
            invented.append(match[0] if match[1] else f"{latest[0]}, {match[0]}")
    return count, invented


def summarize(rows: list[dict[str, Any]], ks: tuple[int, ...]) -> dict[str, Any]:
    done = [row for row in rows if not row["error"]]
    kb_rows = [row for row in done if row["retrieval_metrics"]]
    no_answer = [row for row in done if row["expected_route"] == "kb" and not row["retrieval_metrics"]]
    largest = f"@{max(ks)}"
    found = [row for row in kb_rows if row["retrieval_metrics"][largest]["reciprocal_rank"] > 0]
    missing = [row for row in kb_rows if row not in found]
    summary: dict[str, Any] = {
        "examples": len(rows),
        "errors": len(rows) - len(done),
        "passed": sum(verdict(row) == "Pass" for row in done),
        "questions_with_backup_model": sum(bool(row.get("backup_models")) for row in rows),
        "route_accuracy": sum(row["route_correct"] for row in done) / len(done) if done else 0.0,
        "kb_examples": len(kb_rows),
        "right_code_found": len(found),
        "right_code_found_but_graded_weak": sum(row["kb_grade"] == "weak" for row in found),
        "right_code_missing_but_graded_good": sum(row["kb_grade"] == "good" for row in missing),
        "no_answer_questions": len(no_answer),
        "no_answer_refused": sum(row["kb_grade"] == "weak" for row in no_answer),
    }
    for k in ks:
        scores = [row["retrieval_metrics"][f"@{k}"] for row in kb_rows]
        for name, field in (("recall", "recall_at_k"), ("precision", "precision_at_k"), ("mrr", "reciprocal_rank")):
            if scores:
                summary[f"{name}@{k}"] = sum(score[field] for score in scores) / len(scores)
    answered = [row for row in done if row["answer"]]
    if answered:
        summary["answers"] = len(answered)
        summary["answers_without_source"] = sum(not row["source_count"] for row in answered)
        summary["answers_with_invented_source"] = sum(bool(row["invented_sources"]) for row in answered)
    return summary


def run_benchmark(
    only_repo: str | None = None,
    dataset_path: Path = DEFAULT_DATASET,
    ks: tuple[int, ...] = (1, 3),
    pause: float = 15,
    answers: bool = False,
) -> dict[str, Any]:
    dataset_meta, examples = load_dataset(dataset_path)
    if only_repo:
        examples = [example for example in examples if example["repo_name"] == only_repo]
        if not examples:
            raise SystemExit(f"{only_repo} is not in the dataset.")
    rows: list[dict[str, Any]] = []
    names = sorted({example["repo_name"] for example in examples})
    commits = {name: indexed_commit(name) for name in names}
    pinned = {repo["name"]: repo["commit"] for repo in dataset_meta.get("repositories", [])}

    for number, example in enumerate(examples):
        if number and pause:
            time.sleep(pause)  # free plans limit the tokens per minute
        repo_name = example["repo_name"]
        print(f"[{example['id']}] {example['question']}")
        error, backup = None, []
        try:
            with _note_backup_models() as backup:
                output = _run_question(example["question"], repo_name, answers)
        except Exception as exc:  # one busy provider must not lose the other results
            output, error = {}, type(exc).__name__
            print(f"    failed: {error}")
        # The repository map is extra context. It is not a result of the search.
        retrieved = [r for r in output.get("kb_results") or [] if r.get("file_path") != "REPO_MAP"]
        actual_route = output.get("route")
        scores = evaluate_example_retrieval(
            retrieved,
            example["relevant_items"],
            ks=ks,
        ) if example["relevant_items"] and not error else {}
        answer = output.get("answer")
        source_count, invented = check_sources(answer or "", retrieved)

        rows.append({
            "id": example["id"],
            "question": example["question"],
            "repo_name": repo_name,
            "expected_route": example["expected_route"],
            "actual_route": actual_route,
            "route_correct": actual_route == example["expected_route"],
            "rewritten_question": output.get("rewritten_question"),
            "kb_grade": output.get("kb_grade"),
            "error": error,
            "backup_models": list(backup),
            "answerable": example.get("answerable"),
            "expected_items": example["relevant_items"],
            "expected_answer": example.get("required_answer_points") or [],
            "retrieved_count": len(retrieved),
            "retrieved_items": [
                {
                    "file_path": item.get("file_path"),
                    "function_name": item.get("function_name"),
                    "parent_symbol": item.get("parent_symbol"),
                    "start_line": item.get("start_line"),
                    "end_line": item.get("end_line"),
                }
                for item in retrieved
            ],
            "retrieval_metrics": scores,
            "answer": answer,
            "source_count": source_count,
            "invented_sources": invented,
        })

    return {
        "metadata": {
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "repositories": names,
            "git_commit_sha": _git_commit_sha(),
            "indexed_commit_sha": commits,
            "labels_fit_the_index": all(commits[name] == pinned.get(name) for name in names),
            "dataset_name": dataset_meta.get("dataset_name"),
            "dataset_version": dataset_meta.get("version"),
            "embedding_model": getattr(settings, "embed_model", None),
            "router_model": settings.groq_fast_model,
            "grader_model": settings.groq_model,
            "retrieval_top_k": KB_TOP_K,
            "evaluation_cutoffs": list(ks),
        },
        **_summaries(rows, ks),
        "results": rows,
    }


def _summaries(rows: list[dict[str, Any]], ks: tuple[int, ...]) -> dict[str, Any]:
    names = sorted({row["repo_name"] for row in rows})
    return {
        "summary": summarize(rows, ks),
        "per_repository": {
            name: summarize([row for row in rows if row["repo_name"] == name], ks) for name in names
        },
    }


def recheck(path: Path) -> dict[str, Any]:
    """Check the saved answers of an earlier run again. No search and no model is used."""
    report = json.loads(path.read_text(encoding="utf-8"))
    for row in report["results"]:
        row["source_count"], row["invented_sources"] = check_sources(row["answer"] or "", row["retrieved_items"])
    return report | _summaries(report["results"], tuple(report["metadata"]["evaluation_cutoffs"]))


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate CodeSage labelled retrieval quality.")
    parser.add_argument("--repo", default=None, help="Only this repository, as owner/name.")
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--out", type=Path, default=None, help="JSON report path. A readable .md file is saved next to it.")
    parser.add_argument("--pause", type=float, default=15, help="Seconds between two questions.")
    parser.add_argument("--answers", action="store_true", help="Also write answers and check their sources.")
    parser.add_argument("--recheck", type=Path, help="Check a saved JSON report again, without any model.")
    args = parser.parse_args()

    report = recheck(args.recheck) if args.recheck else run_benchmark(
        only_repo=args.repo, dataset_path=args.dataset, pause=args.pause, answers=args.answers
    )
    rendered = json.dumps(report, indent=2, ensure_ascii=False)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(rendered + "\n", encoding="utf-8")
        readable = args.out.with_suffix(".md")
        readable.write_text(render_report(report), encoding="utf-8")
        print(f"\nSaved report: {args.out}\nEasy to read:  {readable}")
    print("\n=== Retrieval Evaluation Summary ===")
    print(json.dumps(report["summary"], indent=2))
    for name, part in report["per_repository"].items():
        print(
            f"{name}: right code found {part['right_code_found']} of {part['kb_examples']}, "
            f"refused {part['no_answer_refused']} of {part['no_answer_questions']} without an answer"
        )
    print("Metadata:")
    print(json.dumps(report["metadata"], indent=2))
    if not report["metadata"]["labels_fit_the_index"]:
        print("\nNote: the index has another commit than the dataset. The labels may not fit.")
    if report["summary"]["errors"]:
        raise SystemExit("\nSome questions failed. Do not quote this result. Run it again later.")


if __name__ == "__main__":
    main()
