"""Oracle 연결. python-oracledb 'thin' 모드라서 Oracle Instant Client 설치가 필요 없다.

DB가 꺼져 있거나 .env 에 접속 정보가 없으면 DatabaseUnavailable 을 던진다.
main.py 가 이 오류를 503(DB_UNAVAILABLE) 응답으로 바꿔 주고,
장소·추천 조회는 repository.py 가 CSV 로 대신 읽는다.
"""
import oracledb
from threading import Lock

from . import config

_pool = None
_pool_lock = Lock()


class DatabaseUnavailable(RuntimeError):
    """Oracle 을 쓸 수 없는 상태 (접속 정보 없음, DB 꺼짐 등)."""


# 접속이 안 될 때 한참 기다리지 않도록 짧게 (초)
CONNECT_TIMEOUT = 3


def get_pool():
    global _pool
    with _pool_lock:
        if _pool is None:
            if not config.ORACLE_USER or not config.ORACLE_PASSWORD:
                raise DatabaseUnavailable(".env 에 ORACLE_USER / ORACLE_PASSWORD 가 비어 있어요")
            _pool = oracledb.create_pool(
                user=config.ORACLE_USER,
                password=config.ORACLE_PASSWORD,
                dsn=config.ORACLE_DSN,
                min=1,
                max=4,
                tcp_connect_timeout=CONNECT_TIMEOUT,
                getmode=oracledb.POOL_GETMODE_TIMEDWAIT,
                wait_timeout=CONNECT_TIMEOUT * 1000,
            )
    return _pool


def fetch_all(sql, params=None):
    """SELECT 결과를 [{컬럼명(소문자): 값}] 목록으로 돌려준다."""
    with get_pool().acquire() as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params or {})
            columns = [d[0].lower() for d in cur.description]
            return [dict(zip(columns, row)) for row in cur.fetchall()]
