"""에어코리아 대기질 요약·날씨 점수 반영 확인 (네트워크 없이 가짜 응답 사용).  실행: pytest tests/test_air.py"""
import os

os.environ["DATA_SOURCE"] = "csv"

from datetime import datetime, timedelta, timezone  # noqa: E402

from fastapi.testclient import TestClient  # noqa: E402

from server.app import air, config, main, scoring  # noqa: E402

config.DATA_SOURCE = "csv"
config.KMA_SERVICE_KEY = ""
config.AIRKOREA_SERVICE_KEY = ""

KST = timezone(timedelta(hours=9))
GUNSAN = {"lat": 35.9676, "lng": 126.7369}

ROWS = [
    {"stationName": "신풍동(군산)", "pm10Value": "120", "pm25Value": "50", "dataTime": "2026-12-09 12:00"},
    {"stationName": "소룡동", "pm10Value": "100", "pm25Value": "-", "dataTime": "2026-12-09 12:00"},
    {"stationName": "삼천동", "pm10Value": "20", "pm25Value": "10", "dataTime": "2026-12-09 12:00"},
    {"stationName": "서신동", "pm10Value": "-", "pm25Value": "-", "dataTime": "2026-12-09 09:00"},
    {"stationName": "금마면", "pm10Value": None, "pm25Value": None, "dataTime": None},
]


def setup_function():
    air._cache.update(at=0.0, data=None)


def test_grade_cuts():
    assert [air.grade(v, air.PM10_CUTS) for v in (0, 30, 31, 80, 81, 151)] == [1, 1, 2, 2, 3, 4]
    assert [air.grade(v, air.PM25_CUTS) for v in (15, 16, 35, 36, 76)] == [1, 2, 2, 3, 4]
    assert air.grade(None, air.PM10_CUTS) is None


def test_summarize_by_municipality():
    s = air.summarize(ROWS)
    gunsan = s["by_muni"]["군산시"]
    assert gunsan["pm10"] == 110 and gunsan["pm25"] == 50  # '-' 값은 빼고 평균
    assert gunsan["pm10_label"] == "나쁨" and gunsan["pm25_label"] == "나쁨" and gunsan["grade"] == 3
    assert s["by_muni"]["전주시"]["label"] == "좋음"
    assert s["all"]["scope"] == "PROVINCE"
    assert gunsan["data_time"] == "2026-12-09 12:00"
    assert "서신동" not in s["by_muni"]["전주시"]["stations"]  # 통신장애 측정소는 뺌


def test_fallback_to_province_average():
    by_muni, all_ = air.get_air_by_muni(fetcher=lambda: ROWS)
    a = air.air_for(by_muni, all_, "무주군")
    assert a["scope"] == "PROVINCE" and a["municipality"] == "무주군" and a["available"]


def test_not_realtime_slot_is_skipped():
    now = datetime(2026, 12, 9, 12, tzinfo=KST)
    _, info = air.get_air_by_muni(at=now + timedelta(hours=20), now=now, fetcher=lambda: ROWS)
    assert info == {"available": False, "reason": "NOT_REALTIME"}


def test_fetch_error_does_not_break():
    def boom():
        raise RuntimeError("SERVICE_KEY_IS_NOT_REGISTERED_ERROR")
    by_muni, info = air.get_air_by_muni(fetcher=boom)
    assert by_muni == {} and info["reason"] == "FETCH_FAILED"


def test_no_key_means_unavailable():
    _, info = air.get_air_by_muni()
    assert info["reason"] == "NO_API_KEY"


def test_weather_ratio_air_penalty_outdoor_only():
    clear = {"pop": 0, "temp_c": 15, "wind_ms": 1}
    bad = {**clear, "air": {"available": True, "grade": 3}}
    very_bad = {**clear, "air": {"available": True, "grade": 4}}
    assert scoring.weather_ratio(clear, False) == 1.0
    assert scoring.weather_ratio(bad, False) == 0.7
    assert scoring.weather_ratio(very_bad, False) == 0.4
    assert scoring.weather_ratio(very_bad, True) == 1.0  # 실내는 영향 없음
    assert scoring.weather_ratio({"air": {"available": True, "grade": 2}}, False) == 1.0


def test_recommendations_use_air(monkeypatch):
    monkeypatch.setattr(main, "get_air_by_muni", lambda at=None, now=None: air.get_air_by_muni(fetcher=lambda: ROWS))
    client = TestClient(main.app)
    body = client.get("/api/recommendations", params={**GUNSAN, "municipality": "군산시", "limit": 2000}).json()
    assert body["air_used"] is True and body["weather_used"] is False
    outdoor = [i for i in body["items"] if not i["is_indoor"]]
    indoor = [i for i in body["items"] if i["is_indoor"]]
    assert outdoor and indoor
    # 기상청 키가 없어도 대기질만으로 날씨 항목을 계산: 군산 '나쁨' -> 야외 25*0.7, 실내 만점
    assert all(i["score"]["weather"] == round(scoring.WEIGHTS["weather"] * 0.7) for i in outdoor)
    assert all(i["score"]["weather"] == scoring.WEIGHTS["weather"] for i in indoor)
    assert outdoor[0]["air"]["label"] == "나쁨" and outdoor[0]["air"]["municipality"] == "군산시"
    assert any("미세먼지 나쁨" in r for r in outdoor[0]["reasons"])


def test_weather_endpoint_has_air(monkeypatch):
    monkeypatch.setattr(main, "get_air_by_muni", lambda at=None, now=None: air.get_air_by_muni(fetcher=lambda: ROWS))
    client = TestClient(main.app)
    body = client.get("/api/weather", params=GUNSAN).json()
    assert body["available"] is False  # 기상청 키 없음
    assert body["air"]["municipality"] == "군산시" and body["air"]["label"] == "나쁨"
