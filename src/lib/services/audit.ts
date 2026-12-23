import { getDb, type AppDatabase } from "@/db";
import { auditLogs } from "@/db/schema";

export interface AuditActor {
  id?: string | null;
  label: string;
}

export async function writeAuditLog(
  params: {
    actor: AuditActor;
    action: string;
    entityType: string;
    entityId: string;
    before?: unknown;
    after?: unknown;
  },
  txOrDb?: Pick<AppDatabase, "insert">
): Promise<void> {
  const executor = txOrDb ?? (await getDb());
  await executor.insert(auditLogs).values({
    actorId: params.actor.id ?? null,
    actorLabel: params.actor.label,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    metadataBefore: params.before ?? null,
    metadataAfter: params.after ?? null,
  });
}
