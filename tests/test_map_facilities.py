"""편의시설 좌표와 현재 위치 날씨 조회의 공개 API 계약을 검증한다."""
from fastapi.testclient import TestClient
from server.app import config,repository
from server.app.main import app
from server.app import main
def test_amenity_coordinates_match_source(monkeypatch):
    monkeypatch.setattr(config,'DATA_SOURCE','csv')
    ds=repository.get_dataset()
    client=TestClient(app)
    ids=[p for p in ds.places if ds.nearby(p)['parking'] and ds.nearby(p)['toilets']]
    assert ids
    bodies=[client.get('/api/places/'+ids[0]).json()]
    bodies.extend(client.get('/api/bike-routes/'+str(r['route_id'])).json() for r in ds.bike_routes)
    checked=0
    for body in bodies:
        for kind,key in [('parking','parking_id'),('toilets','toilet_id')]:
            for row in body['nearby_parking' if kind=='parking' else 'nearby_toilets']:
                assert -90<=row['lat']<=90 and -180<=row['lng']<=180
                near=ds.nearby_point('map-test:'+body['place_id'],body['lat'],body['lng'])
                original=next(r for _,r in near[kind] if r[key]==row[key])
                assert (row['lat'],row['lng'])==(original['latitude'],original['longitude'])
                assert row['distance_m']<=500
                checked+=1
    assert checked
def test_weather_recommendation_position(monkeypatch):
    monkeypatch.setattr(config,'DATA_SOURCE','csv')
    calls=[]
    def weather(lat,lng,at):
        calls.append((lat,lng));return {'available':False,'reason':'TEST'}
    monkeypatch.setattr(main,'get_weather',weather)
    gps={'lat':35.9676,'lng':126.7369}
    client=TestClient(app)
    assert client.get('/api/weather',params=gps).status_code==200
    rec=client.get('/api/recommendations',params=gps).json()
    assert rec['base']['lat']==gps['lat'] and rec['base']['lng']==gps['lng']
    assert rec['weather_used'] is False
    assert calls==[(gps['lat'],gps['lng'])]*2
