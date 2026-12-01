"""상세 화면에서 지도 표시를 요청할 때 쓰는 반경 500m 편의시설 좌표 API."""
from fastapi import APIRouter, HTTPException, Path
from pydantic import BaseModel

from .app.repository import NEARBY_M, get_dataset

router = APIRouter(prefix="/api", tags=["편의시설 지도"])


class MapCenter(BaseModel):
    lat: float
    lng: float


class ParkingPoint(MapCenter):
    parking_id: str
    name: str
    distance_m: int
    fee_type: str
    capacity: int | None


class ToiletPoint(MapCenter):
    toilet_id: str
    name: str
    distance_m: int
    open_hours: str | None


class AmenityPoints(BaseModel):
    center: MapCenter
    radius_m: int
    nearby_parking: list[ParkingPoint]
    nearby_toilets: list[ToiletPoint]


def amenity_points(lat, lng, nearby):
    return {
        "center": {"lat": lat, "lng": lng},
        "radius_m": NEARBY_M,
        "nearby_parking": [
            dict(parking_id=row["parking_id"], name=row["name"],
                 lat=row["latitude"], lng=row["longitude"], distance_m=distance,
                 fee_type=row["fee_type"], capacity=row.get("capacity"))
            for distance, row in nearby["parking"]
        ],
        "nearby_toilets": [
            dict(toilet_id=row["toilet_id"], name=row["name"],
                 lat=row["latitude"], lng=row["longitude"], distance_m=distance,
                 open_hours=row.get("open_hours"))
            for distance, row in nearby["toilets"]
        ],
    }


@router.get("/places/{place_id}/amenities", response_model=AmenityPoints)
def place_amenities(place_id: str = Path(min_length=1, max_length=32)):
    """장소 중심 반경 500m의 주차장·화장실을 각각 가까운 순으로 반환한다."""
    dataset = get_dataset()
    place = dataset.places.get(place_id)
    if place is None:
        raise HTTPException(404, "장소를 찾을 수 없습니다.")
    return amenity_points(place["latitude"], place["longitude"], dataset.nearby(place_id))


@router.get("/bike-routes/{route_id}/amenities", response_model=AmenityPoints)
def route_amenities(route_id: int = Path(ge=1, le=99999)):
    """자전거 코스의 첫 경유지 중심 반경 500m 편의시설을 반환한다."""
    dataset = get_dataset()
    route = dataset.bike_route_by_id.get(route_id)
    if route is None:
        raise HTTPException(404, "자전거 코스를 찾을 수 없습니다.")
    if not route["points"]:
        raise HTTPException(404, "자전거 코스 출발지 좌표가 없습니다.")
    start = route["points"][0]
    return amenity_points(start["latitude"], start["longitude"], dataset.route_nearby(route))
