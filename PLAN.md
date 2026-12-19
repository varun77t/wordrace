# Wordrace — plan

A 5-letter, 6-guess word game where up to 6 friends race on the **same hidden word** in a shared room.

## What we learned from Wordle (REA deep dive, NYT build observed 2026-12-01)

| Question | Observed |
|---|---|
| Where does the daily answer come from? | Client calls `GET /svc/wordle/v2/<YYYY-MM-DD>.json` using the player's **local** date (chunk `1804.*.js`, `wordle/api/SOLUTION_*` actions). |
| What does that return? | `{id, solution, print_date, days_since_launch, editor}` — e.g. 2024-01-01 → `editor: "Tracy Bennett"`. Answers are **hand-curated by an editor** and stored server-side. 2022 entries have no `editor` (old fixed list). |
| How are guesses validated? | A separate bundled list of ~14.9k five-letter strings. `isValid = guess === solution \|\| list.includes(guess)` → otherwise "Not in word list". Hard mode is a separate check. |
| Historical (public knowledge, not observed) | Original Wordle shipped ~2,315 curated answers in the JS and picked `answers[daysSince(2021-06-19)]`, which let people read ahead. The server endpoint fixed that. |

**Design we copy:** two lists — a small curated *answer* list (common everyday words, no function words like *which/there/whose/about*, no plurals, nothing obscure) and a large *valid guess* list (open-source ENABLE dictionary). The answer lives **only on the server**.

## Decisions
- Stack: **Next.js (App Router, TS) + Supabase** (Postgres + Realtime). Deploy on Vercel.
- Rooms: 6-char code (no ambiguous chars like 0/O/1/I), up to **6 players**, host starts each round, rematch picks a fresh word and keeps a running score.
- Race: host presses Start → server sets `start_at = now + 3.5s` → synced 3-2-1. **Points: tries + speed + hints, each out of 100: tries = 100·(7−n)/6, speed = 100·2^(−t/90s), hints = 100 − 50 per hint; unsolved = 0.** Most points wins, faster time breaks ties. Unsolved players ranked by best row. A player who runs out of guesses is shown the word immediately (only them). No opponent boards during play; results are shown when the round ends.
- Hints: 2 per round. **Hint 1 = synonym (unlocks on try 5), Hint 2 = meaning (unlocks on try 6)**. The results screen shows a 💡 for each hint used.
- Original name and palette; same grid + on-screen keyboard layout as the genre, plus extra animation (tile pop, flip reveal, row shake, win bounce, countdown, confetti).

## Security model
- `room_secrets` (answer) and `guesses` (letters) tables: RLS on, **no policies** → unreadable from the browser. Only API routes (service-role key) touch them.
- `rooms` and `players` tables: public read (for Realtime), no client writes. `players.rows` stores color patterns only.
- Every player gets a random token on join (stored hashed); API routes require it.
- Guess scoring, timing (`solved_at - start_at`), hint locking all computed server-side.

## Data model
- `rooms(code pk, host_player_id, status lobby|countdown|playing|finished, round, start_at, created_at)`
- `room_secrets(code pk→rooms, answer, round)`
- `players(id pk, room_code, name, token_hash, rows jsonb, status playing|solved|failed, solved_ms, hints_used, hints_locked, score, joined_at)`
- `guesses(id, room_code, player_id, round, idx, word, pattern)`

## API routes (`app/api/...`)
- `POST /rooms` create → `{code, playerId, token}`
- `POST /rooms/[code]/join`
- `POST /rooms/[code]/start` (host) — picks unused answer, resets players
- `POST /rooms/[code]/guess` — validate, score (duplicate-letter safe), update rows/status, finish round when all done
- `POST /rooms/[code]/hint` — returns next hint unless locked
- `GET  /rooms/[code]/me` — restore own letters/hints after refresh
- `POST /rooms/[code]/end` (host) — force-finish round

## Files
- `data/answers.json` — curated `{word, synonym, meaning}`; `data/valid.txt` — guess list
- `scripts/build-words.mjs` — validates answers (5 letters, in dictionary, hint text never contains the word)
- `lib/game.ts` scoring + ranking; `lib/supabase-*.ts`; `supabase/schema.sql`
- `app/page.tsx` (create/join), `app/room/[code]/page.tsx` (lobby → game → results)
- `components/` Board, Keyboard, Hints, Effects (countdown, confetti, clock)

## Verification
- Unit test scoring (`lib/game.ts`) incl. duplicate letters.
- Word list script passes.
- Two browser tabs: create room, join with code, start, play both to completion; confirm hints unlock only on tries 5 and 6, answer never in any client network response before round end.
