"""정기 모임 API의 소개글 생성, 입력 검증 및 관리 권한 테스트."""
from contextlib import closing
import sqlite3
from unittest.mock import MagicMock

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from server import clubs
from server.app.main import app
from server.clubs import AiDraftRequest, ClubForm, ClubSessionForm, build_smart_draft
from server.migrate_features import apply_club_capacity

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


def test_club_form_accepts_unlimited_capacity():
    fields = {"title": "러닝 모임", "sport": "RUNNING", "regionName": "전주시"}
    form = ClubForm(**fields, maxMembers=None)
    cur = MagicMock()
    cur.fetchone.side_effect = [(1,), ("Y",)]
    assert clubs.validate_club(cur, form)["maxm"] is None
    assert ClubForm(**fields).maxMembers == 30
    with pytest.raises(ValidationError):
        ClubForm(**fields, maxMembers=101)


@pytest.mark.parametrize("operation", ["join", "approval"])
@pytest.mark.parametrize(("capacity", "status"), [(None, 200), (3, 409)])
def test_club_membership_respects_optional_capacity(club_db, monkeypatch, operation, capacity, status):
    _, conn = club_db
    cur = MagicMock(rowcount=1)
    if operation == "join":
        path = "/api/clubs/club-1/join"
        actor, body = "applicant", {}
        results = [("club-1",), None]
    else:
        path = "/api/clubs/club-1/members/applicant/review"
        actor, body = "creator", {"decision": "APPROVE"}
        results = [("creator", capacity)]
    if capacity is not None:
        results.append((3,))
    cur.fetchone.side_effect = results

    conn.cursor.return_value.__enter__.return_value = cur
    monkeypatch.setattr(clubs, "rows", lambda cur: [{
        "status": "ACTIVE", "invite_code": None, "strict_condition": "N",
        "max_members": capacity, "join_mode": "DIRECT",
    }])
    monkeypatch.setattr(clubs, "serialize_club", lambda *args, **kwargs: {"members": [], "pendingMembers": []})
    monkeypatch.setattr(clubs, "club_profiles", lambda cur, uids: [])

    response = client.post(path, json=body, headers={"x-test-user": actor})
    assert response.status_code == status
    assert conn.commit.call_count == (1 if status == 200 else 0)


def test_club_capacity_migration_skips_already_nullable_column():
    cur = MagicMock()
    cur.fetchone.side_effect = [("N",), ("Y",), None]
    statement = apply_club_capacity(cur)
    assert statement == "ALTER TABLE EXERCISE_CLUB MODIFY (MAX_MEMBERS NULL)"
    assert apply_club_capacity(cur) is None
    assert apply_club_capacity(cur) is None
    assert sum(call.args == (statement,) for call in cur.execute.call_args_list) == 1


@pytest.fixture
def club_db(monkeypatch):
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
            yield db, conn


def test_delete_club_only_allows_the_creator(club_db):
    db, conn = club_db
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


def test_remove_club_member_only_affects_the_selected_joined_member(club_db):
    db, conn = club_db
    db.executescript("""
        CREATE TABLE CLUB_MEMBER (
            CLUB_ID TEXT, USER_ID TEXT, ROLE TEXT, MEMBER_STATUS TEXT, LEFT_AT TEXT,
            PRIMARY KEY (CLUB_ID, USER_ID)
        );
        INSERT INTO CLUB_MEMBER VALUES
            ('club-1', 'creator', 'HOST', 'JOINED', NULL),
            ('club-1', 'member', 'MEMBER', 'JOINED', NULL),
            ('club-1', 'applicant', 'MEMBER', 'PENDING', NULL),
            ('club-2', 'member', 'MEMBER', 'JOINED', NULL);
    """)
    path = "/api/clubs/club-1/members"
    creator = {"x-test-user": "creator"}

    assert client.delete(f"{path}/member", headers={"x-test-user": "member"}).status_code == 403
    assert client.delete(f"{path}/creator", headers=creator).status_code == 409
    assert client.delete(f"{path}/applicant", headers=creator).status_code == 404
    conn.commit.assert_not_called()

    removed = client.delete(f"{path}/member", headers=creator)
    assert removed.status_code == 204
    assert removed.content == b""
    assert client.delete(f"{path}/member", headers=creator).status_code == 404
    conn.commit.assert_called_once()
    assert db.execute("""
        SELECT CLUB_ID, USER_ID, MEMBER_STATUS, LEFT_AT IS NOT NULL
        FROM CLUB_MEMBER ORDER BY CLUB_ID, USER_ID
    """).fetchall() == [
        ("club-1", "applicant", "PENDING", 0),
        ("club-1", "creator", "JOINED", 0),
        ("club-1", "member", "LEFT", 1),
        ("club-2", "member", "JOINED", 0),
    ]


def test_serialize_club_sessions_includes_hosted_by_me(monkeypatch):
    rec = {
        "club_id": "club-1",
        "host_user_id": "host-1",
        "sport_code": "RUNNING",
        "title": "전주 러닝 크루",
        "description": "",
        "cover_image": None,
        "region_name": "전주시 덕진구",
        "radius_km": 5,
        "home_place_id": None,
        "home_lat": None,
        "home_lng": None,
        "home_place_name": None,
        "schedule_text": "",
        "age_label": "누구나",
        "age_min": None,
        "age_max": None,
        "gender_limit": "ALL",
        "strict_condition": "N",
        "join_mode": "DIRECT",
        "join_question": None,
        "max_members": 30,
        "status": "ACTIVE",
        "invite_code": None,
        "created_at": "2026-12-01T10:00:00",
    }
    member_rows = [
        ("host-1", "HOST", "JOINED", None, None, None, "", "2026-12-01T10:00:00", None),
        ("member-1", "MEMBER", "JOINED", None, None, None, "", "2026-12-02T10:00:00", None),
    ]
    session_rows = [
        {
            "group_id": "G1",
            "host_user_id": "host-1",
            "place_id": None,
            "meet_lat": 35.84,
            "meet_lng": 127.12,
            "meet_name": "덕진공원",
            "sport_code": "RUNNING",
            "title": "화요 정기 러닝",
            "description": "",
            "session_type": "REGULAR",
            "members_only": "N",
            "event_date": "2026-12-15",
            "start_time": "19:30",
            "capacity": 10,
            "cancelled": 0,
            "ended": 0,
            "member_count": 2,
            "joined_by_me": 1,
        }
    ]
    monkeypatch.setattr(clubs, "has_group_club_columns", lambda cur: True)
    monkeypatch.setattr(clubs, "rows", lambda cur: session_rows)

    cur = MagicMock()
    cur.__iter__.side_effect = lambda: iter(member_rows)

    as_host = clubs.serialize_club(cur, rec, "host-1", include_sessions=True)
    as_member = clubs.serialize_club(cur, rec, "member-1", include_sessions=True)

    assert as_host["sessions"][0]["hostId"] == "host-1"
    assert as_host["sessions"][0]["hostedByMe"] is True
    assert as_member["sessions"][0]["hostedByMe"] is False
