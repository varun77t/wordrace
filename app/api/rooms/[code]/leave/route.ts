import { after } from "next/server";
import { body, db, handle, json, loadContext, normalizeCode } from "@/lib/server/db";
import { finishRoundIfDone } from "@/lib/server/rounds";

type RouteCtx = { params: Promise<{ code: string }> };

// POST /api/rooms/:code/leave  { playerId, token }
export const POST = handle(async (req: Request, ctx: RouteCtx) => {
  const code = normalizeCode((await ctx.params).code);
  const { playerId, token } = await body<{ playerId: string; token: string }>(req);
  const { me, room } = await loadContext(code, playerId, token);

  await db().from("players").delete().eq("id", me.id);
  after(async () => {
    const { data: rest } = await db().from("players").select("id").eq("room_code", code).order("joined_at");
    if (!rest?.length) {
      await db().from("rooms").delete().eq("code", code);
      return;
    }
    if (room.host_player_id === me.id) await db().from("rooms").update({ host_player_id: rest[0].id }).eq("code", code);
    if (room.status === "playing") await finishRoundIfDone(code, room.round);
  });
  return json({ ok: true });
});
