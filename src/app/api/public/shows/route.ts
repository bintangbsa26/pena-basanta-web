import { NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { getDb } from "@/db";
import { shows } from "@/db/schema";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = await getDb();
    const list = await db.select().from(shows).orderBy(asc(shows.sortOrder));
    return NextResponse.json({ shows: list });
  } catch (err) {
    return handleApiError(err);
  }
}
