# Evaluation results

- Date: 2026-12-29 19:16 UTC
- CodeSage commit: `87afcd2871d2`, dataset version 2.1.0
- Models: openai/gpt-oss-20b (router), openai/gpt-oss-120b (grader), gemini-embedding-001 (embedding)

| Project | Pass | Fail | Error | Pass rate |
|---|---|---|---|---|
| sindresorhus/p-queue | 3 | 6 | 0 | 33% |
| All | 3 | 6 | 0 | 33% |

**Pass** means: the right code was in the first 3 results and the grader accepted it.
If an answer was written, it must also name a file and line that the model received.
A question without an answer in the code passes when it is refused.
The program does not check if the text of an answer is true. Compare it with the expected answer yourself.

## All questions

| ID | Question | Expected answer | Result |
|---|---|---|---|
| pq-001 | How does it make sure that not too many tasks run at the same time? | Starts a task only while the number of running tasks is lower than the concurrency limit | Fail: right code not found |
| pq-002 | Where is a new task put in the line when it is more important than the others? | Before the tasks with a lower priority, the place is found with a binary search. Tasks with the same priority keep their order | Pass |
| pq-003 | How can I wait until everything is finished? | Await onIdle(). It resolves when no task is running and no task is waiting | Fail: wrong route |
| pq-004 | What happens to the waiting tasks when I empty the queue? | They are removed and never run. Their promises reject with an AbortError, and running tasks continue | Fail: right code not found |
| pq-005 | What happens if one task takes too long? | When the timeout is reached, the promise rejects with a TimeoutError. The queue then continues with the next task | Fail: right code not found |
| pq-006 | How do I stop the queue for a while and continue later? | pause() stops starting new tasks, and running tasks continue. start() continues with the waiting tasks | Fail: right code not found |
| pq-007 | How is the empty space at the front of the list cleaned up after many tasks were taken out? | A position marks the first live item. The used part is cut off when it is big enough, or when the list is empty | Fail: right code not found |
| pq-008 | How are waiting tasks saved to disk, so that they survive a restart? | No answer in the code, it should refuse | Pass |
| pq-009 | Where does it connect to Redis? | No answer in the code, it should refuse | Pass |

## Details

### pq-001: How does it make sure that not too many tasks run at the same time?

- **Result:** Fail: right code not found
- **Expected answer:** Starts a task only while the number of running tasks is lower than the concurrency limit
- **Right code:** `source/index.ts` PQueue.#doesConcurrentAllowAnother, `source/index.ts` PQueue.#startNextTask
- **Code found:** `test/basic.ts` <arrow@L60>, `readme.md` FILE, `test/basic.ts` <arrow@L1654>
- **Model answer:**

> The queue is created with a **`concurrency`** option that defines the maximum number of tasks that may be executing at any moment.
> When a task is added the queue checks the current number of running/pending tasks against that limit and only starts the task if the limit has not been reached; otherwise the task stays queued until a slot is freed.
>
> * The test **“.add() – concurrency: 5”** creates a queue with `concurrency = 5` and, for each of the 100 added tasks, increments a local `running` counter **before** the task body runs. Inside the task it asserts that `running` never exceeds the configured concurrency and that the queue’s own `pending` count also never exceeds it【test/basic.ts:60-74】. This proves that the queue blocks additional tasks once five are already running.
>
> * The **“an active listener cannot exceed the concurrency limit”** test further verifies the guard by listening to the `active` event, adding another task from inside that listener, and then tracking a `live` counter that is incremented when a task starts and decremented when it finishes. After the whole run it asserts that the highest observed `live` value (`maxLive`) is `1` even though a listener tried to start a second task while the first was still active【test/basic.ts:1654-1686】. This shows that the queue’s internal start‑check prevents a new task from being launched while the concurrency slot is already occupied.
>
> * The README explicitly documents the option: **`concurrency`** is “The maximum number of tasks that run at the same time. Must be an integer or `Infinity`”【readme.md:55-113】. The queue’s implementation (not shown) uses this value to gate task execution.
>
> Together, these pieces demonstrate that the library enforces the concurrency limit by:
>
> 1. Storing the configured limit (`concurrency`).
> 2. Keeping a count of currently running/pending tasks.
> 3. Starting a new task only when that count is **≤ `concurrency`**, otherwise queuing it until a running task finishes and frees a slot.
>
> The tests and documentation confirm that this mechanism guarantees that “not too many tasks run at the same time.”

### pq-002: Where is a new task put in the line when it is more important than the others?

- **Result:** Pass
- **Expected answer:** Before the tasks with a lower priority, the place is found with a binary search. Tasks with the same priority keep their order
- **Right code:** `source/priority-queue.ts` PriorityQueue.enqueue, `source/lower-bound.ts` lowerBound
- **Code found:** `source/priority-queue.ts` PriorityQueue.enqueue, `test/priority-queue.ts` <arrow@L216>, `test/priority-queue.ts` <arrow@L37>
- **Model answer:**

> The `enqueue` method first checks the priority of the new element against the priority of the current tail:
>
> ```ts
> if (this.#queue.at(-1)!.priority! >= priority) {
>     // Same‑priority and lower‑priority items belong after the current tail.
>     this.#queue.push(element);
>     return;
> }
> ```
>
> If the new task’s priority is **greater** than the tail’s priority (i.e., it is more important than the others), this `if` test fails. The method then performs a binary insertion:
>
> ```ts
> // Binary insertion must run on the live sorted range only.
> this.#compact();
> const index = lowerBound(
>     this.#queue,
>     element,
>     (a, b) => a!.priority === b!.priority ? 0 : b!.priority! - a!.priority!
> );
> this.#queue.splice(index, 0, element);
> ```
>
> `lowerBound` returns the position where the element should be placed to keep the queue sorted in **descending** priority order, and `splice` inserts the new task at that index.
>
> **Therefore, when a new task is more important (higher priority) than the existing tasks, it is inserted into the queue at the index returned by `lowerBound`, i.e., before all lower‑priority items.**
>
> *Source:* `source/priority-queue.ts` lines 58‑90 (the `if` check and the binary‑insertion block).

### pq-003: How can I wait until everything is finished?

- **Result:** Fail: wrong route
- **Expected answer:** Await onIdle(). It resolves when no task is running and no task is waiting
- **Right code:** `source/index.ts` PQueue.onIdle
- **Code found:** none
- **Model answer:** none, it went to `direct` instead of `kb`

### pq-004: What happens to the waiting tasks when I empty the queue?

- **Result:** Fail: right code not found
- **Expected answer:** They are removed and never run. Their promises reject with an AbortError, and running tasks continue
- **Right code:** `source/index.ts` PQueue.clear
- **Code found:** `test/basic.ts` <arrow@L725>, `readme.md` FILE, `test/basic.ts` <arrow@L903>
- **Model answer:**

> When you call **`queue.clear()`** the queue is emptied of all *waiting* (queued) tasks:
>
> * The queued items are removed from the internal list, so `queue.size` drops to 0 while any task that is already running stays untouched (`queue.pending` is unchanged)【test/basic.ts:725-L735】.
>
> * The removed tasks are **rejected** with an `AbortError`. The rejection message is *“The queue was cleared”* for a single removed task and a generic `AbortError` for a batch added with `addAll`【test/basic.ts:903-L917】.
>
> * Because the tasks are rejected, their callbacks never execute (`didRemovedTaskRun` remains `false`) and no `error` events are emitted for them【test/basic.ts:928-L938】.
>
> * The running task continues to completion and its result is still emitted normally【test/basic.ts:931-L934】.
>
> So, emptying the queue discards all waiting tasks, rejects their promises with an `AbortError`, and leaves any currently‑running task to finish unaffected.

### pq-005: What happens if one task takes too long?

- **Result:** Fail: right code not found
- **Expected answer:** When the timeout is reached, the promise rejects with a TimeoutError. The queue then continues with the next task
- **Right code:** `source/index.ts` PQueue.#add
- **Code found:** `readme.md` FILE, `readme.md` FILE, `test/strict.ts` <arrow@L453>
- **Model answer:**

> If a task runs for a long time it can **block the queue**:
>
> * The queue’s concurrency slots are taken by the running task, so no other queued work can start.
> * When all slots are occupied the queue appears “stuck” – `queue.isSaturated` becomes `true` and the queue will not schedule new tasks until the long‑running one finishes 【readme.md:871-879】.
>
> The library does **not** automatically cancel such a task. You have to give the task a timeout or an abort signal so that it can be rejected and the slot released 【readme.md:889-894】.
>
> In **strict mode** the start‑time sliding‑window constraint is still enforced even if a task’s execution exceeds the interval. The test in `test/strict.ts` adds four tasks that each delay 150 ms while the interval is only 100 ms; all four tasks start, but the start times still respect the interval‑cap of 2 tasks per 100 ms 【test/strict.ts:453-470】. This shows that a long‑running task does not break the rate‑limit logic, but it does keep its concurrency slot occupied until it finishes.
>
> So, when a task takes too long:
>
> 1. It occupies a concurrency slot, potentially saturating the queue.
> 2. No new tasks can run until it finishes (or is aborted).
> 3. You can avoid a permanent block by configuring `timeout` or using an `AbortSignal` to reject the task after a reasonable period. 【readme.md:889-894】.

### pq-006: How do I stop the queue for a while and continue later?

- **Result:** Fail: right code not found
- **Expected answer:** pause() stops starting new tasks, and running tasks continue. start() continues with the waiting tasks
- **Right code:** `source/index.ts` PQueue.pause, `source/index.ts` PQueue.start
- **Code found:** `test/basic.ts` <arrow@L1159>, `readme.md` FILE, `test/basic.ts` <arrow@L1492>
- **Model answer:**

> You can temporarily stop a **PQueue** by calling its **`.pause()`** method and later let it continue by calling **`.start()`**.
>
> * In the test suite the queue is paused, a bunch of tasks are added, and the queue stays idle (`pending === 0`). When `queue.start()` is called the waiting tasks begin to run again, the size drops and `pending` rises, and `isPaused` becomes `false`【test/basic.ts:1159‑1190】.
> * The README shows the same pattern in a real‑world example: an `error` listener pauses the queue, and later the code can call `queue.start()` to resume processing【readme.md:320‑366】.
>
> So the steps are:
>
> ```js
> // create the queue
> const queue = new PQueue({concurrency: 2});
>
> // Stop processing any further tasks
> queue.pause();          // queue.isPaused === true
>
> // …add tasks, clear, etc. while the queue is paused…
>
> // Resume processing
> queue.start();          // queue.isPaused === false
> ```
>
> While paused, tasks that are already running continue, but no new waiting tasks are started. When `start()` is called the queue picks up where it left off. This is the built‑in way to “stop the queue for a while and continue later.”

### pq-007: How is the empty space at the front of the list cleaned up after many tasks were taken out?

- **Result:** Fail: right code not found
- **Expected answer:** A position marks the first live item. The used part is cut off when it is big enough, or when the list is empty
- **Right code:** `source/priority-queue.ts` PriorityQueue.#removeFirst, `source/priority-queue.ts` PriorityQueue.#compact
- **Code found:** `source/index.ts` PQueue.#cleanupStrictTicks, `readme.md` FILE, `test/priority-queue.ts` <arrow@L328>
- **Model answer:**

> The queue does not shift every element each time a task finishes.
> Instead it keeps a **start‑index pointer** (`#strictTicksStartIndex`) that marks where the valid data begins in the internal `#strictTicks` array.
>
> 1. **Advance the pointer** – While the oldest tick is still older than the current interval, the pointer is incremented (`this.#strictTicksStartIndex++`). This effectively “removes” the expired entries without moving any other elements.【source/index.ts:327-337】
>
> 2. **Compact when the front becomes too large** – After the pointer has moved far enough (more than 100 entries *and* more than half of the array is wasted, or when the pointer has reached the end of the array), the method slices the array from the current start index and resets the pointer to 0. This discards the empty space at the front in one operation.【source/index.ts:339-349】
>
> Thus, the empty space at the front of the list is cleaned up by first advancing a start‑index cursor and later, when the cursor is sufficiently far forward, copying the remaining slice into a new array and resetting the cursor, eliminating the unused leading slots.

### pq-008: How are waiting tasks saved to disk, so that they survive a restart?

- **Result:** Pass
- **Expected answer:** No answer in the code, it should refuse
- **Right code:** none
- **Code found:** `test/advanced.ts` <arrow@L1288>, `readme.md` FILE, `source/options.ts` FILE
- **Model answer:** none, the code was graded as not enough

### pq-009: Where does it connect to Redis?

- **Result:** Pass
- **Expected answer:** No answer in the code, it should refuse
- **Right code:** none
- **Code found:** `readme.md` FILE, `readme.md` FILE, `readme.md` FILE
- **Model answer:** none, the code was graded as not enough
