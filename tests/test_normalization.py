"""Data preservation and dependency counterexamples, without Oracle."""
from copy import deepcopy
from itertools import product

import pytest

from server.normalize_data import transform, compare
from server.app.repository import TABLES, _read_csv


@pytest.fixture
def source():
    return {table: _read_csv(table) for table in TABLES}


def test_waypoint_sharing_retains_every_route_position(source):
    before = deepcopy(source)
    data = transform(source)
    assert len(data['N_WAYPOINT']) == 62
    assert len(data['N_ROUTE_POINT']) == 72
    waypoints = {r['waypoint_id']: r for r in data['N_WAYPOINT']}
    restored = [dict(route_id=p['route_id'], point_order=p['point_order'],
                     **{k: v for k, v in waypoints[p['waypoint_id']].items() if k != 'waypoint_id'})
                for p in data['N_ROUTE_POINT']]
    compare(source['BIKE_ROUTE_POINT'], restored, 'BIKE_ROUTE_POINT')
    assert source == before
    # Two different coordinates at one address must not collapse to one location.
    assert sum(r['parcel_address'] == '전북특별자치도 군산시 금동 57-4'
               for r in data['N_WAYPOINT']) == 2


def test_independent_lists_round_trip_and_unknown_schedule(source):
    data = transform(source)
    for field, table, attr in [
        ('closed_days', 'N_PLACE_CLOSED_RULE', 'rule_text'),
        ('application_method', 'N_PLACE_APPLICATION', 'method_text'),
        ('park_sport_facilities', 'N_PARK_FACILITY', 'facility_text'),
    ]:
        for place in source['PLACE']:
            rows = sorted((r for r in data[table] if r['place_id'] == place['place_id']),
                          key=lambda r: r['display_order'])
            assert ('+'.join(r[attr] for r in rows) if rows else None) == place[field]
    unknown = next(r for r in source['PLACE'] if r['weekday_open'] is None and r['weekday_close'] is None)
    assert not any(r['place_id'] == unknown['place_id'] and r['day_group'] == 'WEEKDAY'
                   for r in data['N_PLACE_HOURS'])


def test_unreconstructible_source_is_rejected_before_ddl(source):
    source['BIKE_ROUTE'][0]['route_path'] += ' (unverified narrative)'
    with pytest.raises(ValueError, match='not reconstructible'):
        transform(source)


def test_duplicate_rule_is_not_silently_dropped(source):
    source['PLACE'][0]['closed_days'] = '일+일'
    with pytest.raises(ValueError, match='Ambiguous'):
        transform(source)


def test_pairwise_decomposition_can_invent_evidence():
    # Functional dependency (place, sport) -> evidence does not authorize a
    # three-way join dependency. Joining pair projections adds an unsupported fact.
    relation = {('P1', 'S1', 'E1'), ('P1', 'S2', 'E2'), ('P2', 'S1', 'E2')}
    ps = {(p, s) for p, s, e in relation}
    pe = {(p, e) for p, s, e in relation}
    se = {(s, e) for p, s, e in relation}
    joined = {(p, s, e) for p, s, e in product({'P1', 'P2'}, {'S1', 'S2'}, {'E1', 'E2'})
              if (p, s) in ps and (p, e) in pe and (s, e) in se}
    assert joined - relation == {('P1', 'S1', 'E2')}
