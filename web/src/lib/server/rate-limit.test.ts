import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  chatRateLimitPolicy,
  enforceRateLimit,
  ingestionRateLimitPolicy,
} from "./rate-limit";

const redisUrl = "https://redis.test";
const redisToken = "redis-test-token";
const clientIp = "203.0.113.10";

beforeEach(() => {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", redisUrl);
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", redisToken);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function request(ip = clientIp): Request {
  return new Request("https://codesage.test/api/codesage/chat", {
    headers: { "x-forwarded-for": ip },
  });
}

describe("shared Upstash rate limiter", () => {
  it("uses separate, configurable policies for chat and ingestion", () => {
    expect(chatRateLimitPolicy()).toEqual({
      name: "chat",
      limit: 10,
      windowSeconds: 60,
    });
    expect(ingestionRateLimitPolicy()).toEqual({
      name: "ingestion",
      limit: 2,
      windowSeconds: 3600,
    });
  });

  it("allows a request under the limit and hashes the client IP in the Redis key", async () => {
    const redisFetch = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({ result: [1, 59] }),
    );
    vi.stubGlobal("fetch", redisFetch);

    const result = await enforceRateLimit(request(), chatRateLimitPolicy());

    expect(result).toBeNull();
    expect(redisFetch).toHaveBeenCalledOnce();
    const [url, init] = redisFetch.mock.calls[0];
    expect(url).toBe(redisUrl);
    expect(new Headers(init?.headers).get("Authorization")).toBe(
      `Bearer ${redisToken}`,
    );
    const command = JSON.parse(String(init?.body)) as unknown[];
    expect(command[0]).toBe("EVAL");
    expect(String(command[3])).toContain("codesage:ratelimit:chat:");
    expect(String(command[3])).not.toContain(clientIp);
  });

  it("returns 429 and Retry-After after the configured limit is exceeded", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockResolvedValue(Response.json({ result: [11, 20] })),
    );

    const result = await enforceRateLimit(request(), chatRateLimitPolicy());

    expect(result?.status).toBe(429);
    expect(result?.headers.get("Retry-After")).toBeTruthy();
    expect(await result?.json()).toMatchObject({ error: "RATE_LIMIT_EXCEEDED" });
  });

  it("rejects forwarded chains and malformed client IPs", async () => {
    const redisFetch = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", redisFetch);

    const result = await enforceRateLimit(
      request("203.0.113.10, 198.51.100.2"),
      chatRateLimitPolicy(),
    );

    expect(result?.status).toBe(503);
    expect(await result?.json()).toEqual({ error: "CLIENT_IP_UNAVAILABLE" });
    expect(redisFetch).not.toHaveBeenCalled();
  });

  it("fails closed when the Redis service is unavailable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError("network error")),
    );

    const result = await enforceRateLimit(request(), chatRateLimitPolicy());

    expect(result?.status).toBe(503);
    expect(await result?.json()).toEqual({ error: "RATE_LIMIT_UNAVAILABLE" });
  });

  it("fails closed in production when Redis credentials are missing", async () => {
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");

    const result = await enforceRateLimit(request(), chatRateLimitPolicy());

    expect(result?.status).toBe(503);
    expect(await result?.json()).toEqual({ error: "RATE_LIMIT_NOT_CONFIGURED" });
  });
});
