import { NextResponse } from "next/server";
import { safeCompareStrings } from "@/lib/security/crypto";
import { executeH30PiiPurge } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const cronSecret = process.env.CRON_SECRET;
    const authHeader = request.headers.get("authorization") ?? "";
    const provided = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

    if (!cronSecret || !provided || !safeCompareStrings(cronSecret, provided)) {
      return NextResponse.json({ error: "Unauthorized cron invocation." }, { status: 401 });
    }

    const result = await executeH30PiiPurge({
      id: null,
      label: "CRON_H30_PRIVACY_PURGE",
    });

    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
