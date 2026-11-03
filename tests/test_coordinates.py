"""Reject invalid coordinates before geographic math or provider requests."""
import pytest
from fastapi.testclient import TestClient
from server.app import config
from server.app.main import app


@pytest.mark.parametrize("path", [
    "/api/recommendations", "/api/weather", "/api/places/SPORT_00001", "/api/bike-routes/1",
])
@pytest.mark.parametrize("field,value", [
    ("lat", "nan"), ("lat", "inf"), ("lat", "-inf"), ("lat", 91), ("lat", -91),
    ("lng", "nan"), ("lng", "inf"), ("lng", 181), ("lng", -181),
])
def test_invalid_coordinates_are_rejected_before_backend_work(path, field, value, monkeypatch):
    def forbidden(*args, **kwargs):
        raise AssertionError("Invalid coordinates reached the backend")
    monkeypatch.setattr("server.app.main.get_dataset", forbidden)
    monkeypatch.setattr("server.app.main.get_weather", forbidden)
    response=TestClient(app, raise_server_exceptions=False).get(path, params={"lat":35.82,"lng":127.1,field:value})
    assert response.status_code==400
    assert response.json()["error"]["code"]=="BAD_REQUEST"


def test_optional_coordinates_can_still_be_omitted(monkeypatch):
    monkeypatch.setattr(config,"DATA_SOURCE","csv")
    client=TestClient(app)
    for path in ["/api/places/SPORT_00001","/api/bike-routes/1"]:
        response=client.get(path)
        assert response.status_code==200
        assert "travel_min_est" not in response.json()
