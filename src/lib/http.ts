import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/lib/security/auth";
import { TicketingError } from "@/lib/services/ticketing";

export function handleApiError(err: unknown) {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof TicketingError) {
    return NextResponse.json(
      { error: err.message, code: err.code, details: err.details },
      { status: err.status }
    );
  }
  if (err instanceof ZodError) {
    const first = err.errors[0];
    return NextResponse.json(
      {
        error: first?.message ?? "Data yang dikirim tidak valid.",
        issues: err.errors.map((e) => ({ path: e.path.join("."), message: e.message })),
      },
      { status: 400 }
    );
  }
  console.error("[Pena Basanta API Error]", err);
  return NextResponse.json(
    { error: "Terjadi gangguan pada server. Silakan coba beberapa saat lagi." },
    { status: 500 }
  );
}
