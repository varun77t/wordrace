import { Suspense } from "react";
import RoomClient from "./RoomClient";

export default function RoomPage() {
  return (
    <Suspense
      fallback={
        <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center" }}>
          <p className="muted">Loading room…</p>
        </main>
      }
    >
      <RoomClient />
    </Suspense>
  );
}
