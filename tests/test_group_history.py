
"""지난 모임의 목록·상세·초대 코드 권한을 실제 DB 변경 없이 검증한다."""
from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest

from server import activity


@pytest.fixture
def history_api(monkeypatch):
    records = {}
    for phase, started, ended in [('future', False, False), ('live', True, False), ('past', True, True)]:
        for private in [False, True]:
            gid = phase + ('-private' if private else '-public')
            records[gid] = dict(
                group_id=gid, host_user_id='host', place_id='P1', sport_code='RUNNING',
                title=gid, description='참여자용 기록', event_date='2026-11-01' if ended else '2099-01-01',
                start_time='10:00', end_time='11:00', capacity=4, created_at='2026-10-01T10:00:00',
                cancelled=0, started=int(started), ended=int(ended), invite_code='482915' if private else None,
            )

    class Cursor:
        """Oracle이 반환하는 회원·모임 조회 행을 제공하는 읽기 전용 DB 대역."""

        def __init__(self):
            self.data = []

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def execute(self, sql, binds=None, **kwargs):
            values = dict(binds or {}, **kwargs)
            self.data = []
            if sql.startswith('SELECT LEFT_AT FROM GROUP_MEMBER'):
                user = values['u']
                self.data = [(None,)] if user in ['host', 'member'] else [('2026-10-31T10:00:00',)] if user == 'left' else []
            elif sql.startswith('SELECT USER_ID,') and 'FROM GROUP_MEMBER' in sql:
                self.data = [
                    ('host', '2026-10-01T10:00:00', None),
                    ('member', '2026-10-01T11:00:00', None),
                    ('left', '2026-10-01T12:00:00', '2026-10-31T10:00:00'),
                ]
            elif sql.startswith('SELECT USER_ID,NICKNAME FROM USER_PROFILE'):
                self.data = [(uid, uid) for uid in values.values()]
            elif 'USER_TAB_COLUMNS' in sql:
                self.data = [(0,)]  # 06_group_meet_point.sql 실행 전 DB처럼 지도 위치 칸 없음
            elif sql.startswith('SELECT i.GROUP_ID'):
                gid = next((g for g, record in records.items() if record['invite_code'] == values['c'] and not record['cancelled']), None)
                if gid:
                    self.data = [(gid,)]
            elif not sql.startswith(activity.GROUP_SELECT):
                raise AssertionError('Unexpected SQL in history test')

        def fetchone(self):
            return self.data[0] if self.data else None

        def __iter__(self):
            return iter(self.data)

    class Connection:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def cursor(self):
            return Cursor()

    class Pool:
        def acquire(self):
            return Connection()

    monkeypatch.setattr(activity, 'get_pool', lambda: Pool())
    monkeypatch.setattr(activity, 'current_id', lambda cur, request: request.headers['x-test-user'])
    monkeypatch.setattr(activity, 'limit', lambda request: None)
    monkeypatch.setattr(activity, '_meet_ready', False)
    monkeypatch.setattr(activity, 'rows', lambda cur: list(records.values()))
    monkeypatch.setattr(activity, 'get_group', lambda cur, gid: records[gid])
    monkeypatch.setattr(activity, 'schedule_rows', lambda cur, uid: [])
    app = FastAPI()
    app.include_router(activity.router)
    with TestClient(app) as client:
        yield client, records


@pytest.mark.parametrize('user', ['host', 'member', 'left', 'outsider'])
def test_history_state_only_returns_own_completed_groups(history_api, user):
    client, records = history_api
    response = client.get('/api/activity/state', headers={'x-test-user': user})
    assert response.status_code == 200
    groups = {group['id']: group for group in response.json()['groups']}
    expected = set(records) if user in ['host', 'member'] else {'future-public'}
    assert set(groups) == expected
    for group in groups.values():
        assert group['status'] == ('COMPLETED' if group['id'].startswith('past') else 'IN_PROGRESS' if group['id'].startswith('live') else 'RECRUITING')
    assert response.headers['cache-control'] == 'no-store'


@pytest.mark.parametrize('user', ['host', 'member', 'left', 'outsider'])
@pytest.mark.parametrize('gid', ['past-public', 'past-private', 'live-public', 'live-private', 'future-public', 'future-private'])
def test_completed_preview_cannot_be_opened_by_code_or_public_visibility(history_api, user, gid):
    client, _ = history_api
    response = client.post('/api/activity/groups/' + gid + '/preview', json={'code': '482915'}, headers={'x-test-user': user})
    allowed = gid.startswith('future') or user in ['host', 'member']
    assert response.status_code == (200 if allowed else 403)
    if allowed:
        assert response.json()['group']['id'] == gid
    else:
        assert 'group' not in response.json()
        assert '지난 모임' in response.json()['detail']


@pytest.mark.parametrize('user', ['host', 'member', 'left', 'outsider'])
@pytest.mark.parametrize('ended', [False, True])
def test_completed_code_lookup_requires_participation(history_api, user, ended):
    client, records = history_api
    records.pop('live-private')
    records.pop('future-private' if ended else 'past-private')
    response = client.post('/api/activity/groups/lookup', json={'code': '482915'}, headers={'x-test-user': user})
    assert response.status_code == (200 if not ended or user in ['host', 'member'] else 403)
    if response.status_code == 200:
        assert response.json()['group']['id'] == ('past-private' if ended else 'future-private')


def test_private_future_group_still_requires_a_valid_code(history_api):
    client, _ = history_api
    response = client.post('/api/activity/groups/future-private/preview', json={'code': '000000'}, headers={'x-test-user': 'outsider'})
    assert response.status_code == 403


def test_invalid_invite_code_does_not_return_history(history_api):
    client, _ = history_api
    response = client.post('/api/activity/groups/lookup', json={'code': '000000'}, headers={'x-test-user': 'outsider'})
    assert response.status_code == 404


@pytest.mark.parametrize('user', ['host', 'member', 'left', 'outsider'])
def test_start_time_archives_even_before_end_and_invite_cannot_bypass_it(history_api, user):
    client, records = history_api
    records.pop('past-private')
    records.pop('future-private')
    response = client.post('/api/activity/groups/lookup', json={'code': '482915'}, headers={'x-test-user': user})
    assert response.status_code == (200 if user in ['host', 'member'] else 403)
    if response.status_code == 200:
        group = response.json()['group']
        assert group['id'] == 'live-private'
        assert group['inHistory'] is True
        assert group['status'] == 'IN_PROGRESS'
        assert group['desc'] == '참여자용 기록'
