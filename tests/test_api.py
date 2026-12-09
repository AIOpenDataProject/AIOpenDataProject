"""Oracle 없이 CSV 로 API 가 동작하는지 확인.  실행: pytest"""
import os

os.environ["DATA_SOURCE"] = "csv"
os.environ["KMA_SERVICE_KEY"] = ""

from datetime import datetime, timedelta, timezone  # noqa: E402

from fastapi.testclient import TestClient  # noqa: E402

from server.app import config  # noqa: E402

config.DATA_SOURCE = "csv"
config.KMA_SERVICE_KEY = ""
config.AIRKOREA_SERVICE_KEY = ""

from server.app.hours import open_status  # noqa: E402
from server.app.main import app  # noqa: E402
from server.app.weather import to_grid  # noqa: E402

client = TestClient(app)
GUNSAN = {"lat": 35.9676, "lng": 126.7369}
KST = timezone(timedelta(hours=9))


def test_sports():
    items = client.get("/api/sports").json()["items"]
    assert len(items) == 25
    running = next(s for s in items if s["sport_code"] == "RUNNING")
    assert running["place_count"] == 204


def test_places_filter():
    body = client.get("/api/places", params={"sports": "SWIMMING", "fee": "PAID"}).json()
    assert body["count"] > 0
    assert all(any(s["sport_code"] == "SWIMMING" for s in p["sports"]) for p in body["items"])


def test_recommendations_sorted_and_no_weather():
    body = client.get("/api/recommendations", params={**GUNSAN, "sports": "RUNNING,TENNIS", "limit": 20}).json()
    assert body["weather_used"] is False  # 키가 없으면 날씨 없이 계산
    totals = [i["score"]["total"] for i in body["items"]]
    assert totals == sorted(totals, reverse=True)
    assert {i["sport_code"] for i in body["items"]} <= {"RUNNING", "TENNIS"}
    assert body["items"][0]["score"]["weather"] is None


def test_place_detail_and_404():
    body = client.get("/api/places/SPORT_00001", params=GUNSAN).json()
    assert body["name"] == "고창공설운동장"
    assert body["address_kind"] == "ROAD"
    assert "travel_min_est" in body
    err = client.get("/api/places/NOPE")
    assert err.status_code == 404
    assert err.json()["error"]["code"] == "PLACE_NOT_FOUND"


def test_bad_param_shape():
    err = client.get("/api/recommendations", params={"lat": "abc", "lng": 1})
    assert err.status_code == 400
    assert err.json()["error"]["code"] == "BAD_REQUEST"


def test_bike_routes():
    items = client.get("/api/bike-routes").json()["items"]
    assert len(items) == 9
    assert sum(len(r["points"]) for r in items) == 72
    assert items[0]["is_road_geometry"] is False


def test_web_index():
    from pathlib import Path

    root = Path(__file__).resolve().parents[1]
    assert "FLO" in (root / "frontend" / "index.html").read_text(encoding="utf-8")
    page = client.get("/")
    assert page.status_code == 200
    if (root / "frontend" / "dist" / "index.html").exists():
        assert "FLO" in page.text
    else:
        assert "화면 빌드가 없어요" in page.text


def test_open_status():
    place = {"weekday_open": "09:00", "weekday_close": "18:00", "weekend_open": "09:00",
             "weekend_close": "18:00", "closed_days": "일+공휴일"}
    monday_noon = datetime(2026, 11, 2, 12, tzinfo=KST)
    sunday_noon = datetime(2026, 11, 1, 12, tzinfo=KST)
    assert open_status(place, monday_noon) == "OPEN"
    assert open_status(place, sunday_noon) == "CLOSED"
    assert open_status(place, monday_noon.replace(hour=20)) == "CLOSED"
    assert open_status({**place, "weekday_open": None}, monday_noon) == "UNKNOWN"


def test_kma_grid():
    assert to_grid(37.5665, 126.9780) == (60, 127)  # 서울시청 (기상청 예시값)


def test_weather_parsing(monkeypatch):
    from server.app import weather

    monkeypatch.setattr(config, "EXTERNAL_APIS_ENABLED", True)
    monkeypatch.setattr(config, "KMA_SERVICE_KEY", "dummy")
    fake = {"202611021800": {"TMP": "12", "POP": "60", "WSD": "3.1", "REH": "70", "SKY": "4", "PTY": "1"}}
    monkeypatch.setattr(weather, "_fetch", lambda nx, ny, base: fake)
    weather._cache.clear()
    now = datetime(2026, 11, 2, 12, 30, tzinfo=KST)
    w = weather.get_weather(35.9676, 126.7369, datetime(2026, 11, 2, 18, 20, tzinfo=KST), now=now)
    assert w["available"] and w["temp_c"] == 12 and w["sky"] == "흐림" and w["precip_type"] == "비"
    assert weather.latest_base(now).hour == 11
    out = weather.get_weather(35.9676, 126.7369, datetime(2026, 11, 9, 9, tzinfo=KST), now=now)
    assert out["available"] is False and out["reason"] == "OUT_OF_RANGE"


def test_weather_uses_previous_base_for_current_hour(monkeypatch):
    """23:30 에 '지금'을 물으면 23시 발표에는 23시 값이 없어서 20시 발표를 써야 한다."""
    from server.app import weather

    monkeypatch.setattr(config, "EXTERNAL_APIS_ENABLED", True)
    monkeypatch.setattr(config, "KMA_SERVICE_KEY", "dummy")
    by_base = {
        23: {"202611030000": {"TMP": "9"}},
        20: {"202611022300": {"TMP": "10", "SKY": "1", "PTY": "0"}},
    }
    monkeypatch.setattr(weather, "_fetch", lambda nx, ny, base: by_base[base.hour])
    weather._cache.clear()
    now = datetime(2026, 11, 2, 23, 30, tzinfo=KST)
    w = weather.get_weather(35.9676, 126.7369, now, now=now)
    assert w["available"] and w["temp_c"] == 10 and w["issued_at"].startswith("2026-11-02T20:00")


def test_bike_routes_in_recommendations_and_detail():
    body = client.get("/api/recommendations", params={**GUNSAN, "sports": "CYCLING"}).json()
    routes = [i for i in body["items"] if i["kind"] == "ROUTE"]
    assert len(routes) == 9
    assert all(r["sport_code"] == "CYCLING" and r["course_km"] for r in routes)
    detail = client.get(f"/api/bike-routes/{routes[0]['route_id']}", params=GUNSAN).json()
    assert detail["points"][0]["name"] == detail["start_name"]
    assert "nearby_parking" in detail and detail["distance_km"] == routes[0]["distance_km"]
    assert client.get("/api/bike-routes/999").status_code == 404


def test_recommendations_return_everything_by_default():
    body = client.get("/api/recommendations", params=GUNSAN).json()
    assert body["count"] == len(body["items"]) == 500 + 9
