import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { api } from "../lib/api";

const MORE = [
  { group: "Estate and collectibles auctions", note: "Thousands of local auctions. These sites don't offer a public feed, so we link to them instead of copying them.", links: [
    ["AuctionZip", "https://www.auctionzip.com"], ["EstateSales.net", "https://www.estatesales.net"], ["LiveAuctioneers", "https://www.liveauctioneers.com"],
    ["Invaluable", "https://www.invaluable.com"], ["HiBid", "https://hibid.com"], ["Proxibid", "https://www.proxibid.com"]] },
  { group: "Government & police auctions", note: "Mostly online, and mostly vehicles and equipment, with the odd coin or jewelry lot. We link to them instead of listing them.", links: [
    ["GovDeals", "https://www.govdeals.com"], ["PropertyRoom", "https://www.propertyroom.com"], ["GSA Auctions", "https://gsaauctions.gov"], ["US Marshals Service", "https://www.usmarshals.gov"]] },
  { group: "Other show calendars", note: "Independent calendars worth checking too. CardCrawl does not copy from them.", links: [
    ["The Card Shop Finder", "https://thecardshopfinder.com/events"], ["Sports Card Investor", "https://sportscardinvestor.com/card-shows"],
    ["Sports Collectors Digest", "https://sportscollectorsdigest.com/show-calendar"], ["Cardboard Connection", "https://www.cardboardconnection.com"]] },
];

export function SourcesPage() {
  const q = useQuery({ queryKey: ["sources"], queryFn: api.sources });
  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <header>
        <h1 className="text-3xl font-bold tracking-tight">Sources</h1>
        <p className="mt-2 text-zinc-400">Every listing here was checked against the organizer's or auctioneer's own page, not copied from another calendar. Dates change, so each listing links back to its source: confirm before you go.</p>
      </header>
      <section>
        <h2 className="mb-3 text-lg font-semibold">Where our listings come from</h2>
        {q.isLoading && <p className="text-zinc-400">Loading…</p>}
        <ul className="divide-y divide-slate-800 rounded-xl border border-slate-700/50 bg-slate-900/50">
          {q.data?.map((s) => (
            <li key={s.host} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
              <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="flex min-w-0 items-center gap-1.5 text-amber-200 hover:underline">
                <span className="truncate">{s.name}</span><ExternalLink size={12} className="shrink-0" />
              </a>
              <span className="shrink-0 text-xs text-zinc-500">{s.host} · {s.listings} listing{s.listings === 1 ? "" : "s"}{s.last_verified ? ` · checked ${s.last_verified}` : ""}</span>
            </li>
          ))}
        </ul>
      </section>
      {MORE.map((g) => (
        <section key={g.group}>
          <h2 className="text-lg font-semibold">{g.group}</h2>
          <p className="mb-3 text-sm text-zinc-400">{g.note}</p>
          <div className="flex flex-wrap gap-2">
            {g.links.map(([n, u]) => (
              <a key={u} href={u} target="_blank" rel="noopener noreferrer nofollow" className="chip !px-3 !py-1.5 hover:border-amber-400 hover:text-amber-200">{n} <ExternalLink size={11} className="ml-1" /></a>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
