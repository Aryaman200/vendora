import "server-only";
import { db } from "./db";
import { clientIp } from "./rate-limit";

export async function audit(actorId: string | null, action: string, target?: string, meta?: Record<string, unknown>) {
  await db.auditLog.create({
    data: { actorId, action, target, meta: meta ? JSON.stringify(meta).slice(0, 2000) : null, ip: await clientIp() },
  });
}
