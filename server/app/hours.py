"""운영 상태(OPEN / CLOSED / UNKNOWN) 계산.

CLOSED_DAYS는 '토+일+법정휴일', '첫번째일요일+세번째일요일' 같은 자유 문장이라
요일로 확실히 알 수 있는 경우만 판단하고, 공휴일·명절은 모르는 것으로 둔다.
"""

WEEKDAY_NAMES = ["월", "화", "수", "목", "금", "토", "일"]  # datetime.weekday() 순서
ALWAYS_OPEN = {None, "연중무휴", "없음"}


def _minutes(hhmm):
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def _closed_by_day(closed_days, weekday):
    """True: 그 요일 휴무, None: 모름(격주 휴무 등), False: 휴무 아님."""
    if closed_days in ALWAYS_OPEN:
        return False
    day = WEEKDAY_NAMES[weekday]
    result = False
    for token in closed_days.replace(" ", "").split("+"):
        if token in (day, day + "요일"):
            return True
        if "번째" in token and token.endswith(day + "요일"):
            result = None  # 몇째 주인지까지는 계산하지 않음
    return result


def open_status(place, at):
    weekend = at.weekday() >= 5
    open_t = place.get("weekend_open" if weekend else "weekday_open")
    close_t = place.get("weekend_close" if weekend else "weekday_close")
    if not open_t or not close_t:
        return "UNKNOWN"

    closed = _closed_by_day(place.get("closed_days"), at.weekday())
    if closed is True:
        return "CLOSED"

    now = at.hour * 60 + at.minute
    start, end = _minutes(open_t), _minutes(close_t)
    if start <= end:
        inside = start <= now < end
    else:  # 자정을 넘겨 운영 (예: 18:00~02:00)
        inside = now >= start or now < end
    if not inside:
        return "CLOSED"
    return "UNKNOWN" if closed is None else "OPEN"


def hours_dict(place):
    def pair(a, b):
        return [a, b] if a and b else None

    return {
        "weekday": pair(place.get("weekday_open"), place.get("weekday_close")),
        "weekend": pair(place.get("weekend_open"), place.get("weekend_close")),
        "closed_days": place.get("closed_days"),
    }
