"""편의시설 지도 API의 좌표, 거리순, 반경, 코스 출발지 기준을 확인한다."""
from fastapi.testclient import TestClient
import pytest

from server import amenities
from server.app.main import app
from server.app.repository import Dataset, TABLES


@pytest.fixture
def amenity_api(monkeypatch):
    tables = {name:[] for name in TABLES}
    tables["PLACE"] = [dict(place_id="P1",latitude=35.82,longitude=127.1),
                       dict(place_id="EMPTY",latitude=34.0,longitude=126.0)]
    tables["PARKING"] = [dict(parking_id="P"+str(i),name="주차장"+str(i),latitude=35.82+i*.0001,
                              longitude=127.1,fee_type="FREE",capacity=None) for i in range(7)]
    tables["PARKING"].append(dict(parking_id="FAR",name="먼 주차장",latitude=36,longitude=127.1,fee_type="FREE"))
    tables["TOILET"] = [dict(toilet_id="T1",name="화장실",latitude=35.8201,longitude=127.1,open_hours="24시간")]
    tables["BIKE_ROUTE"] = [dict(route_id=1)]
    tables["BIKE_ROUTE_POINT"] = [dict(route_id=1,point_order=2,latitude=34.0,longitude=126.0),
                                  dict(route_id=1,point_order=1,latitude=35.82,longitude=127.1)]
    monkeypatch.setattr(amenities,"get_dataset",lambda:Dataset(tables))
    return TestClient(app)


def test_anonymous_can_read_all_nearby_points_with_coordinates(amenity_api):
    response = amenity_api.get("/api/places/P1/amenities")
    assert response.status_code == 200
    data = response.json()
    assert data["radius_m"] == 500 and data["center"] == {"lat":35.82,"lng":127.1}
    assert len(data["nearby_parking"]) == 7  # 기존 상세의 5개 제한과 독립적이다.
    assert all(point["parking_id"] != "FAR" for point in data["nearby_parking"])
    assert all(point["distance_m"] <= 500 and "lat" in point and "lng" in point
               for point in data["nearby_parking"]+data["nearby_toilets"])
    distances = [point["distance_m"] for point in data["nearby_parking"]]
    assert distances == sorted(distances)
    assert data["nearby_toilets"][0]["open_hours"] == "24시간"


def test_route_amenities_use_first_ordered_waypoint(amenity_api):
    data = amenity_api.get("/api/bike-routes/1/amenities").json()
    assert data["center"] == {"lat":35.82,"lng":127.1}
    assert len(data["nearby_parking"]) == 7


def test_no_nearby_data_returns_empty_lists(amenity_api):
    response = amenity_api.get("/api/places/EMPTY/amenities")
    assert response.status_code == 200
    assert response.json()["nearby_parking"] == [] and response.json()["nearby_toilets"] == []


@pytest.mark.parametrize("path", ["/api/places/MISSING/amenities","/api/bike-routes/2/amenities"])
def test_missing_target_returns_404(amenity_api,path):
    assert amenity_api.get(path).status_code == 404


def test_invalid_route_id_returns_400(amenity_api):
    assert amenity_api.get("/api/bike-routes/0/amenities").status_code == 400
