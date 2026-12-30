/** Plain words for every error code that the server can send. */

/** The free Gemini day starts at midnight in California. Returns that moment. */
export function nextQuotaReset(now = new Date()): Date {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    hourCycle: "h23",
    hour: "numeric",
    minute: "numeric",
  }).formatToParts(now);
  const read = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
  const minutesLeft = 24 * 60 - (read("hour") * 60 + read("minute"));
  return new Date(now.getTime() + minutesLeft * 60_000);
}

function resetTime(): string {
  return nextQuotaReset().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

const messages: Record<string, () => string> = {
  EMBEDDING_DAILY_LIMIT: () =>
    `The free daily limit for searching code is used up. It starts again at about ${resetTime()} your time.`,
  EMBEDDING_MINUTE_LIMIT: () => "Too many requests at once. Wait a minute and try again.",
  LLM_BUSY: () => "The free AI models are busy at the moment. Try again in a minute.",
  UPSTREAM_TIMEOUT: () => "No answer in time. The free server may be asleep and needs about a minute to start. Try again.",
  UPSTREAM_UNAVAILABLE: () => "The server can't be reached. It may be asleep and needs about a minute to start. Try again.",
  BFF_DISABLED: () => "This demo is switched off at the moment.",
  INGESTION_DISABLED: () => "Adding projects is switched off in this demo.",
  UPSTREAM_NOT_CONFIGURED: () => "The website is not connected to its server yet.",
  INVALID_REQUEST: () => "The server did not accept this input. Shorten the text and try again.",
  REQUEST_TOO_LARGE: () => "This text is too long. Shorten it and try again.",
};

/** Reads the code from an RTK Query error. A lost connection has no code. */
export function errorCode(error: unknown): string {
  if (typeof error === "object" && error !== null) {
    const { data, status } = error as { data?: unknown; status?: unknown };
    if (typeof data === "object" && data !== null) {
      const code = (data as { error?: unknown }).error;
      if (typeof code === "string") return code;
    }
    if (status === "FETCH_ERROR") return "UPSTREAM_UNAVAILABLE";
    if (status === 504) return "UPSTREAM_TIMEOUT";
  }
  return "UPSTREAM_REQUEST_FAILED";
}

const TEMPORARY = new Set([
  "EMBEDDING_DAILY_LIMIT",
  "EMBEDDING_MINUTE_LIMIT",
  "LLM_BUSY",
  "UPSTREAM_TIMEOUT",
  "UPSTREAM_UNAVAILABLE",
]);

/** True if nobody can use the app now, whatever they click. */
export function isSwitchedOff(error: unknown): boolean {
  return ["BFF_DISABLED", "UPSTREAM_NOT_CONFIGURED"].includes(errorCode(error));
}

/** True if waiting helps. The page shows this as a warning and not as an error. */
export function isTemporary(error: unknown): boolean {
  return TEMPORARY.has(errorCode(error));
}

export function errorMessage(error: unknown): string {
  return messages[errorCode(error)]?.() ?? "Something went wrong on the server. Try again in a moment.";
}

/** The worker stores the text of its last error with the job. */
export function jobProblem(text: string): string {
  if (/daily Gemini embedding limit|PerDay/i.test(text)) return messages.EMBEDDING_DAILY_LIMIT();
  if (/\b429\b|RESOURCE_EXHAUSTED/i.test(text)) return "The free limit per minute was reached.";
  if (/not found|clone|authentication/i.test(text)) {
    return "The project could not be downloaded. Check that it exists and is public.";
  }
  return "The project could not be indexed.";
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) return `${total} s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
