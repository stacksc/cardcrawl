# CardCrawl

Find card and collectible shows and auctions near you: sports cards, Pokémon/TCG, comics, coins, memorabilia. Search by ZIP, radius,
city, state, date and category, on a map, with charts and a "this weekend near you" view. It only shows *where* shows and
auctions are; it is not a marketplace and holds no card or price data.

Stack: FastAPI + SQLite, Vite/React/Tailwind, Leaflet, deployed to Fly.io. Built on the structure of the Haunts site.

## Data
- No scraping. Visitors can only search: there are no accounts, submissions or edits. Listings come from
  `data/source/seed_shows.yaml` (hand-checked against organizer pages; `event_type` is `show` or `auction`) and, later,
  permission-based feeds. Add batches with `python data/merge_seed.py batch.yaml --write`.
- Model follows schema.org/Event. `data/build_db.py` validates every show; coordinates must be within 60 mi of the
  show's ZIP centre or they snap to it. Everything is geocoded from the ZIP table only.
- `data/source/sample_shows.yaml` is FAKE dev data (`build_db.py --sample`); it is never put in the Docker image.

## Develop
```
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/python data/build_db.py --sample
.venv/bin/uvicorn api.main:app --reload            # API on :8000
cd web && npm install && npm run dev               # UI on :5173, proxies /api
.venv/bin/pytest
```

## Deploy (Fly.io)
See the header of `fly.toml`. Pass `--name` to `fly launch`, deploy with `--ha=false`. Free trial limits: 3 machines,
2 custom-domain certs.
