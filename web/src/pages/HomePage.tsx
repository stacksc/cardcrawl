import { useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShowCard } from "../components/ShowCard";
import { api, dateRange } from "../lib/api";

export function HomePage() {
  const nav = useNavigate();
  const [near, setNear] = useState(() => localStorage.getItem("near") ?? "");
  const [applied, setApplied] = useState(near);
  const stats = useQuery({ queryKey: ["stats"], queryFn: api.stats });
  const wk = useQuery({ queryKey: ["weekend", applied], queryFn: () => api.weekend(applied), enabled: !!applied });
  const go = (e: React.FormEvent) => {
    e.preventDefault();
    const v = near.trim();
    if (!v) return nav("/search");
    localStorage.setItem("near", v);
    setApplied(v);
  };
  return (
    <div className="space-y-10">
      <section className="pt-6 text-center">
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">Find card shows and auctions near you</h1>
        <p className="mx-auto mt-3 max-w-xl text-zinc-400">Sports cards, Pokémon and TCG, comics, coins and memorabilia. Search by ZIP, radius, state and date.</p>
        <form onSubmit={go} className="mx-auto mt-6 flex max-w-md gap-2">
          <input className="input" value={near} onChange={(e) => setNear(e.target.value)} placeholder="ZIP or City, ST" aria-label="ZIP or city" />
          <button className="btn" type="submit"><Search size={16} /> This weekend</button>
        </form>
        {stats.data && <p className="mt-3 text-xs text-zinc-500">{stats.data.upcoming.toLocaleString()} upcoming shows and auctions in {stats.data.states} states</p>}
      </section>
      {applied && (
        <section aria-live="polite">
          {wk.isLoading && <p className="text-zinc-400">Looking…</p>}
          {wk.error && <p className="text-red-300">{(wk.error as Error).message}</p>}
          {wk.data && (
            <>
              <div className="mb-3 flex items-end justify-between">
                <h2 className="text-lg font-semibold">This weekend near {wk.data.center.label} <span className="text-sm font-normal text-zinc-500">{dateRange(wk.data.from, wk.data.to)}</span></h2>
                <Link className="text-sm text-amber-300 hover:underline" to={`/search?near=${encodeURIComponent(applied)}`}>All upcoming →</Link>
              </div>
              {wk.data.hits.length === 0
                ? <p className="text-zinc-400">No shows within 100 miles this weekend. <Link className="text-amber-300" to={`/search?near=${encodeURIComponent(applied)}&radius=250`}>Widen the search</Link>.</p>
                : <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{wk.data.hits.map((s) => <ShowCard key={s.id} s={s} />)}</div>}
            </>
          )}
        </section>
      )}
    </div>
  );
}
