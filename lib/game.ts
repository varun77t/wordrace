// Shared, answer-free game rules. Safe to import from client and server.

export const WORD_LENGTH = 5;
export const MAX_GUESSES = 6;
export const MAX_PLAYERS = 6;
export const MAX_HINTS = 2;
export const GREENS_TO_LOCK_HINTS = 2;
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

/** Distinct positions a player has ever turned green this round. */
export function greenPositions(rows: Pattern[]): number {
  let mask = 0;
  for (const r of rows) for (let i = 0; i < r.length; i++) if (r[i] === "c") mask |= 1 << i;
  let n = 0;
  while (mask) {
    n += mask & 1;
    mask >>= 1;
  }
  return n;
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
  hints_locked: boolean;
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

/** Race ranking: solvers by time (then fewer guesses), then the rest by their best row. */
export function rankPlayers<T extends Pick<PublicPlayer, "status" | "solved_ms" | "rows" | "joined_at">>(
  players: T[]
): T[] {
  const active = players.filter((p) => p.status !== "waiting");
  return [...active].sort((a, b) => {
    const as = a.status === "solved", bs = b.status === "solved";
    if (as !== bs) return as ? -1 : 1;
    if (as && bs) return (a.solved_ms ?? 0) - (b.solved_ms ?? 0) || a.rows.length - b.rows.length;
    const [ag, ay] = bestRow(a.rows), [bg, by] = bestRow(b.rows);
    return bg - ag || by - ay || a.rows.length - b.rows.length || a.joined_at.localeCompare(b.joined_at);
  });
}

/** Points for a finishing place (0-based) among n racers. Only solvers score. */
export function pointsFor(place: number, n: number, solved: boolean): number {
  return solved ? n - place + 1 : 0;
}

export function formatMs(ms: number | null | undefined): string {
  if (ms == null) return "—";
  const s = ms / 1000;
  if (s < 60) return `${s.toFixed(1)}s`;
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(1).padStart(4, "0")}`;
}
