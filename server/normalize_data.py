"""Non-destructive normalized schema migration. Run --apply, then --validate.

Original seven tables and CSV files remain untouched. Oracle DDL commits itself;
validation failure keeps the application on the legacy model until explicitly switched.
"""
import argparse
from decimal import Decimal
import json
from pathlib import Path

import oracledb
from .app import config
from .app.repository import TABLES, TABLE_KEYS, _read_csv

SQL_FILE = config.ROOT_DIR / 'data/sql/03_normalized_schema.sql'
KEYS = TABLE_KEYS
MULTI = {
    'closed_days': ('N_PLACE_CLOSED_RULE', 'rule_text'),
    'application_method': ('N_PLACE_APPLICATION', 'method_text'),
    'park_sport_facilities': ('N_PARK_FACILITY', 'facility_text'),
}
PLACE_BASE = ['place_id', 'place_type', 'name', 'municipality', 'road_address',
              'parcel_address', 'latitude', 'longitude', 'facility_type',
              'fee_type', 'fee_text', 'phone', 'website', 'running_spot', 'is_indoor']
PARKING_BASE = ['parking_id', 'name', 'municipality', 'road_address',
                'parcel_address', 'latitude', 'longitude', 'capacity', 'fee_type']
N_TABLES = [
    'N_SPORT', 'N_PLACE', 'N_PARK', 'N_PLACE_SPORT', 'N_PLACE_HOURS',
    'N_PLACE_CLOSED_RULE', 'N_PLACE_APPLICATION', 'N_PARK_FACILITY',
    'N_PARKING', 'N_PARKING_HOURS', 'N_TOILET', 'N_BIKE_ROUTE',
    'N_WAYPOINT', 'N_ROUTE_POINT',
]


def _select(cur, name):
    cur.execute(f'SELECT * FROM {name}')
    cols = [d[0].lower() for d in cur.description]
    return [dict(zip(cols, row)) for row in cur]


def _insert(cur, table, rows):
    if not rows:
        return
    cols = list(rows[0])
    binds = ','.join(':' + str(i + 1) for i in range(len(cols)))
    cur.executemany(f"INSERT INTO {table} ({','.join(cols)}) VALUES ({binds})",
                    [[r[c] for c in cols] for r in rows])


def transform(source):
    result = {t: [] for t in N_TABLES}
    result['N_SPORT'] = source['SPORT']
    result['N_PLACE_SPORT'] = source['PLACE_SPORT']
    result['N_TOILET'] = source['TOILET']
    for row in source['PLACE']:
        place_id = row['place_id']
        result['N_PLACE'].append({k: row[k] for k in PLACE_BASE})
        if row['place_type'] == 'PARK':
            result['N_PARK'].append({k: row[k] for k in ['place_id', 'park_area_m2', 'park_category']})
        elif row['park_area_m2'] is not None or row['park_category'] is not None or row['park_sport_facilities'] is not None:
            raise ValueError(f'Non-park contains park attributes: {place_id}')
        for group in ['weekday', 'weekend']:
            if row[group + '_open'] is not None or row[group + '_close'] is not None:
                result['N_PLACE_HOURS'].append(dict(place_id=place_id, day_group=group.upper(),
                    open_time=row[group + '_open'], close_time=row[group + '_close']))
        for field, (table, attr) in MULTI.items():
            if row[field] is None:
                continue
            tokens = row[field].split('+')
            if len(tokens) != len(set(tokens)) or any(not t for t in tokens):
                raise ValueError(f'Ambiguous repeated/empty token: {place_id}/{field}')
            result[table].extend(dict(place_id=place_id, **{attr: token}, display_order=i)
                                 for i, token in enumerate(tokens, 1))
    for row in source['PARKING']:
        result['N_PARKING'].append({k: row[k] for k in PARKING_BASE})
        for group in ['weekday', 'saturday', 'holiday']:
            if row[group + '_open'] is not None or row[group + '_close'] is not None:
                result['N_PARKING_HOURS'].append(dict(parking_id=row['parking_id'], day_group=group.upper(),
                    open_time=row[group + '_open'], close_time=row[group + '_close']))
    result['N_BIKE_ROUTE'] = [{k: r[k] for k in ['route_id', 'route_name', 'distance_km', 'municipality']}
                              for r in source['BIKE_ROUTE']]
    waypoint_ids = {}
    for row in source['BIKE_ROUTE_POINT']:
        natural = tuple(row[k] for k in ['place_name', 'latitude', 'longitude', 'parcel_address'])
        if natural not in waypoint_ids:
            waypoint_ids[natural] = len(waypoint_ids) + 1
            result['N_WAYPOINT'].append(dict(waypoint_id=waypoint_ids[natural],
                **{k: row[k] for k in ['place_name', 'latitude', 'longitude', 'parcel_address']}))
        result['N_ROUTE_POINT'].append(dict(route_id=row['route_id'], point_order=row['point_order'],
                                              waypoint_id=waypoint_ids[natural]))
    for route in source['BIKE_ROUTE']:
        points = sorted((r for r in source['BIKE_ROUTE_POINT'] if r['route_id'] == route['route_id']),
                        key=lambda r: r['point_order'])
        if not points or ' - '.join(r['place_name'] for r in points) != route['route_path']:
            raise ValueError(f'Route narrative is not reconstructible: {route["route_id"]}')
    return result


def _same(a, b):
    if a is None or b is None:
        return a is b
    if isinstance(a, (int, float, Decimal)) and isinstance(b, (int, float, Decimal)):
        # Original schema rounds coordinates to 13 decimal places.
        return abs(Decimal(str(a)) - Decimal(str(b))) <= Decimal('0.000000000001')
    return a == b


def compare(expected, actual, table):
    key = KEYS[table]
    def index(rows):
        indexed = {tuple(r[k] for k in key): r for r in rows}
        if len(indexed) != len(rows):
            raise AssertionError(f'{table}: duplicate key')
        return indexed
    left, right = index(expected), index(actual)
    if left.keys() != right.keys():
        raise AssertionError(f'{table}: missing/extra keys')
    for pk, old in left.items():
        new = right[pk]
        if old.keys() != new.keys():
            raise AssertionError(f'{table}: missing/extra columns')
        for col, value in old.items():
            if not _same(value, new[col]):
                raise AssertionError(f'{table} {pk}: {col} differs')


def validate(conn, report_path=None):
    report = {'status': 'ok', 'numeric_absolute_tolerance': '1e-12',
              'comparisons': {}, 'normalized_counts': {}, 'constraints': {}}
    with conn.cursor() as cur:
        for table in TABLES:
            cur.execute('SELECT COUNT(*) FROM user_tables WHERE table_name=:name', name=table)
            original = _select(cur, table) if cur.fetchone()[0] else _read_csv(table)
            reconstructed = _select(cur, 'V_N_' + table)
            compare(_read_csv(table), original, table)
            compare(original, reconstructed, table)
            report['comparisons'][table] = {'csv': len(original), 'view': len(reconstructed),
                                          'every_column_equal': True}
        for table in N_TABLES:
            cur.execute(f'SELECT COUNT(*) FROM {table}')
            report['normalized_counts'][table] = cur.fetchone()[0]
        cur.execute("SELECT status, validated, COUNT(*) FROM user_constraints WHERE table_name LIKE 'N!_%' ESCAPE '!' GROUP BY status, validated")
        for status, validated, count in cur:
            if status != 'ENABLED' or validated != 'VALIDATED':
                raise AssertionError('Disabled or unvalidated normalized constraint')
            report['constraints'][status + '/' + validated] = count
        cur.execute("SELECT object_name FROM user_objects WHERE object_name LIKE 'V!_N!_%' ESCAPE '!' AND status <> 'VALID'")
        if cur.fetchall():
            raise AssertionError('Invalid compatibility view')
        # Prove that real Oracle constraints reject bad data, not just that
        # constraint metadata exists. Every probe is rolled back.
        probes = [
            ('duplicate_primary_key', 'INSERT INTO N_SPORT SELECT * FROM N_SPORT WHERE ROWNUM=1', 1),
            ('orphan_place', "INSERT INTO N_PLACE_SPORT VALUES ('__MISSING__','RUNNING','SOURCE_DECLARED')", 2291),
            ('invalid_evidence', "INSERT INTO N_PLACE_SPORT VALUES ('__MISSING__','RUNNING','INVALID')", 2290),
            ('orphan_waypoint', 'INSERT INTO N_ROUTE_POINT VALUES (1,999,99999)', 2291),
        ]
        report['rejected_invalid_rows'] = []
        for label, stmt, expected_code in probes:
            cur.execute('SAVEPOINT nf_probe')
            try:
                try:
                    cur.execute(stmt)
                except oracledb.DatabaseError as exc:
                    if exc.args[0].code != expected_code:
                        raise
                    report['rejected_invalid_rows'].append(label)
                else:
                    raise AssertionError(f'Constraint did not reject {label}')
            finally:
                cur.execute('ROLLBACK TO nf_probe')
    if report_path:
        Path(report_path).write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    return report


def apply(conn):
    source = {t: _read_csv(t) for t in TABLES}
    normalized = transform(source)  # Validate input before Oracle's auto-committing DDL.
    with conn.cursor() as cur:
        cur.execute("SELECT table_name FROM user_tables WHERE table_name LIKE 'N!_%' ESCAPE '!'")
        existing = {r[0] for r in cur}
        if existing:
            if set(N_TABLES).issubset(existing):
                print('Normalized tables already exist; validating without overwriting.')
                return
            raise RuntimeError('Partial normalized schema exists; inspect before retrying. Original tables are intact.')
        sql = '\n'.join(line for line in SQL_FILE.read_text(encoding='utf-8').splitlines()
                        if not line.lstrip().startswith('--'))
        try:
            # This file contains only plain SQL DDL, not PL/SQL blocks.
            for stmt in sql.split(';'):
                if stmt.strip():
                    cur.execute(stmt.strip())
            for table in N_TABLES:
                _insert(cur, table, normalized[table])
            validate(conn)
            conn.commit()
        except Exception:
            conn.rollback()  # DML only. DDL objects remain for diagnosis.
            raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--validate', action='store_true')
    parser.add_argument('--report')
    args = parser.parse_args()
    if not args.apply and not args.validate:
        parser.error('Choose --apply or --validate')
    with oracledb.connect(user=config.ORACLE_USER, password=config.ORACLE_PASSWORD, dsn=config.ORACLE_DSN) as conn:
        if args.apply:
            apply(conn)
        print(json.dumps(validate(conn, args.report), ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
