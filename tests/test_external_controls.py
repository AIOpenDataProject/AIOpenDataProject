"""External provider use must remain opt-in; verify disabled mode never makes a request."""
from datetime import datetime,timezone,timedelta
from fastapi.testclient import TestClient
from server.app import config,weather
from server.app.main import app


def test_disabled_provider_never_fetches(monkeypatch):
    monkeypatch.setattr(config,'EXTERNAL_APIS_ENABLED',False)
    monkeypatch.setattr(config,'KMA_SERVICE_KEY','server-only-secret')
    def forbidden(*args):raise AssertionError('Disabled provider was called')
    monkeypatch.setattr(weather,'_fetch',forbidden)
    result=weather.get_weather(35.82,127.1,datetime.now(timezone(timedelta(hours=9))))
    assert result['available'] is False and result['reason']=='DISABLED'


def test_client_config_does_not_expose_disabled_keys(monkeypatch):
    monkeypatch.setattr(config,'EXTERNAL_APIS_ENABLED',False)
    monkeypatch.setattr(config,'KAKAO_JS_KEY','test-js-key')
    monkeypatch.setattr(config,'KAKAO_REST_API_KEY','test-rest-secret')
    monkeypatch.setattr(config,'KMA_SERVICE_KEY','test-weather-secret')
    result=TestClient(app).get('/api/config')
    assert result.json()=={'external_apis_enabled':False,'kakao_js_key':None,'maps_configured':True,'weather_configured':True}
    assert 'secret' not in result.text and 'test-js-key' not in result.text


def test_v2_has_main_controls_and_serves_ported_assets():
    client=TestClient(app)
    html=client.get('/').text
    for text in ['검색 필터','기준 위치','카카오맵 길찾기','mainRouteLine','renderBaseVals']:
        assert text in html
    for name in ['main-logic.js','map-adapter.js','main-features.css']:
        assert client.get('/v2-assets/'+name).status_code==200
