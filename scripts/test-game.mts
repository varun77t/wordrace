// Run: node scripts/test-game.mts
import assert from "node:assert/strict";
import { scoreGuess, hintUnlocked, rankPlayers, roundPoints } from "../lib/game.ts";

const cases: [guess: string, answer: string, want: string][] = [
  ["crane", "crane", "ccccc"],
  ["speed", "abide", "aapap"], // only one E in answer -> only the first E is yellow
  ["eerie", "there", "papac"],
  ["llama", "label", "cppaa"], // LABEL has two Ls
  ["apple", "plead", "ppapp"], // one P in answer -> second P grey
  ["sissy", "issue", "ppcaa"], // green S consumes a copy before yellows
  ["geese", "eerie", "acpac"],
];
for (const [g, a, want] of cases) assert.equal(scoreGuess(g, a), want, `${g} vs ${a}`);

// Hint 1 unlocks on try 5 (after 4 guesses), hint 2 on try 6 (after 5 guesses).
assert.equal(hintUnlocked(0, 3), false);
assert.equal(hintUnlocked(0, 4), true);
assert.equal(hintUnlocked(1, 4), false);
assert.equal(hintUnlocked(1, 5), true);

// Points: 100/85/70/55/40/25 by guess count, each hint halves, no solve = 0.
const pts = (n: number, hints = 0, status = "solved") => roundPoints({ status, rows: Array(n).fill("ccccc"), hints_used: hints });
assert.deepEqual([1, 2, 3, 4, 5, 6].map((n) => pts(n)), [100, 85, 70, 55, 40, 25]);
assert.equal(pts(5, 1), 20); // spam 4 words, 1 hint, solve on 5
assert.equal(pts(6, 2), 6); // spam 4 words, 2 hints, solve on 6
assert.equal(pts(6, 0, "failed"), 0);

const t = "2026-01-01";
const p = (status: string, solved_ms: number | null, rows: string[], hints_used = 0) => ({ status, solved_ms, rows, hints_used, joined_at: t });
const ranked = rankPlayers([
  p("failed", null, ["ccaaa"]),
  p("solved", 9000, ["aaaaa", "aaaaa", "ccccc"]), // 70 pts, slow
  p("solved", 4000, ["a", "a", "a", "a", "a", "ccccc"], 2), // 6 pts, fast hint-spammer
  p("solved", 7000, ["aaaaa", "aaaaa", "ccccc"]), // 70 pts, faster -> wins the tie
  p("failed", null, ["cccap"]),
  p("waiting", null, []),
]);
assert.deepEqual(ranked.map((x) => x.solved_ms ?? x.rows[0]), [7000, 9000, 4000, "cccap", "ccaaa"]);
console.log("all game tests passed");
