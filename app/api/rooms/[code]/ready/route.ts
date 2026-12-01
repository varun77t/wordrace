import { body, db, handle, HttpError, json, loadContext, normalizeCode } from "@/lib/server/db";

type RouteCtx = { params: Promise<{ code: string }> };

// POST /api/rooms/:code/ready  { playerId, token, ready }
// Between rounds, each non-host player marks themselves ready for the next word.
export const POST = handle(async (req: Request, ctx: RouteCtx) => {
  const code = normalizeCode((await ctx.params).code);
  const { playerId, token, ready } = await body<{ playerId: string; token: string; ready: boolean }>(req);
  const { me, room } = await loadContext(code, playerId, token);
  if (room.status !== "finished") throw new HttpError(409, "You can only ready up between rounds");
  await db().from("players").update({ ready: ready !== false }).eq("id", me.id);
  return json({ ready: ready !== false });
});
