"""Oracle 접속 정보가 없거나 DB가 꺼져 있어도 CSV 로 같은 API 를 쓸 수 있는지 확인."""
from fastapi.testclient import TestClient

from server.app import config, db, repository
from server.app.main import app


def _reset(monkeypatch, source):
    monkeypatch.setattr(config, "DATA_SOURCE", source)
    monkeypatch.setattr(repository, "_oracle_failed_at", None)
    monkeypatch.setitem(repository._cache, "dataset", None)


def test_oracle_without_credentials_falls_back_to_csv(monkeypatch):
    _reset(monkeypatch, "oracle")
    monkeypatch.setattr(config, "ORACLE_USER", "")
    monkeypatch.setattr(config, "ORACLE_PASSWORD", "")
    monkeypatch.setattr(db, "_pool", None)
    client = TestClient(app)
    health = client.get("/api/health").json()
    assert health["data_source"] == "csv"
    assert health["configured_source"] == "oracle"
    assert health["csv_fallback"] is True
    assert health["place_count"] > 0
    body = client.get("/api/recommendations", params={"lat": 35.82, "lng": 127.11, "limit": 5}).json()
    assert body["count"] > 0


def test_fallback_matches_csv_mode(monkeypatch):
    _reset(monkeypatch, "csv")
    client = TestClient(app)
    params = {"lat": 35.82, "lng": 127.11, "limit": 30}
    expected = client.get("/api/recommendations", params=params).json()["items"]

    _reset(monkeypatch, "oracle")
    monkeypatch.setattr(config, "ORACLE_USER", "")
    monkeypatch.setattr(db, "_pool", None)
    assert client.get("/api/recommendations", params=params).json()["items"] == expected


def test_oracle_down_falls_back_and_waits_before_retry(monkeypatch):
    _reset(monkeypatch, "oracle")
    calls = []

    def broken(table):
        calls.append(table)
        raise db.DatabaseUnavailable("DB 꺼짐")

    monkeypatch.setattr(repository, "_read_oracle", broken)
    client = TestClient(app)
    assert client.get("/api/places").json()["count"] > 0
    assert len(calls) == 1  # 첫 테이블에서 실패하면 바로 CSV 로
    monkeypatch.setitem(repository._cache, "dataset", None)
    client.get("/api/places")
    assert len(calls) == 1  # ORACLE_RETRY_SECONDS 동안은 다시 시도하지 않음


def test_auth_without_db_returns_503(monkeypatch):
    monkeypatch.setattr(config, "ORACLE_USER", "")
    monkeypatch.setattr(db, "_pool", None)
    res = TestClient(app).get("/api/auth/me")
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "DB_UNAVAILABLE"
