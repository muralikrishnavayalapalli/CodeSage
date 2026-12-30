"""Index the repositories of the evaluation at their pinned commits.

    $env:COLLECTION_NAME = "codesage_eval"
    python -m eval.prepare_repos                          all repositories
    python -m eval.prepare_repos --repo owner/name        only one
    python -m eval.prepare_repos --check                  only check the labels, no keys needed

The evaluation has its own Qdrant collection, so these repositories never appear
in the app. A repository that is ready at the right commit is skipped.
"""
from __future__ import annotations

import argparse
import subprocess
import tempfile
import time
from pathlib import Path

from app.config import settings
from app.ingestion import embed_store
from app.ingestion.chunker import chunk_repo
from eval.retrieval_benchmark import DEFAULT_DATASET, load_dataset

BATCH, WAIT_SECONDS, TRIES = 50, 65, 6


def require_eval_collection() -> None:
    if not settings.collection_name.endswith("_eval"):
        raise SystemExit(
            f"COLLECTION_NAME is '{settings.collection_name}'. The evaluation needs its own collection. "
            'Set it first: $env:COLLECTION_NAME = "codesage_eval"'
        )


def checkout(name: str, commit: str, folder: Path) -> Path:
    """Download exactly one commit."""
    path = folder / name.replace("/", "__")
    path.mkdir()
    for command in (
        ["init", "-q"],
        ["fetch", "-q", "--depth", "1", f"https://github.com/{name}.git", commit],
        ["checkout", "-q", "FETCH_HEAD"],
    ):
        subprocess.run(["git", *command], cwd=path, check=True)
    return path


def missing_labels(chunks, examples) -> list[str]:
    """Labels that do not exist in the code. A wrong label would look like a bad search."""
    known = {(c.file_path, symbol) for c in chunks for symbol in (c.function_name, c.parent_symbol)}
    return [
        f"{example['id']}: {item['file_path']} {item['symbol']}"
        for example in examples
        for item in example["relevant_items"]
        if (item["file_path"], item["symbol"]) not in known
    ]


def patient(embed):
    """Embed in small groups and wait when the free limit is reached."""

    def run(texts):
        vectors = []
        for start in range(0, len(texts), BATCH):
            for attempt in range(1, TRIES + 1):
                try:
                    vectors += embed(texts[start : start + BATCH])
                    break
                except Exception as exc:
                    if getattr(exc, "code", None) != 429 or attempt == TRIES:
                        raise
                    print(f"    limit reached at {start} of {len(texts)}, waiting {WAIT_SECONDS} seconds")
                    time.sleep(WAIT_SECONDS)
        return vectors

    return run


def main() -> None:
    parser = argparse.ArgumentParser(description="Index the evaluation repositories.")
    parser.add_argument("--repo", help="Only this repository, as owner/name.")
    parser.add_argument("--check", action="store_true", help="Only check the labels.")
    args = parser.parse_args()
    meta, examples = load_dataset(DEFAULT_DATASET)
    repositories = [r for r in meta["repositories"] if args.repo in (None, r["name"])]
    if not repositories:
        raise SystemExit(f"{args.repo} is not in the dataset.")
    if not args.check:
        require_eval_collection()
        embed_store.embed_documents = patient(embed_store.embed_documents)

    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        for repo in repositories:
            name = repo["name"]
            path = checkout(name, repo["commit"], Path(folder))
            chunks = chunk_repo(str(path))
            missing = missing_labels(chunks, [e for e in examples if e["repo_name"] == name])
            if missing:
                raise SystemExit("These labels do not exist in the code:\n  " + "\n  ".join(missing))
            print(f"{name}: {len(chunks)} chunks, all labels exist")
            if not args.check:
                embed_store.ingest_repo(str(path), repo_name=name)


if __name__ == "__main__":
    main()
