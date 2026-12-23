import { NextResponse } from "next/server";
import {
  encodeLocalChallengeToken,
  isTurnstileConfigured,
  issueLocalChallenge,
} from "@/lib/security/turnstile";

export const dynamic = "force-dynamic";

export async function GET() {
  if (isTurnstileConfigured()) {
    return NextResponse.json(
      {
        mode: "cloudflare",
        siteKey: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const payload = issueLocalChallenge();
  return NextResponse.json(
    {
      mode: "local_hmac",
      token: encodeLocalChallengeToken(payload),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
