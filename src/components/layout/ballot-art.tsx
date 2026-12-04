/** Decorative static ballot slip used on the auth screens. */
export function BallotArt() {
  const rows = [
    { name: "Priya Raman", party: "Green Quad", color: "#2fd8b4", checked: true },
    { name: "Tomás Okafor", party: "Library First", color: "#ffc247", checked: false },
    { name: "Mei Lin", party: "Independent", color: "#ff8a87", checked: false },
  ];
  return (
    <div className="mx-auto w-full max-w-sm -rotate-3 rounded-2xl bg-white/95 p-5 text-[#16123a] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.6)]">
      <div className="flex items-baseline justify-between">
        <p className="font-display text-2xl font-extrabold">Student Council 2026</p>
        <p className="text-xs font-semibold text-[#5a557c]">Mark one</p>
      </div>
      <div className="perforation my-4" />
      <ul className="space-y-3">
        {rows.map((r) => (
          <li key={r.name} className="flex items-center gap-3">
            <span className="h-9 w-1.5 rounded-full" style={{ background: r.color }} />
            <span className="flex-1">
              <span className="block font-semibold">{r.name}</span>
              <span className="block text-xs text-[#5a557c]">{r.party}</span>
            </span>
            <span className="flex size-8 items-center justify-center rounded-md border-2 border-[#16123a]/80">
              {r.checked ? (
                <svg viewBox="0 0 24 24" className="size-6">
                  <path d="M5 5l14 14M19 5L5 19" stroke="#5b2ee6" strokeWidth="3.4" strokeLinecap="round" />
                </svg>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
