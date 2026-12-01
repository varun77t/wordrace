import { HINT_UNLOCK_AFTER, MAX_HINTS, hintUnlocked } from "@/lib/game";
import { body, db, handle, HttpError, json, loadContext, normalizeCode } from "@/lib/server/db";
import { hintsFor } from "@/lib/server/answers";

type RouteCtx = { params: Promise<{ code: string }> };

// POST /api/rooms/:code/hint  { playerId, token } -> { hints }
// Hint 1 = synonym (from try 5), hint 2 = meaning (from try 6). Gone once the player has 2 green positions.
export const POST = handle(async (req: Request, ctx: RouteCtx) => {
  const code = normalizeCode((await ctx.params).code);
  const { playerId, token } = await body<{ playerId: string; token: string }>(req);
  const { me, room, answer } = await loadContext(code, playerId, token, { secret: true });
  if (room.status !== "playing" || !room.start_at || Date.now() < Date.parse(room.start_at))
    throw new HttpError(409, "No round in progress");
  if (me.status !== "playing") throw new HttpError(409, "You're not racing this round");
  if (me.hints_locked) throw new HttpError(409, "Hints are gone — you found 2 greens!");
  if (me.hints_used >= MAX_HINTS) throw new HttpError(409, "No hints left");
  if (!hintUnlocked(me.hints_used, (me.rows ?? []).length))
    throw new HttpError(409, `Hint ${me.hints_used + 1} unlocks on your try ${HINT_UNLOCK_AFTER[me.hints_used] + 1}`);

  const used = me.hints_used + 1;
  // Conditional on the old count so double-clicks can't burn two hints, and a lock wins any race.
  const { data: updated } = await db()
    .from("players")
    .update({ hints_used: used })
    .eq("id", me.id)
    .eq("hints_used", me.hints_used)
    .eq("hints_locked", false)
    .select("id");
  if (!updated?.length) throw new HttpError(409, "Hint not available");

  return json({ hints: hintsFor(answer!, used) });
});
