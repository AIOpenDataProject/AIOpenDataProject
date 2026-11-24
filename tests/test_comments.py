"""댓글 공개 조회, 회원 작성, 작성자만 삭제하는 권한 경계를 검증한다."""
from unittest.mock import MagicMock

from fastapi import HTTPException
from fastapi.testclient import TestClient
import pytest

from server import comments
from server.app.main import app
from server.auth import COOKIE


@pytest.fixture
def comment_api(monkeypatch):
    cur = MagicMock()
    conn = MagicMock()
    conn.cursor.return_value.__enter__.return_value = cur
    pool = MagicMock()
    pool.acquire.return_value.__enter__.return_value = conn
    monkeypatch.setattr(comments, "get_pool", lambda: pool)
    record = dict(group_id="g", host_user_id="host", ended=False, invite_code=None, cancelled=False)
    monkeypatch.setattr(comments, "get_group", lambda cursor, group_id: record)
    monkeypatch.setattr(comments, "lock_group", lambda cursor, group_id: record)

    def identity(cursor, request):
        value = request.cookies.get(COOKIE)
        if not value or value == "expired":
            raise HTTPException(401, "로그인이 필요합니다.")
        return value

    monkeypatch.setattr(comments, "current_id", identity)
    return TestClient(app), cur, conn, record


def comment_row(author="writer", content="주차는 정문 앞에서 해요"):
    return ("c", "g", author, "작성자", content, "2026-11-16T15:00:00+09:00")


def test_anonymous_can_read_public_comments(comment_api):
    client, cur, conn, record = comment_api
    cur.fetchone.return_value = (1,)
    cur.__iter__.return_value = iter([comment_row()])
    response = client.get("/api/activity/groups/g/comments")
    assert response.status_code == 200
    assert response.json()["items"][0]["authorName"] == "작성자"
    assert response.json()["total"] == 1
    assert response.headers["cache-control"] == "no-store"


def test_expired_session_does_not_block_public_read(comment_api):
    client, cur, conn, record = comment_api
    client.cookies.set(COOKIE, "expired")
    cur.fetchone.return_value = (0,)
    cur.__iter__.return_value = iter([])
    assert client.get("/api/activity/groups/g/comments").status_code == 200


def test_anonymous_cannot_write_or_delete(comment_api):
    client, cur, conn, record = comment_api
    assert client.post("/api/activity/groups/g/comments", json={"content": "내용"}).status_code == 401
    assert client.delete("/api/activity/groups/g/comments/c").status_code == 401
    conn.commit.assert_not_called()


def test_nonparticipant_member_can_write(comment_api):
    client, cur, conn, record = comment_api
    client.cookies.set(COOKIE, "writer")
    cur.fetchone.return_value = comment_row(content="내용")
    response = client.post("/api/activity/groups/g/comments", json={"content": "  내용  "})
    assert response.status_code == 201
    assert response.json()["comment"]["content"] == "내용"
    insert = next(call for call in cur.execute.call_args_list if "INSERT INTO GROUP_COMMENT" in call.args[0])
    assert insert.kwargs["u"] == "writer" and insert.kwargs["content"] == "내용"
    conn.commit.assert_called_once()


@pytest.mark.parametrize("content", ["", "   ", "\n\t", "가" * 1001])
def test_invalid_content_is_rejected(comment_api, content):
    client, cur, conn, record = comment_api
    client.cookies.set(COOKIE, "writer")
    assert client.post("/api/activity/groups/g/comments", json={"content": content}).status_code == 400
    conn.commit.assert_not_called()


def test_caller_cannot_supply_another_author(comment_api):
    client, cur, conn, record = comment_api
    client.cookies.set(COOKIE, "writer")
    response = client.post("/api/activity/groups/g/comments", json={"content": "내용", "authorId": "host"})
    assert response.status_code == 400
    conn.commit.assert_not_called()


@pytest.mark.parametrize("viewer", ["host", "other"])
def test_host_and_other_members_cannot_delete_someone_elses_comment(comment_api, viewer):
    client, cur, conn, record = comment_api
    client.cookies.set(COOKIE, viewer)
    cur.fetchone.return_value = ("writer",)
    assert client.delete("/api/activity/groups/g/comments/c").status_code == 403
    assert not any("DELETE FROM GROUP_COMMENT" in call.args[0] for call in cur.execute.call_args_list)
    conn.commit.assert_not_called()


def test_author_can_delete_after_leaving_group(comment_api):
    client, cur, conn, record = comment_api
    client.cookies.set(COOKIE, "writer")
    record.update(ended=True, invite_code="123456")
    cur.fetchone.return_value = ("writer",)
    cur.rowcount = 1
    assert client.delete("/api/activity/groups/g/comments/c").json() == {"status": "ok"}
    conn.commit.assert_called_once()


def test_missing_comment_is_not_deleted(comment_api):
    client, cur, conn, record = comment_api
    client.cookies.set(COOKIE, "writer")
    cur.fetchone.return_value = None
    assert client.delete("/api/activity/groups/wrong-group/comments/c").status_code == 404
    conn.commit.assert_not_called()


def test_concurrent_second_deletion_reports_missing(comment_api):
    client, cur, conn, record = comment_api
    client.cookies.set(COOKIE, "writer")
    cur.fetchone.return_value = ("writer",)
    cur.rowcount = 0
    assert client.delete("/api/activity/groups/g/comments/c").status_code == 404
    conn.commit.assert_not_called()


@pytest.mark.parametrize("private,ended", [(True, False), (False, True)])
def test_existing_private_and_past_group_permissions_are_preserved(comment_api, private, ended):
    client, cur, conn, record = comment_api
    record.update(ended=ended, invite_code="123456" if private else None)
    cur.fetchone.return_value = None  # 비참여자
    assert client.get("/api/activity/groups/g/comments").status_code == 403


def test_invite_code_allows_private_comment_read(comment_api):
    client, cur, conn, record = comment_api
    record["invite_code"] = "123456"
    cur.fetchone.side_effect = [None, (1,)]  # 비참여자, 댓글 수
    cur.__iter__.return_value = iter([comment_row()])
    assert client.get("/api/activity/groups/g/comments?code=123456").status_code == 200


def test_cross_site_writes_are_rejected(comment_api):
    client, cur, conn, record = comment_api
    client.cookies.set(COOKIE, "writer")
    headers = {"origin": "https://another-site.example"}
    assert client.post("/api/activity/groups/g/comments", json={"content": "내용"}, headers=headers).status_code == 403
    assert client.delete("/api/activity/groups/g/comments/c", headers=headers).status_code == 403
    conn.commit.assert_not_called()


@pytest.mark.parametrize('private', [False, True])
def test_nonparticipant_cannot_access_started_group_comments_even_with_invite(comment_api, private):
    client, cur, conn, record = comment_api
    record.update(started=True, ended=False, invite_code='123456' if private else None)
    cur.fetchone.return_value = None
    assert client.get('/api/activity/groups/g/comments?code=123456').status_code == 403
    client.cookies.set(COOKIE, 'outsider')
    assert client.post('/api/activity/groups/g/comments?code=123456', json={'content':'차단'}).status_code == 403
    assert client.post('/api/activity/groups/g/comments/c/like?code=123456').status_code == 403
    conn.commit.assert_not_called()
