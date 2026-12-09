"""에어코리아 대기오염정보(시도별 실시간 측정정보) 호출.

- 인증키는 .env 의 AIRKOREA_SERVICE_KEY (비어 있으면 KMA_SERVICE_KEY) 에서만 읽는다.
  data.go.kr 일반 인증키는 계정마다 하나라서 기상청 키와 같은 값이어도 된다.
- 한 번 호출로 전북 측정소 전체(약 45곳)의 미세먼지(PM10)·초미세먼지(PM2.5)를 받고,
  측정소 -> 시·군 대응표로 시·군 평균을 낸다. 측정값이 없는 시·군은 전북 평균을 쓴다.
- 측정값은 1시간마다 갱신되므로 30분 동안 메모리에 들고 있는다(하루 최대 48회 호출).
- DB 는 건드리지 않는다. 실패하거나 키가 없으면 available=False 를 돌려주고 추천은 그대로 동작한다.
"""
import json
import threading
import time
import urllib.parse
import urllib.request

from . import config

URL = "https://apis.data.go.kr/B552584/ArpltnInforInqireSvc/getCtprvnRltmMesureDnsty"
SIDO = "전북"
CACHE_SECONDS = 30 * 60
REALTIME_WINDOW_HOURS = 3  # 실시간 측정값이라 '지금'에서 3시간 넘게 떨어진 시간대에는 쓰지 않는다

# 전북특별자치도 실시간 대기정보시스템 측정소 현황(air.jeonbuk.go.kr/station/station.do)과
# 2026-12-09 실제 API 응답의 stationName 으로 확인. 이름 뒤 "(군산)" 같은 괄호는 떼고 찾는다.
# 새만금처럼 시·군이 애매한 측정소는 넣지 않았다(전북 평균에만 들어감).
STATION_MUNI = {
    "삼천동": "전주시", "노송동": "전주시", "팔복동": "전주시", "송천동": "전주시", "혁신동": "전주시",
    "여의동": "전주시", "효자동": "전주시", "서신동": "전주시", "중앙동": "전주시",
    "신풍동": "군산시", "소룡동": "군산시", "소룡동2": "군산시", "개정동": "군산시", "옥산면": "군산시",
    "비응도": "군산시", "비응도동": "군산시", "사정동": "군산시", "말도": "군산시", "군산항": "군산시",
    "함열읍": "익산시", "팔봉동": "익산시", "모현동": "익산시", "남중동": "익산시", "삼기면": "익산시",
    "용동면": "익산시", "춘포면": "익산시", "여산면": "익산시", "금마면": "익산시",
    "연지동": "정읍시", "신태인": "정읍시", "신태인읍": "정읍시", "영파동": "정읍시",
    "죽항동": "남원시", "운봉읍": "남원시",
    "요촌동": "김제시", "광활면": "김제시",
    "고산면": "완주군", "구이면": "완주군", "봉동읍": "완주군",
    "진안읍": "진안군",
    "무주읍": "무주군", "안성면": "무주군",
    "장수읍": "장수군", "장계면": "장수군",
    "임실읍": "임실군", "관촌면": "임실군", "운암면": "임실군",
    "순창읍": "순창군",
    "고창읍": "고창군", "심원면": "고창군",
    "부안읍": "부안군", "계화면": "부안군",
}

# 환경부 예보 등급 기준(㎍/㎥). 1 좋음 2 보통 3 나쁨 4 매우나쁨
PM10_CUTS = (30, 80, 150)
PM25_CUTS = (15, 35, 75)
GRADE_LABEL = {1: "좋음", 2: "보통", 3: "나쁨", 4: "매우나쁨"}

_cache = {"at": 0.0, "data": None}
_lock = threading.Lock()


def service_key_raw():
    return config.AIRKOREA_SERVICE_KEY or config.KMA_SERVICE_KEY


def grade(value, cuts):
    if value is None:
        return None
    for i, cut in enumerate(cuts, start=1):
        if value <= cut:
            return i
    return 4


def _num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None  # "-" 또는 빈 값 = 점검·통신장애


def _fetch():
    key = service_key_raw()
    key = key if "%" in key else urllib.parse.quote(key, safe="")
    params = urllib.parse.urlencode(
        {"returnType": "json", "numOfRows": 200, "pageNo": 1, "sidoName": SIDO, "ver": "1.0"}
    )
    with urllib.request.urlopen(f"{URL}?serviceKey={key}&{params}", timeout=10) as res:
        raw = res.read()
    try:
        body = json.loads(raw.decode("utf-8"))
    except ValueError:
        raise RuntimeError(raw.decode("utf-8", "replace")[:200])  # 키 오류는 XML로 옴
    header = body["response"]["header"]
    if header["resultCode"] != "00":
        raise RuntimeError(header.get("resultMsg", "에어코리아 오류"))
    return body["response"]["body"]["items"] or []


def station_muni(name):
    name = (name or "").strip()
    return STATION_MUNI.get(name) or STATION_MUNI.get(name.split("(")[0].strip())


def summarize(rows):
    """측정소 행 목록 -> {"by_muni": {시군: 요약}, "all": 전북 요약}."""
    groups, everything = {}, []
    data_time = None
    for r in rows:
        pm10, pm25 = _num(r.get("pm10Value")), _num(r.get("pm25Value"))
        if pm10 is None and pm25 is None:
            continue
        if r.get("dataTime") and (data_time is None or r["dataTime"] > data_time):
            data_time = r["dataTime"]  # 통신장애 측정소는 옛 시각이 올 수 있어 가장 최근 값
        row = (r.get("stationName"), pm10, pm25)
        everything.append(row)
        muni = station_muni(r.get("stationName"))
        if muni:
            groups.setdefault(muni, []).append(row)

    def pack(muni, stations, scope):
        p10 = [s[1] for s in stations if s[1] is not None]
        p25 = [s[2] for s in stations if s[2] is not None]
        pm10 = round(sum(p10) / len(p10)) if p10 else None
        pm25 = round(sum(p25) / len(p25)) if p25 else None
        g10, g25 = grade(pm10, PM10_CUTS), grade(pm25, PM25_CUTS)
        worst = max([g for g in (g10, g25) if g], default=None)
        return {
            "available": worst is not None,
            "municipality": muni,
            "scope": scope,  # MUNICIPALITY: 그 시·군 측정소 평균, PROVINCE: 전북 평균으로 대신함
            "stations": [s[0] for s in stations],
            "data_time": data_time,
            "pm10": pm10,
            "pm25": pm25,
            "pm10_grade": g10,
            "pm25_grade": g25,
            "pm10_label": GRADE_LABEL.get(g10),
            "pm25_label": GRADE_LABEL.get(g25),
            "grade": worst,
            "label": GRADE_LABEL.get(worst),
        }

    return {
        "by_muni": {m: pack(m, s, "MUNICIPALITY") for m, s in groups.items()},
        "all": pack(None, everything, "PROVINCE") if everything else None,
    }


def _summary(fetcher=None):
    with _lock:
        if _cache["data"] is not None and time.time() - _cache["at"] < CACHE_SECONDS:
            return _cache["data"]
        data = summarize((fetcher or _fetch)())
        _cache.update(at=time.time(), data=data)
        return data


def unavailable(reason):
    return {"available": False, "reason": reason}


def get_air_by_muni(at=None, now=None, fetcher=None):
    """{시군: 요약} 과 전북 평균을 돌려준다. 못 쓰면 ({}, 사유 dict)."""
    if fetcher is None:
        if not service_key_raw():
            return {}, unavailable("NO_API_KEY")
        if not config.EXTERNAL_APIS_ENABLED:
            return {}, unavailable("DISABLED")
    if at is not None and now is not None and abs((at - now).total_seconds()) > REALTIME_WINDOW_HOURS * 3600:
        return {}, unavailable("NOT_REALTIME")
    try:
        data = _summary(fetcher)
    except Exception:  # 네트워크·키 오류. 대기질이 없어도 추천은 동작해야 함
        return {}, unavailable("FETCH_FAILED")
    if not data["all"]:
        return {}, unavailable("NO_DATA")
    return data["by_muni"], data["all"]


def air_for(by_muni, fallback, municipality):
    """시·군 요약, 없으면 전북 평균(scope=PROVINCE)."""
    hit = by_muni.get(municipality)
    if hit:
        return hit
    if fallback.get("available"):
        return {**fallback, "municipality": municipality}
    return fallback
