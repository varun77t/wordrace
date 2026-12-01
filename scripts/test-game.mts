// Run: node scripts/test-game.mts
import assert from "node:assert/strict";
import { scoreGuess, hintUnlocked, rankPlayers } from "../lib/game.ts";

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

const t = "2026-01-01";
const ranked = rankPlayers([
  { status: "failed", solved_ms: null, rows: ["ccaaa"], joined_at: t },
  { status: "solved", solved_ms: 9000, rows: ["ccccc"], joined_at: t },
  { status: "solved", solved_ms: 4000, rows: ["aaaaa", "ccccc"], joined_at: t },
  { status: "failed", solved_ms: null, rows: ["cccap"], joined_at: t },
  { status: "waiting", solved_ms: null, rows: [], joined_at: t },
]);
assert.deepEqual(ranked.map((p) => p.solved_ms ?? p.rows[0]), [4000, 9000, "cccap", "ccaaa"]);
console.log("all game tests passed");
