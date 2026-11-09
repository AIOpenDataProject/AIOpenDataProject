"""Compare API responses from source CSVs and the normalized Oracle views."""
import argparse
import json
from pathlib import Path

from fastapi.testclient import TestClient
from .app import config, repository
from .app.main import app


def run():
    if config.DATA_SOURCE != 'oracle':
        raise RuntimeError('Requires DATA_SOURCE=oracle')
    cases = [
        ('/api/health', {}), ('/api/sports', {}), ('/api/places', {}),
        ('/api/places', {'sports': 'SWIMMING', 'fee': 'PAID'}),
        ('/api/places/SPORT_00001', {'lat': 35.9676, 'lng': 126.7369}),
        ('/api/bike-routes', {}), ('/api/bike-routes/1', {'lat': 35.9676, 'lng': 126.7369}),
        ('/api/recommendations', {'lat': 35.9676, 'lng': 126.7369,
                                 'at': '2026-11-02T18:00:00+09:00', 'limit': 5000}),
        ('/api/recommendations', {'lat': 35.8194, 'lng': 127.1064,
                                 'sports': 'RUNNING,TENNIS', 'mode': 'BIKE',
                                 'at': '2026-11-01T12:00:00+09:00', 'limit': 5000}),
    ]
    previous_mode, previous_key = config.ORACLE_SCHEMA_MODE, config.KMA_SERVICE_KEY
    previous_source = config.DATA_SOURCE
    results = {}
    try:
        config.KMA_SERVICE_KEY = ''  # External weather is not part of schema parity.
        for mode in ['csv', 'oracle']:
            config.DATA_SOURCE = mode
            config.ORACLE_SCHEMA_MODE = 'normalized'
            repository._cache.update(dataset=None, loaded_at=0)
            with TestClient(app) as client:
                bodies = []
                for path, params in cases:
                    response = client.get(path, params=params)
                    response.raise_for_status()
                    body = response.json()
                    if path == '/api/health':
                        body.pop('schema_mode', None)
                        body.pop('data_source', None)
                    bodies.append(body)
                results[mode] = bodies
        for (path, params), before, after in zip(cases, results['csv'], results['oracle']):
            if before != after:
                raise AssertionError(f'API response mismatch: {path} {params}')
        return {'status': 'ok', 'oracle_api_cases_equal': len(cases),
                'cases': [{'path': path, 'params': params} for path, params in cases]}
    finally:
        config.ORACLE_SCHEMA_MODE, config.KMA_SERVICE_KEY = previous_mode, previous_key
        config.DATA_SOURCE = previous_source
        repository._cache.update(dataset=None, loaded_at=0)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--report')
    args = parser.parse_args()
    report = run()
    if args.report:
        Path(args.report).write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=False, indent=2))
