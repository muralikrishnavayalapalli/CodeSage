# P1.2 — Labelled Retrieval Evaluation

This evaluation layer measures whether CodeSage retrieves source-code evidence
that labelled examples identify as relevant. It is separate from the
existing latency benchmark and LangSmith answer-quality experiment.

## What's included

- `dataset.jsonl`: versioned, labelled benchmark examples.
- `retrieval_metrics.py`: deterministic Recall@K, Precision@K, and MRR.
- `prepare_repos.py`: indexes the repositories at their pinned commits.
- `report.py`: writes the result as a readable Markdown file.
- `retrieval_benchmark.py`: runs the existing LangGraph and scores its
  returned `kb_results`.
- `tests/test_retrieval_metrics.py`: offline unit tests for metric behavior.

## Run the offline metric tests

From the repository root:

```bash
pytest -q tests/test_retrieval_metrics.py
```

These tests do not require Qdrant, embedding models, API keys, or an LLM.

## The repositories

| Repository | Language | Why |
|---|---|---|
| `muralikrishnavayalapalli/codesage` | Python | Our own code |
| `pallets/itsdangerous` | Python | Small library that we did not write |
| `sindresorhus/p-queue` | TypeScript | Classes with private methods |
| `spring-projects/spring-petclinic` | Java | Web application with many small classes |

Each repository is fixed to one commit in `dataset.jsonl`, so the labels stay
right. There are 38 questions: 28 with an answer in the code, 8 without an answer
in the code, and 2 that need no search in the code (weather, general knowledge).

## Run the end-to-end benchmark

It needs Qdrant and the keys for Gemini and Groq.

```powershell
$env:COLLECTION_NAME = "codesage_eval"     # own collection, the app is not touched
python -m eval.prepare_repos --check       # only checks the labels, needs no keys
python -m eval.prepare_repos               # index the four repositories
python -m eval.retrieval_benchmark --out eval/results/all.json
Remove-Item Env:COLLECTION_NAME            # back to the normal collection
```

- `--repo owner/name` works for both commands. Use it when a free limit is reached,
  and give each run its own `--out` file.
- Indexing creates about 1,600 embeddings. A free plan may need more than one day.
  Repositories that are ready are skipped the next time.
- A question about code needs three LLM requests. `--answers` adds one more for
  each answer. The run waits 15 seconds between questions; change it with `--pause`.
- The run includes the router, the query rewrite and the grader. It stops after the
  grade, or after the answer with `--answers`. It does not change production code.

## Read the result

Each run saves two files: `all.json` for programs and `all.md` for people. The
Markdown file shows the pass rate of each project, a table with all questions, and
for each question the expected answer, the model answer and the reason of a fail.
Use `--answers` to see model answers. The program does not judge if their text is
true, so compare them with the expected answer.

After a change in the check itself, use the saved answers again. This needs no
index and no API limit:

```powershell
python -m eval.retrieval_benchmark --recheck eval/results/all.json --out eval/results/all-rechecked.json
```

## Metric definitions

For a cutoff K:

- **Recall@K** = number of labelled relevant items retrieved in the first K
  results / total labelled relevant items.
- **Precision@K** = number of labelled relevant items retrieved in the first K
  results / K. K remains the denominator if fewer than K results are returned.
- **right_code_found_but_graded_weak** = the search was right, but the grader
  refused it. Many of these mean that the grader is too strict.
- **right_code_missing_but_graded_good** = the grader accepted code that is not
  the labelled code. Look at these by hand: other code can also be useful.
- **no_answer_refused** = of the questions without an answer in the code
  (`no_answer_questions`), how many the grader refused. A good assistant says
  "not enough evidence" here. These questions do not count for recall,
  precision or MRR.
- **answers_without_source** = answers that name no file and line.
- **answers_with_invented_source** = answers that name a file and line that the
  model never received. This does not prove that the other answers are correct.
- **questions_with_backup_model** = questions where Groq was not available and
  another model answered. Compare two runs only if this number is 0 in both.
- **MRR** = reciprocal rank of the first relevant retrieved item. The
  implementation reports per-example reciprocal rank; the benchmark summary
  averages those values.

A relevant item is matched by repository-relative `file_path` and, when
provided, exact `symbol` against the result's `function_name` or
`parent_symbol`. Paths are case-insensitive and Windows separators are
normalised. Duplicate retrieved chunks cannot satisfy the same labelled item
more than once.

## Interpretation and limitations

- Current Qdrant point IDs are random UUIDs, so this first version deliberately
  labels file paths and symbols rather than chunk IDs. No ingestion or Qdrant
  schema change is required.
- The dataset is still small. One question changes the result of one repository
  by about 14 percentage points, so do not compare languages by small differences.
- The labels were drafted with the help of an AI tool by reading the code.
  Check them by hand before you quote a score.
- The questions are for finding one place in the code. Questions about the whole
  architecture are not covered.
- Public repositories may be known to the model. This does not affect the search
  scores, but it can affect the written answers.
- `REPO_MAP` is not a substitute for a labelled code chunk and should not be
  added as a relevant code item. The runner leaves it out of the ranking.
- Qdrant RRF scores are ranking scores, not calibrated probabilities.
- The end-to-end runner requires the existing agent and infrastructure. Only
  the metric unit tests are fully offline.
- This layer measures retrieval, route, refusal and invented sources. It does not
  score if an answer is true.

## Reproducibility

Each JSON report records:
- UTC generation time
- Repository names, and the commit of each one in the index
- Local Git commit SHA, when run from a Git checkout
- Dataset name and version
- Configured embedding model
- Production retrieval top-k
- Evaluation cutoffs

Increment the dataset version when changing labels or benchmark coverage.
