import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ExternalLink, MapPin, Ticket } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { MapView } from "../components/MapView";
import { api, CATEGORY_LABELS, dateRange } from "../lib/api";

export function ShowPage() {
  const { id = "" } = useParams();
  const q = useQuery({ queryKey: ["show", id], queryFn: () => api.show(id) });
  if (q.isLoading) return <p className="text-zinc-400">Loading…</p>;
  if (q.error || !q.data) return <p className="text-zinc-400">Show not found. <Link className="text-amber-300" to="/search">Find shows</Link></p>;
  const s = q.data;
  const addr = [s.address, `${s.city}, ${s.state_abbrev} ${s.zip}`].filter(Boolean).join(", ");
  return (
    <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
      <article className="space-y-4">
        <Link to="/search" className="text-sm text-amber-300 hover:underline">← All shows</Link>
        {s.event_type === "auction" && <span className="rounded-full bg-cyan-500/20 px-2 py-0.5 text-xs font-medium text-cyan-200">Auction</span>}
        <h1 className="text-3xl font-bold tracking-tight">{s.name}</h1>
        {s.event_status !== "scheduled" && <p className="rounded bg-red-500/15 p-2 text-sm font-semibold uppercase text-red-300">{s.event_status}</p>}
        <ul className="space-y-2 text-zinc-300">
          <li className="flex gap-2"><CalendarDays size={18} className="mt-0.5 text-amber-400" /> {dateRange(s.start_date, s.end_date)}</li>
          <li className="flex gap-2"><MapPin size={18} className="mt-0.5 text-amber-400" /> <span>{s.venue && <b>{s.venue}<br /></b>}{addr}</span></li>
          {s.admission && <li className="flex gap-2"><Ticket size={18} className="mt-0.5 text-amber-400" /> Admission: {s.admission}</li>}
          {s.table_count && <li className="pl-7">About {s.table_count.toLocaleString()} tables</li>}
        </ul>
        <div className="flex flex-wrap gap-1.5">{s.categories.map((c) => <span key={c} className="chip">{CATEGORY_LABELS[c] ?? c}</span>)}</div>
        {s.description && <p className="text-zinc-300">{s.description}</p>}
        {s.organizer && <p className="text-sm text-zinc-400">Organizer: {s.organizer}</p>}
        {s.url && <a className="btn" href={s.url} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink size={16} /> Organizer's page</a>}
        <p className="text-xs text-zinc-500">{s.last_verified ? `Last verified ${s.last_verified}.` : "Not yet verified."} Always confirm with the organizer.</p>
      </article>
      <MapView className="h-80 lg:h-[420px]" places={[s]} />
    </div>
  );
}
