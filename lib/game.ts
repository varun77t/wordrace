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

/** Points for solving on guess 1..6. Fewer guesses = more points. */
export const GUESS_POINTS = [100, 85, 70, 55, 40, 25] as const;

/** This round's points: solvers earn GUESS_POINTS for their guess count, and each hint used
 *  halves it (so hints are a last resort, not a shortcut). Not solving earns 0. */
export function roundPoints(p: Pick<PublicPlayer, "status" | "rows" | "hints_used">): number {
  if (p.status !== "solved") return 0;
  const base = GUESS_POINTS[Math.min(p.rows.length, MAX_GUESSES) - 1] ?? 0;
  return Math.floor(base / 2 ** (p.hints_used ?? 0));
}

/** Round ranking: most points first (fewest guesses, fewest hints), faster solve breaks ties;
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
