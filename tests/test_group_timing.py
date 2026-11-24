"""종료시간 생략, 자정 경계, 기존 종료시간과 모임 상태 응답을 확인한다."""
from datetime import datetime, timedelta
from unittest.mock import MagicMock

from fastapi import HTTPException
import pytest

from server import activity
from server.group_timing import resolve_group_end


@pytest.mark.parametrize("start", [
    datetime(2030, 1, 1, 8, tzinfo=activity.KST),
    datetime(2030, 1, 1, 20, tzinfo=activity.KST),
    datetime(2030, 12, 31, 20, tzinfo=activity.KST),
])
def test_default_end_is_twelve_hours_with_calendar_rollover(start):
    assert resolve_group_end(start) == start + timedelta(hours=12)


@pytest.mark.parametrize("end_input", [None, ""])
def test_group_validation_accepts_omitted_or_empty_end(end_input):
    cur = MagicMock()
    cur.fetchone.return_value = (1,)
    form = activity.GroupForm(placeId="P1",sport="RUNNING",title="종료시간 검증",
                              date="2030-12-31",start="20:00",end=end_input,max=4)
    values = activity.validate_group(cur, form)
    assert values["a"] == "2030-12-31T20:00:00+09:00"
    assert values["b"] == "2031-01-01T08:00:00+09:00"


def test_existing_explicit_end_is_preserved_and_reversed_end_rejected():
    start = datetime(2030,1,1,10,tzinfo=activity.KST)
    end = start + timedelta(hours=1)
    assert resolve_group_end(start,end) == end
    with pytest.raises(HTTPException) as exc:
        resolve_group_end(start,start)
    assert exc.value.status_code == 400


def test_unsupported_calendar_overflow_returns_client_error():
    with pytest.raises(HTTPException) as exc:
        resolve_group_end(datetime(9999,12,31,20,tzinfo=activity.KST))
    assert exc.value.status_code == 400


@pytest.mark.parametrize("cancelled,started,ended,expected", [
    (0,0,0,"RECRUITING"),(0,1,0,"IN_PROGRESS"),(0,1,1,"COMPLETED"),(1,1,1,"CANCELLED"),
])
def test_group_response_exposes_full_timestamps_and_status(cancelled,started,ended,expected):
    cur = MagicMock()
    cur.__iter__.return_value = iter([])
    record = dict(group_id="g",host_user_id="host",place_id="P1",sport_code="RUNNING",
                  title="모임",description=None,event_date="2030-12-31",start_time="20:00",end_time="08:00",
                  end_date="2031-01-01",starts_at_iso="2030-12-31T20:00:00+09:00",
                  ends_at_iso="2031-01-01T08:00:00+09:00",capacity=4,created_at="2030-12-01T10:00:00",
                  cancelled=cancelled,started=started,ended=ended,invite_code=None)
    result = activity.serialize_group(cur,record,"host")
    assert result["status"] == expected
    assert result["endDate"] == "2031-01-01"
    assert result["endsAt"] == "2031-01-01T08:00:00+09:00"
