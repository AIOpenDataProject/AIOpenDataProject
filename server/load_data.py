"""테이블 만들기 + CSV 적재를 한 번에 해 주는 스크립트.

레포 맨 위 폴더에서:
    python -m server.load_data            # 테이블 생성(01, 02.sql) + CSV 7개 적재
    python -m server.load_data --reset    # 기존 테이블을 지우고(99.sql) 처음부터 다시
    python -m server.load_data --no-create  # 테이블은 이미 있음, 데이터만 다시 넣기(기존 행 삭제 후)

접속 정보는 .env 의 ORACLE_USER / ORACLE_PASSWORD / ORACLE_DSN 을 쓴다.
"""
import argparse

import oracledb

from server.app import config
from server.app.repository import _read_csv

SQL_DIR = config.ROOT_DIR / "data" / "sql"
# 부모 테이블 먼저 (외래키 순서)
LOAD_ORDER = ["SPORT", "PLACE", "PLACE_SPORT", "PARKING", "TOILET", "BIKE_ROUTE", "BIKE_ROUTE_POINT"]


def statements(sql_file):
    """SQL 파일을 ; 기준으로 나눠 문장 목록으로 (-- 주석 줄은 뺀다)."""
    lines = [l for l in sql_file.read_text(encoding="utf-8").splitlines() if not l.strip().startswith("--")]
    return [s.strip() for s in "\n".join(lines).split(";") if s.strip()]


def run_sql_file(cur, name, ignore_missing=False):
    for stmt in statements(SQL_DIR / name):
        try:
            cur.execute(stmt)
        except oracledb.DatabaseError as e:
            # ORA-00942: 테이블이 없음 (처음 --reset 할 때)
            if ignore_missing and "ORA-00942" in str(e):
                continue
            raise
    print(f"  {name} 실행 완료")


def load_table(cur, table):
    rows = _read_csv(table)
    columns = list(rows[0].keys())
    sql = f"INSERT INTO {table} ({', '.join(columns)}) VALUES ({', '.join(':' + str(i + 1) for i in range(len(columns)))})"
    cur.executemany(sql, [[r[c] for c in columns] for r in rows])
    print(f"  {table}: {len(rows)}행")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--reset", action="store_true", help="테이블을 지우고 다시 만든다")
    parser.add_argument("--no-create", action="store_true", help="테이블 생성은 건너뛰고 데이터만 다시 넣는다")
    args = parser.parse_args()

    print(f"접속: {config.ORACLE_USER}@{config.ORACLE_DSN}")
    with oracledb.connect(user=config.ORACLE_USER, password=config.ORACLE_PASSWORD, dsn=config.ORACLE_DSN) as conn:
        cur = conn.cursor()
        if args.reset:
            run_sql_file(cur, "99_drop_all.sql", ignore_missing=True)
        if not args.no_create:
            run_sql_file(cur, "01_create_tables.sql")
            run_sql_file(cur, "02_create_bike_routes.sql")
        else:
            for table in reversed(LOAD_ORDER):
                cur.execute(f"DELETE FROM {table}")
        for table in LOAD_ORDER:
            load_table(cur, table)
        conn.commit()
    print("끝! 이제 uvicorn server.app.main:app --reload 로 서버를 켜 보세요.")


if __name__ == "__main__":
    main()
