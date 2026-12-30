import { Crosshair, House, Radar, Trophy } from "lucide-react";

export function DeltaTabIcon({ page }: { page: string }) {
  if (page === "today") return <House size={23} aria-hidden />;
  if (page === "challenge") return <Trophy size={23} aria-hidden />;
  if (page === "atlas") return <Radar size={23} aria-hidden />;
  if (page === "practice") return <Crosshair size={23} aria-hidden />;
  return (
    <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      {page === "points" ? (
        <>
          <path d="M3 5h5l2 2h11v13H3z" fill="currentColor" fillOpacity=".14" />
          <path d="M12 4h7M7 11h10M7 15h6" />
        </>
      ) : (
        <>
          <path d="M4 11V9a8 7 0 0 1 16 0v2M4 11H2v5h3m15-5h2v5h-3M6 15l1 4 5 3 5-3 1-4M10 3v3m4-3v3" />
          <path d="M5 10h14l-1 5h-4l-2-2-2 2H6z" fill="currentColor" fillOpacity=".35" />
        </>
      )}
    </svg>
  );
}
