"""규칙 기반 적합도 점수 (API 명세 결정 3번: 종목·날씨·거리·편의시설 4항목).

배점(WEIGHTS)과 세부 규칙은 아직 팀이 정하지 않았다. 아래 숫자는 임시값이고,
노션의 '날씨 점수 20점 함수'를 쓰기로 하면 weather_ratio() 만 바꾸면 된다.
"""

WEIGHTS = {"sport": 30, "weather": 25, "distance": 25, "amenity": 20}  # 임시 배점, 합 100

# 종목 근거가 확실할수록 높게 (PLACE_SPORT.EVIDENCE_LEVEL)
EVIDENCE_RATIO = {
    "SOURCE_DECLARED": 1.0,
    "FACILITY_INFO_DECLARED": 1.0,
    "CURATED_RUNNING_SPOT": 1.0,
    "PARK_TEXT_CANDIDATE": 0.8,
    "RUNNING_CANDIDATE": 0.7,
    "BIKE_ROUTE_CANDIDATE": 0.7,
}

FULL_SCORE_MIN = 10  # 이동시간 10분 이내면 거리 만점
ZERO_SCORE_MIN = 60  # 60분 이상이면 0점


def sport_ratio(evidence_level):
    return EVIDENCE_RATIO.get(evidence_level, 0.7)


# 대기질 등급(미세먼지·초미세먼지 중 나쁜 쪽)별 야외 감점. 1 좋음 2 보통은 감점 없음
AIR_PENALTY = {3: 0.3, 4: 0.6}


def weather_ratio(weather, is_indoor):
    """0~1. 실내는 날씨·대기질 영향이 없다고 보고 만점.
    weather["air"] 에 에어코리아 요약이 있으면 나쁨 -0.3, 매우나쁨 -0.6."""
    if is_indoor:
        return 1.0
    ratio = 1.0
    air = weather.get("air") or {}
    if air.get("available"):
        ratio -= AIR_PENALTY.get(air.get("grade"), 0.0)
    pop = weather.get("pop") or 0
    ratio -= min(pop, 100) / 100 * 0.6  # 강수확률 100%면 -0.6
    if weather.get("precip_type") not in (None, "없음"):
        ratio -= 0.3
    temp = weather.get("temp_c")
    if temp is not None and (temp < 0 or temp > 30):
        ratio -= 0.2
    wind = weather.get("wind_ms") or 0
    if wind >= 9:
        ratio -= 0.2
    return max(ratio, 0.0)


def distance_ratio(travel_min):
    if travel_min <= FULL_SCORE_MIN:
        return 1.0
    if travel_min >= ZERO_SCORE_MIN:
        return 0.0
    return (ZERO_SCORE_MIN - travel_min) / (ZERO_SCORE_MIN - FULL_SCORE_MIN)


def amenity_ratio(has_parking, has_toilet):
    return (0.5 if has_parking else 0.0) + (0.5 if has_toilet else 0.0)


def score(evidence_level, travel_min, has_parking, has_toilet, is_indoor, weather):
    """점수 dict 반환. 날씨를 못 받으면 weather=None 이고, 나머지 3항목만으로 100점 환산한다."""
    parts = {
        "sport": WEIGHTS["sport"] * sport_ratio(evidence_level),
        "distance": WEIGHTS["distance"] * distance_ratio(travel_min),
        "amenity": WEIGHTS["amenity"] * amenity_ratio(has_parking, has_toilet),
    }
    max_total = WEIGHTS["sport"] + WEIGHTS["distance"] + WEIGHTS["amenity"]
    if weather is not None:
        parts["weather"] = WEIGHTS["weather"] * weather_ratio(weather, is_indoor)
        max_total += WEIGHTS["weather"]

    result = {k: round(v) for k, v in parts.items()}
    result.setdefault("weather", None)
    result["total"] = round(sum(parts.values()) / max_total * 100)
    return result


def reasons(item, weather):
    """추천 이유 문장 1~3개 (규칙으로 만듦, AI 설명은 보류)."""
    out = []
    air = (weather or {}).get("air") or {}
    bad_air = air.get("available") and (air.get("grade") or 0) >= 3
    pop = (weather or {}).get("pop")
    if item["is_indoor"] and bad_air:
        out.append(f"미세먼지 {air['label']}이라 실내 운동 추천")
    elif not item["is_indoor"] and bad_air:
        out.append(f"미세먼지 {air['label']}, 야외 운동은 주의")
    elif item["is_indoor"] and pop is not None and pop >= 50:
        out.append("실내 시설이라 비 영향 없음")
    elif not item["is_indoor"] and pop is not None and pop < 30:
        out.append("강수확률이 낮아 야외 운동하기 좋음")
    out.append(f"기준 위치에서 {item['distance_km']}km (약 {item['travel_min_est']}분)")
    if item["has_parking"] and item["has_toilet"]:
        out.append("근처에 주차장과 화장실이 있음")
    elif item["fee_type"] == "FREE":
        out.append("무료로 이용 가능")
    return out[:3]
