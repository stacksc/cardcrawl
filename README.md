# CardCrawl

Find card and collectible shows near you: sports cards, Pokémon/TCG, comics, coins, memorabilia. Search by ZIP, radius,
city, state, date and category, on a map, with charts and a "this weekend near you" view. It only shows *where* shows
are; it is not a marketplace and holds no card or price data.

Stack: FastAPI + SQLite, Vite/React/Tailwind, Leaflet, deployed to Fly.io. Built on the structure of the Haunts site.

## Data
- No scraping. Sources are `data/source/seed_shows.yaml` (hand-checked major shows), visitor submissions (reviewed
  before they appear) and permission-based feeds.
- Model follows schema.org/Event. `data/build_db.py` validates every show; coordinates must be within 60 mi of the
  show's ZIP centre or they snap to it. Submissions are geocoded from the ZIP table only.
- `data/source/sample_shows.yaml` is FAKE dev data (`build_db.py --sample`); it is never put in the Docker image.

## Develop
```
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/python data/build_db.py --sample
.venv/bin/uvicorn api.main:app --reload            # API on :8000
cd web && npm install && npm run dev               # UI on :5173, proxies /api
.venv/bin/pytest
```

## Moderation
Set `ADMIN_TOKEN`, then use the `X-Admin-Token` header:
`GET /api/admin/queue`, `POST /api/admin/review/{id}?action=approve|reject`, `POST /api/admin/reports/{id}/resolve`.

## Deploy (Fly.io)
See the header of `fly.toml`. Pass `--name` to `fly launch`, deploy with `--ha=false`. Free trial limits: 3 machines,
2 custom-domain certs.
