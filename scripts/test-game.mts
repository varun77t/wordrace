// Run: node scripts/test-game.mts
import assert from "node:assert/strict";
import { scoreGuess, hintUnlocked, rankPlayers, roundPoints, scoreParts } from "../lib/game.ts";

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

// Points: three equally weighted parts out of 100, added together. No solve = 0.
const solver = (n: number, ms: number, hints = 0, status = "solved") =>
  ({ status, rows: Array(n).fill("ccccc"), hints_used: hints, solved_ms: ms });
// Tries: 100 x (7 - n) / 6
assert.deepEqual([1, 2, 3, 4, 5, 6].map((n) => scoreParts(solver(n, 0)).tries), [100, 83, 67, 50, 33, 17]);
// Speed: halves every 90 s
assert.deepEqual([0, 30, 60, 90, 180].map((s) => scoreParts(solver(3, s * 1000)).speed), [100, 79, 63, 50, 25]);
// Hints: each costs 50
assert.deepEqual([0, 1, 2].map((h) => scoreParts(solver(3, 0, h)).hints), [100, 50, 0]);
// Worked examples from the plan
assert.equal(roundPoints(solver(2, 25_000)), 265);
assert.equal(roundPoints(solver(3, 60_000)), 230);
assert.equal(roundPoints(solver(4, 45_000)), 221);
assert.equal(roundPoints(solver(4, 150_000)), 181);
assert.equal(roundPoints(solver(5, 30_000, 1)), 162); // spam to try 5, 1 hint
assert.equal(roundPoints(solver(6, 25_000, 2)), 99); // spam to try 6, 2 hints
assert.equal(roundPoints(solver(6, 25_000, 0, "failed")), 0);
assert.equal(roundPoints(solver(1, 0)), 300); // the max
const parts = scoreParts(solver(4, 45_000, 1));
assert.equal(parts.total, parts.tries + parts.speed + parts.hints);

const t = "2026-01-01";
const p = (status: string, solved_ms: number | null, rows: string[], hints_used = 0) => ({ status, solved_ms, rows, hints_used, joined_at: t });
const ranked = rankPlayers([
  p("failed", null, ["ccaaa"]),
  p("solved", 120_000, ["aaaaa", "aaaaa", "ccccc"]), // 67 + 40 + 100 = 207
  p("solved", 25_000, ["a", "a", "a", "a", "a", "ccccc"], 2), // 17 + 82 + 0 = 99, fast hint-spammer
  p("solved", 40_000, ["aaaaa", "aaaaa", "aaaaa", "ccccc"]), // 50 + 73 + 100 = 223, wins
  p("failed", null, ["cccap"]),
  p("waiting", null, []),
]);
assert.deepEqual(ranked.map((x) => x.solved_ms ?? x.rows[0]), [40_000, 120_000, 25_000, "cccap", "ccaaa"]);
// Equal totals: the faster solve wins the tie.
const tie = rankPlayers([p("solved", 30_300, ["a", "ccccc"]), p("solved", 30_000, ["a", "ccccc"])]);
assert.equal(roundPoints(tie[0]), roundPoints(tie[1]));
assert.equal(tie[0].solved_ms, 30_000);
console.log("all game tests passed");
