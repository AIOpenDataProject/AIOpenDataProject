"""데이터 읽기 담당. 어디서 읽든(Oracle 또는 CSV) 같은 모양의 Dataset을 만들어 준다.

장소가 443곳뿐이라 테이블을 통째로 읽어 메모리에 잠깐(CACHE_SECONDS) 들고 있고,
필터·점수 계산은 Python에서 한다. 데이터가 많아지면 WHERE 조건을 SQL로 옮기면 된다.
"""
import csv
import time
from collections import defaultdict

from . import config
from .geo import distance_km

TABLES = ["SPORT", "PLACE", "PLACE_SPORT", "PARKING", "TOILET", "BIKE_ROUTE", "BIKE_ROUTE_POINT"]
TABLE_KEYS = {
    "SPORT": ("sport_code",), "PLACE": ("place_id",),
    "PLACE_SPORT": ("place_id", "sport_code"), "PARKING": ("parking_id",),
    "TOILET": ("toilet_id",), "BIKE_ROUTE": ("route_id",),
    "BIKE_ROUTE_POINT": ("route_id", "point_order"),
}

# CSV는 전부 글자라서 숫자 컬럼은 직접 바꿔 준다 (Oracle은 알아서 숫자로 줌)
FLOAT_COLUMNS = {"latitude", "longitude", "park_area_m2", "distance_km"}
INT_COLUMNS = {"capacity", "route_id", "point_order"}

# "근처" 주차장·화장실 기준 거리 (API 명세 결정 2번, 숫자는 팀 회의에서 확정)
NEARBY_M = 500


def _read_csv(table):
    path = config.CSV_DIR / f"db_{table.lower()}.csv"
    rows = []
    with open(path, encoding="utf-8-sig", newline="") as f:
        for raw in csv.DictReader(f):
            row = {}
            for key, value in raw.items():
                if value == "":
                    row[key] = None
                elif key in FLOAT_COLUMNS:
                    row[key] = float(value)
                elif key in INT_COLUMNS:
                    row[key] = int(float(value))
                else:
                    row[key] = value
            rows.append(row)
    return rows


def _read_oracle(table):
    from .db import fetch_all

    if table not in TABLES:
        raise ValueError("Unsupported dataset table")
    if config.ORACLE_SCHEMA_MODE not in {"legacy", "normalized"}:
        raise ValueError("ORACLE_SCHEMA_MODE must be legacy or normalized")
    name = "V_N_" + table if config.ORACLE_SCHEMA_MODE == "normalized" else table
    return fetch_all(f"SELECT * FROM {name}")


def read_table(table):
    rows = _read_csv(table) if config.DATA_SOURCE == "csv" else _read_oracle(table)
    # Oracle tables/views have no implicit row order. Keep API list order and
    # recommendation tie-breaking stable across both storage models and CSV.
    return sorted(rows, key=lambda row: tuple(row[key] for key in TABLE_KEYS[table]))


class Dataset:
    def __init__(self, tables):
        self.sports = sorted(tables["SPORT"], key=lambda s: s["sport_code"])
        self.sport_names = {s["sport_code"]: s["sport_name"] for s in self.sports}
        self.places = {p["place_id"]: p for p in tables["PLACE"]}

        self.place_sports = defaultdict(list)  # place_id -> [{sport_code, evidence_level}]
        for ps in tables["PLACE_SPORT"]:
            self.place_sports[ps["place_id"]].append(ps)

        self.parking = tables["PARKING"]
        self.toilets = tables["TOILET"]
        self._parking_grid = _build_grid(self.parking)
        self._toilet_grid = _build_grid(self.toilets)
        self._nearby_cache = {}

        points = defaultdict(list)
        for pt in tables["BIKE_ROUTE_POINT"]:
            points[pt["route_id"]].append(pt)
        self.bike_routes = []
        for route in sorted(tables["BIKE_ROUTE"], key=lambda r: r["route_id"]):
            route = dict(route)
            route["points"] = sorted(points[route["route_id"]], key=lambda p: p["point_order"])
            self.bike_routes.append(route)
        self.bike_route_by_id = {r["route_id"]: r for r in self.bike_routes}

    def route_nearby(self, route):
        """코스 시작점(첫 경유지) 근처 주차장·화장실."""
        start = route["points"][0]
        return self.nearby_point(f"ROUTE_{route['route_id']}", start["latitude"], start["longitude"])

    def nearby(self, place_id):
        """장소 반경 NEARBY_M 안의 주차장·화장실 (가까운 순)."""
        p = self.places[place_id]
        return self.nearby_point(place_id, p["latitude"], p["longitude"])

    def nearby_point(self, key, lat, lng):
        if key not in self._nearby_cache:
            self._nearby_cache[key] = {
                "parking": _near(self._parking_grid, lat, lng),
                "toilets": _near(self._toilet_grid, lat, lng),
            }
        return self._nearby_cache[key]


# 좌표를 0.01도(약 1km) 칸으로 나눠 두면 근처 칸만 보면 되므로 빠르다
_CELL = 0.01


def _cell(lat, lng):
    return int(lat // _CELL), int(lng // _CELL)


def _build_grid(rows):
    grid = defaultdict(list)
    for r in rows:
        grid[_cell(r["latitude"], r["longitude"])].append(r)
    return grid


def _near(grid, lat, lng):
    ci, cj = _cell(lat, lng)
    found = []
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            for r in grid.get((ci + di, cj + dj), []):
                d = distance_km(lat, lng, r["latitude"], r["longitude"]) * 1000
                if d <= NEARBY_M:
                    found.append((round(d), r))
    found.sort(key=lambda x: x[0])
    return found


_cache = {"dataset": None, "loaded_at": 0.0}


def get_dataset():
    now = time.time()
    if _cache["dataset"] is None or now - _cache["loaded_at"] > config.CACHE_SECONDS:
        _cache["dataset"] = Dataset({t: read_table(t) for t in TABLES})
        _cache["loaded_at"] = now
    return _cache["dataset"]
