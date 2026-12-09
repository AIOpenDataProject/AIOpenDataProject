"""기상청 단기예보(getVilageFcst) 호출.

- 인증키는 .env 의 KMA_SERVICE_KEY 에서만 읽는다 (노션 코드처럼 코드에 적지 않기).
- 기상청은 위경도가 아니라 5km 격자(nx, ny)를 쓰므로 좌표를 격자로 바꿔서 부른다.
- 같은 격자·같은 발표시각은 30분 동안 다시 부르지 않는다(캐시).
- 실패하거나 키가 없으면 available=False 를 돌려주고, 추천은 날씨 점수 없이 계산된다.
"""
from concurrent.futures import ThreadPoolExecutor
import json
import logging
import math
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone

from . import config

URL = "https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst"
BASE_HOURS = [2, 5, 8, 11, 14, 17, 20, 23]  # 하루 8번 발표, 발표 10분 뒤부터 조회 가능
CACHE_SECONDS = 30 * 60

SKY = {"1": "맑음", "3": "구름많음", "4": "흐림"}
PTY = {"0": "없음", "1": "비", "2": "비/눈", "3": "눈", "4": "소나기"}

_cache = {}
_fetch_locks = {}  # 같은 격자·발표시각을 여러 요청이 동시에 부르지 않도록
_fetch_locks_guard = threading.Lock()
log = logging.getLogger("playlist.weather")

# 시·군 대표 지점 = 시청·군청 (위도, 경도). 시·군별 예보는 이 지점이 속한 5km 격자로 조회한다.
MUNI_POINTS = {
    "전주시": (35.8242, 127.1480),
    "군산시": (35.9676, 126.7369),
    "익산시": (35.9483, 126.9577),
    "정읍시": (35.5699, 126.8560),
    "남원시": (35.4164, 127.3905),
    "김제시": (35.8036, 126.8809),
    "완주군": (35.9047, 127.1622),
    "진안군": (35.7917, 127.4248),
    "무주군": (36.0068, 127.6608),
    "장수군": (35.6474, 127.5212),
    "임실군": (35.6178, 127.2890),
    "순창군": (35.3744, 127.1374),
    "고창군": (35.4358, 126.7020),
    "부안군": (35.7318, 126.7334),
}


def to_grid(lat, lng):
    """위경도 -> 기상청 격자 (기상청 제공 LCC 변환식)."""
    re, grid = 6371.00877, 5.0
    slat1, slat2, olon, olat = 30.0, 60.0, 126.0, 38.0
    xo, yo = 43, 136
    degrad = math.pi / 180.0
    re /= grid
    slat1, slat2, olon, olat = slat1 * degrad, slat2 * degrad, olon * degrad, olat * degrad
    sn = math.log(math.cos(slat1) / math.cos(slat2)) / math.log(
        math.tan(math.pi * 0.25 + slat2 * 0.5) / math.tan(math.pi * 0.25 + slat1 * 0.5)
    )
    sf = math.tan(math.pi * 0.25 + slat1 * 0.5) ** sn * math.cos(slat1) / sn
    ro = re * sf / math.tan(math.pi * 0.25 + olat * 0.5) ** sn
    ra = re * sf / math.tan(math.pi * 0.25 + lat * degrad * 0.5) ** sn
    theta = lng * degrad - olon
    if theta > math.pi:
        theta -= 2.0 * math.pi
    if theta < -math.pi:
        theta += 2.0 * math.pi
    theta *= sn
    nx = math.floor(ra * math.sin(theta) + xo + 0.5)
    ny = math.floor(ro - ra * math.cos(theta) + yo + 0.5)
    return nx, ny


def latest_base(now):
    """지금 조회할 수 있는 가장 최근 발표시각."""
    t = now - timedelta(minutes=10)
    for h in reversed(BASE_HOURS):
        if t.hour >= h:
            return t.replace(hour=h, minute=0, second=0, microsecond=0)
    prev = t - timedelta(days=1)
    return prev.replace(hour=23, minute=0, second=0, microsecond=0)


def _service_key():
    key = config.KMA_SERVICE_KEY
    # data.go.kr 의 "Encoding" 키(이미 %가 들어 있음)를 넣어도, "Decoding" 키를 넣어도 동작하게
    return key if "%" in key else urllib.parse.quote(key, safe="")


def _fetch(nx, ny, base):
    params = urllib.parse.urlencode(
        {
            "pageNo": 1,
            "numOfRows": 1000,
            "dataType": "JSON",
            "base_date": base.strftime("%Y%m%d"),
            "base_time": base.strftime("%H%M"),
            "nx": nx,
            "ny": ny,
        }
    )
    url = f"{URL}?serviceKey={_service_key()}&{params}"
    with urllib.request.urlopen(url, timeout=10) as res:
        raw = res.read()
    try:
        body = json.loads(raw.decode("utf-8"))
    except ValueError:
        # 키 오류 등은 JSON이 아니라 XML로 옴 (예: SERVICE_KEY_IS_NOT_REGISTERED_ERROR)
        raise RuntimeError(raw.decode("utf-8", "replace")[:200])
    header = body["response"]["header"]
    if header["resultCode"] != "00":
        raise RuntimeError(header.get("resultMsg", "기상청 오류"))

    by_time = {}  # "YYYYMMDDHHMM" -> {category: value}
    for item in body["response"]["body"]["items"]["item"]:
        key = item["fcstDate"] + item["fcstTime"]
        by_time.setdefault(key, {})[item["category"]] = item["fcstValue"]
    return by_time


def _forecasts(nx, ny, base):
    key = (nx, ny, base)
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < CACHE_SECONDS:
        return hit[1]
    with _fetch_locks_guard:
        lock = _fetch_locks.setdefault(key, threading.Lock())
    with lock:  # 먼저 부른 요청이 받아 오면 나머지는 그 결과를 같이 쓴다
        hit = _cache.get(key)
        if hit and time.time() - hit[0] < CACHE_SECONDS:
            return hit[1]
        data = _fetch(nx, ny, base)
        _cache[key] = (time.time(), data)
        return data


def get_weather(lat, lng, at, now=None):
    now = now or datetime.now(at.tzinfo)
    nx, ny = to_grid(lat, lng)
    result = {"available": False, "nx": nx, "ny": ny, "reason": None}
    if not config.KMA_SERVICE_KEY:
        result["reason"] = "NO_API_KEY"
        return result
    if not config.EXTERNAL_APIS_ENABLED:
        result["reason"] = "DISABLED"
        return result
    slot = at.replace(minute=0, second=0, microsecond=0)
    base = latest_base(now)
    values = None
    try:
        # 발표 자료는 발표 1시간 뒤부터 들어 있어서, '지금' 시각이 최신 발표에 없으면 바로 전 발표를 본다
        # (예: 23:30 조회 → 23시 발표는 00시부터 → 20시 발표의 23시 값을 사용)
        for b in (base, base - timedelta(hours=3)):
            data = _forecasts(nx, ny, b)
            values = data.get(slot.strftime("%Y%m%d%H%M"))
            if values is not None:
                base = b
                break
    except Exception:  # 네트워크·키 오류 등. 날씨가 없어도 추천은 동작해야 함
        result["reason"] = "FETCH_FAILED"
        return result

    if values is None:
        result["reason"] = "OUT_OF_RANGE"  # 예보 범위(약 3일) 밖이거나 이미 지난 시각
        return result

    def num(code):
        v = values.get(code)
        try:
            return float(v)
        except (TypeError, ValueError):
            return None

    result.update(
        {
            "available": True,
            "issued_at": base.isoformat(),
            "forecast_at": slot.isoformat(),
            "temp_c": num("TMP"),
            "pop": num("POP"),  # 강수확률 %
            "wind_ms": num("WSD"),
            "humidity": num("REH"),
            "sky": SKY.get(values.get("SKY")),
            "precip_type": PTY.get(values.get("PTY")),
        }
    )
    return result


def get_regional_weather(places, at, base_weather=None, fetcher=None):
    """시·군별 대표 좌표(시청·군청, MUNI_POINTS)로 기상청 단기예보를 병렬 조회한다(격자당 30분 캐시 재사용).
    표에 없는 시·군만 그 시·군의 첫 시설 좌표를 쓴다.

    전북 14개 시·군 기준 30분 주기 호출 시 일 최대 ~672회(공공데이터 무료 한도 10,000회의 6.7%).
    API 키가 없거나 비활성화 상태면 빈 딕셔너리를 즉시 반환한다.
    """
    fetch_fn = fetcher or get_weather
    if fetch_fn is get_weather and (not config.KMA_SERVICE_KEY or not config.EXTERNAL_APIS_ENABLED):
        return {}

    reps = {}
    for p in places:
        muni = p.get("municipality")
        if not muni or muni in reps:
            continue
        if muni in MUNI_POINTS:
            reps[muni] = MUNI_POINTS[muni]
        elif p.get("latitude") is not None and p.get("longitude") is not None:
            reps[muni] = (p["latitude"], p["longitude"])
    if not reps:
        return {}

    base_grid = (base_weather["nx"], base_weather["ny"]) if base_weather and base_weather.get("available") else None
    result = {}
    to_fetch = {}
    for muni, (plat, plng) in reps.items():
        if base_grid and to_grid(plat, plng) == base_grid:
            result[muni] = base_weather
        else:
            to_fetch[muni] = (plat, plng)

    if not to_fetch:
        return result

    with ThreadPoolExecutor(max_workers=min(6, len(to_fetch))) as pool:
        futs = {muni: pool.submit(fetch_fn, plat, plng, at) for muni, (plat, plng) in to_fetch.items()}
        for muni, fut in futs.items():
            try:
                w = fut.result(timeout=12)
                if w and w.get("available"):
                    result[muni] = w
            except Exception:
                continue
    return result


# ---------- 미리 받아 두기 ----------
# 추천 목록은 시·군 14곳 예보가 다 있어야 점수를 계산한다(순서가 바뀌지 않도록 기다림).
# 기상청 한 번에 약 1초라 처음 요청이 몇 초 걸리므로, 서버가 켜질 때와 그 뒤 주기적으로 미리 받아 둔다.
WARM_INTERVAL_SECONDS = 10 * 60
_KST = timezone(timedelta(hours=9))
_warm_started = False


def warm_weather(places, points=()):
    """시·군별 예보와 자주 쓰는 지점(points) 예보를 캐시에 채운다. 실패해도 조용히 넘어간다."""
    if not config.KMA_SERVICE_KEY or not config.EXTERNAL_APIS_ENABLED:
        return
    now = datetime.now(_KST)
    for lat, lng in points:
        get_weather(lat, lng, now)
    get_regional_weather(places, now)


def start_weather_warmer(get_places, points=(), also=None):
    """백그라운드에서 WARM_INTERVAL_SECONDS 마다 warm_weather 를 돈다 (서버당 한 번만 시작).
    also: 같이 미리 불러 둘 함수 (예: 대기질). 실패해도 날씨 미리 받기는 계속한다."""
    global _warm_started
    if _warm_started or not config.KMA_SERVICE_KEY or not config.EXTERNAL_APIS_ENABLED:
        return
    _warm_started = True

    def loop():
        while True:
            try:
                warm_weather(get_places(), points)
            except Exception as exc:  # 날씨 미리 받기가 실패해도 서버는 계속 동작
                log.warning("날씨 미리 받기 실패: %s", exc)
            if also:
                try:
                    also()
                except Exception as exc:
                    log.warning("대기질 미리 받기 실패: %s", exc)
            time.sleep(WARM_INTERVAL_SECONDS)

    threading.Thread(target=loop, name="weather-warmer", daemon=True).start()
