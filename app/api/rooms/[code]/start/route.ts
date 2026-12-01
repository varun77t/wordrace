import { body, handle, HttpError, json, loadContext, normalizeCode } from "@/lib/server/db";
import { startRound } from "@/lib/server/rounds";

type RouteCtx = { params: Promise<{ code: string }> };

// POST /api/rooms/:code/start  { playerId, token }  (host only)
export const POST = handle(async (req: Request, ctx: RouteCtx) => {
  const code = normalizeCode((await ctx.params).code);
  const { playerId, token } = await body<{ playerId: string; token: string }>(req);
  const { me, room } = await loadContext(code, playerId, token);
  if (room.host_player_id !== me.id) throw new HttpError(403, "Only the host can start a round");
  const { round, startAt } = await startRound(code, room.round, room.status);
  return json({ round, startAt });
});
