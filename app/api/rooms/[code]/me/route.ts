import { body, db, handle, json, loadContext, normalizeCode } from "@/lib/server/db";
import { hintsFor, revealFor } from "@/lib/server/answers";

type RouteCtx = { params: Promise<{ code: string }> };

// POST /api/rooms/:code/me  { playerId, token }
// Restores this player's own letters + revealed hints after a refresh. The answer is only included
// for a player who already ran out of guesses (they are out of the race).
export const POST = handle(async (req: Request, ctx: RouteCtx) => {
  const code = normalizeCode((await ctx.params).code);
  const { playerId, token } = await body<{ playerId: string; token: string }>(req);

  // Guesses are fetched alongside the auth check and only returned if it passes.
  const guessesQ = db()
    .from("guesses")
    .select("word,pattern,idx,round")
    .eq("player_id", String(playerId))
    .eq("room_code", code)
    .order("idx");
  const [{ me, room, answer }, { data: allGuesses }] = await Promise.all([
    loadContext(code, playerId, token, { secret: true }),
    guessesQ,
  ]);

  if (room.round === 0 || me.status === "waiting") return json({ round: room.round, guesses: [], hints: [] });
  const guesses = (allGuesses ?? []).filter((g) => g.round === room.round).map((g) => ({ word: g.word, pattern: g.pattern }));
  const hints = me.hints_used > 0 && answer ? hintsFor(answer, me.hints_used) : [];
  // Restore the answer for a player who already ran out of guesses this round.
  const reveal = me.status === "failed" && answer ? revealFor(answer) : undefined;
  return json({ round: room.round, guesses, hints, reveal });
});
