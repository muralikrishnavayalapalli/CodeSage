import { describe, expect, it } from "vitest";
import { toRepositoryUrl } from "./github-url";
import { errorCode, formatDuration, jobProblem, nextQuotaReset } from "./messages";

describe("messages", () => {
  it("finds the next midnight in California, in winter and in summer", () => {
    expect(nextQuotaReset(new Date("2026-12-30T13:10:00Z")).toISOString()).toBe("2026-12-31T08:00:00.000Z");
    expect(nextQuotaReset(new Date("2026-07-01T13:10:00Z")).toISOString()).toBe("2026-07-02T07:00:00.000Z");
  });
  it("reads the code from the errors of RTK Query", () => {
    expect(errorCode({ status: 429, data: { error: "EMBEDDING_DAILY_LIMIT" } })).toBe("EMBEDDING_DAILY_LIMIT");
    expect(errorCode({ status: "FETCH_ERROR", error: "x" })).toBe("UPSTREAM_UNAVAILABLE");
    expect(errorCode(new Error("x"))).toBe("UPSTREAM_REQUEST_FAILED");
  });
  it("does not show the raw text of a job error", () => {
    expect(jobProblem("429 RESOURCE_EXHAUSTED {'quotaId': 'EmbedContentRequestsPerDay'}")).toMatch(/free daily limit/);
    expect(jobProblem("KeyError: x")).toBe("The project could not be indexed.");
  });
  it.each([[5, "5 s"], [131.4, "2 min"], [7_500, "2 h 5 min"]])("formats %d seconds", (seconds, text) => {
    expect(formatDuration(seconds)).toBe(text);
  });
  it.each([
    ["https://github.com/o/r.git", "https://github.com/o/r"],
    ["github.com/o/r/", "https://github.com/o/r"],
    ["https://github.com/o/r?tab=x#y", "https://github.com/o/r"],
    ["https://github.com/o", null],
    ["https://gitlab.com/o/r", null],
    ["https://user:pw@github.com/o/r", null],
    ["hello", null],
  ])("reads the address %s", (input, output) => {
    expect(toRepositoryUrl(input)).toBe(output);
  });
});
