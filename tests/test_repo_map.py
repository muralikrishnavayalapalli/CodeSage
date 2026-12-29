"""The repository map must describe the project as it is."""

import re
from pathlib import Path
from urllib.parse import unquote

from app.config import Settings
from app.ingestion.repo_map import build_directory_tree

ROOT = Path(__file__).resolve().parents[1]


def test_only_folders_end_with_a_slash(tmp_path):
    (tmp_path / "app" / "api").mkdir(parents=True)
    (tmp_path / "app" / "main.py").write_text("", encoding="utf-8")
    (tmp_path / "README.md").write_text("", encoding="utf-8")
    assert build_directory_tree(str(tmp_path)) == "app/\n  api/\n  main.py\nREADME.md"


def test_ignored_folders_are_not_listed(tmp_path):
    (tmp_path / "node_modules" / "library").mkdir(parents=True)
    (tmp_path / "src").mkdir()
    assert build_directory_tree(str(tmp_path)) == "src/"


def test_every_image_in_the_readme_exists():
    text = (ROOT / "README.md").read_text(encoding="utf-8")
    images = re.findall(r'<img src="(assets/[^"]+)"', text)
    assert images and all((ROOT / unquote(image)).is_file() for image in images)


def test_readme_shows_no_retry_loop():
    text = (ROOT / "README.md").read_text(encoding="utf-8")
    assert "self-correction workflow" not in text.lower()


def test_unused_limit_is_gone():
    assert "max_concurrent_ingest_jobs" not in Settings.model_fields
    assert "MAX_CONCURRENT_INGEST_JOBS" not in (ROOT / ".env.example").read_text(encoding="utf-8")
