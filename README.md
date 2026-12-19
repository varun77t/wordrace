# Wordrace

Race your friends to the same hidden five-letter word. Six guesses, up to six players.

- Share a 6-character room code; the host starts each round with a synced 3-2-1 countdown.
- Two hints per round, locked until you're stuck: **hint 1 (a synonym) unlocks on your 5th try, hint 2 (the meaning) on your 6th**.
- **Points:** a solve scores three equally weighted parts, each out of 100, added together (max 300):
  - **Tries** = 100 × (7 − n) / 6 for solving on try n: 100 / 83 / 67 / 50 / 33 / 17.
  - **Speed** = 100 × 2^(−t / 90 s), so it halves every 90 seconds after "Go" (30 s = 79, 1 min = 63, 3 min = 25). Time is measured on the server.
  - **Hints** = 100 − 50 per hint used.

  Not solving scores 0. Most points wins the round; the faster solve breaks ties. Points add up on a scoreboard across rounds.
- Run out of guesses and you see the word straight away, while everyone else keeps racing.
- Results show everyone's guesses, time, hints used and points.
- Between rounds every player taps **Ready**; the host sees who is ready, offline or has left, and can start the next word once everyone is ready (or remove someone who went offline).

## How words are chosen

Like the original genre, there are two lists:

- `data/answers-*.txt` — ~780 hand-picked, commonly spoken words (no function words like *which/there/whose*, no plurals, nothing obscure), each with a synonym and a meaning. Built into `lib/server/answers.json`, which is **server-only**.
- `data/valid.txt` — the public-domain ENABLE dictionary (5-letter words), used to accept guesses.

The answer only ever lives on the server; browsers see color patterns, never letters or the word, until the round ends.

## Stack

Next.js (App Router) + Supabase (Postgres + Realtime). Schema: `supabase/schema.sql`.

## Staying awake

Free Supabase projects pause after about a week without use. A daily Vercel schedule (`db-keepalive` in `vercel.json`) calls `/api/keepalive`, which does one tiny database read so the project never sleeps. The route only answers requests carrying `CRON_SECRET`, which Vercel sends automatically.

If the database is asleep anyway, the server answers `503 { waking: true }` and the app retries for up to about a minute behind a "Waking up the game server…" banner instead of showing an error.

## Run locally

```bash
cp .env.example .env.local   # fill in your Supabase URL, publishable key, secret key and a random CRON_SECRET
npm install
npm run dev
```

## Scripts

- `npm run words` — validate and rebuild the word lists after editing `data/answers-*.txt`
- `npm test` — scoring / ranking tests
