import { NextResponse } from "next/server";
import { z } from "zod";
import {
  authenticateCredentials,
  SESSION_COOKIE_NAME,
  verifySameOriginRequest,
} from "@/lib/security/auth";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { writeAuditLog } from "@/lib/services/audit";
import { handleApiError } from "@/lib/http";

const loginSchema = z.object({
  email: z.string().trim().email("Masukkan email akun panitia yang valid."),
  password: z.string().min(6, "Kata sandi minimal 6 karakter."),
});

export async function POST(request: Request) {
  try {
    if (!verifySameOriginRequest(request)) {
      return NextResponse.json({ error: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }

    const ip = extractClientIp(request);
    const rl = await checkRateLimit(`login:${ip}`, 12, 300);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: `Terlalu banyak percobaan login. Tunggu ${rl.retryAfterSec} detik.` },
        { status: 429 }
      );
    }

    const body = await request.json();
    const { email, password } = loginSchema.parse(body);

    const auth = await authenticateCredentials(email, password);
    if (!auth) {
      return NextResponse.json(
        { error: "Email atau kata sandi salah, atau akun sedang nonaktif." },
        { status: 401 }
      );
    }

    await writeAuditLog({
      actor: { id: auth.user.id, label: auth.user.fullName },
      action: "USER_LOGIN",
      entityType: "user",
      entityId: auth.user.id,
      after: { role: auth.user.role },
    });

    const response = NextResponse.json({
      ok: true,
      user: auth.user,
    });

    const isHttps =
      request.url.startsWith("https://") ||
      request.headers.get("x-forwarded-proto") === "https";

    response.cookies.set(SESSION_COOKIE_NAME, auth.rawToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      expires: auth.expiresAt,
    });

    return response;
  } catch (err) {
    return handleApiError(err);
  }
}
