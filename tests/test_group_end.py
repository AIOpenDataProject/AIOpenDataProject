"""종료 시간 입력 제거(시작 + 12시간)와 모임장의 '모임 끝내기'를 DB 없이 확인한다."""
from datetime import datetime, timedelta

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
import pytest

from server import activity


@pytest.fixture(autouse=True)
def fresh_column_check(monkeypatch):
    monkeypatch.setattr(activity, '_meet_ready', False)
    monkeypatch.setattr(activity, '_ended_ready', False)


class Columns:
    """USER_TAB_COLUMNS 와 종목 확인에만 대답하는 DB 대역."""

    def __init__(self, ended=True):
        self.ended = ended
        self.result = None

    def execute(self, sql, binds=None, **kwargs):
        values = dict(binds or {}, **kwargs)
        if 'USER_TAB_COLUMNS' in sql:
            self.result = (1 if 'ENDED_AT' not in sql or self.ended else 0,)
        elif 'N_PLACE_SPORT' in sql:
            self.result = (1 if (values['p'], values['s']) == ('P1', 'RUNNING') else 0,)
        return self

    def fetchone(self):
        return self.result


def form(**over):
    day = (datetime.now(activity.KST) + timedelta(days=1)).date().isoformat()
    data = dict(placeId='P1', sport='RUNNING', title='아침 러닝', desc='', date=day, start='22:30', max=4)
    data.update(over)
    return activity.GroupForm(**data)


def test_end_is_start_plus_12_hours_even_across_midnight():
    values = activity.validate_group(Columns(), form())
    start, end = datetime.fromisoformat(values['a']), datetime.fromisoformat(values['b'])
    assert end - start == timedelta(hours=12)
    assert end.date() > start.date()


def test_legacy_explicit_end_is_validated_while_new_clients_omit_it():
    # The integrated API retains the existing documented legacy contract.
    # New forms omit end and receive 12 hours; invalid explicit ends still fail.
    with pytest.raises(HTTPException) as error:
        activity.validate_group(Columns(), form(end='01:00'))
    assert error.value.status_code == 400
    values = activity.validate_group(Columns(), form(end='23:30'))
    assert datetime.fromisoformat(values['b']) - datetime.fromisoformat(values['a']) == timedelta(hours=1)


def test_ended_rule_uses_ended_at_only_after_migration():
    assert 'ENDED_AT' in activity.group_select(Columns(ended=True))
    activity._ended_ready = False
    sql = activity.group_select(Columns(ended=False))
    assert 'ENDED_AT' not in sql and 'g.ENDS_AT<=SYSTIMESTAMP' in sql


@pytest.fixture
def end_api(monkeypatch):
    state = dict(migrated=True, record=None, updates=[])

    class Cursor:
        def __enter__(self): return self
        def __exit__(self, *args): return False

        def execute(self, sql, binds=None, **kwargs):
            self.row = None
            if 'USER_TAB_COLUMNS' in sql:
                self.row = (1 if state['migrated'] else 0,)
            elif sql.startswith('UPDATE EXERCISE_GROUP SET ENDED_AT'):
                state['updates'].append(kwargs['g'])
            elif 'FOR UPDATE' in sql:
                self.row = ('g',)
            return self

        def fetchone(self):
            return self.row

    class Conn:
        def __enter__(self): return self
        def __exit__(self, *args): return False
        def cursor(self): return Cursor()
        def commit(self): pass

    class Pool:
        def acquire(self): return Conn()

    monkeypatch.setattr(activity, 'get_pool', lambda: Pool())
    monkeypatch.setattr(activity, 'write_guard', lambda request: None)
    monkeypatch.setattr(activity, 'current_id', lambda cur, request: request.headers.get('x-user', 'host'))
    monkeypatch.setattr(activity, 'lock_group', lambda cur, gid: state['record'])
    monkeypatch.setattr(activity, 'group_result', lambda cur, gid, uid: {'group': {'id': gid, 'status': 'COMPLETED'}})
    app = FastAPI()
    app.include_router(activity.router)
    return TestClient(app), state


def record(**over):
    data = dict(group_id='g', host_user_id='host', cancelled=0, started=1, ended=0)
    data.update(over)
    return data


@pytest.mark.parametrize('over,user,status', [
    ({}, 'host', 200),
    ({}, 'member', 403),
    (dict(started=0), 'host', 409),
    (dict(ended=1), 'host', 409),
    (dict(cancelled=1), 'host', 409),
])
def test_host_can_end_started_group(end_api, over, user, status):
    client, state = end_api
    state['record'] = record(**over)
    response = client.post('/api/activity/groups/g/end', headers={'x-user': user})
    assert response.status_code == status
    assert state['updates'] == (['g'] if status == 200 else [])


def test_end_needs_migration(end_api):
    client, state = end_api
    state['migrated'] = False
    state['record'] = record()
    assert client.post('/api/activity/groups/g/end').status_code == 503
