"use client";
import { HINT_UNLOCK_AFTER, MAX_HINTS, hintUnlocked } from "@/lib/game";

export interface Hint {
  kind: "synonym" | "meaning";
  text: string;
}

const LABELS = ["Hint 1 · Synonym", "Hint 2 · Meaning"];

export function Hints({
  hints,
  guessesMade,
  busy,
  canUse,
  onUse,
}: {
  hints: Hint[];
  guessesMade: number;
  busy: boolean;
  canUse: boolean;
  onUse: () => void;
}) {
  return (
    <div style={{ width: "100%", display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
      <div className="hints">
        {Array.from({ length: MAX_HINTS }, (_, i) => {
          const h = hints[i];
          if (h)
            return (
              <div key={i} className="hint open">
                <span className="label">{LABELS[i]}</span>
                {h.text}
              </div>
            );
          const isNext = i === hints.length;
          const unlocked = hintUnlocked(i, guessesMade);
          const ready = isNext && unlocked && canUse && !busy;
          let text: string;
          if (!unlocked) text = `🔒 Unlocks on try ${HINT_UNLOCK_AFTER[i] + 1}`;
          else if (busy && isNext) text = "Revealing…";
          else if (isNext) text = "Tap to reveal · halves your points";
          else text = "Use hint 1 first";
          return (
            <button
              key={i}
              className={`hint ${ready ? "ready" : ""}`}
              disabled={!ready}
              onClick={onUse}
            >
              <span className="label">{LABELS[i]}</span>
              {text}
            </button>
          );
        })}
      </div>
      <div className="muted" style={{ fontSize: 11 }}>Each hint you use halves this round&apos;s points.</div>
    </div>
  );
}
