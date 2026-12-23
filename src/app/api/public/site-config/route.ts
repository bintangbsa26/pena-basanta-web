import { NextResponse } from "next/server";
import { getPublicSiteBundle } from "@/lib/services/site-data";
import { getSessionUser } from "@/lib/security/auth";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const wantsPreview = url.searchParams.get("preview") === "draft";
    let previewDraft = false;

    if (wantsPreview) {
      const user = await getSessionUser();
      if (user?.role === "SUPER_ADMIN") {
        previewDraft = true;
      }
    }

    const bundle = await getPublicSiteBundle({ previewDraft });
    return NextResponse.json(bundle, {
      headers: {
        "Cache-Control": previewDraft ? "no-store" : "public, max-age=15, stale-while-revalidate=30",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
