"use client";

/** Last resort when the root layout itself fails. Renders its own document, so styles are inline. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#16123a",
          color: "#fbf8ff",
          textAlign: "center",
          padding: 24,
        }}
      >
        <title>Something went wrong · Inkmark</title>
        <main>
          <h1 style={{ fontSize: 40, margin: "0 0 8px" }}>Ink smudge.</h1>
          <p style={{ opacity: 0.8, margin: "0 0 24px" }}>Something went wrong loading Inkmark.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              background: "#6b3bff",
              color: "#fff",
              border: 0,
              borderRadius: 12,
              padding: "12px 24px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
