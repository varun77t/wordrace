import { body, handle, HttpError, json, loadContext, normalizeCode } from "@/lib/server/db";
import { finishRoundIfDone } from "@/lib/server/rounds";

type RouteCtx = { params: Promise<{ code: string }> };

// POST /api/rooms/:code/end  { playerId, token }  (host only) — force-finish the round.
export const POST = handle(async (req: Request, ctx: RouteCtx) => {
  const code = normalizeCode((await ctx.params).code);
  const { playerId, token } = await body<{ playerId: string; token: string }>(req);
  const { me, room } = await loadContext(code, playerId, token);
  if (room.host_player_id !== me.id) throw new HttpError(403, "Only the host can end the round");
  if (room.status !== "playing") throw new HttpError(409, "No round in progress");
  await finishRoundIfDone(code, room.round, true);
  return json({ ok: true });
});
