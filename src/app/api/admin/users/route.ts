import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { authSessions, users } from "@/db/schema";
import { requireRole, verifySameOriginRequest } from "@/lib/security/auth";
import { hashPassword } from "@/lib/security/crypto";
import { sanitizePlainText } from "@/lib/security/sanitize";
import { writeAuditLog } from "@/lib/services/audit";
import { handleApiError } from "@/lib/http";

export const dynamic = "force-dynamic";

const createUserSchema = z.object({
  fullName: z.string().trim().min(3, "Nama lengkap minimal 3 karakter.").max(120),
  email: z.string().trim().email("Format email tidak valid.").max(160),
  password: z.string().min(8, "Kata sandi minimal 8 karakter.").max(120),
  role: z.enum(["SUPER_ADMIN", "LOKET_STAFF"]),
});

const updateUserSchema = z.object({
  id: z.string().uuid(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(8).max(120).optional(),
  fullName: z.string().trim().min(3).max(120).optional(),
});

export async function GET() {
  try {
    await requireRole(["SUPER_ADMIN"]);
    const db = await getDb();
    const list = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(asc(users.createdAt));

    return NextResponse.json({ users: list });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN"]);
    const body = await request.json();
    const parsed = createUserSchema.parse(body);

    const db = await getDb();
    const normalizedEmail = parsed.email.toLowerCase();
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existing) {
      return NextResponse.json({ error: "Email akun panitia sudah terdaftar." }, { status: 409 });
    }

    const [created] = await db
      .insert(users)
      .values({
        fullName: sanitizePlainText(parsed.fullName, 120),
        email: normalizedEmail,
        passwordHash: hashPassword(parsed.password),
        role: parsed.role,
        isActive: true,
      })
      .returning({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      });

    await writeAuditLog({
      actor: { id: actor.id, label: actor.fullName },
      action: "CREATE_STAFF_USER",
      entityType: "user",
      entityId: created.id,
      after: { email: created.email, role: created.role, fullName: created.fullName },
    });

    return NextResponse.json({ ok: true, user: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    const actor = await requireRole(["SUPER_ADMIN"]);
    const body = await request.json();
    const parsed = updateUserSchema.parse(body);

    const db = await getDb();
    const [target] = await db.select().from(users).where(eq(users.id, parsed.id)).limit(1);
    if (!target) {
      return NextResponse.json({ error: "Akun tidak ditemukan." }, { status: 404 });
    }

    if (parsed.isActive === false && target.id === actor.id) {
      return NextResponse.json(
        { error: "Anda tidak dapat menonaktifkan akun Anda sendiri." },
        { status: 409 }
      );
    }

    if (parsed.isActive === false && target.role === "SUPER_ADMIN") {
      const activeAdmins = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.role, "SUPER_ADMIN"));
      if (activeAdmins.length <= 1) {
        return NextResponse.json(
          { error: "Minimal harus ada 1 akun Super Admin yang aktif." },
          { status: 409 }
        );
      }
    }

    const updates: Partial<typeof users.$inferInsert> = {};
    if (typeof parsed.isActive === "boolean") updates.isActive = parsed.isActive;
    if (parsed.fullName) updates.fullName = sanitizePlainText(parsed.fullName, 120);
    if (parsed.newPassword) updates.passwordHash = hashPassword(parsed.newPassword);

    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, target.id))
      .returning({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        role: users.role,
        isActive: users.isActive,
      });

    // Immediately revoke all active sessions if account deactivated or password changed
    if (parsed.isActive === false || parsed.newPassword) {
      await db.delete(authSessions).where(eq(authSessions.userId, target.id));
    }

    await writeAuditLog({
      actor: { id: actor.id, label: actor.fullName },
      action: "UPDATE_STAFF_USER",
      entityType: "user",
      entityId: target.id,
      before: { isActive: target.isActive, fullName: target.fullName },
      after: {
        isActive: updated.isActive,
        fullName: updated.fullName,
        passwordReset: Boolean(parsed.newPassword),
      },
    });

    return NextResponse.json({ ok: true, user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
