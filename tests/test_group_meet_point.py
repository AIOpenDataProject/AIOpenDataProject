"""지도에서 고른 모임 위치(시설 ID 없이 좌표·이름)의 검사와 응답 모양을 DB 없이 확인한다."""
from datetime import datetime, timedelta

from fastapi import HTTPException
import pytest

from server import activity


class Cursor:
    """종목·시설 존재 여부만 대답하는 DB 대역."""

    def __init__(self, migrated=True):
        self.result = None
        self.migrated = migrated

    def execute(self, sql, binds=None, **kwargs):
        values = dict(binds or {}, **kwargs)
        if 'USER_TAB_COLUMNS' in sql:
            self.result = (1 if self.migrated else 0,)
        elif 'N_SPORT' in sql:
            self.result = (1 if values['s'] == 'RUNNING' else 0,)
        elif 'N_PLACE_SPORT' in sql:
            self.result = (1 if (values['p'], values['s']) == ('P1', 'RUNNING') else 0,)
        else:
            self.result = []
        return self

    def fetchone(self):
        return self.result

    def __iter__(self):
        return iter([])


@pytest.fixture(autouse=True)
def fresh_column_check(monkeypatch):
    monkeypatch.setattr(activity, '_meet_ready', False)
    monkeypatch.setattr(activity, '_ended_ready', False)


def form(**over):
    day = (datetime.now(activity.KST) + timedelta(days=1)).date().isoformat()
    data = dict(placeId=None, meetLat=35.848, meetLng=127.122, meetName='정문 앞', sport='RUNNING',
                title='지도 모임', desc='', date=day, start='10:00', max=4)
    data.update(over)
    return activity.GroupForm(**data)


def test_map_point_is_saved_without_place():
    values = activity.validate_group(Cursor(), form())
    assert values['p'] is None
    assert (values['y'], values['x'], values['m']) == (35.848, 127.122, '정문 앞')


def test_place_group_keeps_old_rule_and_clears_point():
    values = activity.validate_group(Cursor(), form(placeId='P1'))
    assert values['p'] == 'P1' and values['y'] is None and values['m'] is None
    with pytest.raises(HTTPException):
        activity.validate_group(Cursor(), form(placeId='P1', sport='TENNIS'))


@pytest.mark.parametrize('over', [dict(meetLat=None), dict(meetLat=10.0), dict(meetName='  '), dict(sport='NOPE')])
def test_map_point_needs_korean_coordinates_name_and_real_sport(over):
    with pytest.raises(HTTPException):
        activity.validate_group(Cursor(), form(**over))


def test_serialize_returns_meet_point():
    record = dict(group_id='g', host_user_id='h', place_id=None, meet_lat=35.848, meet_lng=127.122, meet_name='정문 앞',
                  sport_code='RUNNING', title='t', description=None, event_date='2099-01-01', start_time='10:00',
                  end_time='11:00', capacity=4, created_at='2026-11-14T10:00:00', cancelled=0, started=0, ended=0,
                  invite_code=None)
    group = activity.serialize_group(Cursor(), record, 'h')
    assert group['placeId'] == ''
    assert group['meet'] == dict(lat=35.848, lng=127.122, name='정문 앞')


def test_db_without_migration_keeps_place_groups_working():
    cur = Cursor(migrated=False)
    values = activity.validate_group(cur, form(placeId='P1'))
    assert activity.meet_sql(cur, values) == ('', '')
    assert 'y' not in values and 'MEET_LAT' not in activity.group_select(cur)
    with pytest.raises(HTTPException) as err:
        activity.validate_group(cur, form())
    assert err.value.status_code == 503
