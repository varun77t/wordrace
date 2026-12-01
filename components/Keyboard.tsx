"use client";
import { useEffect } from "react";

const ROWS = ["qwertyuiop", "asdfghjkl", "+zxcvbnm-"];

export function letterStates(guesses: { word: string; pattern: string }[]) {
  const rank = { a: 1, p: 2, c: 3 } as const;
  const out: Record<string, "a" | "p" | "c"> = {};
  for (const g of guesses)
    for (let i = 0; i < g.word.length; i++) {
      const ch = g.word[i], m = g.pattern[i] as "a" | "p" | "c";
      if (!out[ch] || rank[m] > rank[out[ch]]) out[ch] = m;
    }
  return out;
}

export function Keyboard({
  states,
  onKey,
  disabled,
}: {
  states: Record<string, string>;
  onKey: (k: string) => void;
  disabled: boolean;
}) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (disabled || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA")) return;
      if (e.key === "Enter") onKey("enter");
      else if (e.key === "Backspace") onKey("back");
      else if (/^[a-zA-Z]$/.test(e.key)) onKey(e.key.toLowerCase());
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onKey, disabled]);

  return (
    <div className="kb" aria-label="Keyboard">
      {ROWS.map((row, r) => (
        <div className="kb-row" key={r}>
          {[...row].map((k) => {
            if (k === "+")
              return (
                <button key="enter" className="key wide" onClick={() => onKey("enter")} disabled={disabled}>
                  Enter
                </button>
              );
            if (k === "-")
              return (
                <button key="back" className="key wide" onClick={() => onKey("back")} disabled={disabled} aria-label="Backspace">
                  ⌫
                </button>
              );
            return (
              <button key={k} className={`key ${states[k] ?? ""}`} onClick={() => onKey(k)} disabled={disabled}>
                {k}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
