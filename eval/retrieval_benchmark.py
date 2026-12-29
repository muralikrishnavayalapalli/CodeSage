"""Run labelled retrieval evaluation against the existing CodeSage LangGraph.

Usage:
    python -m eval.retrieval_benchmark --out eval/results/codesage-retrieval.json

The runner uses the existing graph with its real LLM, Gemini and Qdrant. It
stops each question after the grade, so no answer is written: that saves quota.
A question about the repository needs three LLM requests and one embedding.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from app.agent.graph import agent_graph
from app.agent.nodes import KB_TOP_K
from app.config import settings
from app.ingestion.embed_store import _get_manifest_point
from eval.retrieval_metrics import evaluate_example_retrieval

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_DATASET = Path(__file__).with_name("dataset.jsonl")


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


def _run_until_graded(question: str, repo_name: str) -> dict[str, Any]:
    """Run the graph up to the grade and return the collected state."""
    state: dict[str, Any] = {}
    start = {"question": question, "repo_name": repo_name, "history": []}
    for step in agent_graph.stream(start, stream_mode="updates"):
        for name, update in step.items():
            state.update(update or {})
            if name == "grade_kb" or (name == "router" and state.get("route") != "kb"):
                return state
    return state


def run_benchmark(
    repo_override: str | None = None,
    dataset_path: Path = DEFAULT_DATASET,
    ks: tuple[int, ...] = (1, 3),
    pause: float = 15,
) -> dict[str, Any]:
    dataset_meta, examples = load_dataset(dataset_path)
    rows: list[dict[str, Any]] = []
    commits = {
        name: indexed_commit(name)
        for name in sorted({repo_override or example["repo_name"] for example in examples})
    }

    for number, example in enumerate(examples):
        if number and pause:
            time.sleep(pause)  # free plans limit the tokens per minute
        repo_name = repo_override or example["repo_name"]
        print(f"[{example['id']}] {example['question']}")
        error = None
        try:
            output = _run_until_graded(example["question"], repo_name)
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
        ) if example["expected_route"] == "kb" and not error else {}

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
            "answerable": example.get("answerable"),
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
        })

    done = [row for row in rows if not row["error"]]
    kb_rows = [row for row in done if row["expected_route"] == "kb"]
    largest = f"@{max(ks)}"
    found = [row for row in kb_rows if row["retrieval_metrics"][largest]["reciprocal_rank"] > 0]
    missing = [row for row in kb_rows if row not in found]
    summary: dict[str, Any] = {
        "examples": len(rows),
        "errors": len(rows) - len(done),
        "route_accuracy": (
            sum(row["route_correct"] for row in done) / len(done) if done else 0.0
        ),
        "kb_examples": len(kb_rows),
        "right_code_found": len(found),
        "right_code_found_but_graded_weak": sum(row["kb_grade"] == "weak" for row in found),
        "right_code_missing_but_graded_good": sum(row["kb_grade"] == "good" for row in missing),
    }
    for k in ks:
        key = f"@{k}"
        metric_rows = [
            row["retrieval_metrics"][key]
            for row in kb_rows
            if key in row["retrieval_metrics"]
        ]
        if metric_rows:
            summary[f"recall{key}"] = sum(m["recall_at_k"] for m in metric_rows) / len(metric_rows)
            summary[f"precision{key}"] = sum(m["precision_at_k"] for m in metric_rows) / len(metric_rows)
            summary[f"mrr{key}"] = sum(m["reciprocal_rank"] for m in metric_rows) / len(metric_rows)

    return {
        "metadata": {
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "repository": repo_override or dataset_meta.get("repository"),
            "git_commit_sha": _git_commit_sha(),
            "indexed_commit_sha": commits,
            "dataset_name": dataset_meta.get("dataset_name"),
            "dataset_version": dataset_meta.get("version"),
            "embedding_model": getattr(settings, "embed_model", None),
            "router_model": settings.groq_fast_model,
            "grader_model": settings.groq_model,
            "retrieval_top_k": KB_TOP_K,
            "evaluation_cutoffs": list(ks),
        },
        "summary": summary,
        "results": rows,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate CodeSage labelled retrieval quality.")
    parser.add_argument("--repo", default=None, help="Override repo_name for every dataset example.")
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--out", type=Path, default=None, help="Optional JSON report path.")
    parser.add_argument("--pause", type=float, default=15, help="Seconds between two questions.")
    args = parser.parse_args()

    report = run_benchmark(repo_override=args.repo, dataset_path=args.dataset, pause=args.pause)
    rendered = json.dumps(report, indent=2, ensure_ascii=False)
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        args.out.write_text(rendered + "\n", encoding="utf-8")
        print(f"\nSaved report: {args.out}")
    print("\n=== Retrieval Evaluation Summary ===")
    print(json.dumps(report["summary"], indent=2))
    print("Metadata:")
    print(json.dumps(report["metadata"], indent=2))
    local = report["metadata"]["git_commit_sha"]
    if any(sha != local for sha in report["metadata"]["indexed_commit_sha"].values()):
        print("\nNote: the indexed commit is not your local commit. The labels may not fit.")
    if report["summary"]["errors"]:
        raise SystemExit("\nSome questions failed. Do not quote this result. Run it again later.")


if __name__ == "__main__":
    main()
