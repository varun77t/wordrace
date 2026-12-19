// Shared, answer-free game rules. Safe to import from client and server.

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;
export const MAX_PLAYERS = 6;
export const MAX_HINTS = 2;
/** Hint i unlocks once the player has made this many guesses: hint 1 on the 5th try, hint 2 on the 6th. */
export const HINT_UNLOCK_AFTER = [4, 5] as const;
export const hintUnlocked = (i: number, guessesMade: number) => guessesMade >= (HINT_UNLOCK_AFTER[i] ?? Infinity);
export const COUNTDOWN_MS = 3500;

/** c = correct spot, p = present elsewhere, a = absent */
export type Mark = "c" | "p" | "a";
export type Pattern = string; // e.g. "cpaac"

// No 0/O/1/I/L to avoid confusion when reading a code aloud.
export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_RE = /^[A-HJ-KMNP-Z2-9]{6}$/;

/** Score a guess against the answer. Handles repeated letters the standard way:
 *  greens first, then yellows only while unmatched copies of that letter remain. */
export function scoreGuess(guess: string, answer: string): Pattern {
  const marks: Mark[] = Array(WORD_LENGTH).fill("a");
  const remaining: Record<string, number> = {};
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (guess[i] === answer[i]) marks[i] = "c";
    else remaining[answer[i]] = (remaining[answer[i]] ?? 0) + 1;
  }
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (marks[i] === "c") continue;
    const ch = guess[i];
    if (remaining[ch] > 0) {
      marks[i] = "p";
      remaining[ch]--;
    }
  }
  return marks.join("");
}

export type PlayerStatus = "waiting" | "playing" | "solved" | "failed";
export type RoomStatus = "lobby" | "countdown" | "playing" | "finished";

export interface PublicPlayer {
  id: string;
  room_code: string;
  name: string;
  rows: Pattern[];
  status: PlayerStatus;
  solved_ms: number | null;
  finished_at: string | null;
  hints_used: number;
  hints_locked: boolean; // legacy column, always false
  ready: boolean;
  score: number;
  wins: number;
  joined_at: string;
  last_seen: string;
}

export interface PublicRoom {
  code: string;
  host_player_id: string | null;
  status: RoomStatus;
  round: number;
  start_at: string | null;
  ended_at: string | null;
  revealed_answer: string | null;
  revealed_synonym: string | null;
  revealed_meaning: string | null;
}

function bestRow(rows: Pattern[]): [number, number] {
  let best: [number, number] = [0, 0];
  for (const r of rows) {
    const g = [...r].filter((m) => m === "c").length;
    const y = [...r].filter((m) => m === "p").length;
    if (g > best[0] || (g === best[0] && y > best[1])) best = [g, y];
  }
  return best;
}

/** Each of the three parts of a round score is worth up to this much. */
export const PART_MAX = 100;
/** Speed points halve every this many milliseconds after "Go". */
export const SPEED_HALF_LIFE_MS = 90_000;

export interface ScoreParts {
  tries: number;
  speed: number;
  hints: number;
  total: number;
}

const NO_SCORE: ScoreParts = { tries: 0, speed: 0, hints: 0, total: 0 };

/** A solver's round score is three equally weighted parts, each 0..100, added together:
 *    tries = 100 × (7 − n) / 6        n = the try they solved on (1..6)
 *    speed = 100 × 2^(−t / 90s)       t = time from "Go" to the correct guess
 *    hints = 100 × (1 − h / 2)        h = hints used (0..2)
 *  Parts are added, not multiplied, so no single part can wipe out the others.
 *  Not solving scores 0. */
export function scoreParts(p: Pick<PublicPlayer, "status" | "rows" | "hints_used" | "solved_ms">): ScoreParts {
  if (p.status !== "solved") return NO_SCORE;
  const n = Math.min(Math.max(p.rows.length, 1), MAX_GUESSES);
  const t = Math.max(p.solved_ms ?? 0, 0);
  const h = Math.min(Math.max(p.hints_used ?? 0, 0), MAX_HINTS);
  const tries = Math.round((PART_MAX * (MAX_GUESSES + 1 - n)) / MAX_GUESSES);
  const speed = Math.round(PART_MAX * 2 ** (-t / SPEED_HALF_LIFE_MS));
  const hints = Math.round(PART_MAX * (1 - h / MAX_HINTS));
  return { tries, speed, hints, total: tries + speed + hints };
}

/** This round's points (out of 300). */
export function roundPoints(p: Pick<PublicPlayer, "status" | "rows" | "hints_used" | "solved_ms">): number {
  return scoreParts(p).total;
}

/** Points each hint costs. */
export const HINT_COST = PART_MAX / MAX_HINTS;

/** Round ranking: most points first (tries + speed + hints), faster solve breaks ties;
 *  players who didn't solve follow, ranked by their best row. */
export function rankPlayers<T extends Pick<PublicPlayer, "status" | "solved_ms" | "rows" | "hints_used" | "joined_at">>(
  players: T[]
): T[] {
  const active = players.filter((p) => p.status !== "waiting");
  return [...active].sort((a, b) => {
    const as = a.status === "solved", bs = b.status === "solved";
    if (as !== bs) return as ? -1 : 1;
    if (as && bs) return roundPoints(b) - roundPoints(a) || (a.solved_ms ?? 0) - (b.solved_ms ?? 0);
    const [ag, ay] = bestRow(a.rows), [bg, by] = bestRow(b.rows);
    return bg - ag || by - ay || a.rows.length - b.rows.length || a.joined_at.localeCompare(b.joined_at);
  });
}

export function formatMs(ms: number | null | undefined): string {
  if (ms == null) return "—";
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}`;
}
