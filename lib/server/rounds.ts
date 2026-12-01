import "server-only";
import { db, HttpError } from "./db";
import { lookupAnswer, pickAnswer } from "./answers";
import { COUNTDOWN_MS, pointsFor, rankPlayers, type PublicPlayer } from "@/lib/game";

/** Host starts a new round: fresh secret word, everyone reset, synced countdown. */
export async function startRound(code: string, currentRound: number, status: string) {
  if (status === "playing" || status === "countdown") throw new HttpError(409, "A round is already running");

  const { data: secret } = await db().from("room_secrets").select("used").eq("code", code).maybeSingle();
  const used: string[] = secret?.used ?? [];
  const answer = pickAnswer(used);
  const round = currentRound + 1;

  // Claim the round first (optimistic lock) so two clicks can't start two rounds.
  const startAt = new Date(Date.now() + COUNTDOWN_MS).toISOString();
  const now = new Date().toISOString();
  const { data: claimed } = await db()
    .from("rooms")
    .update({ status: "countdown", round, updated_at: now })
    .eq("code", code)
    .eq("round", currentRound)
    .in("status", ["lobby", "finished"])
    .select("code");
  if (!claimed?.length) throw new HttpError(409, "A round is already starting");

  await Promise.all([
    db().from("room_secrets").upsert({ code, round, answer: answer.word, used: [...used, answer.word].slice(-2000) }),
    db()
      .from("players")
      .update({ rows: [], status: "playing", solved_ms: null, finished_at: null, hints_used: 0, hints_locked: false, ready: false })
      .eq("room_code", code),
  ]);

  // Going live is the last write, so clients never see "playing" before the secret exists.
  await db()
    .from("rooms")
    .update({
      status: "playing",
      start_at: startAt,
      ended_at: null,
      revealed_answer: null,
      revealed_synonym: null,
      revealed_meaning: null,
      updated_at: new Date().toISOString(),
    })
    .eq("code", code)
    .eq("round", round);
  return { round, startAt };
}

/** Ends the round when every racer is done (or when forced by the host). Idempotent. */
export async function finishRoundIfDone(code: string, round: number, force = false) {
  const [{ data: players }, { data: secret }] = await Promise.all([
    db().from("players").select("*").eq("room_code", code),
    db().from("room_secrets").select("answer,round").eq("code", code).single(),
  ]);
  const racers = (players ?? []) as PublicPlayer[];
  if (racers.some((p) => p.status === "playing") && !force) return false;
  if (!secret || secret.round !== round) return false;
  const answer = lookupAnswer(secret.answer);

  // Conditional update: only the first caller flips playing -> finished and awards points.
  const { data: flipped } = await db()
    .from("rooms")
    .update({
      status: "finished",
      ended_at: new Date().toISOString(),
      revealed_answer: secret.answer,
      revealed_synonym: answer?.synonym ?? null,
      revealed_meaning: answer?.meaning ?? null,
      updated_at: new Date().toISOString(),
    })
    .eq("code", code)
    .eq("round", round)
    .eq("status", "playing")
    .select("code");
  if (!flipped?.length) return false;

  const ranked = rankPlayers(racers);
  await Promise.all(
    ranked.map((p, place) => {
      const solved = p.status === "solved";
      return db()
        .from("players")
        .update({
          status: p.status === "playing" ? "failed" : p.status,
          score: p.score + pointsFor(place, ranked.length, solved),
          wins: p.wins + (place === 0 && solved ? 1 : 0),
        })
        .eq("id", p.id);
    })
  );
  return true;
}
