/** A plain page for a studio website that can't be shown: no studio name, and nothing of StuPanel's own app. */
export function SitePlain({ title, text, children }: { title: string; text: string; children?: React.ReactNode }) {
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, background: "#F7F5F2", color: "#2A2622", fontFamily: "system-ui, -apple-system, Segoe UI, sans-serif", textAlign: "center" }}>
      <div style={{ maxWidth: 420 }}>
        <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="#8A8178" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ marginBottom: 18, display: "inline-block" }}>
          <circle cx="12" cy="12" r="9" /><path d="M8 12h8" />
        </svg>
        <h1 style={{ fontSize: 22, fontWeight: 600, margin: "0 0 10px" }}>{title}</h1>
        <p style={{ margin: 0, color: "#6B635B", lineHeight: 1.6 }}>{text}</p>
        {children}
      </div>
    </main>
  );
}
