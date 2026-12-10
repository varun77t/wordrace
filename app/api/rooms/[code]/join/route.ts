import { MAX_PLAYERS } from "@/lib/game";
import { body, check, cleanName, db, getRoom, handle, hashToken, HttpError, json, newToken, normalizeCode } from "@/lib/server/db";

type Ctx = { params: Promise<{ code: string }> };

// POST /api/rooms/:code/join  { name } -> { code, playerId, token }
export const POST = handle(async (req: Request, ctx: Ctx) => {
  const code = normalizeCode((await ctx.params).code);
  const { name: rawName } = await body<{ name: string }>(req);
  const name = cleanName(rawName);
  const room = await getRoom(code);

  const { data: players, error: listErr } = await db().from("players").select("id,name").eq("room_code", code);
  check(listErr);
  if ((players?.length ?? 0) >= MAX_PLAYERS) throw new HttpError(409, `Room is full (${MAX_PLAYERS} players max)`);
  if (players?.some((p) => p.name.toLowerCase() === name.toLowerCase()))
    throw new HttpError(409, "Someone in this room already has that name");

  const token = newToken();
  // Joining mid-round: watch this round, race from the next one.
  const status = "waiting";
  const { data: player, error } = await db()
    .from("players")
    .insert({ room_code: code, name, status })
    .select("id")
    .single();
  if (error) throw error;
  await db().from("player_tokens").insert({ player_id: player.id, token_hash: hashToken(token) });
  if (!room.host_player_id) await db().from("rooms").update({ host_player_id: player.id }).eq("code", code);

  return json({ code, playerId: player.id, token });
});
