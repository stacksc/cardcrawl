import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "data"))

import pytest  # noqa: E402


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    d = tmp_path_factory.mktemp("cc")
    os.environ.update(CARDCRAWL_DB=str(d / "t.db"), CARDCRAWL_TODAY="2026-12-04")
    import build_db
    build_db.build(d / "t.db", sample=True, seed=False)  # tests use only the fake sample shows
    from fastapi.testclient import TestClient
    from api.main import app
    return TestClient(app)


def names(r):
    return [h["name"] for h in r.json()["hits"]]


def test_upcoming_excludes_past(client):
    n = names(client.get("/api/search"))
    assert "Sample Coin and Memorabilia Show" not in n and len(n) == 4


def test_weekend_is_fri_sun(client):  # 2026-12-04 is a Friday
    assert names(client.get("/api/search?when=weekend")) == ["Sample Pokemon and TCG Expo"]


def test_radius_and_distance(client):
    r = client.get("/api/search?near=60601&radius=50").json()
    assert {h["city"] for h in r["hits"]} == {"Chicago"} and r["hits"][0]["distance_mi"] < 5


def test_category_and_state(client):
    assert names(client.get("/api/search?category=comics")) == ["Sample Comic and Card Con"]
    assert names(client.get("/api/search?state=OH")) == ["Sample Pokemon and TCG Expo"]


def test_weekend_endpoint(client):
    assert client.get("/api/weekend?near=Columbus, OH").json()["hits"][0]["state_abbrev"] == "OH"


def test_type_filter(client):
    assert names(client.get("/api/search?type=auction")) == ["Sample Live Card Auction"]
    assert "Sample Live Card Auction" not in names(client.get("/api/search?type=show"))
    assert client.get("/api/search?type=bogus").status_code == 422


def test_read_only(client):
    for path in ("/api/submit", "/api/report", "/api/admin/queue"):
        assert client.post(path, json={}).status_code in (404, 405)


def test_build_snaps_mis_geocoded():
    import build_db
    z = build_db.load_zips()
    row, bad = build_db.validate(dict(name="X", start_date="2026-01-01", end_date="2026-01-01", city="Chicago", state="IL",
                                      zip="60601", categories=["sports"], lat=10.0, lon=10.0), z)
    assert not bad and row["geo_fixed"] == 1 and abs(row["lat"] - 41.88) < 0.1
    _, bad = build_db.validate(dict(name="X", start_date="2026-01-01", end_date="2026-01-01", city="Chicago", state="OH",
                                    zip="60601", categories=["sports"]), z)
    assert bad
