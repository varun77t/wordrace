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
    <main style={{ minHeight: "100dvh", display: "flex", justifyContent: "center", padding: "clamp(28px, 9vh, 96px) 22px 40px" }}>
      <div style={{ width: "min(400px, 100%)", display: "flex", flexDirection: "column", gap: 40 }}>
        <Logo />

        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label htmlFor="name" style={{ fontWeight: 700 }}>
            Your name
          </label>
          <input
            id="name"
            className="field"
            maxLength={16}
            placeholder="What friends call you"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && name.trim() && !busy && create()}
            autoComplete="nickname"
          />
          <button className="btn" onClick={create} disabled={!name.trim() || !!busy} style={{ marginTop: 6 }}>
            {busy === "create" ? "Creating room…" : "Create a room"}
          </button>
        </section>

        <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <span id="code-label" style={{ fontWeight: 700 }}>
            Have a room code?
          </span>
          <div className="code-boxes" role="group" aria-labelledby="code-label">
            {code.map((ch, i) => (
              <input
                key={i}
                ref={(el) => {
                  boxes.current[i] = el;
                }}
                value={ch}
                placeholder=" "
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
            {busy === "join" ? "Joining…" : "Join"}
          </button>
          {!name.trim() && code.join("").length === 6 && (
            <span className="muted" style={{ fontSize: 14 }}>Add your name above to join.</span>
          )}
        </section>

        {error && (
          <div role="alert" style={{ color: "var(--ink)", background: "var(--alert)", padding: "10px 14px", borderRadius: 12, fontWeight: 600 }}>
            {error}
          </div>
        )}
      </div>
    </main>
  );
}

/** Two rows of tossed letter blocks. The one loud element on the page. */
function Logo() {
  return (
    <h1 className="logo" aria-label="Wordrace">
      {["WORD", "RACE"].map((part) => (
        <span key={part} className="logo-row" aria-hidden>
          {[...part].map((ch, i) => (
            <span key={i} className="tile filled">
              {ch}
            </span>
          ))}
        </span>
      ))}
    </h1>
  );
}
