import {
  bffDisabledResponse,
  forwardCodeSage,
  ingestionDisabledResponse,
  isBffEnabled,
  isIngestionEnabled,
} from "@/lib/server/codesage-api";
import {
  enforceRateLimit,
  ingestionRateLimitPolicy,
} from "@/lib/server/rate-limit";
import {
  ingestRequestSchema,
  parseJsonRequest,
} from "@/lib/server/request-schemas";

export async function POST(request: Request): Promise<Response> {
  if (!isBffEnabled()) {
    return bffDisabledResponse();
  }
  if (!isIngestionEnabled()) {
    return ingestionDisabledResponse();
  }

  const rateLimitResponse = await enforceRateLimit(
    request,
    ingestionRateLimitPolicy(),
  );
  if (rateLimitResponse) return rateLimitResponse;

  const parsed = await parseJsonRequest(request, ingestRequestSchema);
  if (!parsed.success) {
    return parsed.response;
  }

  return forwardCodeSage("/ingest/async", {
    method: "POST",
    body: JSON.stringify(parsed.data),
  });
}
