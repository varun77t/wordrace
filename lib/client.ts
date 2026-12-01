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

export async function api<T = Record<string, unknown>>(path: string, payload: object = {}): Promise<T> {
  const res = await fetch(`/api/rooms${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({ error: "Network error" }));
  if (typeof data.serverNow === "number") clockOffset = data.serverNow - Date.now();
  if (!res.ok) throw new Error(data.error ?? "Something went wrong");
  return data as T;
}

export const serverNow = () => Date.now() + clockOffset;
