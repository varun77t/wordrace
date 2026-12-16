import "server-only";
import { randomInt } from "node:crypto";
import ANSWERS from "./answers.json";

export interface Answer {
  word: string;
  synonym: string;
  meaning: string;
}

const LIST = ANSWERS as Answer[];
const BY_WORD = new Map(LIST.map((a) => [a.word, a]));

/** Random answer not yet used in this room (resets once the room has seen them all). */
export function pickAnswer(used: string[]): Answer {
  const seen = new Set(used);
  const pool = LIST.filter((a) => !seen.has(a.word));
  const from = pool.length ? pool : LIST;
  return from[randomInt(from.length)];
}

export function lookupAnswer(word: string): Answer | undefined {
  return BY_WORD.get(word);
}

/** Hint 1 = synonym, hint 2 = meaning. Returns the first `used` hints. */
export function hintsFor(answerWord: string, used: number) {
  const a = lookupAnswer(answerWord);
  const all = [
    { kind: "synonym" as const, text: a?.synonym ?? "—" },
    { kind: "meaning" as const, text: a?.meaning ?? "—" },
  ];
  return all.slice(0, used);
}

/** The word + its hints, for a player who has finished their own round (never sent to anyone still racing). */
export function revealFor(answerWord: string) {
  const a = lookupAnswer(answerWord);
  return { word: answerWord, synonym: a?.synonym ?? null, meaning: a?.meaning ?? null };
}
