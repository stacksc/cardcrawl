import { LocateFixed } from "lucide-react";
import { useState } from "react";

/** "Use my location": asks the browser for coordinates and hands them back; shows a message if that fails. */
export function LocateButton({ onLocated, className = "" }: { onLocated: (lat: string, lon: string) => void; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const locate = () => {
    setError("");
    if (!navigator.geolocation) return setError("Your browser can't share its location.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => { setBusy(false); onLocated(pos.coords.latitude.toFixed(4), pos.coords.longitude.toFixed(4)); },
      () => { setBusy(false); setError("Couldn't get your location. Type a ZIP or city instead."); },
      { timeout: 10_000 },
    );
  };
  return (
    <span className={className}>
      <button type="button" onClick={locate} disabled={busy} className="inline-flex items-center gap-1.5 text-sm leading-none text-amber-300 hover:underline disabled:opacity-60">
        <LocateFixed size={14} className="shrink-0" /> <span>{busy ? "Locating…" : "Use my location"}</span>
      </button>
      {error && <span role="alert" className="ml-3 text-sm text-amber-200">{error}</span>}
    </span>
  );
}
