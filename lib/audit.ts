import "server-only";
import { getSessionContext } from "@/lib/auth";

export async function writeAudit(
  action: string,
  entity: string,
  entityId: string | null,
  metadata: Record<string, string | number | boolean | null> = {},
) {
  try {
    const session = await getSessionContext();
    if (!session?.profile) return;
    await session.supabase.from("audit_logs").insert({
      company_id: session.profile.companyId,
      actor_id: session.profile.id,
      action,
      entity,
      entity_id: entityId,
      metadata,
    });
  } catch {
    // The record change is already saved. Audit failure should not hide it.
  }
}
