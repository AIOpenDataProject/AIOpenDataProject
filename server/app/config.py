"""환경 변수(.env) 읽기. 비밀번호와 API 키는 코드에 적지 않고 여기서만 꺼내 쓴다."""
import os
from pathlib import Path

from dotenv import load_dotenv

ROOT_DIR = Path(__file__).resolve().parents[2]
# utf-8-sig: 메모장·PowerShell 이 파일 앞에 붙이는 BOM 문자를 무시하기 위해
load_dotenv(ROOT_DIR / ".env", encoding="utf-8-sig")

DATA_SOURCE = os.getenv("DATA_SOURCE", "oracle").strip().lower()  # oracle | csv
CSV_DIR = ROOT_DIR / "data" / "clean"
WEB_DIR = ROOT_DIR / "frontend" / "dist"  # cd frontend && npm run build 로 만들어짐

ORACLE_USER = os.getenv("ORACLE_USER", "")
ORACLE_PASSWORD = os.getenv("ORACLE_PASSWORD", "")
ORACLE_DSN = os.getenv("ORACLE_DSN", "localhost:1521/XEPDB1")

KMA_SERVICE_KEY = os.getenv("KMA_SERVICE_KEY", "").strip()
AIRKOREA_SERVICE_KEY = os.getenv("AIRKOREA_SERVICE_KEY", "").strip()  # 비면 KMA_SERVICE_KEY 사용
KAKAO_JS_KEY = os.getenv("KAKAO_JS_KEY", "").strip()
KAKAO_REST_API_KEY = os.getenv("KAKAO_REST_API_KEY", "").strip()
EXTERNAL_APIS_ENABLED = os.getenv("EXTERNAL_APIS_ENABLED", "false").strip().lower() in {"1", "true", "yes"}

# DB에서 읽은 데이터를 몇 초 동안 메모리에 들고 있을지 (데이터 수정 후 반영까지 걸리는 시간)
CACHE_SECONDS = int(os.getenv("CACHE_SECONDS", "60"))

ORACLE_SCHEMA_MODE = os.getenv("ORACLE_SCHEMA_MODE", "normalized").strip().lower()
