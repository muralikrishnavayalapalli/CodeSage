import "server-only";

import { createHash } from "node:crypto";
import { isIP } from "node:net";

type RateLimitPolicy = {
  name: "chat" | "ingestion";
  limit: number;
  windowSeconds: number;
};

type RedisEvalResponse = { result?: unknown };

const FIXED_WINDOW_SCRIPT = [
  "local count = redis.call('INCR', KEYS[1])",
  "if count == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end",
  "local ttl = redis.call('TTL', KEYS[1])",
  "return {count, ttl}",
].join("\n");

function positiveInteger(value: string | undefined, fallback: number): number {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function errorResponse(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

function getVercelClientIp(request: Request): string | undefined {
  // Vercel overwrites X-Forwarded-For with the connecting client IP.
  // Re-verify this trust boundary before deploying behind another proxy.
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (!forwardedFor || forwardedFor.includes(",")) return undefined;

  const ip = forwardedFor.trim();
  return isIP(ip) ? ip : undefined;
}

export async function enforceRateLimit(
  request: Request,
  policy: RateLimitPolicy,
): Promise<Response | null> {
  const redisUrl = process.env.UPSTASH_REDIS_REST_URL;
  const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

  // Local development and tests remain usable without a Redis account.
  // Production always fails closed when the shared limiter is not configured.
  if (process.env.NODE_ENV !== "production" && !redisUrl && !redisToken) {
    return null;
  }
  if (!redisUrl || !redisToken) {
    return errorResponse(503, "RATE_LIMIT_NOT_CONFIGURED");
  }

  const clientIp = getVercelClientIp(request);
  if (!clientIp) return errorResponse(503, "CLIENT_IP_UNAVAILABLE");

  const now = Date.now();
  const windowMs = policy.windowSeconds * 1_000;
  const windowId = Math.floor(now / windowMs);
  const resetAt = (windowId + 1) * windowMs;
  const ipDigest = createHash("sha256").update(clientIp).digest("hex");
  const key = `codesage:ratelimit:${policy.name}:${ipDigest}:${windowId}`;

  let upstream: Response;
  try {
    upstream = await fetch(redisUrl, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${redisToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify([
        "EVAL",
        FIXED_WINDOW_SCRIPT,
        1,
        key,
        policy.windowSeconds * 2,
      ]),
      cache: "no-store",
      signal: AbortSignal.timeout(2_000),
    });
  } catch {
    return errorResponse(503, "RATE_LIMIT_UNAVAILABLE");
  }

  if (!upstream.ok) return errorResponse(503, "RATE_LIMIT_UNAVAILABLE");

  let result: unknown;
  try {
    result = (await upstream.json() as RedisEvalResponse).result;
  } catch {
    return errorResponse(503, "RATE_LIMIT_UNAVAILABLE");
  }

  if (
    !Array.isArray(result) ||
    result.length < 2 ||
    !Number.isFinite(Number(result[0]))
  ) {
    return errorResponse(503, "RATE_LIMIT_UNAVAILABLE");
  }

  const count = Number(result[0]);
  const remaining = Math.max(0, policy.limit - count);
  const headers = new Headers({
    "RateLimit-Limit": String(policy.limit),
    "RateLimit-Remaining": String(remaining),
    "RateLimit-Reset": String(Math.ceil(resetAt / 1_000)),
  });

  if (count > policy.limit) {
    const retryAfter = Math.max(1, Math.ceil((resetAt - now) / 1_000));
    headers.set("Retry-After", String(retryAfter));
    return Response.json(
      { error: "RATE_LIMIT_EXCEEDED", retry_after: retryAfter },
      { status: 429, headers },
    );
  }

  return null;
}

export function chatRateLimitPolicy(): RateLimitPolicy {
  return {
    name: "chat",
    limit: positiveInteger(process.env.CODESAGE_CHAT_RATE_LIMIT, 10),
    windowSeconds: positiveInteger(
      process.env.CODESAGE_CHAT_RATE_WINDOW_SECONDS,
      60,
    ),
  };
}

export function ingestionRateLimitPolicy(): RateLimitPolicy {
  return {
    name: "ingestion",
    limit: positiveInteger(process.env.CODESAGE_INGEST_RATE_LIMIT, 2),
    windowSeconds: positiveInteger(
      process.env.CODESAGE_INGEST_RATE_WINDOW_SECONDS,
      3_600,
    ),
  };
}
