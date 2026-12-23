import { NextResponse } from "next/server";
import { getPublicTicketCatalog } from "@/lib/services/ticketing";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const catalog = await getPublicTicketCatalog();
    return NextResponse.json(catalog, {
      headers: {
        // Real-time stock figures must never be cached
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
