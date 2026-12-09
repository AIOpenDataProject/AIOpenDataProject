"""FastAPI 서버. 실행: 레포 맨 위 폴더에서  uvicorn server.app.main:app --reload
브라우저에서 http://localhost:8000 (화면), http://localhost:8000/docs (API 명세 자동 페이지)
"""
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles

import oracledb

from . import config, scoring
from . import repository
from .db import DatabaseUnavailable
from .geo import distance_km, travel_min_est
from .hours import hours_dict, open_status
from .repository import get_dataset
from .weather import get_regional_weather, get_weather, start_weather_warmer
from .air import air_for, get_air_by_muni

KST = timezone(timedelta(hours=9))
Mode = Literal["WALK", "BIKE", "CAR"]

# 기본 기준 위치(전북특별자치도청, 화면의 DOCHEONG과 같은 좌표)
DEFAULT_BASE_POINT = (35.8203, 127.1088)


@asynccontextmanager
async def lifespan(app):
    """서버가 켜지면 시·군 날씨·대기질을 백그라운드에서 미리 받아 둔다 (첫 목록이 날씨를 기다리지 않게)."""
    start_weather_warmer(
        lambda: list(get_dataset().places.values()), [DEFAULT_BASE_POINT],
        also=lambda: get_air_by_muni(datetime.now(KST), datetime.now(KST)),  # 대기질도 같이 미리 받기
    )
    yield


app = FastAPI(title="FLO API", version="0.1.0", lifespan=lifespan)
# 추천 목록 JSON(약 350KB)을 압축해서 보낸다. 외부접속(폰)에서 특히 빨라진다.
app.add_middleware(GZipMiddleware, minimum_size=1000)
from ..auth import router as auth_router
from ..v2_data import router as v2_router
from ..activity import router as activity_router
app.include_router(auth_router)
app.include_router(v2_router)
app.include_router(activity_router)
from ..comments import router as comments_router
from ..personalization import router as personalization_router
from ..amenities import router as amenities_router
app.include_router(comments_router)
app.include_router(personalization_router)
from ..location_preferences import router as location_preferences_router
from ..clubs import router as clubs_router
app.include_router(location_preferences_router)
app.include_router(amenities_router)
app.include_router(clubs_router)


# ---------- 오류 응답 모양 통일: {"error": {"code", "message"}} ----------
class ApiError(HTTPException):
    def __init__(self, status, code, message):
        super().__init__(status_code=status, detail={"code": code, "message": message})


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException):
    detail = exc.detail if isinstance(exc.detail, dict) else {"code": "ERROR", "message": str(exc.detail)}
    return JSONResponse(status_code=exc.status_code, content={"error": detail})


DB_UNAVAILABLE_MESSAGE = "데이터베이스에 연결되지 않아 로그인·모임 기능은 쓸 수 없어요. '로그인 없이 둘러보기'로 장소 정보를 볼 수 있어요."


@app.exception_handler(DatabaseUnavailable)
@app.exception_handler(oracledb.OperationalError)
async def db_unavailable(request: Request, exc: Exception):
    """Oracle 이 없을 때 로그인·모임 API 는 500 대신 503 + 알아보기 쉬운 안내로 답한다."""
    return JSONResponse(status_code=503, content={"error": {"code": "DB_UNAVAILABLE", "message": DB_UNAVAILABLE_MESSAGE}})


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    first = exc.errors()[0]
    field = ".".join(str(x) for x in first["loc"][1:])
    return JSONResponse(
        status_code=400,
        content={"error": {"code": "BAD_REQUEST", "message": f"{field}: {first['msg']}"}},
    )


# ---------- 공통 도우미 ----------
def parse_at(at: Optional[str]):
    if not at:
        return datetime.now(KST)
    try:
        dt = datetime.fromisoformat(at)
    except ValueError:
        raise ApiError(400, "BAD_AT", "at 은 2026-11-02T18:00:00+09:00 형식이어야 해요")
    return dt if dt.tzinfo else dt.replace(tzinfo=KST)


def split_codes(text: Optional[str]):
    return {s.strip().upper() for s in text.split(",") if s.strip()} if text else set()


def address(row):
    if row.get("road_address"):
        return row["road_address"], "ROAD"
    return row.get("parcel_address"), "PARCEL"


def place_matches(p, municipality, fee, indoor):
    if municipality and p["municipality"] != municipality:
        return False
    if fee and p["fee_type"] != fee:
        return False
    if indoor is not None and (p["is_indoor"] == "Y") != indoor:
        return False
    return True


def place_summary(ds, p):
    addr, kind = address(p)
    near = ds.nearby(p["place_id"])
    return {
        "place_id": p["place_id"],
        "name": p["name"],
        "place_type": p["place_type"],
        "municipality": p["municipality"],
        "address": addr,
        "address_kind": kind,
        "lat": p["latitude"],
        "lng": p["longitude"],
        "is_indoor": p["is_indoor"] == "Y",
        "fee_type": p["fee_type"],
        "has_parking": bool(near["parking"]),
        "has_toilet": bool(near["toilets"]),
        "sports": [
            {"sport_code": s["sport_code"], "sport_name": ds.sport_names.get(s["sport_code"])}
            for s in ds.place_sports.get(p["place_id"], [])
        ],
    }


# ---------- API ----------
@app.get("/api/health")
def health():
    ds = get_dataset()
    return {
        "status": "ok",
        "data_source": repository.status["source"],  # 실제로 읽은 곳: oracle | csv
        "configured_source": config.DATA_SOURCE,  # .env 에 적은 값
        "csv_fallback": repository.status["fallback"],  # Oracle 실패로 CSV 를 대신 쓰는 중이면 true
        "fallback_reason": repository.status["reason"] if repository.status["fallback"] else None,
        "schema_mode": config.ORACLE_SCHEMA_MODE,
        "place_count": len(ds.places),
        "app_variant": "final-integrated",
    }


@app.get("/api/config")
def client_config():
    """화면이 쓰는 공개 설정. 카카오 JS 키는 원래 브라우저에 노출되는 키라 내려줘도 된다
    (대신 카카오 개발자 콘솔에서 허용 도메인을 등록해 둘 것)."""
    return {"kakao_js_key": (config.KAKAO_JS_KEY or None) if config.EXTERNAL_APIS_ENABLED else None,
            "external_apis_enabled": config.EXTERNAL_APIS_ENABLED,
            "maps_configured": bool(config.KAKAO_JS_KEY),
            "weather_configured": bool(config.KMA_SERVICE_KEY)}


@app.get("/api/sports")
def sports():
    ds = get_dataset()
    counts = {}
    for rows in ds.place_sports.values():
        for r in rows:
            counts[r["sport_code"]] = counts.get(r["sport_code"], 0) + 1
    return {
        "items": [
            {"sport_code": s["sport_code"], "sport_name": s["sport_name"], "place_count": counts.get(s["sport_code"], 0)}
            for s in ds.sports
        ]
    }


@app.get("/api/places")
def places(
    sports: Optional[str] = Query(None, description="쉼표로 여러 개, OR 조건 (예: RUNNING,TENNIS)"),
    municipality: Optional[str] = None,
    fee: Optional[Literal["FREE", "PAID"]] = None,
    indoor: Optional[bool] = None,
):
    """점수 없이 장소 목록 (종목이 연결되지 않은 장소도 포함)."""
    ds = get_dataset()
    wanted = split_codes(sports)
    items = []
    for p in ds.places.values():
        if not place_matches(p, municipality, fee, indoor):
            continue
        codes = {s["sport_code"] for s in ds.place_sports.get(p["place_id"], [])}
        if wanted and not (codes & wanted):
            continue
        items.append(place_summary(ds, p))
    return {"count": len(items), "items": items}


@app.get("/api/places/{place_id}")
def place_detail(
    place_id: str,
    lat: Optional[float] = Query(None, ge=-90, le=90, allow_inf_nan=False),
    lng: Optional[float] = Query(None, ge=-180, le=180, allow_inf_nan=False),
    at: Optional[str] = None,
    mode: Mode = "WALK",
):
    ds = get_dataset()
    p = ds.places.get(place_id)
    if p is None:
        raise ApiError(404, "PLACE_NOT_FOUND", "장소를 찾을 수 없어요")
    when = parse_at(at)
    item = place_summary(ds, p)
    near = ds.nearby(place_id)
    if lat is not None and lng is not None:
        d = distance_km(lat, lng, p["latitude"], p["longitude"])
        item["distance_km"] = round(d, 1)
        item["travel_min_est"] = travel_min_est(d, mode)
    item.update(
        {
            "road_address": p.get("road_address"),
            "parcel_address": p.get("parcel_address"),
            "facility_type": p.get("facility_type"),
            "open_status": open_status(p, when),
            "hours": hours_dict(p),
            "fee_text": p.get("fee_text"),
            "application_method": p.get("application_method"),
            "phone": p.get("phone"),
            "website": p.get("website"),
            "park": None
            if p["place_type"] != "PARK"
            else {
                "category": p.get("park_category"),
                "area_m2": p.get("park_area_m2"),
                "sport_facilities": p.get("park_sport_facilities"),
                "running_spot": p.get("running_spot") == "Y",
            },
            "nearby_parking": [
                {"parking_id": r["parking_id"], "name": r["name"], "lat": r["latitude"], "lng": r["longitude"], "distance_m": d, "fee_type": r["fee_type"], "capacity": r.get("capacity")}
                for d, r in near["parking"][:5]
            ],
            "nearby_toilets": [
                {"toilet_id": r["toilet_id"], "name": r["name"], "lat": r["latitude"], "lng": r["longitude"], "distance_m": d, "open_hours": r.get("open_hours")}
                for d, r in near["toilets"][:5]
            ],
        }
    )
    return item


@app.get("/api/weather")
def weather(
    lat: float = Query(..., ge=-90, le=90, allow_inf_nan=False),
    lng: float = Query(..., ge=-180, le=180, allow_inf_nan=False),
    at: Optional[str] = None,
):
    when = parse_at(at)
    result = get_weather(lat, lng, when)
    by_muni, air_all = get_air_by_muni(when, datetime.now(KST))
    result["air"] = air_for(by_muni, air_all, nearest_municipality(lat, lng)) if air_all.get("available") else air_all
    return result


def nearest_municipality(lat, lng):
    """기준 좌표에서 가장 가까운 시설의 시·군 (대기질 시·군 평균을 고르는 용도)."""
    best, best_d = None, None
    for p in get_dataset().places.values():
        if p.get("latitude") is None or p.get("longitude") is None or not p.get("municipality"):
            continue
        d = distance_km(lat, lng, p["latitude"], p["longitude"])
        if best_d is None or d < best_d:
            best, best_d = p["municipality"], d
    return best


def with_air(weather, by_muni, air_all, municipality):
    """날씨 dict 에 그 시·군 대기질을 붙인다. 날씨가 없어도 대기질만으로 날씨 점수를 계산한다."""
    if not air_all.get("available"):
        return weather
    air = air_for(by_muni, air_all, municipality)
    if not air.get("available"):
        return weather
    return {**(weather or {}), "air": air}


def weather_brief(w, municipality):
    """항목에 붙이는 그 시·군 예보 (상세 화면이 점수에 쓴 것과 같은 값을 보여 주도록)."""
    if not w or not w.get("available"):
        return None
    keys = ("issued_at", "forecast_at", "nx", "ny", "temp_c", "pop", "wind_ms", "humidity", "sky", "precip_type")
    return {"available": True, "municipality": municipality, **{k: w.get(k) for k in keys}}


def air_brief(air):
    if not air or not air.get("available"):
        return None
    keys = ("municipality", "scope", "pm10", "pm25", "pm10_label", "pm25_label", "grade", "label", "data_time")
    return {k: air.get(k) for k in keys}


@app.get("/api/recommendations")
def recommendations(
    lat: float = Query(..., ge=-90, le=90, allow_inf_nan=False),
    lng: float = Query(..., ge=-180, le=180, allow_inf_nan=False),
    sports: Optional[str] = Query(None, description="쉼표로 여러 개, OR 조건"),
    municipality: Optional[str] = None,
    fee: Optional[Literal["FREE", "PAID"]] = None,
    indoor: Optional[bool] = None,
    max_km: Optional[float] = None,
    at: Optional[str] = None,
    mode: Mode = "WALK",
    limit: int = Query(2000, ge=1, le=5000),
):
    """장소 x 종목 단위 추천 목록, 점수 높은 순.
    날씨는 시설이 속한 시·군별 격자 예보(30분 캐시)를 우선 적용하고, 실패 시 기준 위치 예보로 보완한다."""
    ds = get_dataset()
    when = parse_at(at)
    wanted = split_codes(sports)
    w = get_weather(lat, lng, when)
    w_used = w if w["available"] else None
    regional_w = get_regional_weather(ds.places.values(), when, base_weather=w, fetcher=get_weather) if w_used else {}
    by_muni, air_all = get_air_by_muni(when, datetime.now(KST))

    items = []
    for p in ds.places.values():
        if not place_matches(p, municipality, fee, indoor):
            continue
        d = distance_km(lat, lng, p["latitude"], p["longitude"])
        if max_km is not None and d > max_km:
            continue
        near = ds.nearby(p["place_id"])
        addr, kind = address(p)
        for ps in ds.place_sports.get(p["place_id"], []):
            if wanted and ps["sport_code"] not in wanted:
                continue
            item = {
                "kind": "PLACE",
                "place_id": p["place_id"],
                "sport_code": ps["sport_code"],
                "sport_name": ds.sport_names.get(ps["sport_code"]),
                "name": p["name"],
                "place_type": p["place_type"],
                "municipality": p["municipality"],
                "address": addr,
                "address_kind": kind,
                "lat": p["latitude"],
                "lng": p["longitude"],
                "distance_km": round(d, 1),
                "travel_min_est": travel_min_est(d, mode),
                "is_indoor": p["is_indoor"] == "Y",
                "fee_type": p["fee_type"],
                "open_status": open_status(p, when),
                "has_parking": bool(near["parking"]),
                "has_toilet": bool(near["toilets"]),
            }
            pw_raw = regional_w.get(p["municipality"]) or w_used
            pw = with_air(pw_raw, by_muni, air_all, p["municipality"])
            item["score"] = scoring.score(
                ps["evidence_level"], item["travel_min_est"], item["has_parking"],
                item["has_toilet"], item["is_indoor"], pw,
            )
            item["reasons"] = scoring.reasons(item, pw)
            item["air"] = air_brief((pw or {}).get("air"))
            if pw_raw:
                item["region_weather"] = weather_brief(pw_raw, p["municipality"])
            items.append(item)

    # 자전거 추천코스: 코스 시작점(첫 경유지)을 하나의 후보로 넣는다
    if not wanted or "CYCLING" in wanted:
        for r in ds.bike_routes:
            if not route_matches(r, municipality, fee, indoor):
                continue
            item = route_item(ds, r, lat, lng, mode)
            if max_km is not None and item["distance_km"] > max_km:
                continue
            item["open_status"] = "OPEN"  # 도로라서 상시 이용
            rw_raw = regional_w.get(r["municipality"]) or w_used
            rw = with_air(rw_raw, by_muni, air_all, r["municipality"])
            item["score"] = scoring.score(
                "SOURCE_DECLARED", item["travel_min_est"], item["has_parking"],
                item["has_toilet"], False, rw,
            )
            item["reasons"] = scoring.reasons(item, rw)
            item["air"] = air_brief((rw or {}).get("air"))
            if rw_raw:
                item["region_weather"] = weather_brief(rw_raw, r["municipality"])
            items.append(item)

    items.sort(key=lambda x: (-x["score"]["total"], x["distance_km"]))
    return {
        "base": {"lat": lat, "lng": lng, "at": when.isoformat(), "mode": mode},
        "weather_used": w_used is not None,
        "air_used": bool(air_all.get("available")),
        "score_weights": scoring.WEIGHTS,
        "count": len(items),
        "items": items[:limit],
    }


def route_matches(r, municipality, fee, indoor):
    if municipality and r["municipality"] != municipality:
        return False
    if fee == "PAID" or indoor is True:  # 코스는 무료·야외
        return False
    return True


def route_item(ds, r, lat=None, lng=None, mode="WALK"):
    """자전거 코스를 추천 항목 모양으로. 위치·주소는 코스 시작점 기준."""
    start = r["points"][0]
    near = ds.route_nearby(r)
    item = {
        "kind": "ROUTE",
        "place_id": f"ROUTE_{r['route_id']}",
        "route_id": r["route_id"],
        "sport_code": "CYCLING",
        "sport_name": ds.sport_names.get("CYCLING", "자전거"),
        "name": r["route_name"],
        "place_type": "BIKE_ROUTE",
        "municipality": r["municipality"],
        "address": start.get("parcel_address"),
        "address_kind": "PARCEL",
        "start_name": start["place_name"],
        "course_km": r.get("distance_km"),
        "lat": start["latitude"],
        "lng": start["longitude"],
        "is_indoor": False,
        "fee_type": "FREE",
        "has_parking": bool(near["parking"]),
        "has_toilet": bool(near["toilets"]),
    }
    if lat is not None and lng is not None:
        d = distance_km(lat, lng, start["latitude"], start["longitude"])
        item["distance_km"] = round(d, 1)
        item["travel_min_est"] = travel_min_est(d, mode)
    return item


@app.get("/api/bike-routes/{route_id}")
def bike_route_detail(
    route_id: int,
    lat: Optional[float] = Query(None, ge=-90, le=90, allow_inf_nan=False),
    lng: Optional[float] = Query(None, ge=-180, le=180, allow_inf_nan=False),
    mode: Mode = "WALK",
):
    """자전거 코스 상세: 시작점 정보 + 경유지 + 시작점 근처 주차장·화장실."""
    ds = get_dataset()
    r = ds.bike_route_by_id.get(route_id)
    if r is None:
        raise ApiError(404, "ROUTE_NOT_FOUND", "자전거 코스를 찾을 수 없어요")
    item = route_item(ds, r, lat, lng, mode)
    near = ds.route_nearby(r)
    item.update(
        {
            "route_path": r.get("route_path"),
            "is_road_geometry": False,
            "points": [
                {"order": pt["point_order"], "name": pt["place_name"], "lat": pt["latitude"], "lng": pt["longitude"],
                 "address": pt.get("parcel_address")}
                for pt in r["points"]
            ],
            "nearby_parking": [
                {"parking_id": x["parking_id"], "name": x["name"], "lat": x["latitude"], "lng": x["longitude"], "distance_m": d, "fee_type": x["fee_type"], "capacity": x.get("capacity")}
                for d, x in near["parking"][:5]
            ],
            "nearby_toilets": [
                {"toilet_id": x["toilet_id"], "name": x["name"], "lat": x["latitude"], "lng": x["longitude"], "distance_m": d, "open_hours": x.get("open_hours")}
                for d, x in near["toilets"][:5]
            ],
        }
    )
    return item


@app.get("/api/bike-routes")
def bike_routes(municipality: Optional[str] = None):
    """자전거 추천코스. 경유지를 직선으로 이은 것이라 실제 도로 모양이 아님(is_road_geometry=false)."""
    ds = get_dataset()
    return {
        "items": [
            {
                "route_id": r["route_id"],
                "route_name": r["route_name"],
                "distance_km": r.get("distance_km"),
                "municipality": r["municipality"],
                "is_road_geometry": False,
                "points": [
                    {"order": pt["point_order"], "name": pt["place_name"], "lat": pt["latitude"], "lng": pt["longitude"]}
                    for pt in r["points"]
                ],
            }
            for r in ds.bike_routes
            if not municipality or r["municipality"] == municipality
        ]
    }


# 화면(React 빌드 결과, frontend/dist)은 맨 마지막에 붙인다. /api 로 시작하지 않는 주소는 전부 여기로 간다.
# 개발 중에는 npm run dev(5173 포트)로 화면을 띄우므로 dist 가 없어도 API는 동작한다.
if config.WEB_DIR.is_dir():
    app.mount("/", StaticFiles(directory=config.WEB_DIR, html=True), name="web")
else:

    @app.get("/", include_in_schema=False)
    def no_build():
        return JSONResponse(
            {"message": "화면 빌드가 없어요. frontend 폴더에서 npm install 후 npm run dev(개발) 또는 npm run build(배포)를 실행하세요."}
        )
