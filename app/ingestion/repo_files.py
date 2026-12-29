"""The one place that decides which files of a cloned repository may be read.

A cloned repository is untrusted input. A symbolic link in it can point to any
file on this machine, so links are never followed.
"""
from collections.abc import Iterator
from pathlib import Path

IGNORE_DIRS = {".git", "node_modules", "__pycache__", ".venv", "venv", "dist", "build"}


def iter_repo_files(repo_path: str | Path) -> Iterator[Path]:
    """Yield the regular files inside repo_path, without ignored folders and links."""
    root = Path(repo_path).resolve()
    for path in sorted(root.rglob("*")):
        # Only the path inside the repository counts. The repository itself may
        # be stored under a folder that is called "build" or "dist".
        if any(part in IGNORE_DIRS for part in path.relative_to(root).parts):
            continue
        if path.is_symlink() or not path.is_file():
            continue
        # Also covers a normal file that is reached through a linked folder.
        if path.resolve().is_relative_to(root):
            yield path
