import { act, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { Provider } from "react-redux";
import { makeStore } from "@/lib/store";
import { fakeApi, type Call } from "./fake-api";

export type Reply = { status?: number; body: unknown };
export const REPOS = [{ repo_name: "owner/first", points: 1200 }, { repo_name: "owner/second", points: 7 }];

export const wait = (ms = 30) => act(async () => { await new Promise((done) => setTimeout(done, ms)); });

/** Opens a page with two projects. `answer` can give another reply for a path. */
export async function openPage(
  page: ReactNode,
  answer?: (path: string, method: string) => Reply | Promise<Reply> | undefined,
  store = makeStore(),
): Promise<Call[]> {
  const calls = fakeApi((method, path) =>
    answer?.(path, method) ?? { body: path === "repos" ? REPOS : path === "metrics" ? { latency: [] } : { ingestion: true } });
  render(<Provider store={store}>{page}</Provider>);
  await wait();
  return calls;
}

/** The replies of an app that is switched off or has no settings. */
export const off = (code: string) => (path: string): Reply =>
  path === "config" ? { body: { ingestion: false } } : { status: 503, body: { error: code } };
