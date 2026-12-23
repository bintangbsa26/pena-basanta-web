import { cookies } from "next/headers";
import { and, eq, gt } from "drizzle-orm";
import { getDb } from "@/db";
import { authSessions, users } from "@/db/schema";
import { generateSessionToken, sha256Hex, verifyPassword } from "./crypto";
import type { UserRole } from "@/types/domain";

export const SESSION_COOKIE_NAME = "penbas_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export interface AuthenticatedUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
}

export async function authenticateCredentials(
  email: string,
  password: string
): Promise<{ user: AuthenticatedUser; rawToken: string; expiresAt: Date } | null> {
  const db = await getDb();
  const normalizedEmail = email.trim().toLowerCase();
  const [user] = await db.select().from(users).where(eq(users.email, normalizedEmail)).limit(1);

  if (!user || !user.isActive) {
    return null;
  }

  if (!verifyPassword(password, user.passwordHash)) {
    return null;
  }

  const rawToken = generateSessionToken();
  const tokenHash = sha256Hex(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(authSessions).values({
    userId: user.id,
    tokenHash,
    expiresAt,
  });

  return {
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
    },
    rawToken,
    expiresAt,
  };
}

export async function getCurrentUserFromToken(rawToken: string | undefined): Promise<AuthenticatedUser | null> {
  if (!rawToken || rawToken.length < 32) {
    return null;
  }
  const db = await getDb();
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();

  const rows = await db
    .select({
      userId: users.id,
      fullName: users.fullName,
      email: users.email,
      role: users.role,
      isActive: users.isActive,
    })
    .from(authSessions)
    .innerJoin(users, eq(authSessions.userId, users.id))
    .where(and(eq(authSessions.tokenHash, tokenHash), gt(authSessions.expiresAt, now)))
    .limit(1);

  const row = rows[0];
  if (!row || !row.isActive) {
    return null;
  }

  return {
    id: row.userId,
    fullName: row.fullName,
    email: row.email,
    role: row.role,
    isActive: row.isActive,
  };
}

export async function getSessionUser(): Promise<AuthenticatedUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getCurrentUserFromToken(token);
}

export async function revokeSessionByToken(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const db = await getDb();
  const tokenHash = sha256Hex(rawToken);
  await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
}

export async function requireRole(allowedRoles: UserRole[]): Promise<AuthenticatedUser> {
  const user = await getSessionUser();
  if (!user) {
    throw new AuthError("Sesi login diperlukan.", 401);
  }
  if (!allowedRoles.includes(user.role)) {
    throw new AuthError("Anda tidak memiliki hak akses untuk fitur ini.", 403);
  }
  return user;
}

/**
 * Basic same-origin verification for state-changing requests to defend against CSRF.
 */
export function verifySameOriginRequest(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) {
    return true; // Non-browser / direct server calls
  }
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
}

export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}
