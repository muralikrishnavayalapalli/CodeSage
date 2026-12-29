"""A large first block must be shortened. It must not empty the context."""

from app.agent.context_budget import _count_tokens, build_context_text


def _block(path, content):
    return {"file_path": path, "start_line": 1, "end_line": 9, "content": content}


def test_large_repo_map_still_leaves_room_for_code():
    results = [_block("REPO_MAP", "folder/ " * 5000), _block("app/a.py", "def a(): ..."), _block("app/b.py", "def b(): ...")]
    text = build_context_text(results, max_tokens=1000)
    assert "REPO_MAP:1-9" in text and "[truncated]" in text
    assert "def a(): ..." in text and "def b(): ..." in text
    assert _count_tokens(text) <= 1000


def test_single_large_block_uses_the_whole_budget():
    text = build_context_text([_block("a.py", "word " * 5000)], max_tokens=1000)
    assert 900 <= _count_tokens(text) <= 1000


def test_small_blocks_are_not_changed():
    text = build_context_text([_block("a.py", "one"), _block("b.py", "two")], max_tokens=1000)
    assert text == "a.py:1-9\none\n\nb.py:1-9\ntwo"


def test_later_blocks_stop_at_the_budget():
    text = build_context_text([_block(f"{i}.py", "word " * 300) for i in range(20)], max_tokens=1000)
    assert _count_tokens(text) <= 1000
