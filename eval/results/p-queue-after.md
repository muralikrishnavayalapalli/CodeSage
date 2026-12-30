# Evaluation results

- Date: 2026-12-30 04:12 UTC
- CodeSage commit: `49bf11fdd652`, dataset version 2.1.0
- Models: openai/gpt-oss-20b (router), openai/gpt-oss-120b (grader), gemini-embedding-001 (embedding)

| Project | Pass | Fail | Error | Pass rate |
|---|---|---|---|---|
| sindresorhus/p-queue | 5 | 4 | 0 | 56% |
| All | 5 | 4 | 0 | 56% |

**Pass** means: the right code was in the first 3 results and the grader accepted it.
If an answer was written, it must also name a file and line that the model received.
A question without an answer in the code passes when it is refused.
The program does not check if the text of an answer is true. Compare it with the expected answer yourself.

## All questions

| ID | Question | Expected answer | Result |
|---|---|---|---|
| pq-001 | How does it make sure that not too many tasks run at the same time? | Starts a task only while the number of running tasks is lower than the concurrency limit | Pass |
| pq-002 | Where is a new task put in the line when it is more important than the others? | Before the tasks with a lower priority, the place is found with a binary search. Tasks with the same priority keep their order | Pass |
| pq-003 | How can I wait until everything is finished? | Await onIdle(). It resolves when no task is running and no task is waiting | Fail: right code not found |
| pq-004 | What happens to the waiting tasks when I empty the queue? | They are removed and never run. Their promises reject with an AbortError, and running tasks continue | Fail: right code not found |
| pq-005 | What happens if one task takes too long? | When the timeout is reached, the promise rejects with a TimeoutError. The queue then continues with the next task | Pass |
| pq-006 | How do I stop the queue for a while and continue later? | pause() stops starting new tasks, and running tasks continue. start() continues with the waiting tasks | Pass |
| pq-007 | How is the empty space at the front of the list cleaned up after many tasks were taken out? | A position marks the first live item. The used part is cut off when it is big enough, or when the list is empty | Fail: right code not found |
| pq-008 | How are waiting tasks saved to disk, so that they survive a restart? | No answer in the code, it should refuse | Pass |
| pq-009 | Where does it connect to Redis? | No answer in the code, it should refuse | Fail: wrong route |

## Details

### pq-001: How does it make sure that not too many tasks run at the same time?

- **Result:** Pass
- **Expected answer:** Starts a task only while the number of running tasks is lower than the concurrency limit
- **Right code:** `source/index.ts` PQueue.#doesConcurrentAllowAnother, `source/index.ts` PQueue.#startNextTask
- **Code found:** `readme.md` FILE, `source/index.ts` PQueue.#doesConcurrentAllowAnother, `source/index.ts` PQueue.concurrency
- **Model answer:**

> The queue keeps a **numeric concurrency limit** (`#concurrency`) and a **counter of currently‑running tasks** (`#pending`).
> Before a waiting task is started the queue checks the private getter `#doesConcurrentAllowAnother`, which returns `true` only while the number of running tasks is **strictly less** than the allowed concurrency:
>
> * `source/index.ts:389‑391` – the getter is defined as
>
> ```ts
> get #doesConcurrentAllowAnother(): boolean {
>     return this.#pending < this.#concurrency;
> }
> ```
>
> When a new task is added, the queue calls `#processWaitingTasks()` (not shown in the excerpt) which repeatedly dequeues a waiting task **only while** `#doesConcurrentAllowAnother` is `true`. Thus, as soon as `#pending` reaches the limit set in `#concurrency`, no further tasks are started until one of the running tasks finishes and decrements `#pending`.
>
> The concurrency limit can be changed at runtime through the public `concurrency` setter, which validates the new value and then immediately tries to start more waiting tasks:
>
> * `source/index.ts:794‑800` – the setter:
>
> ```ts
> set concurrency(newConcurrency: number) {
>     validateLimit('concurrency', newConcurrency);
>     this.#concurrency = newConcurrency;
>     this.#processWaitingTasks();
> }
> ```
>
> So the combination of:
>
> 1. **`#concurrency`** – the maximum number of simultaneous tasks, set via the constructor (`new PQueue({concurrency: 2})` in the README) or the setter.
> 2. **`#pending`** – the current count of running tasks.
> 3. **`#doesConcurrentAllowAnother`** – a guard that only permits a new task when `#pending < #concurrency`.
>
> ensures that the queue never runs more tasks at the same time than the configured concurrency limit.

### pq-002: Where is a new task put in the line when it is more important than the others?

- **Result:** Pass
- **Expected answer:** Before the tasks with a lower priority, the place is found with a binary search. Tasks with the same priority keep their order
- **Right code:** `source/priority-queue.ts` PriorityQueue.enqueue, `source/lower-bound.ts` lowerBound
- **Code found:** `readme.md` FILE, `source/priority-queue.ts` PriorityQueue.enqueue, `source/options.ts` FILE
- **Model answer:**

> A task whose **priority is higher than the other waiting tasks** is inserted **before** those lower‑priority tasks by means of a binary insertion:
>
> 1. If the queue is not empty and the new task’s priority is greater than the priority of the current tail, the code skips the simple “push‑to‑end” path.
> 2. It first compacts the internal array (`this.#compact();`).
> 3. It then calls `lowerBound` to locate the correct position for the new element, using a comparator that orders higher priorities first (`b!.priority! - a!.priority!`).
> 4. Finally it inserts the element at that index with `this.#queue.splice(index, 0, element);`.
>
> ```ts
> // source/priority-queue.ts:58‑90
> if (size === 0) { … }                     // empty queue → push
> if (this.#queue.at(-1)!.priority! >= priority) {
>     // same‑ or lower‑priority → push at tail
>     this.#queue.push(element);
>     return;
> }
>
> // Binary insertion must run on the live sorted range only.
> this.#compact();                                            // line 78
> const index = lowerBound(this.#queue, element,
>     (a, b) => a!.priority === b!.priority ? 0 : b!.priority! - a!.priority!);
> this.#queue.splice(index, 0, element);                     // line 84
> ```
>
> Thus, **a new, more‑important task is placed at the index returned by `lowerBound`, i.e., before all tasks with lower priority**, preserving FIFO order among tasks of equal priority.

### pq-003: How can I wait until everything is finished?

- **Result:** Fail: right code not found
- **Expected answer:** Await onIdle(). It resolves when no task is running and no task is waiting
- **Right code:** `source/index.ts` PQueue.onIdle
- **Code found:** `readme.md` FILE, `test/basic.ts` <arrow@L649>, `source/index.ts` PQueue.onEmpty
- **Model answer:**

> You can wait for the queue to finish all of its work by using the **awaitable helper methods that the `PQueue` class exposes**.
>
> ### 1. `queue.onEmpty()`
> *Definition* – `onEmpty()` returns a promise that resolves **as soon as the internal queue has no more items** (i.e., the queue size is 0).
> *Implementation* – In `source/index.ts` the method checks the queue size and, if it isn’t empty, waits for the `'empty'` and `'active'` events before resolving:
>
> ```ts
> // source/index.ts:986‑994
> async onEmpty(): Promise<void> {
>     // Instantly resolve if the queue is empty
>     if (this.#queue.size === 0) {
>         return;
>     }
>
>     // Also `active`, because a task that starts at once, like one added to an empty queue,
>     // emits no `empty`.
>     await this.#onEvent(['empty', 'active'], () => this.#queue.size === 0);
> }
> ```
>
> **Usage**
>
> ```js
> await queue.onEmpty();   // resolves when no queued tasks remain
> ```
>
> ### 2. `queue.onPendingZero()`
> If you need to wait **only for the currently running tasks to finish** (the queue may still have items waiting to start), use `onPendingZero()`.
> *Test‑driven evidence* – The test in `test/basic.ts` shows that after adding four tasks to a queue with concurrency 2, `await queue.onPendingZero()` resolves when the two running tasks have completed and `queue.pending` becomes 0, even though the queue may still hold waiting items:
>
> ```ts
> // test/basic.ts:649‑664
> test('.onPendingZero() - waits for running tasks to finish', async () => {
>     const queue = new PQueue({concurrency: 2});
>
>     queue.add(async () => delay(100));
>     queue.add(async () => delay(100));
>     queue.add(async () => delay(100));
>     queue.add(async () => delay(100));
>
>     assert.equal(queue.size, 2);
>     assert.equal(queue.pending, 2);
>
>     await queue.onPendingZero();   // ← wait for running tasks
>     assert.equal(queue.pending, 0);
>     // Queue may still have items
>     assert.equal(queue.size, 0);
> });
> ```
>
> **Usage**
>
> ```js
> await queue.onPendingZero();   // resolves when all active (running) tasks are done
> ```
>
> ### Summary
> - **`await queue.onEmpty()`** – wait until the queue has no pending or queued tasks (everything finished).
> - **`await queue.onPendingZero()`** – wait only for the currently executing tasks to finish, while allowing queued tasks to remain.
>
> Both methods are part of the `PQueue` API and give you a clean way to “wait until everything is finished.”

### pq-004: What happens to the waiting tasks when I empty the queue?

- **Result:** Fail: right code not found
- **Expected answer:** They are removed and never run. Their promises reject with an AbortError, and running tasks continue
- **Right code:** `source/index.ts` PQueue.clear
- **Code found:** `readme.md` FILE, `source/options.ts` FILE, `source/index.ts` PQueue.onEmpty
- **Model answer:**

> When the queue is emptied (for example by calling `.clear()`), all tasks that are still waiting are removed from the internal queue.
> The queue therefore has no waiting tasks left, but any tasks that have already started may continue to run.
>
> * The **README** explains that the `empty` event is emitted *“when `.clear()` removes tasks”* and that it can fire while tasks are still running, meaning the waiting list has been cleared while running tasks may remain【readme.md:584-603】.
> * It also notes that the `next` event is emitted *“when a waiting task is aborted, and when `.clear()` removes tasks”*【readme.md:617-623】, confirming that waiting tasks are aborted/removed when the queue is cleared.
>
> Thus, emptying the queue discards all waiting tasks (they are aborted/removed), leaving only any tasks that were already in progress.

### pq-005: What happens if one task takes too long?

- **Result:** Pass
- **Expected answer:** When the timeout is reached, the promise rejects with a TimeoutError. The queue then continues with the next task
- **Right code:** `source/index.ts` PQueue.#add
- **Code found:** `readme.md` FILE, `source/options.ts` FILE, `source/index.ts` PQueue.#add
- **Model answer:**

> If a task runs longer than the timeout that is configured for it, the queue aborts the task’s **signal** and the promise returned by `.add()` is rejected with a `TimeoutError`.
> The abort is created by an internal `AbortController`; the timeout timer calls `taskController.abort(new TimeoutError(...))`.
> Because the abort only affects the signal, the actual work of the task continues to run unless the task itself listens to the signal and stops.
> The concurrency slot that the timed‑out task occupied is released immediately, so other queued tasks can start.
>
> **Evidence**
>
> * **Readme – “Handling timeouts”** (readme.md: 762‑825) explains that when a task times out “its `signal` aborts and `.add()` rejects with a `TimeoutError`. The task keeps running unless it handles its `signal`.”
> * **Options definition** (source/options.ts: 1‑40) describes the same behaviour: “When the time is up, the `signal` of the task aborts and `.add()` rejects with a `TimeoutError`… the concurrency slot is freed, but the task keeps running unless it handles its `signal`.”
> * **Implementation** (source/index.ts: ~680‑~695) shows the code that creates the abort controller, sets a `setTimeout`, and aborts with a `TimeoutError`:
>
> ```ts
> if (options.timeout !== undefined) {
>     const {signal: userSignal, timeout} = options;
>     const taskController = new AbortController();
>     timeoutId = setTimeout(() => {
>         taskController.abort(new TimeoutError(`Task timed out after ${timeout}ms (queue has ${this.#pending} running, ${this.#queue.size} waiting)`));
>     }, timeout);
>     …
>     signal = taskController.signal;
> }
> ```
>
> The comment above this block (source/index.ts) also notes that the abort “frees the concurrency slot” while the task may still be running.
>
> **Conclusion**
>
> When a single task exceeds its allotted time, the queue aborts its signal, rejects the `.add()` call with a `TimeoutError`, frees the slot for other tasks, and leaves the original task running only if it chooses to respect the abort signal.

### pq-006: How do I stop the queue for a while and continue later?

- **Result:** Pass
- **Expected answer:** pause() stops starting new tasks, and running tasks continue. start() continues with the waiting tasks
- **Right code:** `source/index.ts` PQueue.pause, `source/index.ts` PQueue.start
- **Code found:** `test/basic.ts` <arrow@L1159>, `readme.md` FILE, `source/index.ts` PQueue.pause
- **Model answer:**

> You can temporarily stop a **PQueue** by calling its **`.pause()`** method and later let it continue by calling **`.start()`**.
>
> * **Pausing** – `queue.pause()` sets the internal flag `#isPaused` to `true` (see `source/index.ts:917‑919`). While this flag is true the queue will not start any new waiting tasks.
>
> * **Resuming** – `queue.start()` clears the flag and lets the queue pick up pending tasks again (the test shows the state change after `start()`).
>
> The test suite demonstrates the whole flow:
>
> 1. **Pause before adding tasks** – the queue is paused, tasks are added, and `queue.isPaused` is `true` (`test/basic.ts:1159‑1165`).
> 2. **Start the queue** – `queue.start()` makes `queue.isPaused` `false`, two tasks run (concurrency = 2), and the remaining size drops (`test/basic.ts:1167‑1170`).
> 3. **Pause again while tasks are running** – after adding another task, `queue.pause()` again stops further tasks from being started (`test/basic.ts:1172‑1175`).
> 4. **Resume later** – a second `queue.start()` resumes processing, leaving the same number of pending tasks and clearing the paused flag (`test/basic.ts:1177‑1180`).
>
> So, to stop the queue for a while and continue later, simply:
>
> ```js
> queue.pause();   // stop processing new tasks
> // …do whatever you need while the queue is paused…
> queue.start();   // resume processing
> ```
>
> The pause state can be inspected via `queue.isPaused`, as shown in the assertions of the test (`test/basic.ts:1164, 1169, 1174, 1179`). This is the official way to temporarily halt and later continue a PQueue.

### pq-007: How is the empty space at the front of the list cleaned up after many tasks were taken out?

- **Result:** Fail: right code not found
- **Expected answer:** A position marks the first live item. The used part is cut off when it is big enough, or when the list is empty
- **Right code:** `source/priority-queue.ts` PriorityQueue.#removeFirst, `source/priority-queue.ts` PriorityQueue.#compact
- **Code found:** `readme.md` FILE, `source/index.ts` PQueue.#cleanupStrictTicks, `source/index.ts` PQueue.clear
- **Model answer:**

> The queue stores the timestamps of the last‑started tasks in a **circular buffer** (`#strictTicks`).
> When tasks finish, the buffer’s start index (`#strictTicksStartIndex`) moves forward, leaving an “empty” region at the front of the array.
>
> The method **`#cleanupStrictTicks(now)`** is responsible for removing that empty space:
>
> 1. **Advance the start index** while the oldest tick is older than the current interval.
>    ```ts
>    while (this.#strictTicksStartIndex < this.#strictTicks.length) {
>        const oldestTick = this.#strictTicks[this.#strictTicksStartIndex];
>        if (oldestTick !== undefined && now - oldestTick >= this.#interval) {
>            this.#strictTicksStartIndex++;          // ← skip expired tick
>        } else {
>            break;
>        }
>    }
>    ```
>    (source `source/index.ts:327‑336`)
>
> 2. **Compact the underlying array** when the wasted front part becomes large (either the start index is > 100 *and* more than half the array, or the whole array has been consumed).
>    ```ts
>    const shouldCompact = (this.#strictTicksStartIndex > 100 && this.#strictTicksStartIndex > this.#strictTicks.length / 2)
>        || this.#strictTicksStartIndex === this.#strictTicks.length;
>
>    if (!shouldCompact) {
>        return;
>    }
>
>    this.#strictTicks = this.#strictTicks.slice(this.#strictTicksStartIndex);
>    this.#strictTicksStartIndex = 0;
>    ```
>    (source `source/index.ts:337‑349`)
>
> Thus, after many tasks have been taken out, the queue periodically runs `#cleanupStrictTicks`, which **increments the start index to skip over consumed entries and then slices the array to discard the unused front segment**, resetting the start index to 0. This removes the empty space at the front of the list and keeps the buffer efficient.

### pq-008: How are waiting tasks saved to disk, so that they survive a restart?

- **Result:** Pass
- **Expected answer:** No answer in the code, it should refuse
- **Right code:** none
- **Code found:** `readme.md` FILE, `source/index.ts` PQueue.#processWaitingTasks, `source/index.ts` PQueue.#tryToStartAnother
- **Model answer:** none, the code was graded as not enough

### pq-009: Where does it connect to Redis?

- **Result:** Fail: wrong route
- **Expected answer:** No answer in the code, it should refuse
- **Right code:** none
- **Code found:** none
- **Model answer:** none, it went to `direct` instead of `kb`
