"""A chunk must carry the name that a developer would search for."""

import pytest

from app.ingestion.chunker import chunk_file

JAVA = """class OwnerController {
    private final Repo owners;
    public OwnerController(Repo owners) { this.owners = owners; }
    public String processFindForm(int page) { return "a"; }
    private Page<Owner> findPage(int page) { return owners.find(page); }
    public Owner findOwner(Integer id) { return owners.get(id); }
    public LocalDate minDate() { return LocalDate.now(); }
}
"""
TYPESCRIPT = """export default class Queue {
  #limit = 1;
  #next(): void { this.#limit++; }
  get #isFull(): boolean { return this.#limit > 5; }
  async add(task: Task): Promise<void> { await task(); }
}
"""


@pytest.mark.parametrize(
    "file_name, text, expected",
    [
        ("OwnerController.java", JAVA, {"OwnerController", "processFindForm", "findPage", "findOwner", "minDate"}),
        ("queue.ts", TYPESCRIPT, {"#next", "#isFull", "add"}),
    ],
)
def test_methods_have_their_own_name(tmp_path, file_name, text, expected):
    path = tmp_path / file_name
    path.write_text(text, encoding="utf-8")
    chunks = chunk_file(str(path), target_tokens=20, overlap_tokens=2)
    names = {c.function_name.rpartition(".")[2] for c in chunks if c.parent_symbol}
    assert names == expected


def test_arrow_function_is_not_named_after_its_parameter(tmp_path):
    path = tmp_path / "a.ts"
    path.write_text("export const double = value => value * 2;\n", encoding="utf-8")
    assert [c.function_name for c in chunk_file(str(path))] == ["double"]
