"""Oracle 연결. python-oracledb 'thin' 모드라서 Oracle Instant Client 설치가 필요 없다."""
import oracledb

from . import config

_pool = None


def get_pool():
    global _pool
    if _pool is None:
        if not config.ORACLE_USER or not config.ORACLE_PASSWORD:
            raise RuntimeError(".env 에 ORACLE_USER / ORACLE_PASSWORD 가 비어 있어요")
        _pool = oracledb.create_pool(
            user=config.ORACLE_USER,
            password=config.ORACLE_PASSWORD,
            dsn=config.ORACLE_DSN,
            min=1,
            max=4,
        )
    return _pool


def fetch_all(sql, params=None):
    """SELECT 결과를 [{컬럼명(소문자): 값}] 목록으로 돌려준다."""
    with get_pool().acquire() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params or {})
            columns = [d[0].lower() for d in cur.description]
            return [dict(zip(columns, row)) for row in cur.fetchall()]
