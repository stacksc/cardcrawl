import { useState } from "react";
import { api, CATEGORY_LABELS } from "../lib/api";

export function SubmitPage() {
  const [cats, setCats] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const onSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = Object.fromEntries(new FormData(form).entries()) as Record<string, string>;
    if (!cats.length) return setMsg({ ok: false, text: "Pick at least one category." });
    setBusy(true);
    try {
      await api.submit({ ...f, table_count: f.table_count ? Number(f.table_count) : null, categories: cats });
      setMsg({ ok: true, text: "Thanks! Your show is in the review queue and will appear once approved." });
      form.reset(); setCats([]);
    } catch (err) { setMsg({ ok: false, text: (err as Error).message }); }
    setBusy(false);
  };
  const field = (name: string, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block text-sm text-zinc-300">{label}<input name={name} className="input mt-1" {...props} /></label>
  );
  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-2xl space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">Add a show</h1>
      <p className="text-zinc-400">Promoters and collectors can submit upcoming shows. Every listing is reviewed before it appears.</p>
      {field("name", "Show name", { required: true, minLength: 3, maxLength: 120 })}
      <div className="grid gap-4 sm:grid-cols-2">
        {field("start_date", "Start date", { type: "date", required: true })}
        {field("end_date", "End date", { type: "date", required: true })}
      </div>
      {field("venue", "Venue", { required: true })}
      <div className="grid gap-4 sm:grid-cols-2">
        {field("address", "Street address")}
        {field("zip", "ZIP code", { required: true, pattern: "\\d{5}", inputMode: "numeric", maxLength: 5 })}
      </div>
      {field("url", "Organizer web page (https://…)", { type: "url", required: true })}
      <div className="grid gap-4 sm:grid-cols-3">
        {field("admission", "Admission (e.g. $5, Free)")}
        {field("table_count", "Table count", { type: "number", min: 1 })}
        {field("organizer", "Organizer")}
      </div>
      <fieldset><legend className="mb-1 text-sm text-zinc-300">Categories</legend>
        <div className="flex flex-wrap gap-2">{Object.entries(CATEGORY_LABELS).map(([k, v]) => (
          <button key={k} type="button" aria-pressed={cats.includes(k)} onClick={() => setCats((c) => c.includes(k) ? c.filter((x) => x !== k) : [...c, k])}
            className={`chip cursor-pointer !px-3 !py-1 ${cats.includes(k) ? "!border-amber-400 !bg-amber-500/20 !text-amber-200" : ""}`}>{v}</button>))}</div>
      </fieldset>
      <label className="block text-sm text-zinc-300">Anything else we should know?<textarea name="description" maxLength={1000} className="input mt-1" /></label>
      {field("contact_email", "Your email (private, only used if we have questions)", { type: "email" })}
      <div aria-hidden className="absolute -left-[9999px]"><input name="website" tabIndex={-1} autoComplete="off" /></div>
      <button className="btn" disabled={busy} type="submit">{busy ? "Sending…" : "Submit for review"}</button>
      {msg && <p role="status" className={msg.ok ? "text-emerald-300" : "text-red-300"}>{msg.text}</p>}
    </form>
  );
}
