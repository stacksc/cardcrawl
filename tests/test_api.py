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
    os.environ.update(CARDCRAWL_DB=str(d / "t.db"), SUBMISSIONS_DB=str(d / "sub.db"), CARDCRAWL_TODAY="2026-12-04", ADMIN_TOKEN="tok")
    import build_db
    build_db.build(d / "t.db", sample=True, seed=False)  # tests use only the fake sample shows
    from fastapi.testclient import TestClient
    from api.main import app
    return TestClient(app)


def names(r):
    return [h["name"] for h in r.json()["hits"]]


def test_upcoming_excludes_past(client):
    n = names(client.get("/api/search"))
    assert "Sample Coin and Memorabilia Show" not in n and len(n) == 3


def test_weekend_is_fri_sun(client):  # 2026-12-04 is a Friday
    assert names(client.get("/api/search?when=weekend")) == ["Sample Pokemon and TCG Expo"]


def test_radius_and_distance(client):
    r = client.get("/api/search?near=60601&radius=50").json()
    assert [h["city"] for h in r["hits"]] == ["Chicago"] and r["hits"][0]["distance_mi"] < 5


def test_category_and_state(client):
    assert names(client.get("/api/search?category=comics")) == ["Sample Comic and Card Con"]
    assert names(client.get("/api/search?state=OH")) == ["Sample Pokemon and TCG Expo"]


def test_weekend_endpoint(client):
    assert client.get("/api/weekend?near=Columbus, OH").json()["hits"][0]["state_abbrev"] == "OH"


def test_submit_review_flow(client):
    body = dict(name="New Show Test", start_date="2026-12-20", end_date="2026-12-20", venue="Hall", city="x", zip="98101",
                categories=["sports"], url="https://example.com/new")
    assert client.post("/api/submit", json=body).status_code == 201
    assert "New Show Test" not in names(client.get("/api/search?state=WA"))
    assert client.get("/api/admin/queue").status_code == 401
    q = client.get("/api/admin/queue", headers={"x-admin-token": "tok"}).json()["pending"]
    assert q[0]["city"] == "Seattle"  # city comes from the ZIP, not the visitor
    assert client.post(f"/api/admin/review/{q[0]['id']}?action=approve", headers={"x-admin-token": "tok"}).status_code == 200
    assert "New Show Test" in names(client.get("/api/search?state=WA"))


def test_honeypot_and_bad_zip(client):
    body = dict(name="Bot Show", start_date="2026-12-20", end_date="2026-12-20", venue="Hall", city="x", zip="98101",
                categories=["sports"], url="https://example.com/b", website="spam")
    assert client.post("/api/submit", json=body).status_code == 201
    assert "Bot Show" not in str(client.get("/api/admin/queue", headers={"x-admin-token": "tok"}).json())
    body.update(website="", zip="00000")
    assert client.post("/api/submit", json=body).status_code == 400


def test_build_snaps_mis_geocoded():
    import build_db
    z = build_db.load_zips()
    row, bad = build_db.validate(dict(name="X", start_date="2026-01-01", end_date="2026-01-01", city="Chicago", state="IL",
                                      zip="60601", categories=["sports"], lat=10.0, lon=10.0), z)
    assert not bad and row["geo_fixed"] == 1 and abs(row["lat"] - 41.88) < 0.1
    _, bad = build_db.validate(dict(name="X", start_date="2026-01-01", end_date="2026-01-01", city="Chicago", state="OH",
                                    zip="60601", categories=["sports"]), z)
    assert bad
