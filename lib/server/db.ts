import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createHash, randomBytes } from "node:crypto";
import { CODE_ALPHABET, CODE_RE, type PublicPlayer, type PublicRoom } from "@/lib/game";

let admin: SupabaseClient | null = null;

/** Service-role client. Bypasses RLS — server only. */
export function db(): SupabaseClient {
  if (admin) return admin;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SECRET_KEY");
  admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

/** The database is asleep (free Supabase projects pause after ~a week idle) or unreachable. */
export class DbUnavailable extends Error {
  constructor() {
    super("The game server is waking up — trying again…");
  }
}

// Signatures of an unreachable/hibernating database, as opposed to a normal query error.
const DB_DOWN_RE =
  /<!DOCTYPE|<html|fetch failed|ECONNRE|ETIMEDOUT|EAI_AGAIN|socket hang up|network error|timed? ?out|hibernat|Bad Gateway|Service Unavailable|Gateway Time/i;

export function isDbDown(e: unknown): boolean {
  if (e instanceof DbUnavailable) return true;
  if (!e || typeof e !== "object") return false;
  const err = e as { message?: unknown; details?: unknown; cause?: unknown };
  return DB_DOWN_RE.test(`${err.message ?? ""} ${err.details ?? ""} ${err.cause ?? ""}`);
}

/** Throws if a Supabase result carries an error, flagging outages as DbUnavailable. */
export function check(error: unknown) {
  if (!error) return;
  if (isDbDown(error)) throw new DbUnavailable();
  throw error;
}

export function json(data: unknown, status = 200) {
  return Response.json({ ...(data as object), serverNow: Date.now() }, { status });
}

/** Wraps a route handler: converts thrown HttpErrors into JSON responses. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      if (isDbDown(e)) {
        console.warn("database unavailable (waking up?)");
        return json({ error: new DbUnavailable().message, waking: true }, 503);
      }
      console.error(e);
      return json({ error: "Something went wrong" }, 500);
    }
  };
}

export async function body<T>(req: Request): Promise<Partial<T>> {
  try {
    return (await req.json()) as Partial<T>;
  } catch {
    return {};
  }
}

export function newToken(): string {
  return randomBytes(24).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function newRoomCode(): string {
  const bytes = randomBytes(6);
  return [...bytes].map((b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join("");
}

export function normalizeCode(raw: string): string {
  const code = raw.toUpperCase();
  if (!CODE_RE.test(code)) throw new HttpError(400, "That room code doesn't look right");
  return code;
}

export function cleanName(raw: unknown): string {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim().slice(0, 16);
  if (!name) throw new HttpError(400, "Pick a name first");
  return name;
}

export interface Ctx {
  me: PlayerRow;
  room: RoomRow;
  answer: string | null;
  secretRound: number | null;
}
// Row shapes mirror supabase/schema.sql.
export type PlayerRow = PublicPlayer;
export type RoomRow = PublicRoom;

/**
 * Authenticates the caller and loads everything a route needs in ONE parallel round-trip:
 * token hash, player row, room row and (optionally) the secret answer.
 */
export async function loadContext(
  code: string,
  playerId: unknown,
  token: unknown,
  opts: { secret?: boolean } = {}
): Promise<Ctx> {
  if (typeof playerId !== "string" || typeof token !== "string" || !/^[0-9a-f-]{36}$/i.test(playerId))
    throw new HttpError(401, "Not in this room");
  const [tok, player, room, secret] = await Promise.all([
    db().from("player_tokens").select("token_hash").eq("player_id", playerId).maybeSingle(),
    db().from("players").select("*").eq("id", playerId).eq("room_code", code).maybeSingle(),
    db().from("rooms").select("*").eq("code", code).maybeSingle(),
    opts.secret ? db().from("room_secrets").select("answer,round").eq("code", code).maybeSingle() : null,
  ]);
  check(tok.error);
  check(player.error);
  check(room.error);
  check(secret?.error);
  if (!room.data) throw new HttpError(404, "Room not found");
  if (!tok.data || tok.data.token_hash !== hashToken(token) || !player.data) throw new HttpError(401, "Not in this room");
  return {
    me: player.data as PlayerRow,
    room: room.data as RoomRow,
    answer: secret?.data?.answer ?? null,
    secretRound: secret?.data?.round ?? null,
  };
}

export async function getRoom(code: string) {
  const { data: room, error } = await db().from("rooms").select("*").eq("code", code).maybeSingle();
  check(error);
  if (!room) throw new HttpError(404, "Room not found");
  return room as RoomRow;
}
