import React from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/security/auth";
import { AdminShell } from "@/components/admin/AdminShell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) {
    redirect("/masuk");
  }
  if (user.role !== "SUPER_ADMIN") {
    redirect("/loket");
  }

  return <AdminShell user={user}>{children}</AdminShell>;
}
