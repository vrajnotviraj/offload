import { timingSafeEqual } from "node:crypto";
import { dailyBalance } from "@/lib/telegram/bot";

/**
 * The Telegram bot's daily auto-balance check. A scheduler calls it once a day with
 * `Authorization: Bearer $CRON_SECRET`: Vercel Cron does that by itself (vercel.json), and on Railway a cron service
 * can curl it. It goes through every chat with auto-balancing on, and moves files or offers to (see dailyBalance).
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

function fromScheduler(req: Request): boolean {
  const want = process.env.CRON_SECRET;
  if (!want) return false;
  const a = Buffer.from(req.headers.get("authorization") || "");
  const b = Buffer.from(`Bearer ${want}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  if (!fromScheduler(req)) return new Response("Forbidden", { status: 403 });
  const summary = await dailyBalance();
  return Response.json(summary);
}
