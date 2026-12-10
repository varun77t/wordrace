"use client";
import { useSyncExternalStore } from "react";
import { getWaking, subscribeWaking } from "@/lib/client";

/** Shown while the free database wakes up after a quiet spell; requests retry automatically. */
export function WakingBanner() {
  const waking = useSyncExternalStore(subscribeWaking, getWaking, () => false);
  if (!waking) return null;
  return (
    <div className="waking" role="status" aria-live="polite">
      <span className="waking-dot" aria-hidden />
      Waking up the game server — this can take up to a minute after a quiet spell. Retrying automatically…
    </div>
  );
}
