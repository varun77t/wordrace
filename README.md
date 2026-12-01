# Wordrace

Race your friends to the same hidden five-letter word. Six guesses, up to six players, fastest solve wins.

- Share a 6-character room code; the host starts each round with a synced 3-2-1 countdown.
- Two hints per round, locked until you're stuck: **hint 1 (a synonym) unlocks on your 5th try, hint 2 (the meaning) on your 6th**. Once you've found 2 green letters, any unused hints are gone.
- Results show everyone's time, guesses and hints used, plus a running scoreboard across rounds.
- Between rounds every player taps **Ready**; the host sees who is ready, offline or has left, and can start the next word once everyone is ready (or remove someone who went offline).

## How words are chosen

Like the original genre, there are two lists:

- `data/answers-*.txt` — ~780 hand-picked, commonly spoken words (no function words like *which/there/whose*, no plurals, nothing obscure), each with a synonym and a meaning. Built into `lib/server/answers.json`, which is **server-only**.
- `data/valid.txt` — the public-domain ENABLE dictionary (5-letter words), used to accept guesses.

The answer only ever lives on the server; browsers see color patterns, never letters or the word, until the round ends.

## Stack

Next.js (App Router) + Supabase (Postgres + Realtime). Schema: `supabase/schema.sql`.

## Run locally

```bash
cp .env.example .env.local   # fill in your Supabase URL, publishable key and secret key
npm install
npm run dev
```

## Scripts

- `npm run words` — validate and rebuild the word lists after editing `data/answers-*.txt`
- `npm test` — scoring / ranking tests
