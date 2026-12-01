"use client";
import { MAX_GUESSES, WORD_LENGTH } from "@/lib/game";

export interface GuessRow {
  word: string;
  pattern: string;
  /** true while this row should play its flip animation */
  animate?: boolean;
}

export const FLIP_STAGGER = 280;
export const FLIP_MS = 550;
export const revealDuration = () => FLIP_STAGGER * (WORD_LENGTH - 1) + FLIP_MS;

export function Board({
  guesses,
  current,
  shake,
  winRow,
}: {
  guesses: GuessRow[];
  current: string;
  shake: boolean;
  winRow: number | null;
}) {
  const rows = [];
  for (let r = 0; r < MAX_GUESSES; r++) {
    const g = guesses[r];
    const isCurrent = r === guesses.length;
    const letters = g ? g.word : isCurrent ? current : "";
    const cls = ["row", isCurrent && shake ? "shake" : "", winRow === r ? "win" : ""].join(" ");
    rows.push(
      <div key={r} className={cls}>
        {Array.from({ length: WORD_LENGTH }, (_, i) => {
          const ch = letters[i] ?? "";
          const mark = g?.pattern[i];
          const tileCls = [
            "tile",
            ch ? "filled" : "",
            mark ?? "",
            g?.animate ? "reveal" : "",
            mark === "c" ? "glow" : "",
          ].join(" ");
          const style: React.CSSProperties = {};
          if (g?.animate) style.animationDelay = `${i * FLIP_STAGGER}ms`;
          if (winRow === r) style.animationDelay = `${i * 100}ms`;
          return (
            <div key={i} className={tileCls} style={style} aria-label={ch ? `${ch} ${markLabel(mark)}` : "empty"}>
              {ch}
            </div>
          );
        })}
      </div>
    );
  }
  return <div className="board">{rows}</div>;
}

function markLabel(m?: string) {
  return m === "c" ? "correct" : m === "p" ? "in word" : m === "a" ? "not in word" : "";
}
