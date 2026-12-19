"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { api, clearSession, lastName, loadSession, saveSession, serverNow, setWaking, supa, type Session } from "@/lib/client";
import {
  MAX_GUESSES,
  WORD_LENGTH,
  formatMs,
  rankPlayers,
  scoreParts,
  type PublicPlayer,
  type PublicRoom,
} from "@/lib/game";
import { VALID_WORDS } from "@/lib/valid-words";
import { Board, revealDuration, type GuessRow } from "@/components/Board";
import { Keyboard, letterStates } from "@/components/Keyboard";
import { Hints, type Hint } from "@/components/Hints";
import { Confetti, Countdown, RaceClock } from "@/components/Effects";

type Toast = { id: number; text: string };

export default function RoomClient() {
  const { code: rawCode } = useParams<{ code: string }>();
  const code = String(rawCode).toUpperCase();
  const router = useRouter();

  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [players, setPlayers] = useState<PublicPlayer[]>([]);
  const [missing, setMissing] = useState(false);

  const [guesses, setGuesses] = useState<GuessRow[]>([]);
  const [revealed, setRevealed] = useState(0); // rows whose flip has finished
  const [current, setCurrent] = useState("");
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const [winRow, setWinRow] = useState<number | null>(null);
  const [hints, setHints] = useState<Hint[]>([]);
  const [reveal, setReveal] = useState<Reveal | null>(null); // the word, once I'm out of guesses
  const [hintBusy, setHintBusy] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [countdownSeen, setCountdownSeen] = useState(0); // round number whose countdown finished
  const [confetti, setConfetti] = useState(0);
  const [hideResults, setHideResults] = useState(false);
  const loadedRound = useRef<number | null>(null);
  const [online, setOnline] = useState<Set<string>>(new Set()); // player ids with the room open right now
  const [departed, setDeparted] = useState<{ id: string; name: string }[]>([]); // left since this round ended
  const prevPlayers = useRef<PublicPlayer[] | null>(null);

  const toast = useCallback((text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 1900);
  }, []);

  // ---------- session ----------
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time sync from localStorage / new round reset
    setSession(loadSession(code));
    setReady(true);
  }, [code]);

  // ---------- live room state ----------
  const sessionRef = useRef<Session | null>(null);
  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  const refresh = useCallback(async () => {
    const asked = sessionRef.current?.playerId; // only trust a fetch that started after we had a session
    const [{ data: r, error: roomErr }, { data: ps, error: playersErr }] = await Promise.all([
      supa().from("rooms").select("*").eq("code", code).maybeSingle(),
      supa().from("players").select("*").eq("room_code", code).order("joined_at"),
    ]);
    // A failed read means the database is asleep or unreachable, not that the room is gone.
    // Show the waking banner and let the 5s poll / realtime retry.
    if (roomErr || playersErr) {
      setWaking(true);
      return;
    }
    setWaking(false);
    if (!r) {
      setMissing(true);
      return;
    }
    setRoom(r as PublicRoom);
    const next = (ps ?? []) as PublicPlayer[];
    // Anyone who vanished from the room since the last fetch has left (or was removed).
    const prev = prevPlayers.current;
    if (prev) {
      const gone = prev.filter((p) => !next.some((n) => n.id === p.id));
      if (gone.length) setDeparted((d) => [...d.filter((x) => !gone.some((g) => g.id === x.id)), ...gone.map((g) => ({ id: g.id, name: g.name }))]);
    }
    prevPlayers.current = next;
    setPlayers(next);
    // Our saved player no longer exists (left, or room was reset): ask to join again.
    if (asked && sessionRef.current?.playerId === asked && !(ps ?? []).some((p) => p.id === asked)) {
      clearSession(code);
      setSession(null);
    }
  }, [code]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial fetch; state is set after await
    refresh();
    const ch = supa()
      .channel(`room-${code}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `code=eq.${code}` }, () => refresh())
      .on("postgres_changes", { event: "*", schema: "public", table: "players", filter: `room_code=eq.${code}` }, () =>
        refresh()
      )
      .subscribe();
    const poll = setInterval(refresh, 5000); // safety net if realtime drops
    return () => {
      clearInterval(poll);
      supa().removeChannel(ch);
    };
  }, [code, refresh]);

  // ---------- presence: who has the room open right now ----------
  const myId = session?.playerId;
  useEffect(() => {
    if (!myId) return;
    const ch = supa().channel(`presence-${code}`, { config: { presence: { key: myId } } });
    ch.on("presence", { event: "sync" }, () => setOnline(new Set(Object.keys(ch.presenceState()))))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") void ch.track({ at: Date.now() });
      });
    return () => {
      supa().removeChannel(ch);
    };
  }, [code, myId]);

  const me = players.find((p) => p.id === session?.playerId) ?? null;

  // ---------- new round / restore after refresh ----------
  useEffect(() => {
    if (!room || !session || !me) return;
    if (loadedRound.current === room.round) return;
    loadedRound.current = room.round;
    setGuesses([]);
    setRevealed(0);
    setCurrent("");
    setWinRow(null);
    setHints([]);
    setReveal(null);
    setHideResults(false);
    setDeparted([]);
    if (room.round === 0) return;
    api<{ guesses: { word: string; pattern: string }[]; hints: Hint[]; round: number; reveal?: Reveal }>(`/${code}/me`, session)
      .then((r) => {
        if (r.round !== room.round) return;
        setGuesses(r.guesses);
        setRevealed(r.guesses.length);
        setHints(r.hints);
        if (r.reveal) setReveal(r.reveal);
        // Already past the countdown? don't replay it.
        if (room.start_at && serverNow() > Date.parse(room.start_at) + 500) setCountdownSeen(room.round);
      })
      .catch(() => {});
  }, [room, session, me, code]);

  // ---------- derived ----------
  const startAt = room?.start_at ? Date.parse(room.start_at) : 0;
  const playing = room?.status === "playing";
  const showCountdown = playing && me?.status === "playing" && countdownSeen !== room!.round && serverNow() < startAt + 700;
  const myDone = me?.status === "solved" || me?.status === "failed";
  const canType = playing && me?.status === "playing" && !showCountdown && !busy && serverNow() >= startAt;
  const isHost = !!me && room?.host_player_id === me.id;
  const keyStates = useMemo(() => letterStates(guesses.slice(0, revealed)), [guesses, revealed]);

  // ---------- input ----------
  const submit = useCallback(async () => {
    if (!session || !canType) return;
    const word = current;
    const bad = (msg: string) => {
      toast(msg);
      setShake(true);
      setTimeout(() => setShake(false), 520);
    };
    if (word.length < WORD_LENGTH) return bad("Not enough letters");
    if (!VALID_WORDS.has(word)) return bad("Not in word list");
    setBusy(true);
    try {
      const r = await api<{ pattern: string; status: string; solvedMs: number | null; reveal?: Reveal }>(`/${code}/guess`, {
        ...session,
        word,
      });
      const rowIndex = guesses.length;
      setGuesses((g) => [...g, { word, pattern: r.pattern, animate: true }]);
      setCurrent("");
      setTimeout(() => {
        setRevealed(rowIndex + 1);
        setBusy(false);
        if (r.status === "solved") {
          setWinRow(rowIndex);
          setConfetti((c) => c + 1);
          toast(["Genius!", "Brilliant!", "Splendid!", "Great!", "Nice!", "Phew!"][rowIndex] + `  ${formatMs(r.solvedMs)}`);
        } else if (r.status === "failed") {
          if (r.reveal) setReveal(r.reveal);
          toast("Out of guesses");
        }
      }, revealDuration());
    } catch (e) {
      setBusy(false);
      bad((e as Error).message);
    }
  }, [session, canType, current, code, guesses.length, toast]);

  const onKey = useCallback(
    (k: string) => {
      if (!canType) return;
      if (k === "enter") return void submit();
      if (k === "back") return setCurrent((c) => c.slice(0, -1));
      setCurrent((c) => (c.length < WORD_LENGTH ? c + k : c));
    },
    [canType, submit]
  );

  async function requestHint() {
    if (!session) return;
    setHintBusy(true);
    try {
      const r = await api<{ hints: Hint[] }>(`/${code}/hint`, session);
      setHints(r.hints);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setHintBusy(false);
    }
  }

  async function hostAction(path: "start" | "end") {
    if (!session) return;
    try {
      await api(`/${code}/${path}`, session);
      refresh();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  async function setMyReady(ready: boolean) {
    if (!session) return;
    try {
      await api(`/${code}/ready`, { ...session, ready });
      refresh();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  async function kick(targetId: string) {
    if (!session) return;
    try {
      await api(`/${code}/kick`, { ...session, targetId });
      refresh();
    } catch (e) {
      toast((e as Error).message);
    }
  }

  async function leave() {
    if (session) await api(`/${code}/leave`, session).catch(() => {});
    clearSession(code);
    router.push("/");
  }

  // ---------- render ----------
  if (missing)
    return (
      <Centered>
        <h2 className="display">Room {code} doesn&apos;t exist</h2>
        <p className="muted">It may have closed when everyone left.</p>
        <Link href="/" className="btn">
          Back home
        </Link>
      </Centered>
    );

  if (!ready || !room) return <Centered><p className="muted">Loading room…</p></Centered>;

  if (!session)
    return (
      <JoinInline
        code={code}
        onJoined={(s) => {
          setSession(s);
          refresh();
        }}
      />
    );

  const finished = room.status === "finished";
  const lobby = room.status === "lobby";

  return (
    <main style={{ minHeight: "100dvh", display: "flex", flexDirection: "column", alignItems: "center" }}>
      <TopBar code={code} round={room.round} onLeave={leave} right={playing && !showCountdown ? <RaceClock startAt={startAt} stopAt={me?.finished_at ? Date.parse(me.finished_at) : null} /> : null} />

      {lobby && <Lobby code={code} players={players} meId={me?.id ?? null} hostId={room.host_player_id} isHost={isHost} onStart={() => hostAction("start")} />}

      {!lobby && (
        <div style={{ flex: 1, width: "100%", maxWidth: 560, display: "flex", flexDirection: "column", alignItems: "center", gap: "var(--stack-gap)", padding: "10px 10px var(--pad-bottom)" }}>

          {me?.status === "waiting" ? (
            <div className="card" style={{ padding: 20, textAlign: "center", marginTop: 20 }}>
              <h3 className="display" style={{ margin: 0 }}>Round in progress</h3>
              <p className="muted">You&apos;ll race from the next round.</p>
            </div>
          ) : (
            <>
              <Board guesses={guesses} current={current} shake={shake} winRow={winRow} />
              {playing && !myDone && (
                <Hints
                  hints={hints}
                  guessesMade={revealed}
                  busy={hintBusy}
                  canUse={canType}
                  onUse={requestHint}
                />
              )}
              {playing && me?.status === "solved" && revealed === guesses.length && (
                <div className="muted" style={{ margin: 0, textAlign: "center" }}>
                  <p style={{ margin: 0 }}>
                    Solved in {formatMs(me.solved_ms)} on try {me.rows.length} for{" "}
                    <b style={{ color: "var(--wine)" }}>{scoreParts(me).total} points</b>. Waiting for the others.
                  </p>
                  <ScoreLine p={me} />
                </div>
              )}
              {playing && me?.status === "failed" && reveal && revealed === guesses.length && <AnswerReveal reveal={reveal} />}
              {/* Small flexible gap: keyboard sits just under the hints, not pinned to the bottom edge */}
              <div style={{ flex: 1, maxHeight: 24 }} />
              <Keyboard states={keyStates} onKey={onKey} disabled={!canType} />
            </>
          )}

          {playing && isHost && players.some((p) => p.status === "playing") && myDone && (
            <button className="btn small ghost" onClick={() => hostAction("end")}>
              End round now
            </button>
          )}
        </div>
      )}

      {showCountdown && <Countdown startAt={startAt} onDone={() => setCountdownSeen(room.round)} />}

      {finished && !hideResults && (
        <Results
          room={room}
          players={players}
          meId={me?.id ?? null}
          isHost={isHost}
          online={online}
          departed={departed}
          onNext={() => hostAction("start")}
          onReady={setMyReady}
          onKick={kick}
          onClose={() => setHideResults(true)}
        />
      )}
      {finished && hideResults && (
        <button className="btn small" style={{ position: "fixed", bottom: 20, right: 20 }} onClick={() => setHideResults(false)}>
          Results
        </button>
      )}

      {confetti > 0 && <Confetti key={confetti} />}

      <div className="toast-wrap" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            {t.text}
          </div>
        ))}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", textAlign: "center", padding: 20 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>{children}</div>
    </main>
  );
}

function TopBar({ code, round, onLeave, right }: { code: string; round: number; onLeave: () => void; right: React.ReactNode }) {
  return (
    <header style={{ width: "100%", padding: "12px 14px", display: "flex", alignItems: "center", gap: 12 }}>
      <Link href="/" className="display" style={{ fontSize: 22, textDecoration: "none" }}>
        Wordrace
      </Link>
      <span style={{ display: "flex", alignItems: "baseline", gap: 8, whiteSpace: "nowrap", overflow: "hidden" }}>
        <b className="display" style={{ fontSize: 15, background: "var(--navy)", color: "var(--block)", padding: "2px 7px", borderRadius: 7 }} aria-label={`Room ${code}`}>
          {code}
        </b>
        {round > 0 && <span className="muted hide-narrow" style={{ fontSize: 14 }}>Round {round}</span>}
      </span>
      <div style={{ flex: 1 }} />
      {right}
      <button className="btn small ghost" onClick={onLeave}>
        Leave
      </button>
    </header>
  );
}

function Lobby({
  code,
  players,
  meId,
  hostId,
  isHost,
  onStart,
}: {
  code: string;
  players: PublicPlayer[];
  meId: string | null;
  hostId: string | null;
  isHost: boolean;
  onStart: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${location.origin}/room/${code}`;
    try {
      if (navigator.share) await navigator.share({ title: "Join my Wordrace", text: `Room code ${code}`, url });
      else {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }
    } catch {}
  };
  return (
    <div style={{ width: "min(400px, 92vw)", display: "flex", flexDirection: "column", gap: 32, marginTop: 24 }}>
      <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <span style={{ fontWeight: 700 }}>Room code</span>
        <div style={{ display: "flex", gap: 6 }} aria-label={code}>
          {[...code].map((ch, i) => (
            <span key={i} className="tile filled" style={{ ["--tile" as string]: "min(52px, 13vw)", rotate: i % 2 ? "1.5deg" : "-1.5deg" }}>
              {ch}
            </span>
          ))}
        </div>
        <button className="btn small ghost" onClick={share} style={{ alignSelf: "flex-start" }}>
          {copied ? "Link copied" : "Copy invite link"}
        </button>
      </section>

      <section>
        <div style={{ fontWeight: 700, marginBottom: 12 }}>
          Players <span className="muted" style={{ fontWeight: 400 }}>{players.length} of 6</span>
        </div>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {players.map((p, i) => (
            <li key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, animation: `toast-in .3s ease ${i * 60}ms both` }}>
              <Avatar name={p.name} />
              <span style={{ fontWeight: 600 }}>{p.name}</span>
              {p.id === hostId && <span className="chip">Host</span>}
              {p.id === meId && <span className="muted" style={{ fontSize: 14 }}>you</span>}
            </li>
          ))}
        </ul>
      </section>

      {isHost ? (
        <button className="btn" onClick={onStart}>
          {players.length > 1 ? "Start the race" : "Start a practice round"}
        </button>
      ) : (
        <p className="muted" style={{ margin: 0 }}>The host starts the race once everyone is in.</p>
      )}
    </div>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span className="tile filled" style={{ ["--tile" as string]: "32px", ["--lift" as string]: "3px", fontSize: 18 }} aria-hidden>
      {name[0]?.toUpperCase()}
    </span>
  );
}

/** "50 tries + 71 speed + 100 no hints": the three parts of a solver's round score. */
function ScoreLine({ p }: { p: PublicPlayer }) {
  const s = scoreParts(p);
  return (
    <span className="muted" style={{ display: "block", fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
      {s.tries} tries + {s.speed} speed + {s.hints} hints
    </span>
  );
}

function Results({
  room,
  players,
  meId,
  isHost,
  online,
  departed,
  onNext,
  onReady,
  onKick,
  onClose,
}: {
  room: PublicRoom;
  players: PublicPlayer[];
  meId: string | null;
  isHost: boolean;
  online: Set<string>;
  departed: { id: string; name: string }[];
  onNext: () => void;
  onReady: (ready: boolean) => void;
  onKick: (id: string) => void;
  onClose: () => void;
}) {
  const others = players.filter((p) => p.id !== room.host_player_id);
  const waitingOn = others.filter((p) => !p.ready);
  const me = players.find((p) => p.id === meId);
  const ranked = rankPlayers(players);
  const winner = ranked[0]?.status === "solved" ? ranked[0] : null;
  const standings = [...players].sort((a, b) => b.score - a.score || b.wins - a.wins);
  return (
    <div className="overlay">
      <div className="card sheet">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 className="display" style={{ margin: 0 }}>
            {winner ? (winner.id === meId ? "You won! 🏆" : `${winner.name} wins!`) : "Nobody got it"}
          </h2>
          <button className="btn small ghost" onClick={onClose} aria-label="Close results">
            ✕
          </button>
        </div>

        <div style={{ display: "flex", justifyContent: "center", gap: 5, margin: "18px 0 8px" }}>
          {[...(room.revealed_answer ?? "?????")].map((ch, i) => (
            <span key={i} className="tile c reveal" style={{ animationDelay: `${i * 150}ms`, ["--tile" as string]: "50px" }}>
              {ch}
            </span>
          ))}
        </div>
        {room.revealed_meaning && (
          <p className="muted" style={{ textAlign: "center", margin: "0 0 18px", fontSize: 14 }}>
            {room.revealed_meaning}
            <br />
            Synonym: {room.revealed_synonym}
          </p>
        )}

        <h3 style={{ fontSize: 16, margin: "0 0 8px" }}>This round</h3>
        <ol style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {ranked.map((p, i) => (
            <li
              key={p.id}
              style={{
                display: "grid",
                gridTemplateColumns: "28px 1fr auto auto 48px",
                alignItems: "center",
                gap: 10,
                padding: "8px 10px",
                borderRadius: 10,
                background: p.id === meId ? "var(--surface-2)" : "transparent",
                animation: `toast-in .35s ease ${i * 90}ms both`,
              }}
            >
              <span className={`tile ${i === 0 && p.status === "solved" ? "p" : "filled"}`} style={{ ["--tile" as string]: "26px", ["--lift" as string]: "2px", fontSize: 16 }}>
                {i + 1}
              </span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: "block", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {p.name} {p.hints_used > 0 && <span title="hints used">{"💡".repeat(p.hints_used)}</span>}
                </span>
                {p.status === "solved" && <ScoreLine p={p} />}
              </span>
              <span className="muted" style={{ fontSize: 13 }}>
                {p.status === "solved" ? `${p.rows.length}/${MAX_GUESSES}` : "X/6"}
              </span>
              <span className="display" style={{ fontWeight: 700, color: p.status === "solved" ? "var(--correct)" : "var(--muted)" }}>
                {p.status === "solved" ? formatMs(p.solved_ms) : "—"}
              </span>
              <span
                className="display"
                style={{ fontWeight: 800, textAlign: "right", color: scoreParts(p).total > 0 ? "var(--text)" : "var(--muted)" }}
              >
                +{scoreParts(p).total}
              </span>
            </li>
          ))}
        </ol>

        <p className="muted" style={{ fontSize: 12, margin: "8px 0 0" }}>
          Each part is out of 100. Tries: fewer is better. Speed: halves every 90 seconds. Hints: each one costs 50.
        </p>

        {room.round > 1 || standings.some((p) => p.score > 0) ? (
          <>
            <h3 style={{ fontSize: 16, margin: "24px 0 8px" }}>Scoreboard</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
              {standings.map((p) => (
                <div key={p.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
                  <span>{p.name}</span>
                  <span className="muted">
                    {p.score} pts, {p.wins} {p.wins === 1 ? "win" : "wins"}
                  </span>
                </div>
              ))}
            </div>
          </>
        ) : null}

        <h3 style={{ fontSize: 16, margin: "24px 0 8px" }}>Next round</h3>
        <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          {players.map((p) => {
            const host = p.id === room.host_player_id;
            const isOnline = online.has(p.id) || p.id === meId;
            return (
              <li key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {p.name}
                  {p.id === meId && <span className="muted"> (you)</span>}
                </span>
                {host ? (
                  <span className="chip">Host</span>
                ) : p.ready ? (
                  <span className="chip ok">✓ Ready</span>
                ) : !isOnline ? (
                  <span className="chip warn">Offline</span>
                ) : (
                  <span className="chip">Not ready</span>
                )}
                {isHost && !host && !isOnline && !p.ready && (
                  <button className="btn small ghost" style={{ height: 28, padding: "0 10px", fontSize: 12 }} onClick={() => onKick(p.id)}>
                    Remove
                  </button>
                )}
              </li>
            );
          })}
          {departed.map((d) => (
            <li key={d.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
              <span className="muted" style={{ flex: 1, textDecoration: "line-through" }}>{d.name}</span>
              <span className="chip warn">Left the room</span>
            </li>
          ))}
        </ul>

        <div style={{ marginTop: 20, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
          {isHost ? (
            <>
              <button className="btn" onClick={onNext} disabled={waitingOn.length > 0}>
                {waitingOn.length === 0
                  ? "Next round"
                  : waitingOn.length === 1
                    ? `Waiting for ${waitingOn[0].name}…`
                    : `Waiting for ${waitingOn.length} players…`}
              </button>
              {waitingOn.length > 0 && (
                <span className="muted" style={{ fontSize: 12 }}>Starts once everyone taps Ready</span>
              )}
            </>
          ) : me?.ready ? (
            <>
              <button className="btn ghost" onClick={() => onReady(false)}>
                Ready. Tap to undo
              </button>
              <span className="muted" style={{ fontSize: 12 }}>Waiting for the host to start the next round…</span>
            </>
          ) : (
            <button className="btn" onClick={() => onReady(true)}>
              I&apos;m ready for the next word
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function JoinInline({ code, onJoined }: { code: string; onJoined: (s: Session) => void }) {
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- read saved name after hydration
  useEffect(() => setName(lastName()), []);
  async function join() {
    setBusy(true);
    setErr("");
    try {
      const r = await api<{ playerId: string; token: string }>(`/${code}/join`, { name });
      const s = { playerId: r.playerId, token: r.token, name: name.trim() };
      saveSession(code, s);
      onJoined(s);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <Centered>
      <h2 className="display" style={{ margin: 0 }}>
        Join room {code}
      </h2>
      <div className="card" style={{ padding: 18, width: "min(360px, 92vw)", display: "flex", flexDirection: "column", gap: 12 }}>
        <input
          className="field"
          placeholder="Your name"
          maxLength={16}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && name.trim() && join()}
          autoFocus
        />
        <button className="btn" onClick={join} disabled={!name.trim() || busy}>
          {busy ? "Joining…" : "Join"}
        </button>
        {err && <div style={{ color: "var(--danger)", fontSize: 14 }}>{err}</div>}
      </div>
    </Centered>
  );
}

type Reveal = { word: string; synonym: string | null; meaning: string | null };

/** Shown to a player who ran out of guesses, straight away, while others keep racing. */
function AnswerReveal({ reveal }: { reveal: Reveal }) {
  return (
    <div className="card" style={{ padding: "12px 16px", textAlign: "center", width: "min(360px, 100%)" }} role="status">
      <div className="muted" style={{ fontSize: 15 }}>
        Out of guesses. The word was
      </div>
      <div style={{ display: "flex", justifyContent: "center", gap: 5, margin: "10px 0 8px" }}>
        {[...reveal.word].map((ch, i) => (
          <span key={i} className="tile c reveal" style={{ animationDelay: `${i * 140}ms`, ["--tile" as string]: "42px" }}>
            {ch}
          </span>
        ))}
      </div>
      {reveal.meaning && (
        <div className="muted" style={{ fontSize: 13 }}>
          <i>{reveal.meaning}</i>
        </div>
      )}
      <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Waiting for the others to finish…</div>
    </div>
  );
}
