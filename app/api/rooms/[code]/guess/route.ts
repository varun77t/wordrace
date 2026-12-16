import { after } from "next/server";
import { MAX_GUESSES, scoreGuess } from "@/lib/game";
import { VALID_WORDS } from "@/lib/valid-words";
import { body, db, handle, HttpError, json, loadContext, normalizeCode } from "@/lib/server/db";
import { finishRoundIfDone } from "@/lib/server/rounds";
import { revealFor } from "@/lib/server/answers";

type RouteCtx = { params: Promise<{ code: string }> };

// POST /api/rooms/:code/guess  { playerId, token, word } -> { pattern, status, solvedMs, reveal? }
// A player who runs out of guesses is told the word straight away (only them; others keep racing).
// Round-trips: 1 (parallel context load) + 1 (insert guard) + 1 (player update). Round wrap-up runs after the response.
export const POST = handle(async (req: Request, ctx: RouteCtx) => {
  const arrivedAt = Date.now(); // solve time is measured at arrival, so DB latency never affects the race
  const code = normalizeCode((await ctx.params).code);
  const { playerId, token, word: rawWord } = await body<{ playerId: string; token: string; word: string }>(req);

  const word = String(rawWord ?? "").toLowerCase();
  if (!/^[a-z]{5}$/.test(word)) throw new HttpError(400, "Not enough letters");
  if (!VALID_WORDS.has(word)) throw new HttpError(400, "Not in word list");

  const { me, room, answer, secretRound } = await loadContext(code, playerId, token, { secret: true });
  if (room.status !== "playing" || !room.start_at) throw new HttpError(409, "No round in progress");
  const startMs = Date.parse(room.start_at);
  if (arrivedAt < startMs) throw new HttpError(409, "Wait for the countdown");
  if (me.status !== "playing") throw new HttpError(409, me.status === "waiting" ? "You'll join next round" : "You're done this round");
  if (!answer || secretRound !== room.round) throw new HttpError(409, "Round changed");

  const rows: string[] = me.rows ?? [];
  const idx = rows.length;
  if (idx >= MAX_GUESSES) throw new HttpError(409, "No guesses left");

  const pattern = scoreGuess(word, answer);
  // Unique (player, round, idx) blocks double-submits from two tabs.
  const { error: insErr } = await db()
    .from("guesses")
    .insert({ room_code: code, player_id: me.id, round: room.round, idx, word, pattern });
  if (insErr) throw new HttpError(409, "Slow down — that guess was already counted");

  const newRows = [...rows, pattern];
  const solved = pattern === "ccccc";
  const failed = !solved && newRows.length >= MAX_GUESSES;
  const status = solved ? "solved" : failed ? "failed" : "playing";
  const solvedMs = solved ? arrivedAt - startMs : null;

  await db()
    .from("players")
    .update({
      rows: newRows,
      status,
      solved_ms: solvedMs,
      finished_at: solved || failed ? new Date(arrivedAt).toISOString() : null,
    })
    .eq("id", me.id);

  if (solved || failed) after(() => finishRoundIfDone(code, room.round));

  return json({ pattern, status, solvedMs, reveal: failed ? revealFor(answer) : undefined });
});
