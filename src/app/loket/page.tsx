import React from "react";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/security/auth";
import { LoketClient } from "@/components/loket/LoketClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Panel Loket Hari-H",
};

export default async function LoketPage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/masuk");
  }
  return <LoketClient user={user} />;
}
