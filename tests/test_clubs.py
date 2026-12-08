"""정기 모임 API의 소개글 생성, 입력 검증 및 삭제 권한 테스트."""
from contextlib import closing
import sqlite3
from unittest.mock import MagicMock

from fastapi.testclient import TestClient

from server import clubs
from server.app.main import app
from server.clubs import AiDraftRequest, ClubForm, ClubSessionForm, build_smart_draft

client = TestClient(app)


def test_ai_draft_endpoint_returns_smart_draft(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    resp = client.post(
        "/api/clubs/ai-draft",
        json={
            "title": "전주 저녁 러닝 크루",
            "sportName": "러닝",
            "regionName": "전주시 덕진구",
            "homePlaceName": "덕진공원",
            "scheduleText": "매주 화·목 오후 7시 30분",
            "ageLabel": "20~30대",
            "genderLimit": "ALL",
            "joinMode": "APPROVAL",
            "keywords": "초보 환영, 5km 가볍게 뛰기",
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["source"] == "smart"
    assert "전주 저녁 러닝 크루" in body["draft"]
    assert "덕진공원" in body["draft"]
    assert "매주 화·목 오후 7시 30분" in body["draft"]
    assert "승인" in body["draft"]
    assert len(body["draft"]) <= 500


def test_smart_draft_handles_unknown_sport_and_direct_join():
    text = build_smart_draft(
        AiDraftRequest(
            title="군산 배드민턴",
            sportName="파크골프",
            regionName="군산시 수송동",
            joinMode="DIRECT",
        )
    )
    assert "군산 배드민턴" in text
    assert "바로 가입" in text
    assert len(text) <= 500


def test_club_form_and_session_form_validation():
    form = ClubForm(
        title="군산 초보 배드민턴",
        sport="BADMINTON",
        regionName="군산시 수송동",
        radiusKm=5,
        ageLabel="20~30대",
        ageMin=20,
        ageMax=39,
        genderLimit="ALL",
        strictCondition=True,
        joinMode="APPROVAL",
        joinQuestion="구력과 활동 가능한 요일을 알려주세요.",
        maxMembers=40,
    )
    assert form.strictCondition is True
    assert form.joinMode == "APPROVAL"

    sess = ClubSessionForm(
        title="수요 정기 배드민턴",
        date="2026-12-16",
        start="19:00",
        max=12,
        sessionType="REGULAR",
        membersOnly=True,
        repeatCount=4,
        repeatIntervalDays=7,
    )
    assert sess.repeatCount == 4
    assert sess.membersOnly is True


def test_delete_club_only_allows_the_creator(monkeypatch):
    with closing(sqlite3.connect(":memory:", check_same_thread=False)) as db:
        db.execute("CREATE TABLE EXERCISE_CLUB (CLUB_ID TEXT PRIMARY KEY, HOST_USER_ID TEXT)")
        db.execute("INSERT INTO EXERCISE_CLUB VALUES ('club-1', 'creator')")
        db.execute("INSERT INTO EXERCISE_CLUB VALUES ('club-2', 'creator')")
        db.commit()

        with closing(db.cursor()) as cur:
            conn = MagicMock()
            conn.cursor.return_value.__enter__.return_value = cur
            conn.commit.side_effect = db.commit
            pool = MagicMock()
            pool.acquire.return_value.__enter__.return_value = conn
            monkeypatch.setattr(clubs, "get_pool", lambda: pool)
            monkeypatch.setattr(clubs, "_club_tables_ready", True)
            monkeypatch.setattr(clubs, "current_id", lambda cur, request: request.headers["x-test-user"])

            path = "/api/clubs/club-1"
            denied = client.delete(path, headers={"x-test-user": "member"})
            assert denied.status_code == 403
            conn.commit.assert_not_called()

            deleted = client.delete(path, headers={"x-test-user": "creator"})
            assert deleted.status_code == 204
            assert deleted.content == b""
            conn.commit.assert_called_once()
            assert db.execute("SELECT CLUB_ID FROM EXERCISE_CLUB").fetchall() == [("club-2",)]

            missing = client.delete(path, headers={"x-test-user": "creator"})
            assert missing.status_code == 404
            conn.commit.assert_called_once()
