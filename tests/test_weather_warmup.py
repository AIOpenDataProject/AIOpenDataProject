"""날씨 미리 받기·동시 요청 합치기·응답 압축."""
import threading
import time
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from server.app import config, weather
from server.app.main import app

KST = timezone(timedelta(hours=9))


def test_concurrent_requests_share_one_fetch(monkeypatch):
    calls = []

    def slow_fetch(nx, ny, base):
        calls.append((nx, ny, base))
        time.sleep(0.2)
        return {"x": 1}

    monkeypatch.setattr(weather, "_fetch", slow_fetch)
    monkeypatch.setattr(weather, "_cache", {})
    base = datetime(2026, 12, 9, 14, tzinfo=KST)
    threads = [threading.Thread(target=weather._forecasts, args=(60, 89, base)) for _ in range(5)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert len(calls) == 1


def test_warm_weather_fills_cache_for_every_municipality(monkeypatch):
    monkeypatch.setattr(config, "KMA_SERVICE_KEY", "k")
    monkeypatch.setattr(config, "EXTERNAL_APIS_ENABLED", True)
    monkeypatch.setattr(weather, "_cache", {})
    fetched = set()

    def fake_fetch(nx, ny, base):
        fetched.add((nx, ny))
        return {}

    monkeypatch.setattr(weather, "_fetch", fake_fetch)
    places = [
        {"municipality": "전주시", "latitude": 35.82, "longitude": 127.15},
        {"municipality": "무주군", "latitude": 36.0, "longitude": 127.66},
    ]
    weather.warm_weather(places, [(35.8203, 127.1088)])
    expected = {weather.to_grid(35.8203, 127.1088)} | {weather.to_grid(p["latitude"], p["longitude"]) for p in places}
    assert expected <= fetched


def test_warm_weather_does_nothing_without_key(monkeypatch):
    monkeypatch.setattr(config, "KMA_SERVICE_KEY", "")

    def forbidden(*args):
        raise AssertionError("should not call KMA")

    monkeypatch.setattr(weather, "_fetch", forbidden)
    weather.warm_weather([{"municipality": "전주시", "latitude": 35.82, "longitude": 127.15}], [(35.82, 127.1)])


def test_recommendations_are_gzipped():
    res = TestClient(app).get(
        "/api/recommendations", params={"lat": 35.82, "lng": 127.1}, headers={"Accept-Encoding": "gzip"}
    )
    assert res.status_code == 200
    assert res.headers.get("content-encoding") == "gzip"
