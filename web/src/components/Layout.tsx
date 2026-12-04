import { Layers } from "lucide-react";
import { Link, NavLink, Outlet } from "react-router-dom";

const nav = ({ isActive }: { isActive: boolean }) => `transition hover:text-white ${isActive ? "text-white" : "text-zinc-400"}`;

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header>
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight"><Layers className="text-amber-400" size={22} /> CardCrawl</Link>
          <nav className="flex gap-6 text-sm">
            <NavLink className={nav} to="/search">Find shows</NavLink>
            <NavLink className={nav} to="/submit">Add a show</NavLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6"><Outlet /></main>
      <footer className="py-8 text-center text-xs text-zinc-500">
        CardCrawl lists where card and collectible shows are. It doesn't sell anything. Dates change: confirm with the organizer before you go.
      </footer>
    </div>
  );
}
