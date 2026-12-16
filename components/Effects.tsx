"use client";
import { useEffect, useState } from "react";
import { serverNow } from "@/lib/client";

/** 3-2-1-GO synced to the server's start time. */
export function Countdown({ startAt, onDone }: { startAt: number; onDone: () => void }) {
  const [left, setLeft] = useState(() => startAt - serverNow());
  useEffect(() => {
    const id = setInterval(() => {
      const l = startAt - serverNow();
      setLeft(l);
      if (l < -700) {
        clearInterval(id);
        onDone();
      }
    }, 50);
    return () => clearInterval(id);
  }, [startAt, onDone]);

  const n = Math.ceil(left / 1000);
  const label = n > 3 ? "Ready" : n > 0 ? String(n) : "GO!";
  return (
    <div className="overlay" aria-live="assertive">
      <div key={label} className={`count ${label === "GO!" ? "go" : ""}`} style={label === "Ready" ? { fontSize: 72 } : undefined}>
        {label}
      </div>
    </div>
  );
}

const COLORS = ["#19a35b", "#f5b82e", "#f6f4ee", "#ff6b5e", "#0e1446"];

function makePieces() {
  return Array.from({ length: 90 }, (_, i) => ({
    left: Math.random() * 100,
    delay: Math.random() * 0.6,
    dur: 2.2 + Math.random() * 1.8,
    color: COLORS[i % COLORS.length],
    rot: Math.random() * 360,
  }));
}

/** Render with key={burst} so each win remounts a fresh shower. */
export function Confetti() {
  const [pieces] = useState(makePieces);
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setShow(false), 4500);
    return () => clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="confetti" aria-hidden>
      {pieces.map((p, i) => (
        <i
          key={i}
          style={{
            left: `${p.left}%`,
            background: p.color,
            animationDuration: `${p.dur}s`,
            animationDelay: `${p.delay}s`,
            transform: `rotate(${p.rot}deg)`,
          }}
        />
      ))}
    </div>
  );
}

/** Race clock since start (server-synced). */
export function RaceClock({ startAt, stopAt }: { startAt: number; stopAt: number | null }) {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    if (stopAt) return;
    const id = setInterval(() => setNow(serverNow()), 100);
    return () => clearInterval(id);
  }, [stopAt]);
  const ms = Math.max(0, (stopAt ?? now) - startAt);
  const s = ms / 1000;
  const txt = s < 60 ? s.toFixed(1) : `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
  return (
    <span className="display" style={{ fontVariantNumeric: "tabular-nums", fontSize: 20, whiteSpace: "nowrap" }} aria-label={`Time ${txt} seconds`}>
      {txt}
    </span>
  );
}
