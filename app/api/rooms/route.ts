import { body, cleanName, db, DbUnavailable, handle, hashToken, isDbDown, json, newRoomCode, newToken } from "@/lib/server/db";

// POST /api/rooms  { name } -> { code, playerId, token }
export const POST = handle(async (req: Request) => {
  const { name: rawName } = await body<{ name: string }>(req);
  const name = cleanName(rawName);

  let code = "";
  for (let attempt = 0; attempt < 5; attempt++) {
    code = newRoomCode();
    const { error } = await db().from("rooms").insert({ code });
    if (!error) break;
    if (isDbDown(error)) throw new DbUnavailable();
    if (attempt === 4) throw error; // otherwise a code collision: try another
  }

  const token = newToken();
  const { data: player, error } = await db()
    .from("players")
    .insert({ room_code: code, name })
    .select("id")
    .single();
  if (error) throw error;
  await db().from("player_tokens").insert({ player_id: player.id, token_hash: hashToken(token) });
  await db().from("rooms").update({ host_player_id: player.id }).eq("code", code);

  return json({ code, playerId: player.id, token });
});
