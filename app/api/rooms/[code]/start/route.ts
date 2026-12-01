import { body, db, handle, HttpError, json, loadContext, normalizeCode } from "@/lib/server/db";
import { startRound } from "@/lib/server/rounds";

type RouteCtx = { params: Promise<{ code: string }> };

// POST /api/rooms/:code/start  { playerId, token }  (host only)
// After a round, every other player must have tapped "Ready" first.
export const POST = handle(async (req: Request, ctx: RouteCtx) => {
  const code = normalizeCode((await ctx.params).code);
  const { playerId, token } = await body<{ playerId: string; token: string }>(req);
  const [{ me, room }, { data: players }] = await Promise.all([
    loadContext(code, playerId, token),
    db().from("players").select("id,name,ready").eq("room_code", code),
  ]);
  if (room.host_player_id !== me.id) throw new HttpError(403, "Only the host can start a round");

  if (room.status === "finished") {
    const notReady = (players ?? []).filter((p) => p.id !== me.id && !p.ready);
    if (notReady.length)
      throw new HttpError(
        409,
        notReady.length === 1 ? `Waiting for ${notReady[0].name} to be ready` : `Waiting for ${notReady.length} players to be ready`
      );
  }

  const { round, startAt } = await startRound(code, room.round, room.status);
  return json({ round, startAt });
});
