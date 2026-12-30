import { connection } from "next/server";
import { isBffEnabled, isIngestionEnabled } from "@/lib/server/codesage-api";

/** What visitors may do here. It contains no secrets. */
export async function GET(): Promise<Response> {
  await connection(); // read the settings for every request, not once during the build
  return Response.json({ ingestion: isBffEnabled() && isIngestionEnabled() });
}
