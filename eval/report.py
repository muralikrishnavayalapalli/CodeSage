"""Write the result of the benchmark as a Markdown file that is easy to read."""
from __future__ import annotations

from typing import Any


def verdict(row: dict[str, Any]) -> str:
    """Pass, or the first reason why not. The text of an answer is not judged."""
    if row["error"]:
        return f"Error: {row['error']}"
    if not row["route_correct"]:
        return "Fail: wrong route"
    if row["expected_route"] != "kb":
        return "Pass"
    if not row["expected_items"]:
        return "Pass" if row["kb_grade"] == "weak" else "Fail: should have refused"
    largest = max(row["retrieval_metrics"], key=lambda key: int(key[1:]))
    if not row["retrieval_metrics"][largest]["reciprocal_rank"]:
        return "Fail: right code not found"
    if row["kb_grade"] != "good":
        return "Fail: right code found, but graded weak"
    if row["invented_sources"]:
        return "Fail: invented source"
    if row["answer"] and not row["source_count"]:
        return "Fail: answer without source"
    return "Pass"


def _cell(text: str) -> str:
    return " ".join(text.split()).replace("|", "\\|")


def _expected(row: dict[str, Any]) -> str:
    if row["expected_answer"]:
        return ". ".join(row["expected_answer"])
    if row["expected_route"] == "kb":
        return "No answer in the code, it should refuse"
    return f"No code search, route: {row['expected_route']}"


def _count_line(name: str, rows: list[dict[str, Any]]) -> str:
    verdicts = [verdict(row) for row in rows]
    passed = verdicts.count("Pass")
    errors = sum(v.startswith("Error") for v in verdicts)
    failed = len(rows) - passed - errors
    rate = f"{passed / (passed + failed):.0%}" if passed + failed else "-"
    return f"| {name} | {passed} | {failed} | {errors} | {rate} |"


def _model_answer(row: dict[str, Any]) -> list[str]:
    if row["answer"]:
        return ["", *(f"> {line}".rstrip() for line in row["answer"].splitlines())]
    if row["error"]:
        return ["none, the question failed"]
    if not row["route_correct"]:
        return [f"none, it went to `{row['actual_route']}` instead of `{row['expected_route']}`"]
    if row["kb_grade"] == "weak":
        return ["none, the code was graded as not enough"]
    if row["expected_route"] != "kb":
        return ["not needed, only the route is tested"]
    return ["not written, run again with `--answers`"]


def render_report(report: dict[str, Any]) -> str:
    meta, rows = report["metadata"], report["results"]
    names = list(dict.fromkeys(row["repo_name"] for row in rows))
    lines = [
        "# Evaluation results",
        "",
        f"- Date: {meta['generated_at'][:16].replace('T', ' ')} UTC",
        f"- CodeSage commit: `{(meta['git_commit_sha'] or 'unknown')[:12]}`, dataset version {meta['dataset_version']}",
        f"- Models: {meta['router_model']} (router), {meta['grader_model']} (grader), {meta['embedding_model']} (embedding)",
        "",
    ]
    if any(row["error"] for row in rows):
        lines += ["**This run is not complete. Some questions had an error, so do not quote the result.**", ""]
    backup = sum(bool(row.get("backup_models")) for row in rows)
    if backup:
        lines += [
            f"**{backup} of {len(rows)} questions used a backup model, because Groq was not available. "
            "Do not compare this run with a run that used only the models above.**",
            "",
        ]
    if not meta["labels_fit_the_index"]:
        lines += ["**The index has another commit than the dataset. The expected answers may not fit.**", ""]
    lines += [
        "| Project | Pass | Fail | Error | Pass rate |",
        "|---|---|---|---|---|",
        *(_count_line(name, [row for row in rows if row["repo_name"] == name]) for name in names),
        _count_line("All", rows),
        "",
        f"**Pass** means: the right code was in the first {meta['retrieval_top_k']} results and the grader accepted it.",
        "If an answer was written, it must also name a file and line that the model received.",
        "A question without an answer in the code passes when it is refused.",
        "The program does not check if the text of an answer is true. Compare it with the expected answer yourself.",
        "",
        "## All questions",
        "",
        "| ID | Question | Expected answer | Result |",
        "|---|---|---|---|",
        *(f"| {row['id']} | {_cell(row['question'])} | {_cell(_expected(row))} | {verdict(row)} |" for row in rows),
        "",
        "## Details",
    ]
    for row in rows:
        right = ", ".join(f"`{item['file_path']}` {item['symbol']}" for item in row["expected_items"])
        found = ", ".join(
            f"`{item['file_path']}` {item['function_name']}" for item in row["retrieved_items"]
        )
        first, *quoted = _model_answer(row)
        lines += [
            "",
            f"### {row['id']}: {_cell(row['question'])}",
            "",
            f"- **Result:** {verdict(row)}",
            f"- **Expected answer:** {_expected(row)}",
            f"- **Right code:** {right or 'none'}",
            f"- **Code found:** {found or 'none'}",
            f"- **Model answer:** {first}".rstrip(),
        ]
        if row.get("backup_models"):
            lines.insert(-1, f"- **Backup model:** {', '.join(row['backup_models'])}")
        if quoted:
            lines += ["", *quoted]
        if row["invented_sources"]:
            lines += ["", f"**Invented sources:** {', '.join(row['invented_sources'])}"]
    return "\n".join(lines) + "\n"
