"""CardCrawl API: find card and collectible shows by ZIP, radius, city, state, date and category."""
from __future__ import annotations

import hashlib
import hmac
import html
import logging
import os
import re
import sqlite3
import time
from collections import Counter, defaultdict, deque
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.responses import FileResponse, HTMLResponse, RedirectResponse
from pydantic import BaseModel, Field

from api.constants import CATEGORIES, MAX_FROM_ZIP_MI, SHOWS_COLUMNS, STATE_BY_NAME, STATES
from api.geo import haversine_mi

ROOT = Path(__file__).resolve().parent.parent
WEB_DIST = Path(os.getenv("WEB_DIST", ROOT / "web" / "dist"))
DB_PATH = Path(os.getenv("CARDCRAWL_DB", ROOT / "data" / "cardcrawl.db"))
SUB_PATH = Path(os.getenv("SUBMISSIONS_DB", ROOT / "data" / "submissions.db"))
SITE_URL = os.getenv("SITE_URL", "http://localhost:8000").rstrip("/")
log = logging.getLogger("cardcrawl")
app = FastAPI(title="CardCrawl API", version="1.0.0")


def today() -> date:
    return date.fromisoformat(os.environ["CARDCRAWL_TODAY"]) if os.getenv("CARDCRAWL_TODAY") else date.today()


# ───────────── Storage ─────────────
@contextmanager
def db():
    if not DB_PATH.exists():
        raise HTTPException(503, "Database not found; run data/build_db.py")
    conn = sqlite3.connect(f"file:{DB_PATH}?mode=ro", uri=True, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()


def sub_db() -> sqlite3.Connection:
    """Writable DB for visitor submissions and wrong-listing reports (lives on a Fly volume in production)."""
    SUB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(SUB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.executescript(f"""
      CREATE TABLE IF NOT EXISTS submissions ({SHOWS_COLUMNS}, review_status TEXT NOT NULL DEFAULT 'pending',
        submitted_at TEXT, contact_email TEXT);
      CREATE TABLE IF NOT EXISTS reports (id INTEGER PRIMARY KEY, show_id TEXT, reason TEXT, note TEXT, created_at TEXT, resolved INTEGER DEFAULT 0);""")
    return conn


_cache: dict = {"stamp": None, "rows": []}


def all_shows() -> list[dict]:
    """Seed shows plus approved submissions. A few thousand rows at most, so filtering happens in Python."""
    stamp = (DB_PATH.stat().st_mtime if DB_PATH.exists() else 0, SUB_PATH.stat().st_mtime if SUB_PATH.exists() else 0)
    if _cache["stamp"] != stamp:
        with db() as c:
            rows = [dict(r) for r in c.execute("SELECT * FROM shows")]
        if SUB_PATH.exists():
            s = sub_db()
            rows += [dict(r) for r in s.execute("SELECT * FROM submissions WHERE review_status='approved'")]
            s.close()
        _cache.update(stamp=stamp, rows=rows)
    return _cache["rows"]


# ───────────── Models ─────────────
class Show(BaseModel):
    id: str; name: str; description: str | None; start_date: str; end_date: str; event_status: str
    venue: str | None; address: str | None; city: str; state_abbrev: str; zip: str; lat: float; lon: float
    admission: str | None; table_count: int | None; categories: list[str]
    organizer: str | None; url: str | None; series_id: str | None; last_verified: str | None
    distance_mi: float | None = None


class Center(BaseModel):
    label: str; lat: float; lon: float; kind: str


class SearchResults(BaseModel):
    total: int; center: Center | None; radius_mi: float | None; hits: list[Show]
    map_hits: list[Show]; notice: str | None; facets: dict[str, list[tuple[str, int]]]


class Submission(BaseModel):
    name: str = Field(min_length=3, max_length=120)
    start_date: date; end_date: date
    venue: str = Field(min_length=2, max_length=120)
    address: str | None = Field(None, max_length=160)
    zip: str = Field(pattern=r"^\d{5}$")  # city and state come from the ZIP table
    admission: str | None = Field(None, max_length=60)
    table_count: int | None = Field(None, ge=1, le=10000)
    categories: list[str] = Field(min_length=1)
    organizer: str | None = Field(None, max_length=120)
    url: str = Field(pattern=r"^https?://\S{4,300}$")
    description: str | None = Field(None, max_length=1000)
    contact_email: str | None = Field(None, max_length=120)
    website: str = ""  # honeypot: real visitors never see or fill this


class Report(BaseModel):
    show_id: str = Field(max_length=120)
    reason: str = Field(pattern="^(wrong_date|wrong_place|cancelled|duplicate|other)$")
    note: str | None = Field(None, max_length=500)


# ───────────── Helpers ─────────────
def to_show(r: dict, dist: float | None = None) -> Show:
    cats = [c for c in r["categories"].split(",") if c]
    d = {k: r[k] for k in Show.model_fields if k in r and k not in ("categories", "distance_mi")}
    return Show(**d, categories=cats, distance_mi=None if dist is None else round(dist, 1))


def state_abbrev(state: str | None) -> str | None:
    if not state:
        return None
    s = state.strip()
    if s.upper() in STATES:
        return s.upper()
    if s.lower() in STATE_BY_NAME:
        return STATE_BY_NAME[s.lower()]
    raise HTTPException(400, f"Unknown state: {state}")


def resolve_center(conn, near, zip_, lat, lon) -> Center | None:
    if lat is not None and lon is not None:
        return Center(label=f"{lat:.3f}, {lon:.3f}", lat=lat, lon=lon, kind="coords")
    near = (near or "").strip()
    if not zip_ and re.fullmatch(r"\d{5}", near):
        zip_, near = near, ""
    if zip_:
        z = conn.execute("SELECT * FROM zips WHERE zip=?", (zip_[:5],)).fetchone()
        if not z:
            raise HTTPException(404, f"Unknown ZIP code: {zip_}")
        return Center(label=f"{z['zip']} {z['city']}, {z['state_abbrev']}", lat=z["lat"], lon=z["lon"], kind="zip")
    if near:
        m = re.match(r"^(.+?)[,\s]+([A-Za-z]{2})$", near)
        city, st = (m.group(1), m.group(2).upper()) if m and m.group(2).upper() in STATES else (near, None)
        sql, args = "SELECT city, state_abbrev, avg(lat) lat, avg(lon) lon, count(*) n FROM zips WHERE city=? COLLATE NOCASE", [city.strip()]
        if st:
            sql += " AND state_abbrev=?"; args.append(st)
        row = conn.execute(sql + " GROUP BY state_abbrev ORDER BY n DESC LIMIT 1", args).fetchone()
        if not row or row["lat"] is None:
            raise HTTPException(404, f"Couldn't find a place called “{city}”")
        return Center(label=f"{row['city']}, {row['state_abbrev']}", lat=row["lat"], lon=row["lon"], kind="city")
    return None


def weekend_range(d: date) -> tuple[date, date]:
    """The coming Fri-Sun; from Friday on it is this weekend, and on Sat/Sun it is what remains of it."""
    wd = d.weekday()
    if wd <= 4:
        fri = d + timedelta(days=4 - wd)
        return fri, fri + timedelta(days=2)
    return d, d + timedelta(days=6 - wd)


def date_window(when: str, date_from: date | None, date_to: date | None) -> tuple[str | None, str | None]:
    """Shows overlapping [lo, hi]; None means unbounded."""
    t = today()
    if date_from or date_to:
        return (date_from.isoformat() if date_from else None, date_to.isoformat() if date_to else None)
    if when == "weekend":
        a, b = weekend_range(t); return a.isoformat(), b.isoformat()
    if when == "30d":
        return t.isoformat(), (t + timedelta(days=30)).isoformat()
    if when == "past":
        return None, (t - timedelta(days=1)).isoformat()
    if when == "all":
        return None, None
    return t.isoformat(), None  # upcoming


def run_search(near, zip_, lat, lon, state, city, radius, category, q, when, date_from, date_to) -> tuple[list, Center | None]:
    with db() as conn:
        center = resolve_center(conn, near, zip_, lat, lon) if (near or zip_ or (lat is not None and lon is not None)) else None
    st = state_abbrev(state)
    lo, hi = date_window(when, date_from, date_to)
    cats = [c for c in (category or []) if c in CATEGORIES]
    words = [w.lower() for w in re.findall(r"[A-Za-z0-9']+", q or "")]
    items = []
    for r in all_shows():
        if lo and r["end_date"] < lo or hi and r["start_date"] > hi:
            continue
        if st and r["state_abbrev"] != st or city and r["city"].lower() != city.strip().lower():
            continue
        if cats and not any(f",{c}," in r["categories"] for c in cats):
            continue
        if words:
            hay = " ".join(str(r.get(k) or "") for k in ("name", "city", "venue", "organizer", "categories")).lower()
            if not all(w in hay for w in words):
                continue
        d = haversine_mi(center.lat, center.lon, r["lat"], r["lon"]) if center else None
        if d is not None and d > radius:
            continue
        items.append((r, d))
    items.sort(key=lambda x: (x[0]["start_date"], x[1] if x[1] is not None else 0, x[0]["name"]))
    return items, center


# ───────────── Public endpoints ─────────────
@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/categories")
def categories():
    return [{"key": k, "label": v} for k, v in CATEGORIES.items()]


@app.get("/api/states")
def states():
    n = Counter(r["state_abbrev"] for r in all_shows() if r["end_date"] >= today().isoformat())
    return [{"abbrev": a, "name": STATES[a], "count": n.get(a, 0)} for a in sorted(STATES, key=lambda a: STATES[a])]


@app.get("/api/stats")
def stats():
    rows = all_shows()
    up = [r for r in rows if r["end_date"] >= today().isoformat()]
    return {"shows": len(rows), "upcoming": len(up), "states": len({r["state_abbrev"] for r in rows}),
            "cities": len({(r["state_abbrev"], r["city"]) for r in rows})}


@app.get("/api/search", response_model=SearchResults)
def search(
    q: str = Query("", max_length=200),
    near: str | None = Query(None, max_length=80, description="ZIP, 'City, ST' or city name"),
    zip: str | None = Query(None, pattern=r"^\d{5}$"),
    state: str | None = Query(None, max_length=30), city: str | None = Query(None, max_length=80),
    lat: float | None = Query(None, ge=-90, le=90), lon: float | None = Query(None, ge=-180, le=180),
    radius: float = Query(50, gt=0, le=1000, description="Miles"),
    category: list[str] = Query([]),
    when: str = Query("upcoming", pattern="^(upcoming|weekend|30d|past|all)$"),
    date_from: date | None = None, date_to: date | None = None,
    sort: str = Query("date", pattern="^(date|distance|name)$"),
    limit: int = Query(25, ge=1, le=200), offset: int = Query(0, ge=0),
):
    """Filters combine with AND. `date_from`/`date_to` override `when`. Shows that overlap the window match."""
    items, center = run_search(near, zip, lat, lon, state, city, radius, category, q, when, date_from, date_to)
    if sort == "distance" and center:
        items.sort(key=lambda x: x[1])
    elif sort == "name":
        items.sort(key=lambda x: x[0]["name"].lower())
    cats = Counter(c for r, _ in items for c in r["categories"].split(",") if c)
    facets = {
        "month": sorted(Counter(r["start_date"][:7] for r, _ in items).items()),
        "state": Counter(r["state_abbrev"] for r, _ in items).most_common(),
        "category": [(c, cats[c]) for c in CATEGORIES if cats[c]],
    }
    notice = None
    if not items:
        notice = (f"No shows within {radius:g} miles of {center.label} in this window. Try a bigger radius or dates."
                  if center else "No shows match. Try fewer filters.")
    return SearchResults(total=len(items), center=center, radius_mi=radius if center else None,
                         hits=[to_show(r, d) for r, d in items[offset: offset + limit]],
                         map_hits=[to_show(r, d) for r, d in items[:500]], notice=notice, facets=facets)


@app.get("/api/weekend")
def weekend(near: str = Query(..., max_length=80), radius: float = Query(100, gt=0, le=500)):
    """"This weekend near you": shows overlapping the coming Fri-Sun, nearest first."""
    items, center = run_search(near, None, None, None, None, None, radius, [], "", "weekend", None, None)
    items.sort(key=lambda x: x[1])
    a, b = weekend_range(today())
    return {"center": center, "from": a.isoformat(), "to": b.isoformat(), "hits": [to_show(r, d) for r, d in items[:12]]}


@app.get("/api/shows/{show_id}", response_model=Show)
def show(show_id: str):
    for r in all_shows():
        if r["id"] == show_id:
            return to_show(r)
    raise HTTPException(404, "Show not found")


# ───────────── Submissions, reports, moderation ─────────────
_hits: dict[str, deque] = defaultdict(deque)


def rate_limit(request: Request, limit: int = 5, per: int = 3600) -> None:
    ip = (request.headers.get("fly-client-ip") or (request.client.host if request.client else "?"))
    q, now = _hits[ip], time.time()
    while q and now - q[0] > per:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(429, "Too many requests; try again later.")
    q.append(now)


@app.post("/api/submit", status_code=201, dependencies=[Depends(rate_limit)])
def submit(s: Submission):
    if s.website:  # honeypot tripped: pretend success so bots learn nothing
        return {"status": "pending"}
    if s.end_date < s.start_date or s.end_date < today():
        raise HTTPException(400, "Dates must be in the future and end on or after the start.")
    if any(c not in CATEGORIES for c in s.categories):
        raise HTTPException(400, "Unknown category.")
    with db() as c:
        z = c.execute("SELECT * FROM zips WHERE zip=?", (s.zip,)).fetchone()
    if not z:
        raise HTTPException(400, "Unknown ZIP code.")
    sid = hashlib.sha1(f"{s.name}{s.start_date}{s.zip}".encode()).hexdigest()[:10]
    slug = re.sub(r"[^a-z0-9]+", "-", s.name.lower()).strip("-")[:60]
    conn = sub_db()
    try:
        conn.execute(
            "INSERT INTO submissions (id,name,description,start_date,end_date,venue,address,city,state_abbrev,zip,lat,lon,geo_source,"
            "admission,table_count,categories,organizer,url,source,review_status,submitted_at,contact_email) "
            "VALUES (?,?,?,?,?,?,?,?,?,?,?,?, 'zip',?,?,?,?,?, 'submission','pending',?,?)",
            (f"{slug}-{s.start_date}-{sid[:6]}", s.name.strip(), s.description, s.start_date.isoformat(), s.end_date.isoformat(),
             s.venue, s.address, z["city"], z["state_abbrev"], s.zip, z["lat"], z["lon"], s.admission, s.table_count,
             "," + ",".join(s.categories) + ",", s.organizer, s.url, datetime.now(timezone.utc).isoformat(), s.contact_email))
        conn.commit()
    except sqlite3.IntegrityError:
        raise HTTPException(409, "That show was already submitted.")
    finally:
        conn.close()
    return {"status": "pending"}


@app.post("/api/report", status_code=201, dependencies=[Depends(rate_limit)])
def report(r: Report):
    if not any(x["id"] == r.show_id for x in all_shows()):
        raise HTTPException(404, "Show not found")
    conn = sub_db()
    conn.execute("INSERT INTO reports (show_id, reason, note, created_at) VALUES (?,?,?,?)",
                 (r.show_id, r.reason, r.note, datetime.now(timezone.utc).isoformat()))
    conn.commit(); conn.close()
    return {"status": "received"}


def admin(x_admin_token: str = Header("")) -> None:
    tok = os.getenv("ADMIN_TOKEN", "")
    if not tok or not hmac.compare_digest(x_admin_token, tok):
        raise HTTPException(401, "Unauthorized")


@app.get("/api/admin/queue", dependencies=[Depends(admin)])
def queue():
    conn = sub_db()
    out = {"pending": [dict(r) for r in conn.execute("SELECT * FROM submissions WHERE review_status='pending' ORDER BY submitted_at")],
           "reports": [dict(r) for r in conn.execute("SELECT * FROM reports WHERE resolved=0 ORDER BY id")]}
    conn.close()
    return out


@app.post("/api/admin/review/{show_id}", dependencies=[Depends(admin)])
def review(show_id: str, action: str = Query(..., pattern="^(approve|reject)$")):
    conn = sub_db()
    cur = conn.execute("UPDATE submissions SET review_status=?, last_verified=? WHERE id=? AND review_status='pending'",
                       ("approved" if action == "approve" else "rejected", today().isoformat() if action == "approve" else None, show_id))
    conn.commit(); conn.close()
    if not cur.rowcount:
        raise HTTPException(404, "No pending submission with that id")
    return {"status": action + "d"}


@app.post("/api/admin/reports/{report_id}/resolve", dependencies=[Depends(admin)])
def resolve_report(report_id: int):
    conn = sub_db()
    conn.execute("UPDATE reports SET resolved=1 WHERE id=?", (report_id,))
    conn.commit(); conn.close()
    return {"status": "resolved"}


# ───────────── Frontend (built web/dist), registered last so /api wins ─────────────
DEFAULT_TITLE = "CardCrawl: find card shows near you"
DEFAULT_DESC = "Find upcoming sports card, Pokémon/TCG, comic, coin and memorabilia shows by ZIP, radius, state and date."


def _render_index(path: str, title: str = DEFAULT_TITLE, desc: str = DEFAULT_DESC) -> HTMLResponse:
    page = (WEB_DIST / "index.html").read_text(encoding="utf-8")
    for key, val in {"__TITLE__": title, "__DESC__": desc, "__URL__": f"{SITE_URL}{path}"}.items():
        page = page.replace(key, html.escape(val, quote=True))
    return HTMLResponse(page)


@app.get("/{full_path:path}", include_in_schema=False)
def spa(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(404)
    index = WEB_DIST / "index.html"
    if not index.exists():
        return RedirectResponse("/docs")
    candidate = (WEB_DIST / full_path).resolve()
    if full_path and candidate.is_file() and WEB_DIST.resolve() in candidate.parents:
        return FileResponse(candidate)
    m = re.fullmatch(r"show/([a-z0-9-]+)", full_path)
    if m:
        for r in all_shows():
            if r["id"] == m.group(1):
                where = ", ".join(x for x in (r["city"], r["state_abbrev"]) if x)
                return _render_index("/" + full_path, f"{r['name']} · {where} | CardCrawl",
                                     f"{r['start_date']} to {r['end_date']} at {r['venue'] or where}.")
    return _render_index("/" + full_path)
