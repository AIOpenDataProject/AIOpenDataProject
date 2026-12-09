"""시·군별 예보는 시청·군청 격자로 조회하는지 확인 (네트워크 없이 가짜 조회 함수 사용)."""
from datetime import datetime, timedelta, timezone

from server.app import main
from server.app.weather import MUNI_POINTS, get_regional_weather, to_grid

KST = timezone(timedelta(hours=9))
AT = datetime(2026, 12, 9, 13, tzinfo=KST)


def fake_weather(lat, lng, at):
    nx, ny = to_grid(lat, lng)
    return {"available": True, "nx": nx, "ny": ny, "temp_c": 5.0, "pop": 10.0, "wind_ms": 2.0,
            "humidity": 50.0, "sky": "맑음", "precip_type": "없음", "issued_at": "x", "forecast_at": "y"}


def test_all_14_municipalities_have_points():
    assert len(MUNI_POINTS) == 14


def test_regional_weather_uses_city_hall_grid():
    places = [
        {"municipality": "무주군", "latitude": 35.90, "longitude": 127.80},  # 시설 좌표는 무시
        {"municipality": "부안군", "latitude": 35.60, "longitude": 126.50},
        {"municipality": "새시군", "latitude": 35.80, "longitude": 127.10},  # 표에 없으면 시설 좌표
    ]
    got = get_regional_weather(places, AT, fetcher=fake_weather)
    assert (got["무주군"]["nx"], got["무주군"]["ny"]) == to_grid(*MUNI_POINTS["무주군"])
    assert (got["부안군"]["nx"], got["부안군"]["ny"]) == to_grid(*MUNI_POINTS["부안군"])
    assert (got["새시군"]["nx"], got["새시군"]["ny"]) == to_grid(35.80, 127.10)


def test_weather_brief_for_detail():
    b = main.weather_brief(fake_weather(*MUNI_POINTS["전주시"], AT), "전주시")
    assert b["available"] and b["municipality"] == "전주시" and b["pop"] == 10.0 and "nx" in b
    assert main.weather_brief({"available": False}, "전주시") is None
