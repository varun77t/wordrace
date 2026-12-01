"use client";
import { MAX_HINTS } from "@/lib/game";

export interface Hint {
  kind: "synonym" | "meaning";
  text: string;
}

const LABELS = ["Hint 1 · Synonym", "Hint 2 · Meaning"];

export function Hints({
  hints,
  locked,
  busy,
  canUse,
  onUse,
}: {
  hints: Hint[];
  locked: boolean;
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
          const ready = isNext && !locked && canUse && !busy;
          return (
            <button
              key={i}
              className={`hint ${locked ? "locked" : ready ? "ready" : ""}`}
              disabled={!ready}
              onClick={onUse}
              title={locked ? "Gone — you found 2 greens" : undefined}
            >
              <span className="label">{LABELS[i]}</span>
              {locked ? "🔒 Gone" : busy && isNext ? "Revealing…" : isNext ? "Tap to reveal" : "Unlocks after hint 1"}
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
