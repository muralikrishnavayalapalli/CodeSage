"""Nothing important may disappear between a source file and its chunks."""

import pytest

from app.ingestion.chunker import chunk_file


@pytest.fixture
def chunks_of(tmp_path):
    def build(name, text, **options):
        path = tmp_path / name
        path.write_text(text, encoding="utf-8")
        return chunk_file(str(path), **options)

    return build


def _one(chunks, name):
    return next(c for c in chunks if c.function_name == name)


def test_decorator_stays_with_its_function(chunks_of):
    chunks = chunks_of("routes.py", '@app.post("/chat", response_model=Out)\n@limited\ndef chat(req):\n    return 1\n')
    assert [c.function_name for c in chunks] == ["chat"]
    assert '@app.post("/chat"' in chunks[0].content and "@limited" in chunks[0].content
    assert (chunks[0].start_line, chunks[0].end_line) == (1, 4)


def test_decorator_stays_with_its_class_and_method(chunks_of):
    body = "".join(f"        value_{i} = {i}\n" for i in range(30))
    text = f"@dataclass\nclass Job:\n    @property\n    def size(self):\n        return 1\n\n    def run(self):\n{body}"
    chunks = chunks_of("job.py", text, target_tokens=60, overlap_tokens=5)
    assert "@dataclass" in _one(chunks, "Job").content
    assert "@property" in _one(chunks, "Job.size").content
    assert _one(chunks, "Job.size").start_line == 3


def test_decorator_of_a_split_function_is_kept(chunks_of):
    body = "".join(f"    value_{i} = {i}\n" for i in range(60))
    chunks = chunks_of("big.py", f'@app.get("/big")\ndef big():\n{body}', target_tokens=60, overlap_tokens=5)
    assert len(chunks) > 1
    assert all('@app.get("/big")' in c.content for c in chunks)


def test_top_level_code_becomes_module_chunks(chunks_of):
    chunks = chunks_of(
        "config.py",
        "import os\n\nLIMIT = 5\n\ndef run():\n    return LIMIT\n\nif __name__ == '__main__':\n    run()\n",
    )
    module = [c for c in chunks if c.function_name == "MODULE"]
    assert [(c.start_line, c.end_line) for c in module] == [(1, 3), (8, 9)]
    assert "LIMIT = 5" in module[0].content


def test_only_imports_or_brackets_make_no_module_chunk(chunks_of):
    assert [c.function_name for c in chunks_of("a.py", "import os\nfrom x import (\n    y,\n)\n\ndef run():\n    pass\n")] == ["run"]
    assert [c.function_name for c in chunks_of("a.js", "function run() {\n  return 1\n}\n;\n")] == ["run"]


def test_fields_between_methods_belong_to_the_class(chunks_of):
    methods = "".join(f"    def m{i}(self):\n        return {i}\n" for i in range(20))
    chunks = chunks_of("c.py", f"class C:\n    def first(self):\n        return 0\n    LATE = 9\n{methods}", target_tokens=60, overlap_tokens=5)
    late = [c for c in chunks if "LATE = 9" in c.content]
    assert [(c.function_name, c.start_line) for c in late] == [("C", 4)]


def test_long_top_level_code_respects_the_limit(chunks_of):
    text = "def run():\n    pass\n" + "".join(f"SETTING_{i} = 'some value {i}'\n" for i in range(200))
    chunks = chunks_of("s.py", text)
    module = [c for c in chunks if c.function_name == "MODULE"]
    assert len(module) > 1
    assert all(len(c.content) // 4 <= 400 for c in module)
    assert module[0].start_line == 3 and module[-1].end_line == 202


TYPESCRIPT = """import { x } from "y";

export interface User { id: string }
export type Id = string;
export enum Role { Admin }
export const LIMIT: number = 5;

export async function load(id: string): Promise<User> {
  return x(id);
}
export abstract class Repo<T> {
  constructor(private readonly db: Db) {}
  async get(id: string): Promise<T> { return this.db.get(id); }
}
"""


def test_typescript_is_read_with_its_own_grammar(chunks_of):
    chunks = chunks_of("user.ts", TYPESCRIPT)
    assert {"User", "Role", "load", "Repo", "MODULE"} == {c.function_name for c in chunks}
    assert "Promise<User>" in _one(chunks, "load").content
    text = "\n".join(c.content for c in chunks)
    assert "type Id = string" in text and "LIMIT: number = 5" in text
    assert chunks[0].imports == ['import { x } from "y";']


def test_tsx_component_is_one_complete_chunk(chunks_of):
    chunks = chunks_of("page.tsx", "export default function Page({ name }: { name: string }) {\n  return <p>{name}</p>;\n}\n")
    assert [c.function_name for c in chunks] == ["Page"]
    assert "<p>{name}</p>" in chunks[0].content


@pytest.mark.parametrize("name", ["a.js", "a.ts", "a.tsx"])
def test_keywords_alone_are_not_chunks(chunks_of, name):
    chunks = chunks_of(name, "const A = class { go() { return 1 } };\nmodule.exports = function () { return 2 };\n")
    assert all(c.content.strip() not in ("class", "function") for c in chunks)
    assert "return 2" in "\n".join(c.content for c in chunks)
