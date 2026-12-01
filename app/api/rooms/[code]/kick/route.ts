import { after } from "next/server";
import { body, db, handle, HttpError, json, loadContext, normalizeCode } from "@/lib/server/db";
import { finishRoundIfDone } from "@/lib/server/rounds";

type RouteCtx = { params: Promise<{ code: string }> };

// POST /api/rooms/:code/kick  { playerId, token, targetId }  (host only)
// Lets the host remove a player who went offline, so they can't block the next round forever.
export const POST = handle(async (req: Request, ctx: RouteCtx) => {
  const code = normalizeCode((await ctx.params).code);
  const { playerId, token, targetId } = await body<{ playerId: string; token: string; targetId: string }>(req);
  const { me, room } = await loadContext(code, playerId, token);
  if (room.host_player_id !== me.id) throw new HttpError(403, "Only the host can remove players");
  if (typeof targetId !== "string" || targetId === me.id) throw new HttpError(400, "Can't remove that player");

  const { data: removed } = await db().from("players").delete().eq("id", targetId).eq("room_code", code).select("id");
  if (!removed?.length) throw new HttpError(404, "Player already left");
  if (room.status === "playing") after(() => finishRoundIfDone(code, room.round));
  return json({ ok: true });
});
