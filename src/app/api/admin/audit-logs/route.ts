import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { auditLogs, teaserSubscribers } from "@/db/schema";
import { requireRole } from "@/lib/security/auth";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const url = new URL(request.url);
    const actionFilter = url.searchParams.get("action")?.trim();

    const db = await getDb();
    const [logs, subscribers] = await Promise.all([
      db
        .select()
        .from(auditLogs)
        .where(actionFilter && actionFilter !== "ALL" ? eq(auditLogs.action, actionFilter) : undefined)
        .orderBy(desc(auditLogs.createdAt))
        .limit(150),
      db.select().from(teaserSubscribers).orderBy(desc(teaserSubscribers.createdAt)).limit(200),
    ]);

    return NextResponse.json({
      logs,
      subscribers,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
