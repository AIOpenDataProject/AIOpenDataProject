"""모임 종료시간·상태 규칙. 종료시간 입력이 없으면 시작 후 12시간을 사용한다."""
from datetime import timedelta

from fastapi import HTTPException

DEFAULT_GROUP_DURATION = timedelta(hours=12)


def resolve_group_end(start, legacy_end=None):
    try:
        end = legacy_end if legacy_end is not None else start + DEFAULT_GROUP_DURATION
    except OverflowError:
        raise HTTPException(400, "모임 날짜가 지원 범위를 벗어났습니다.")
    if end <= start:
        raise HTTPException(400, "종료 시간은 시작 시간보다 늦어야 합니다.")
    return end


def group_status(record, member_count):
    if record["cancelled"]:
        return "CANCELLED"
    if record["ended"]:
        return "COMPLETED"
    if record["started"]:
        return "IN_PROGRESS"
    return "FULL" if member_count >= record["capacity"] else "RECRUITING"


def is_group_history(record):
    """목록·조회 권한의 이력 기준은 실제 종료 시각이 아닌 시작 시각이다."""
    return bool(record.get('started') or record['ended'])
