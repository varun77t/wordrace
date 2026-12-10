"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let browser: SupabaseClient | null = null;

/** Read-only browser client (publishable key). RLS only lets it SELECT rooms/players. */
export function supa(): SupabaseClient {
  if (browser) return browser;
  browser = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
    realtime: { params: { eventsPerSecond: 20 } },
  });
  return browser;
}

export interface Session {
  playerId: string;
  token: string;
  name: string;
}

const key = (code: string) => `wordrace:${code}`;

export function loadSession(code: string): Session | null {
  try {
    const raw = localStorage.getItem(key(code));
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

export function saveSession(code: string, s: Session) {
  localStorage.setItem(key(code), JSON.stringify(s));
  localStorage.setItem("wordrace:name", s.name);
}

export function clearSession(code: string) {
  localStorage.removeItem(key(code));
}

export function lastName(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem("wordrace:name") ?? "";
}

/** Server clock minus local clock, refreshed from every API response. */
export let clockOffset = 0;

// ---------- "server waking up" state, shared by every screen ----------
let waking = false;
const wakingListeners = new Set<() => void>();
export function setWaking(next: boolean) {
  if (waking === next) return;
  waking = next;
  wakingListeners.forEach((l) => l());
}
export const subscribeWaking = (l: () => void) => {
  wakingListeners.add(l);
  return () => void wakingListeners.delete(l);
};
export const getWaking = () => waking;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Free databases can take up to about a minute to wake after a quiet week.
const WAKE_RETRY_DELAYS = [1500, 2500, 4000, 5000, 6000, 8000, 10000, 10000, 10000];

export async function api<T = Record<string, unknown>>(path: string, payload: object = {}): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`/api/rooms${path}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch {
      setWaking(false);
      throw new Error("Can't reach the game — check your internet connection");
    }
    const data = await res.json().catch(() => ({ error: "Something went wrong" }));
    if (typeof data.serverNow === "number") clockOffset = data.serverNow - Date.now();
    // 503 + waking: the database is asleep. Wait and retry instead of failing.
    if (res.status === 503 && data.waking && attempt < WAKE_RETRY_DELAYS.length) {
      setWaking(true);
      await sleep(WAKE_RETRY_DELAYS[attempt]);
      continue;
    }
    setWaking(false);
    if (!res.ok)
      throw new Error(res.status === 503 ? "The game server is still waking up — try again in a minute" : (data.error ?? "Something went wrong"));
    return data as T;
  }
}

export const serverNow = () => Date.now() + clockOffset;
