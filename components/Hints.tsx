"use client";
import { HINT_UNLOCK_AFTER, MAX_HINTS, hintUnlocked } from "@/lib/game";

export interface Hint {
  kind: "synonym" | "meaning";
  text: string;
}

const LABELS = ["Hint 1 · Synonym", "Hint 2 · Meaning"];

export function Hints({
  hints,
  locked,
  guessesMade,
  busy,
  canUse,
  onUse,
}: {
  hints: Hint[];
  /** gone for good: the player found 2 greens */
  locked: boolean;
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
          const ready = isNext && unlocked && !locked && canUse && !busy;
          let text: string;
          if (locked) text = "🔒 Gone";
          else if (!unlocked) text = `🔒 Unlocks on try ${HINT_UNLOCK_AFTER[i] + 1}`;
          else if (busy && isNext) text = "Revealing…";
          else if (isNext) text = "Tap to reveal";
          else text = "Use hint 1 first";
          return (
            <button
              key={i}
              className={`hint ${locked ? "locked" : ready ? "ready" : ""}`}
              disabled={!ready}
              onClick={onUse}
              title={locked ? "Gone — you found 2 greens" : undefined}
            >
              <span className="label">{LABELS[i]}</span>
              {text}
            </button>
          );
        })}
      </div>
      {locked && hints.length < MAX_HINTS && (
        <div className="muted" style={{ fontSize: 12 }}>
          You found 2 greens — remaining hints are gone.
        </div>
      )}
    </div>
  );
}
