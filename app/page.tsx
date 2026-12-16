"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, lastName, saveSession } from "@/lib/client";
import { CODE_ALPHABET } from "@/lib/game";


export default function Home() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState<string[]>(Array(6).fill(""));
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const [error, setError] = useState("");
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  // eslint-disable-next-line react-hooks/set-state-in-effect -- read saved name after hydration
  useEffect(() => setName(lastName()), []);

  async function create() {
    setError("");
    setBusy("create");
    try {
      const r = await api<{ code: string; playerId: string; token: string }>("", { name });
      saveSession(r.code, { playerId: r.playerId, token: r.token, name: name.trim() });
      router.push(`/room/${r.code}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  async function join() {
    const c = code.join("");
    setError("");
    if (c.length !== 6) return setError("Room codes have 6 characters");
    setBusy("join");
    try {
      const r = await api<{ code: string; playerId: string; token: string }>(`/${c}/join`, { name });
      saveSession(r.code, { playerId: r.playerId, token: r.token, name: name.trim() });
      router.push(`/room/${r.code}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  function setBox(i: number, raw: string) {
    const chars = raw.toUpperCase().split("").filter((ch) => CODE_ALPHABET.includes(ch));
    if (!chars.length) {
      const next = [...code];
      next[i] = "";
      setCode(next);
      return;
    }
    const next = [...code];
    let j = i;
    for (const ch of chars) {
      if (j > 5) break;
      next[j++] = ch;
    }
    setCode(next);
    boxes.current[Math.min(j, 5)]?.focus();
  }

  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 20 }}>
      <div style={{ width: "min(420px, 100%)", display: "flex", flexDirection: "column", gap: 22 }}>
        <header style={{ textAlign: "center" }}>
          <Logo />
          <p className="muted" style={{ margin: "10px 0 0" }}>
            One hidden five-letter word. Six guesses. Up to six friends.
            <br />
            Fastest solve wins.
          </p>
        </header>

        <section className="card" style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
          <label className="muted" style={{ fontSize: 13, fontWeight: 600 }} htmlFor="name">
            Your name
          </label>
          <input
            id="name"
            className="field"
            maxLength={16}
            placeholder="e.g. Varun"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="nickname"
          />
          <button className="btn" onClick={create} disabled={!name.trim() || !!busy}>
            {busy === "create" ? "Creating…" : "Create a room"}
          </button>

          <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "4px 0" }}>
            <hr style={{ flex: 1, borderColor: "var(--border)", borderStyle: "solid", borderWidth: "1px 0 0" }} />
            <span className="muted" style={{ fontSize: 12 }}>or join with a code</span>
            <hr style={{ flex: 1, borderColor: "var(--border)", borderStyle: "solid", borderWidth: "1px 0 0" }} />
          </div>

          <div className="code-boxes">
            {code.map((ch, i) => (
              <input
                key={i}
                ref={(el) => {
                  boxes.current[i] = el;
                }}
                value={ch}
                inputMode="text"
                autoCapitalize="characters"
                aria-label={`Room code character ${i + 1}`}
                onChange={(e) => setBox(i, e.target.value.slice(-6))}
                onPaste={(e) => {
                  e.preventDefault();
                  setBox(0, e.clipboardData.getData("text"));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !code[i] && i > 0) boxes.current[i - 1]?.focus();
                  if (e.key === "Enter") join();
                }}
              />
            ))}
          </div>
          <button className="btn ghost" onClick={join} disabled={!name.trim() || code.join("").length !== 6 || !!busy}>
            {busy === "join" ? "Joining…" : "Join room"}
          </button>

          {error && (
            <div role="alert" style={{ color: "var(--danger)", fontSize: 14, textAlign: "center" }}>
              {error}
            </div>
          )}
        </section>

        <section className="muted" style={{ fontSize: 13, lineHeight: 1.6, textAlign: "center" }}>
          <b style={{ color: "var(--correct)" }}>Green</b> = right letter, right spot ·{" "}
          <b style={{ color: "var(--present)" }}>Amber</b> = in the word, wrong spot.
          <br />
          Points: 100 for a first-guess solve, then 85, 70, 55, 40, 25. Stuck? Hints unlock on tries 5 and 6 — but each one halves your points.
        </section>
      </div>
    </main>
  );
}

function Logo() {
  const word = "WORDRACE";
  return (
    <h1 className="display" style={{ margin: 0, display: "flex", justifyContent: "center", gap: 4 }} aria-label="Wordrace">
      {[...word].map((ch, i) => (
        <span
          key={i}
          className={`tile ${i < 4 ? "c" : i === 5 ? "p" : "a"} reveal`}
          style={{ ["--tile" as string]: "38px", animationDelay: `${i * 90}ms` }}
        >
          {ch}
        </span>
      ))}
    </h1>
  );
}
