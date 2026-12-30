# Evaluation results

- Date: 2026-12-30 09:53 UTC
- CodeSage commit: `783821f0dcd9`, dataset version 2.1.0
- Models: openai/gpt-oss-20b (router), openai/gpt-oss-120b (grader), gemini-embedding-001 (embedding)

**1 of 11 questions used a backup model, because Groq was not available. Do not compare this run with a run that used only the models above.**

| Project | Pass | Fail | Error | Pass rate |
|---|---|---|---|---|
| muralikrishnavayalapalli/codesage | 9 | 2 | 0 | 82% |
| All | 9 | 2 | 0 | 82% |

**Pass** means: the right code was in the first 3 results and the grader accepted it.
If an answer was written, it must also name a file and line that the model received.
A question without an answer in the code passes when it is refused.
The program does not check if the text of an answer is true. Compare it with the expected answer yourself.

## All questions

| ID | Question | Expected answer | Result |
|---|---|---|---|
| cs-001 | How does the AST chunker collect class and function nodes into code chunks? | Traverses the syntax tree iteratively. Recognizes class and function node types. Preserves file paths and source line ranges | Pass |
| cs-002 | How are oversized functions split into smaller chunks? | Attempts statement-level splitting. Preserves function header or class context when possible. Falls back to text splitting with overlap when necessary | Pass |
| cs-003 | How does CodeSage combine dense and sparse retrieval results? | Creates dense and sparse query vectors. Uses Qdrant prefetch for both vector types. Combines results with reciprocal rank fusion | Pass |
| cs-004 | What metadata is stored with each embedded code chunk? | Repository and file path. Function name and source line range. Chunk content, parent symbol, and commit SHA | Pass |
| cs-005 | How does the agent retrieve codebase context for a question? | Uses the rewritten question when available. Calls the knowledge-base search with the active repository and top-k. May prepend the repository map for project-level questions | Fail: right code not found |
| cs-006 | How does the knowledge-base grader decide whether retrieved context is sufficient? | Counts an empty search result as weak without a model call. Lets the model judge every other result. Treats an unclear reply as weak | Pass |
| cs-007 | How is the LangGraph workflow assembled and routed? | Builds a StateGraph using AgentState. Routes kb, web, and direct paths. Uses conditional edges for knowledge-base and web grading | Fail: invented source |
| cs-008 | What is the current weather forecast in Hyderabad tomorrow? | No code search, route: web | Pass |
| cs-009 | Where does this project send an email when a job is finished? | No answer in the code, it should refuse | Pass |
| cs-010 | How does a visitor log in with a password? | No answer in the code, it should refuse | Pass |
| cs-011 | Explain how a hash table works | No code search, route: direct | Pass |

## Details

### cs-001: How does the AST chunker collect class and function nodes into code chunks?

- **Result:** Pass
- **Expected answer:** Traverses the syntax tree iteratively. Recognizes class and function node types. Preserves file paths and source line ranges
- **Right code:** `app/ingestion/chunker.py` extract_chunks
- **Code found:** `app/ingestion/chunker.py` extract_chunks, `CodeSage_Implementation_Guide.md` FILE, `app/ingestion/chunker.py` extract_chunks
- **Model answer:**

> The AST‑aware chunker walks the tree‑sitter parse tree with an explicit **stack** and, for every node that represents a top‑level class or function, decides whether to emit a whole‑symbol chunk or to split it further.
>
> 1. **Iterative traversal** – The function builds a stack that contains tuples of *(node, parent_symbol, class_prefix)* for every child of the root node, reversed so that the first child is processed first【app/ingestion/chunker.py:629-647】.
>    While the stack is not empty it pops a node and examines its type.
>
> 2. **Class handling** – When the popped node’s type is in `CLASS_NODE_TYPES` the code treats it as a class symbol【app/ingestion/chunker.py:659-684】.
>    * It computes the start of the symbol with `_symbol_start(node)` and extracts the raw source text between `start.start_byte` and `node.end_byte`【app/ingestion/chunker.py:659-684】.
>    * The fully‑qualified name is built from the node’s own name and the current `parent_sym` via `_fully_qualified_name`【app/ingestion/chunker.py:659-684】.
>
> 3. **Size check** – The raw class text is passed to the injected `token_counter`. If the token count is **≤ target_tokens**, the class is considered “normal‑sized” and a single `CodeChunk` is created:
>    * The line range (`start_line`, `end_line`) is derived from the node’s start and end points【app/ingestion/chunker.py:659-684】.
>    * The range is recorded in `covered` so later passes know those lines are already chunked【app/ingestion/chunker.py:659-684】.
>    * A `CodeChunk` containing the file path, fully‑qualified name, line range, raw content, imports, and the parent symbol is appended to `chunks`【app/ingestion/chunker.py:659-684】.
>
> 4. **Oversized class** – If the token count exceeds `target_tokens`, the whole class is **not** emitted. Instead the algorithm prepares to split the class:
>    * It retrieves the class body node with `_get_body_node(node)` and extracts any class‑level prefix (e.g., decorators, inheritance clause) via `_extract_class_prefix`【app/ingestion/chunker.py:659-684】.
>    * The class itself is **not** added to `chunks`; the loop will later descend into its members (methods, inner classes) so that each member can be chunked individually while preserving the class context.
>
> 5. **Function handling** – Although the excerpt does not show the function branch, the same pattern is used for nodes whose type is in `FUNCTION_NODE_TYPES`: the function’s raw source is extracted, token‑counted, and either emitted as a single `CodeChunk` (if it fits) or split into smaller chunks (e.g., by further AST‑aware subdivision). The stack‑based traversal guarantees that functions are visited in the same way as classes, and the `parent_symbol` argument propagates the enclosing class name so that function chunks carry the correct fully‑qualified name.
>
> In summary, the chunker **collects class and function nodes** by iteratively popping them from a stack, extracting their source, measuring token length, and either emitting a whole‑symbol `CodeChunk` (recording its line range in `covered`) or, when the symbol is too large, descending into its body to produce smaller, context‑preserving chunks. All of this logic lives in `app/ingestion/chunker.py` lines 629‑647 (stack setup) and 659‑684 (class‑specific processing).

### cs-002: How are oversized functions split into smaller chunks?

- **Result:** Pass
- **Expected answer:** Attempts statement-level splitting. Preserves function header or class context when possible. Falls back to text splitting with overlap when necessary
- **Right code:** `app/ingestion/chunker.py` _split_oversized_function, `app/ingestion/chunker.py` _split_statements
- **Code found:** `app/ingestion/chunker.py` _split_oversized_function, `CodeSage_Implementation_Guide.md` FILE, `app/ingestion/chunker.py` extract_chunks
- **Model answer:**

> The chunker treats a function that is larger than the configured token budget as a **“oversized”** symbol and hands it to the helper `_split_oversized_function`.
> The logic inside that helper (see **app/ingestion/chunker.py** lines **475‑506**) works as follows:
>
> 1. **Locate the function body** – `_get_body_node(func_node)` returns the AST node that contains the statements of the function (line 476).
> 2. **Extract the signature** – `_extract_func_header(func_node, source)` pulls the textual header (e.g., `def foo(...):`) (line 477).
> 3. **Build a prefix for each chunk** –
>    * If the function is a method, the class prefix is prepended (`sig_prefix = f"{short_class}\n    {hdr}"`) (lines 479‑482).
>    * Otherwise the plain header is used (`sig_prefix = hdr`) (line 483).
> 4. **Guard against a header that already exceeds the budget** – the header (or the combined class‑header) is token‑counted with the injected `token_counter`; if it is within ≈10 tokens of the target it is stripped away (lines 485‑490).
> 5. **If the function has no body node** (e.g., a one‑liner or malformed AST), the raw source slice for the whole function is taken and passed to `split_text_with_overlap`, which performs a plain text split with the requested overlap (lines 492‑500).
> 6. **When a body exists**, the body’s children are filtered to keep only real statements, discarding braces, semicolons, etc. (`stmts = [c for c in body.children if c.type not in ("{", "}", ";")]`) (line 502).
> 7. **(Not shown in the excerpt)** the list of statements is then grouped into chunks whose token count stays below `target_tokens`, each chunk receiving the previously built `sig_prefix` and the configured `overlap_tokens`. The grouping uses the same `token_counter` and ultimately calls `split_text_with_overlap` on each group.
>
> The entry point that decides when to invoke this routine is in **app/ingestion/chunker.py** lines **831‑846**. While walking the AST, any node whose type is in `FUNCTION_NODE_TYPES` and whose token count exceeds the budget triggers a call to `_split_oversized_function` (lines 842‑846), and the resulting list of smaller `CodeChunk` objects is appended to the overall result set.
>
> Thus, oversized functions are split by:
>
> * extracting their header and body,
> * optionally dropping an overly‑large header,
> * breaking the body into individual statements,
> * recombining those statements into token‑size‑limited groups (with overlap), and
> * feeding each group through the same chunk‑creation pipeline as normal symbols.
>
> All of this is driven by the injected `TokenCounter` so the split respects the real tokenizer of the configured embedding model.

### cs-003: How does CodeSage combine dense and sparse retrieval results?

- **Result:** Pass
- **Expected answer:** Creates dense and sparse query vectors. Uses Qdrant prefetch for both vector types. Combines results with reciprocal rank fusion
- **Right code:** `app/ingestion/embed_store.py` search
- **Code found:** `README.md` FILE, `app/ingestion/embed_store.py` search, `app/ingestion/embed_store.py` search
- **Model answer:**

> CodeSage first creates **two separate query vectors** for the same user question:
>
> * A dense embedding is produced with `_embed_query(query)` (lines 626‑629)【app/ingestion/embed_store.py:626-629】.
> * A lexical sparse vector is built with `sparse_vector(query)` and wrapped in a `SparseVector` (lines 630‑633)【app/ingestion/embed_store.py:630-633】.
>
> Both vectors are sent to Qdrant in a single request using **prefetch** – one prefetch for the dense vector (`using="dense"`) and one for the sparse vector (`using="sparse"`), each limited to `top_k * 2` results (lines 655‑662)【app/ingestion/embed_store.py:655-662】.
>
> The request then specifies a **fusion query** with `Fusion.RRF` (Reciprocal Rank Fusion) (line 664)【app/ingestion/embed_store.py:664】. Qdrant merges the two result sets by applying RRF, re‑ranking the combined list and finally returning only the top `top_k` points (line 665)【app/ingestion/embed_store.py:665】.
>
> Thus, CodeSage combines dense and sparse retrieval results by issuing parallel dense and sparse searches and fusing their scores with Reciprocal Rank Fusion (RRF) to produce a single ranked list of relevant code chunks.

### cs-004: What metadata is stored with each embedded code chunk?

- **Result:** Pass
- **Expected answer:** Repository and file path. Function name and source line range. Chunk content, parent symbol, and commit SHA
- **Right code:** `app/ingestion/embed_store.py` store_chunks
- **Code found:** `app/ingestion/embed_store.py` store_chunks, `app/ingestion/chunker.py` CodeChunk, `CodeSage_Implementation_Guide.md` FILE
- **Model answer:**

> The payload that is written for every embedded chunk contains the following pieces of metadata:
>
> | Metadata key | Meaning |
> |--------------|---------|
> | **repo** | The name of the repository the chunk comes from (`repo_name`). |
> | **file_path** | The path of the source file that contains the chunk. |
> | **function_name** | The name of the function (or symbol) that the chunk belongs to. |
> | **start_line** | The first line number of the chunk in the source file. |
> | **end_line** | The last line number of the chunk in the source file. |
> | **content** | The actual source‑code text of the chunk. |
> | **parent_symbol** | The enclosing symbol (e.g., class or outer function) if one exists; otherwise `None`. |
> | **commit_sha** | The Git commit SHA associated with the chunk (may be `None`). |
> | **generation** *(optional)* | A generation identifier that is added only when the `generation` argument is supplied. |
>
> These fields are assembled in **`app/ingestion/embed_store.py`**, lines **267‑290**, where the `payload` dictionary is built:
>
> ```python
> payload = {
>     "repo": repo_name,
>     "file_path": file_path,
>     "function_name": func_name,
>     "start_line": start_line,
>     "end_line": end_line,
>     "content": content,
>     "parent_symbol": parent_symbol,
>     "commit_sha": commit_sha,
> }
> if generation is not None:
>     payload["generation"] = generation
> ```
>
> Thus, each embedded code chunk is stored together with the repository name, file location, function name, line range, the chunk’s source text, any parent symbol, the commit SHA, and optionally a generation tag. (The `imports` field defined in `CodeChunk` (`app/ingestion/chunker.py` lines 70‑78) is **not** included in the stored payload.)

### cs-005: How does the agent retrieve codebase context for a question?

- **Result:** Fail: right code not found
- **Expected answer:** Uses the rewritten question when available. Calls the knowledge-base search with the active repository and top-k. May prepend the repository map for project-level questions
- **Right code:** `app/agent/nodes.py` retrieve_kb_node, `app/ingestion/embed_store.py` search
- **Code found:** `README.md` FILE, `app/agent/nodes.py` MODULE, `app/agent/nodes.py` MODULE
- **Model answer:**

> The agent gets the code‑base evidence in two steps:
>
> 1. **Rewrite the user’s question into a self‑contained search query** – the node that does this uses the `QUERY_REWRITE_PROMPT` (see `app/agent/nodes.py` lines 30‑82). The rewritten query is then fed to the retrieval step.
>
> 2. **Search the vector store for the most relevant code chunks** – the retrieval node calls the embed‑store helper `search` (imported as `kb_search`) with the rewritten query and the constant `KB_TOP_K = 3` (defined in `app/agent/nodes.py` lines 1‑34).
>    ```python
>    from app.ingestion.embed_store import search as kb_search, get_repo_map_chunk
>    KB_TOP_K = 3
>    ```
>    `kb_search` performs a hybrid dense‑plus‑sparse lookup in Qdrant and returns the top‑k matching chunks.
>
> 3. **Add the repository‑map chunk for “project‑level” questions** – when the classifier detects a question that is about the overall repo (e.g., contains any of the `PROJECT_LEVEL_KEYWORDS`), the node also calls `get_repo_map_chunk` to fetch the special “repo‑map” document and includes it together with the three code chunks.
>
> 4. **Bound the total context size** – the retrieved chunks (and the optional repo‑map chunk) are passed to `build_context_text` (imported from `app/agent/context_budget.py`) which trims the combined text so it fits the LLM’s context window before the agent generates its answer.
>
> The overall retrieval flow is described in the README (section *“Retrieve relevant chunks with hybrid dense/sparse search and pass bounded context to the agent.”* – see README.md lines 56‑83). This diagram in the README matches the implementation in `app/agent/graph.py`, where the “Search Qdrant: 3 chunks, plus the repository map for project questions” node is wired to the retrieval functions described above.

### cs-006: How does the knowledge-base grader decide whether retrieved context is sufficient?

- **Result:** Pass
- **Expected answer:** Counts an empty search result as weak without a model call. Lets the model judge every other result. Treats an unclear reply as weak
- **Right code:** `app/agent/nodes.py` grade_kb_node
- **Code found:** `app/agent/nodes.py` MODULE, `app/agent/graph.py` kb_grade_decision, `app/agent/nodes.py` grade_kb_node
- **Model answer:**

> The knowledge‑base grader works as follows:
>
> 1. **Empty result shortcut** – If the `kb_results` list is empty the node immediately returns a weak grade, because there is nothing to evaluate.
>    *File: `app/agent/nodes.py`, lines 193‑196*【app/agent/nodes.py:193-196】
>
> 2. **Build a textual context** – When results exist, the node concatenates the retrieved snippets into a single string (`context = build_context_text(state["kb_results"])`).
>
> 3. **Prompt the LLM** – It formats the **GRADE_PROMPT** (defined in the same file, lines 30‑82) with the original question and the built context, then sends this prompt to the language model. The prompt explicitly asks the model to “Reply with ONLY ‘good’ or ‘weak’.”
>    *File: `app/agent/nodes.py`, lines 197‑199*【app/agent/nodes.py:197-199】
>
> 4. **Interpret the response** – The raw LLM reply is passed to `_read_grade`, which extracts the single word “good” or “weak”.
>
> 5. **Return the grade** – The node records timing metrics and returns `{"kb_grade": grade}`.
>    *File: `app/agent/nodes.py`, lines 200‑206*【app/agent/nodes.py:200-206】
>
> 6. **Decision downstream** – In the graph logic, the final decision is simply “good” if the stored `kb_grade` equals “good”; otherwise it is treated as “weak”.
>    *File: `app/agent/graph.py`, lines 12‑13*【app/agent/graph.py:12-13】
>
> Thus, the grader decides sufficiency by asking the LLM to evaluate the question together with the retrieved code context and to answer with the binary verdict “good” (sufficient) or “weak” (insufficient), falling back to “weak” when no context was retrieved.

### cs-007: How is the LangGraph workflow assembled and routed?

- **Result:** Fail: invented source
- **Expected answer:** Builds a StateGraph using AgentState. Routes kb, web, and direct paths. Uses conditional edges for knowledge-base and web grading
- **Right code:** `app/agent/graph.py` build_graph, `app/agent/graph.py` route_decision
- **Code found:** `app/agent/nodes.py` MODULE, `eval/LANGSMITH_EVAL_GUIDE.md` FILE, `app/agent/graph.py` build_graph
- **Backup model:** gemini
- **Model answer:**

> Based on the provided code context, the LangGraph workflow is assembled and routed in `app/agent/graph.py` using `StateGraph` with the `AgentState` schema:
>
> 1. **Node Definition**: The graph defines various nodes representing different steps in the workflow (`app/agent/graph.py`, lines 19–29):
>    - `"router"` (`router_node`)
>    - `"rewrite_query"` (`rewrite_query_node`)
>    - `"retrieve_kb"` (`retrieve_kb_node`)
>    - `"grade_kb"` (`grade_kb_node`)
>    - `"generate_kb"` (`generate_kb_node`)
>    - `"web_search"` (`web_search_node`)
>    - `"grade_web"` (`grade_web_node`)
>    - `"generate_web"` (`generate_web_node`)
>    - `"fallback"` (`fallback_node`)
>    - `"direct"` (`direct_node`)
>
> 2. **Entry Point & Initial Routing**:
>    - The workflow begins at the `"router"` node (`app/agent/graph.py`, line 31).
>    - Conditional edges route from the `"router"` based on `route_decision` to `"kb"`, `"web"`, or `"direct"` (`app/agent/graph.py`, lines 33–37).
>
> 3. **Codebase Pipeline Routing & Edges**:
>    - Standard codebase flow: `"rewrite_query"` $\rightarrow$ `"retrieve_kb"` $\rightarrow$ `"grade_kb"` (`app/agent/graph.py`, lines 40–41).
>    - Conditional edges from `"grade_kb"` use `kb_grade_decision` to branch to either `"generate_kb"` (if `"good"`) or `"fallback"` (if `"weak"`) (`app/agent/graph.py`, lines 42–46).
>
> 4. **Web Search Pipeline Routing & Edges**:
>    - Web search flow: `"web_search"` $\rightarrow$ `"grade_web"` (`app/agent/graph.py`, line 48).
>    - Conditional edges from `"grade_web"` use `web_grade_decision` to branch to either `"generate_web"` (if `"good"`) or `"fallback"` (if `"weak"`) (`app/agent/graph.py`, lines 49–53).
>
> 5. **Termination**:
>    - `"generate_kb"`, `"generate_web"`, `"fallback"`, and `"direct"` all route to `END` (`app/agent/graph.py`, lines 55–58).
>
> 6. **Compilation**:
>    - The graph is finalized and compiled using `graph.compile()` (`app/agent/graph.py`, line 60).

**Invented sources:** app/agent/graph.py`, line 60

### cs-008: What is the current weather forecast in Hyderabad tomorrow?

- **Result:** Pass
- **Expected answer:** No code search, route: web
- **Right code:** none
- **Code found:** none
- **Model answer:** not needed, only the route is tested

### cs-009: Where does this project send an email when a job is finished?

- **Result:** Pass
- **Expected answer:** No answer in the code, it should refuse
- **Right code:** none
- **Code found:** `app/api/routes.py` ingest_status, `app/persistence/job_store.py` update_job_stage, `app/worker.py` process_job
- **Model answer:** none, the code was graded as not enough

### cs-010: How does a visitor log in with a password?

- **Result:** Pass
- **Expected answer:** No answer in the code, it should refuse
- **Right code:** none
- **Code found:** `web/README.md` FILE, `eval/retrieval_benchmark.py` MODULE, `app/worker.py` MODULE
- **Model answer:** none, the code was graded as not enough

### cs-011: Explain how a hash table works

- **Result:** Pass
- **Expected answer:** No code search, route: direct
- **Right code:** none
- **Code found:** none
- **Model answer:** not needed, only the route is tested
