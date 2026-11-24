"""개인화 API의 인증, 입력 검증, 회원별 데이터 격리를 확인한다."""
from unittest.mock import MagicMock

from fastapi import HTTPException
from fastapi.testclient import TestClient
import pytest

from server import personalization
from server.app.main import app
from server.auth import COOKIE

LOCATION = dict(name="집", lat=35.82, lng=127.1)
STAMP = "2026-11-16T15:30:00+09:00"


@pytest.fixture
def personal_api(monkeypatch):
    cur, conn, pool = MagicMock(), MagicMock(), MagicMock()
    conn.cursor.return_value.__enter__.return_value = cur
    pool.acquire.return_value.__enter__.return_value = conn
    monkeypatch.setattr(personalization, "get_pool", lambda: pool)

    def identity(cursor, request):
        user = request.cookies.get(COOKIE)
        if not user:
            raise HTTPException(401, "로그인이 필요합니다.")
        return user

    monkeypatch.setattr(personalization, "current_id", identity)
    return TestClient(app), cur, conn


@pytest.mark.parametrize("method,path,body", [
    ("GET", "/base-location", None), ("PUT", "/base-location", LOCATION),
    ("DELETE", "/base-location", None), ("GET", "/markers", None),
    ("POST", "/markers", LOCATION), ("PUT", "/markers/m", LOCATION),
    ("DELETE", "/markers/m", None), ("GET", "/saved-places", None),
    ("PUT", "/saved-places/P1/RUNNING", None), ("DELETE", "/saved-places/P1/RUNNING", None),
    ("PUT", "/saved-routes/1", None), ("DELETE", "/saved-routes/1", None),
])
def test_all_personal_endpoints_require_login(personal_api, method, path, body):
    client, cur, conn = personal_api
    response = client.request(method, "/api/me" + path, **({"json": body} if body else {}))
    assert response.status_code == 401
    conn.commit.assert_not_called()


@pytest.mark.parametrize("overrides", [
    dict(name="   "), dict(name="가" * 101), dict(lat=91), dict(lng=-181),
    dict(lat=None), dict(userId="another-user"),
])
def test_invalid_location_or_owner_spoof_is_rejected(personal_api, overrides):
    client, cur, conn = personal_api
    client.cookies.set(COOKIE, "owner")
    for path in ("/markers", "/base-location"):
        method = "POST" if path == "/markers" else "PUT"
        response = client.request(method, "/api/me" + path, json=dict(LOCATION, **overrides))
        assert response.status_code == 400
    conn.commit.assert_not_called()


def test_nonfinite_coordinate_is_rejected(personal_api):
    client, cur, conn = personal_api
    client.cookies.set(COOKIE, "owner")
    response = client.post("/api/me/markers", content='{"name":"위치","lat":1e999,"lng":127}',
                           headers={"Content-Type": "application/json"})
    assert response.status_code == 400
    conn.commit.assert_not_called()


def test_marker_list_and_base_location_use_session_owner(personal_api):
    client, cur, conn = personal_api
    client.cookies.set(COOKIE, "owner")
    cur.__iter__.return_value = iter([("m", "집", 35.82, 127.1, STAMP, STAMP)])
    response = client.get("/api/me/markers?userId=another-user")
    assert response.status_code == 200 and response.json()["items"][0]["id"] == "m"
    assert cur.execute.call_args.kwargs["u"] == "owner"
    assert response.headers["cache-control"] == "no-store"
    cur.fetchone.return_value = None
    assert client.get("/api/me/base-location?userId=another-user").json() == {"location": None}
    assert cur.execute.call_args.kwargs["u"] == "owner"


@pytest.mark.parametrize("method", ["PUT", "DELETE"])
def test_other_users_marker_cannot_be_changed(personal_api, method):
    client, cur, conn = personal_api
    client.cookies.set(COOKIE, "owner")
    cur.rowcount = 0
    response = client.request(method, "/api/me/markers/other-marker",
                              **({"json": LOCATION} if method == "PUT" else {}))
    assert response.status_code == 404
    assert cur.execute.call_args.kwargs["u"] == "owner"
    conn.commit.assert_not_called()


def test_marker_update_is_scoped_and_returns_saved_value(personal_api):
    client, cur, conn = personal_api
    client.cookies.set(COOKIE, "owner")
    cur.rowcount = 1
    cur.fetchone.return_value = ("m", "새 이름", 35.82, 127.1, STAMP, STAMP)
    result = client.put("/api/me/markers/m", json=dict(LOCATION, name="  새 이름  "))
    assert result.status_code == 200
    assert result.json()["marker"]["name"] == "새 이름"
    update = cur.execute.call_args_list[0]
    assert update.kwargs["u"] == "owner" and update.kwargs["name"] == "새 이름"
    conn.commit.assert_called_once()


def test_base_location_upsert_serializes_first_save(personal_api):
    client, cur, conn = personal_api
    client.cookies.set(COOKIE, "owner")
    cur.fetchone.side_effect = [("owner",), ("집", 35.82, 127.1, STAMP)]
    assert client.put("/api/me/base-location", json=LOCATION).status_code == 200
    assert "FOR UPDATE" in cur.execute.call_args_list[0].args[0]
    assert "MERGE INTO USER_BASE_LOCATION" in cur.execute.call_args_list[1].args[0]
    conn.commit.assert_called_once()


@pytest.mark.parametrize("path", ["/saved-places/P1/NO_SUCH_SPORT", "/saved-routes/99999"])
def test_missing_favorite_target_is_rejected(personal_api, path):
    client, cur, conn = personal_api
    client.cookies.set(COOKIE, "owner")
    cur.fetchone.side_effect = [("owner",), (0,)]
    assert client.put("/api/me" + path).status_code == 404
    assert not any("MERGE INTO" in call.args[0] for call in cur.execute.call_args_list)
    conn.commit.assert_not_called()


def test_saved_keys_match_existing_react_place_and_route_keys(personal_api):
    client, cur, conn = personal_api
    client.cookies.set(COOKIE, "owner")
    cur.__iter__.return_value = iter([
        ("PLACE", "P1", "RUNNING", None, STAMP),
        ("ROUTE", "ROUTE_1", "CYCLING", 1, STAMP),
    ])
    result = client.get("/api/me/saved-places")
    assert [item["key"] for item in result.json()["items"]] == ["P1:RUNNING", "ROUTE_1:CYCLING"]
    assert cur.execute.call_args.kwargs["u"] == "owner"


def test_cross_origin_changes_are_rejected(personal_api):
    client, cur, conn = personal_api
    client.cookies.set(COOKIE, "owner")
    headers = {"Origin": "https://another-site.example"}
    assert client.post("/api/me/markers", json=LOCATION, headers=headers).status_code == 403
    assert client.put("/api/me/base-location", json=LOCATION, headers=headers).status_code == 403
    assert client.put("/api/me/saved-places/P1/RUNNING", headers=headers).status_code == 403
    assert client.delete("/api/me/saved-routes/1", headers=headers).status_code == 403
    conn.commit.assert_not_called()
