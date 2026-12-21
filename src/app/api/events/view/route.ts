import { NextResponse } from "next/server";
import { z } from "zod";
import { recordEvent } from "@/lib/events";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const bodySchema = z.object({ productId: z.string().cuid() });

/**
 * Product-view beacon. A plain route handler, not a server action: actions share one client-side
 * queue with the router, so a background beacon there can stall a user's form submission.
 */
export async function POST(req: Request) {
  // Same-origin only: browsers always send Origin on cross-site POSTs.
  const origin = req.headers.get("origin");
  if (origin && URL.canParse(origin) ? new URL(origin).host !== req.headers.get("host") : origin !== null) return new NextResponse(null, { status: 403 });
  const limited = await rateLimit("view", 120, 60_000);
  if (!limited.ok) return new NextResponse(null, { status: 429 });
  const text = await req.text();
  if (text.length > 200) return new NextResponse(null, { status: 413 });
  let parsed;
  try {
    parsed = bodySchema.safeParse(JSON.parse(text));
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  await recordEvent(parsed.data.productId, "VIEW");
  return new NextResponse(null, { status: 204 });
}
