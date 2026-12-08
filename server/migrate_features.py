"""Apply feature SQL 07, 08, 10 and the optional club capacity migration."""
import argparse
import json
from pathlib import Path
import oracledb
from .app import config

REQUIRED = {
    'EXERCISE_GROUP': {'ENDED_AT'},
    'GROUP_COMMENT': {'COMMENT_ID', 'PARENT_COMMENT_ID', 'DELETED_AT'},
    'USER_SAVED_MARKER': {'MEMO'},
    'GROUP_COMMENT_LIKE': {'COMMENT_ID', 'USER_ID'},
    'USER_LOCATION_PREFERENCE': {'USER_ID', 'LOCATION_MODE'},
    'USER_BASE_LOCATION': {'USER_ID'},
    'USER_SAVED_PLACE': {'USER_ID'},
    'USER_SAVED_ROUTE': {'USER_ID'},
}


def apply_club_capacity(cur):
    cur.execute(
        "SELECT NULLABLE FROM USER_TAB_COLUMNS WHERE TABLE_NAME='EXERCISE_CLUB' AND COLUMN_NAME='MAX_MEMBERS'"
    )
    column = cur.fetchone()
    if column and column[0] == "N":
        statement = "ALTER TABLE EXERCISE_CLUB MODIFY (MAX_MEMBERS NULL)"
        cur.execute(statement)
        return statement
    return None


def apply(conn):
    applied, skipped = [], 0
    with conn.cursor() as cur:
        for number in (7, 8, 10):
            path, = (config.ROOT_DIR / 'data/sql').glob(f'{number:02d}_*.sql')
            sql = '\n'.join(line for line in path.read_text(encoding='utf-8-sig').splitlines() if not line.lstrip().startswith('--'))
            for statement in sql.split(';'):
                if not statement.strip():
                    continue
                try:
                    cur.execute(statement)
                    applied.append(' '.join(statement.split())[:100])
                except oracledb.DatabaseError as exc:
                    # Object/column/named constraint already present. Verify the
                    # resulting required columns below; all other errors stop.
                    if exc.args[0].code not in (955, 1430, 2264, 2275):
                        raise
                    skipped += 1
        for table, required in REQUIRED.items():
            cur.execute('SELECT COLUMN_NAME FROM USER_TAB_COLUMNS WHERE TABLE_NAME=:t', t=table)
            columns = {r[0] for r in cur}
            if not required <= columns:
                raise RuntimeError(f'Missing columns in {table}: {sorted(required - columns)}')
        capacity_change = apply_club_capacity(cur)
        if capacity_change:
            applied.append(capacity_change)
    return {'applied': applied, 'already_present': skipped}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true', required=True)
    parser.parse_args()
    with oracledb.connect(user=config.ORACLE_USER, password=config.ORACLE_PASSWORD, dsn=config.ORACLE_DSN) as conn:
        print(json.dumps(apply(conn), ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
