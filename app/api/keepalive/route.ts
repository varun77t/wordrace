import { timingSafeEqual } from "node:crypto";
import { check, db } from "@/lib/server/db";

// GET /api/keepalive — called once a day by the Vercel schedule in vercel.json.
// Free Supabase projects pause after ~a week without activity; one tiny read keeps the
// database awake so the first player after a quiet week doesn't hit an error.
// Vercel sends `Authorization: Bearer $CRON_SECRET`; anyone else gets 401.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization") ?? "";
  const want = `Bearer ${secret}`;
  if (!secret || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want)))
    return new Response("Unauthorized", { status: 401 });

  const started = Date.now();
  try {
    const { error } = await db().from("rooms").select("code", { head: true, count: "exact" }).limit(1);
    check(error);
    return Response.json({ ok: true, ms: Date.now() - started });
  } catch (e) {
    console.error("keepalive failed", e);
    return Response.json({ ok: false }, { status: 503 });
  }
}
