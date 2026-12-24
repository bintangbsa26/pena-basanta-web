import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { siteSettings } from "@/db/schema";
import { normalizePaymentConfig } from "@/lib/services/payment-config";
import {
  getEffectiveTurnstileKeys,
  isTurnstileConfigured,
  issuePowChallenge,
} from "@/lib/security/turnstile";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await getDb();
  const [settings] = await db.select().from(siteSettings).limit(1);
  const paymentConfig = normalizePaymentConfig(settings?.paymentConfig);
  const antibot = paymentConfig.antibot_config!;

  if (!antibot.enabled) {
    return NextResponse.json(
      { mode: "disabled" },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const fallbackChallenge = issuePowChallenge(antibot.challenge_difficulty);
  const cfConfigured = isTurnstileConfigured(antibot);
  const useCloudflare =
    (antibot.mode === "CLOUDFLARE_TURNSTILE" || antibot.mode === "AUTO") && cfConfigured;

  if (useCloudflare) {
    const { siteKey } = getEffectiveTurnstileKeys(antibot);
    return NextResponse.json(
      {
        mode: "cloudflare",
        siteKey,
        fallbackChallenge,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    {
      mode: "pow_challenge",
      challenge: fallbackChallenge,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
