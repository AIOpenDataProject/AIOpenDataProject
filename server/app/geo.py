"""거리와 이동시간 계산 (API 명세: 직선거리 x 우회계수 / 속도)."""
import math

DETOUR_FACTOR = 1.3
SPEED_KMH = {"WALK": 4, "BIKE": 15, "CAR": 30}


def distance_km(lat1, lng1, lat2, lng2):
    """하버사인 공식: 위도·경도 두 점 사이의 지구 표면 직선거리."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def travel_min_est(dist_km, mode="WALK"):
    return round(dist_km * DETOUR_FACTOR / SPEED_KMH[mode] * 60)
