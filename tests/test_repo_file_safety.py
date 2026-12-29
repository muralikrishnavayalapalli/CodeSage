"""Repository files are untrusted: ingestion must never read outside the clone."""

import os

import pytest

from app.ingestion.chunker import chunk_repo
from app.ingestion.repo_map import build_repo_map

OUTSIDE_TEXT = "text-from-outside-the-repository"


def _link(link, target, is_dir=False):
    try:
        os.symlink(target, link, target_is_directory=is_dir)
    except (OSError, NotImplementedError):
        pytest.skip("This system does not allow symbolic links")


@pytest.fixture
def repo(tmp_path):
    repo = tmp_path / "repo"
    repo.mkdir()
    (repo / "main.py").write_text("def run():\n    return 1\n", encoding="utf-8")
    outside = tmp_path / "outside"
    outside.mkdir()
    (outside / "private.md").write_text(OUTSIDE_TEXT, encoding="utf-8")
    return repo


def test_linked_file_is_not_indexed(repo):
    _link(repo / "notes.md", repo.parent / "outside" / "private.md")
    chunks = chunk_repo(str(repo))
    assert [c.function_name for c in chunks] == ["run"]


def test_linked_readme_is_not_in_the_repo_map(repo):
    _link(repo / "README.md", repo.parent / "outside" / "private.md")
    assert build_repo_map(str(repo))["key_files"] == {}


def test_linked_folder_is_not_read_or_listed(repo):
    _link(repo / "docs", repo.parent / "outside", is_dir=True)
    assert all(OUTSIDE_TEXT not in c.content for c in chunk_repo(str(repo)))
    assert "private.md" not in build_repo_map(str(repo))["directory_tree"]


def test_link_inside_the_repo_is_not_indexed_twice(repo):
    _link(repo / "copy.py", repo / "main.py")
    assert len(chunk_repo(str(repo))) == 1


@pytest.mark.parametrize("folder", ["build", "dist", "venv"])
def test_repo_stored_under_an_ignored_folder_name_is_indexed(tmp_path, folder):
    repo = tmp_path / folder
    repo.mkdir()
    (repo / "main.py").write_text("def run():\n    return 1\n", encoding="utf-8")
    assert len(chunk_repo(str(repo))) == 1


def test_ignored_folders_inside_the_repo_are_still_skipped(repo):
    (repo / "node_modules").mkdir()
    (repo / "node_modules" / "lib.js").write_text("function lib() {}", encoding="utf-8")
    (repo / "node_modules" / "README.md").write_text("library", encoding="utf-8")
    assert [c.function_name for c in chunk_repo(str(repo))] == ["run"]
    assert build_repo_map(str(repo))["key_files"] == {}


def test_readme_nearest_to_the_root_is_used(repo):
    (repo / "A").mkdir()
    (repo / "A" / "README.md").write_text("inner", encoding="utf-8")
    (repo / "README.md").write_text("main", encoding="utf-8")
    assert build_repo_map(str(repo))["key_files"]["README.md"] == "main"
