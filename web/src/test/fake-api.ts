import { vi } from "vitest";

type Reply = { status?: number; body: unknown } | Promise<{ status?: number; body: unknown }>;
export type Call = { method: string; path: string; at: number; body: unknown };

const NativeRequest = globalThis.Request;

class RelativeRequest extends NativeRequest {
  constructor(input: RequestInfo | URL, init?: RequestInit) {
    super(
      input instanceof NativeRequest ? input : new URL(input.toString(), window.location.origin),
      init,
    );
  }
}

/** Answers every request to the Next.js server with the given function and records it. */
export function fakeApi(answer: (method: string, path: string, body: unknown) => Reply) {
  const calls: Call[] = [];
  vi.stubGlobal("Request", RelativeRequest);
  vi.spyOn(globalThis, "fetch").mockImplementation((async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input as RequestInfo, init);
    const path = new URL(request.url).pathname.replace("/api/codesage/", "");
    const text = request.method === "GET" ? "" : await request.clone().text();
    const body: unknown = text ? JSON.parse(text) : null;
    calls.push({ method: request.method, path, at: Date.now(), body });
    const reply = await answer(request.method, path, body);
    if (request.signal.aborted) throw new DOMException("Aborted", "AbortError");
    return Response.json(reply.body, { status: reply.status ?? 200 });
  }) as typeof fetch);
  return calls;
}
