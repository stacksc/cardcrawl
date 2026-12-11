import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, ExternalLink, Handshake, Search, Sparkles } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ClearableInput } from "../components/ClearableInput";
import { LocateButton } from "../components/LocateButton";
import { ShowCard } from "../components/ShowCard";
import { api, dateRange, qs } from "../lib/api";

const free = (a: string | null) => !!a && /free/i.test(a);

const LOCATOR = "https://events.pokemon.com/EventLocator/?locale=en-us";
const sb = (c: string) => `https://serebii.net/playpokemon/2027/${c}regionalchampionships.shtml`;
// Dates and venues come from Serebii (a fan site); pokemon.com could not be read. North America Internationals left out: sources disagree on the city.
const CHAMPS = [
  { name: "Las Vegas Regional Championships", city: "Las Vegas, NV", venue: "Las Vegas Convention Center", from: "2026-12-04", to: "2026-12-06", url: sb("lasvegas") },
  { name: "Atlanta Regional Championships", city: "Atlanta, GA", venue: "Georgia World Congress Center", from: "2027-01-15", to: "2027-01-17", url: sb("atlanta") },
  { name: "Seattle Regional Championships", city: "Seattle, WA", venue: "Seattle Convention Center", from: "2027-02-06", to: "2027-02-07", url: sb("seattle") },
  { name: "San Antonio Regional Championships", city: "San Antonio, TX", venue: "Henry B. González Convention Center", from: "2027-02-27", to: "2027-02-28", url: sb("sanantonio") },
  { name: "Milwaukee Regional Championships", city: "Milwaukee, WI", venue: "Baird Center", from: "2027-04-16", to: "2027-04-18", url: sb("milwaukee") },
  { name: "San Diego Regional Championships", city: "San Diego, CA", venue: "San Diego Convention Center", from: "2027-05-28", to: "2027-05-30", url: sb("sandiego") },
];

const PRICE_LINKS = [
  { name: "PriceCharting", url: "https://www.pricecharting.com/", note: "What cards actually sold for, with price history." },
  { name: "TCGplayer", url: "https://www.tcgplayer.com/", note: "The big US marketplace price for singles and sealed." },
  { name: "Collectr", url: "https://getcollectr.com/", note: "Free app to scan and track your collection." },
];

const TIPS = [
  { icon: CheckCircle2, title: "Before you go", items: ["Bring your binder in a sleeve or toploader case, and keep it with you.", "Check prices on your phone first, so you know what a fair offer looks like.", "Bring small bills. Many tables are cash only.", "Look up the show: some charge admission, many are free."] },
  { icon: Handshake, title: "Trading fairly", items: ["Agree on a price source (like TCGplayer market) before you swap.", "Ask a parent or an adult you trust before a big trade.", "It's fine to say \"let me think about it\" and walk away.", "Trade in the open, near the tables, never off by yourself."] },
  { icon: AlertTriangle, title: "Spotting fakes", items: ["Fakes often look too shiny, feel too thin or bend too easily.", "Check the font, the energy symbols and the card back colour against one you know is real.", "A very rare card at a very low price is a warning sign.", "Buy valuable cards from dealers who offer returns, or graded cards in sealed slabs."] },
];

export function PokemonPage() {
  const [near, setNear] = useState(() => localStorage.getItem("near") ?? "");
  const [applied, setApplied] = useState(near);
  const [loc, setLoc] = useState<{ lat: number; lon: number } | null>(null);
  const [freeOnly, setFreeOnly] = useState(false);
  const q = useQuery({
    queryKey: ["pokemon", applied, loc],
    queryFn: ({ signal }) => api.search(qs({ category: "tcg", near: loc ? undefined : applied, lat: loc?.lat, lon: loc?.lon, radius: loc || applied ? 250 : undefined, sort: "date", limit: 60 }), signal),
  });
  const today = new Date().toISOString().slice(0, 10);
  const champs = CHAMPS.filter((c) => c.to >= today);
  const hits = (q.data?.hits ?? []).filter((s) => !freeOnly || free(s.admission));
  const go = (e: React.FormEvent) => { e.preventDefault(); setLoc(null); const v = near.trim(); if (v) localStorage.setItem("near", v); setApplied(v); };
  return (
    <div className="space-y-12">
      <section className="relative overflow-hidden rounded-3xl border border-amber-400/20 bg-gradient-to-br from-amber-500/20 via-zinc-900 to-cyan-500/20 px-6 pb-52 pt-12 sm:px-12 sm:py-16">
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-cyan-400/20 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-24 left-1/3 h-72 w-72 rounded-full bg-amber-400/20 blur-3xl" />
        <img src="/critter.svg" alt="" aria-hidden className="pointer-events-none absolute -right-4 bottom-[-24px] w-44 select-none drop-shadow-2xl sm:-right-10 sm:bottom-[-40px] sm:w-72 md:-right-6 md:w-96" />
        <div className="relative max-w-xl">
          <p className="flex items-center gap-2 text-sm font-medium uppercase tracking-widest text-amber-300"><Sparkles size={16} /> Pokémon &amp; trading card shows</p>
          <h1 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">Find Pokémon card shows near you</h1>
          <p className="mt-3 text-zinc-300">Trade, buy and show off your binder in person. Search by ZIP and see the next shows, with admission and table counts.</p>
          <form onSubmit={go} className="mt-6 flex max-w-md gap-2">
            <ClearableInput className="flex-1" value={near} onChange={setNear} onClear={() => { setNear(""); setApplied(""); setLoc(null); localStorage.removeItem("near"); }} placeholder="ZIP or City, ST" aria-label="ZIP or city" autoComplete="off" />
            <button className="btn whitespace-nowrap" type="submit"><Search size={16} /> Find</button>
          </form>
          <div className="mt-3"><LocateButton onLocated={(lat, lon) => { setLoc({ lat: Number(lat), lon: Number(lon) }); setNear("My location"); setApplied(""); }} /></div>
        </div>
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg font-semibold">{loc ? "Pokémon & TCG shows near you" : applied ? `Pokémon & TCG shows near ${applied}` : "Next Pokémon & TCG shows"}</h2>
          <label className="flex items-center gap-2 text-sm text-zinc-300"><input type="checkbox" checked={freeOnly} onChange={(e) => setFreeOnly(e.target.checked)} /> Free admission only</label>
        </div>
        {q.isLoading && <p className="text-zinc-400">Looking…</p>}
        {q.error && <p className="text-red-300">{(q.error as Error).message}</p>}
        {q.data && hits.length === 0 && <p className="text-zinc-400">{freeOnly ? "No free-admission shows listed here. Try turning the filter off." : "Nothing listed yet."} <Link className="text-amber-300" to="/search?category=tcg">Search all</Link>.</p>}
        {hits.length > 0 && <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{hits.slice(0, 12).map((s) => <ShowCard key={s.id} s={s} />)}</div>}
        {q.data && <p className="mt-3 text-right text-sm"><Link className="text-amber-300 hover:underline" to={`/search?category=tcg${loc ? `&lat=${loc.lat}&lon=${loc.lon}&radius=250` : applied ? `&near=${encodeURIComponent(applied)}&radius=250` : ""}`}>See all {q.data.total} on the map →</Link></p>}
      </section>

      <section className="rounded-2xl border border-cyan-400/30 bg-gradient-to-r from-cyan-500/15 to-violet-500/15 p-5 sm:p-6">
        <p className="text-sm font-medium uppercase tracking-widest text-cyan-300">Next set</p>
        <h2 className="mt-1 text-2xl font-bold">Mega Evolution: Flowing Fists</h2>
        <p className="mt-1 text-zinc-300">Releases <strong>Saturday, Feb 6, 2027</strong>. Prerelease tournaments begin <strong>Jan 23, 2027</strong> at participating independent stores.</p>
        <div className="mt-4 flex flex-wrap gap-3 text-sm">
          <a className="btn" href={LOCATOR} target="_blank" rel="noopener noreferrer">Find a prerelease near you <ExternalLink size={14} /></a>
          <a className="self-center text-cyan-200 hover:underline" href="https://press.pokemon.com/en/releases/MEDIA-ALERT-Z-Mega-Evolution-Pokemon-to-Debut-in-New-Pokemon-Trading-C" target="_blank" rel="noopener noreferrer">Official announcement →</a>
        </div>
        <p className="mt-3 text-sm text-zinc-500">Store prereleases are listed on Pokémon's own Event Locator, not here. Dates can change.</p>
      </section>

      {champs.length > 0 && (
        <section>
          <h2 className="mb-1 text-2xl font-bold">Pokémon championships in the US</h2>
          <p className="mb-4 text-zinc-400">Big tournaments in convention centers. Check with Play! Pokémon for spectator access and tickets. Dates and venues are from a fan site (Serebii), so confirm on the <a className="text-amber-300 hover:underline" href={LOCATOR} target="_blank" rel="noopener noreferrer">official locator</a>.</p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {champs.map((c) => (
              <a key={c.name} href={c.url} target="_blank" rel="noopener noreferrer" className="card card-hover block p-4">
                <span className="flex items-start justify-between gap-2 font-semibold">{c.name} <ExternalLink size={14} className="mt-1 shrink-0 text-zinc-500" /></span>
                <span className="mt-1 block text-sm text-amber-200">{dateRange(c.from, c.to)}</span>
                <span className="mt-0.5 block text-sm text-zinc-400">{c.venue} · {c.city}</span>
              </a>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-1 text-2xl font-bold">Show-day guide</h2>
        <p className="mb-4 text-zinc-400">Going to your first card show? A few things make it safer and more fun.</p>
        <div className="grid gap-4 md:grid-cols-3">
          {TIPS.map(({ icon: Icon, title, items }) => (
            <div key={title} className="card p-5">
              <h3 className="flex items-center gap-2 font-semibold text-amber-200"><Icon size={18} /> {title}</h3>
              <ul className="mt-3 space-y-2 text-sm text-zinc-300">{items.map((t) => <li key={t} className="flex gap-2"><span className="text-amber-400">•</span><span>{t}</span></li>)}</ul>
            </div>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-1 text-2xl font-bold">Check what a card is worth</h2>
        <p className="mb-4 text-zinc-400">CardCrawl doesn't track prices. These free sites do it well:</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {PRICE_LINKS.map((l) => (
            <a key={l.name} href={l.url} target="_blank" rel="noopener noreferrer" className="card card-hover block p-4">
              <span className="flex items-center justify-between font-semibold">{l.name} <ExternalLink size={14} className="text-zinc-500" /></span>
              <span className="mt-1 block text-sm text-zinc-400">{l.note}</span>
            </a>
          ))}
        </div>
        <p className="mt-6 text-sm text-zinc-500">CardCrawl is an independent fan project. It is not affiliated with or endorsed by The Pokémon Company, Nintendo or Game Freak. Pokémon is a trademark of its owners.</p>
      </section>
    </div>
  );
}
