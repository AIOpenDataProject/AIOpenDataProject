"""Oracle-backed accounts and opaque, revocable cookie sessions."""
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
import hashlib
import hmac
import re
import secrets
import threading
import time
import uuid

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
import oracledb
from .app.db import get_pool

router = APIRouter(prefix='/api/auth', tags=['회원'])
COOKIE = 'playlist_session'
_attempts = defaultdict(deque)
_lock = threading.Lock()


def password_hash(password):
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=16384, r=8, p=1)
    return 'scrypt$16384$8$1$' + salt.hex() + '$' + digest.hex()


def password_matches(password, encoded):
    try:
        kind, n, r, p, salt, expected = encoded.split('$')
        if kind != 'scrypt': return False
        actual = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=int(n), r=int(r), p=int(p))
        return hmac.compare_digest(actual.hex(), expected)
    except (ValueError, TypeError):
        return False


_DUMMY_HASH = password_hash('TimingOnlyNotAnAccount123!')


def write_guard(request):
    origin = request.headers.get('origin')
    if request.headers.get('sec-fetch-site') == 'cross-site':
        raise HTTPException(403, '다른 사이트에서 요청할 수 없습니다.')
    if origin and origin.rstrip('/') != str(request.base_url).rstrip('/'):
        raise HTTPException(403, '요청 출처가 일치하지 않습니다.')


def limit(request):
    write_guard(request)
    key = (request.client.host if request.client else 'local', request.url.path)
    now = time.monotonic()
    with _lock:
        if len(_attempts) > 10000:
            for k in list(_attempts):
                if not _attempts[k] or _attempts[k][-1] < now - 60: del _attempts[k]
        q = _attempts[key]
        while q and q[0] < now - 60: q.popleft()
        if len(q) >= 10:
            raise HTTPException(429, '잠시 후 다시 시도해 주세요.')
        q.append(now)


class Credentials(BaseModel):
    login_id: str = Field(min_length=4, max_length=254)
    password: str = Field(min_length=1, max_length=128)
    remember: bool = False


class Signup(Credentials):
    nickname: str = Field(min_length=2, max_length=10)
    sports: list[str] = Field(min_length=1, max_length=25)


class Interests(BaseModel):
    sports: list[str] = Field(min_length=1, max_length=25)


def user_record(cur, user_id):
    cur.execute('SELECT u.USER_ID,u.LOGIN_ID,p.NICKNAME FROM APP_USER u JOIN USER_PROFILE p ON p.USER_ID=u.USER_ID WHERE u.USER_ID=:id', id=user_id)
    row = cur.fetchone()
    if not row: raise HTTPException(401, '로그인이 필요합니다.')
    cur.execute('SELECT SPORT_CODE FROM USER_SPORT_PREF WHERE USER_ID=:id ORDER BY SPORT_CODE', id=user_id)
    return dict(id=row[0], loginId=row[1], nickname=row[2], likes=[r[0] for r in cur],
                onboarded=True, demo=False, color='#0F6E7E')


def current_id(cur, request):
    token = request.cookies.get(COOKIE, '')
    if not token or len(token) > 256: raise HTTPException(401, '로그인이 필요합니다.')
    hashed = hashlib.sha256(token.encode()).hexdigest()
    cur.execute('SELECT USER_ID FROM AUTH_SESSION WHERE TOKEN_HASH=:t AND EXPIRES_AT>SYSTIMESTAMP', t=hashed)
    row = cur.fetchone()
    if not row: raise HTTPException(401, '세션이 만료되었습니다.')
    return row[0]


def issue_session(cur, response, request, user_id, remember):
    token = secrets.token_urlsafe(32)
    seconds = 7 * 86400 if remember else 12 * 3600
    cur.execute('DELETE FROM AUTH_SESSION WHERE EXPIRES_AT<=SYSTIMESTAMP')
    cur.execute("INSERT INTO AUTH_SESSION(TOKEN_HASH,USER_ID,EXPIRES_AT) VALUES(:t,:u,SYSTIMESTAMP+NUMTODSINTERVAL(:seconds,'SECOND'))",
                t=hashlib.sha256(token.encode()).hexdigest(),u=user_id,
                seconds=seconds)
    response.set_cookie(COOKIE, token, max_age=seconds if remember else None,
                        httponly=True, secure=request.url.scheme == 'https', samesite='lax', path='/')


def set_interests(cur, user_id, sports):
    codes = sorted(set(sports))
    cur.execute('SELECT SPORT_CODE FROM N_SPORT')
    allowed = {r[0] for r in cur}
    if not set(codes) <= allowed: raise HTTPException(400, '알 수 없는 종목입니다.')
    cur.execute('DELETE FROM USER_SPORT_PREF WHERE USER_ID=:u', u=user_id)
    cur.executemany('INSERT INTO USER_SPORT_PREF(USER_ID,SPORT_CODE) VALUES(:1,:2)', [(user_id,c) for c in codes])


@router.post('/signup', status_code=201)
def signup(data: Signup, request: Request, response: Response):
    limit(request)
    login = data.login_id.strip().lower()
    nick = data.nickname.strip()
    if not re.fullmatch(r'[a-z0-9._@+\-]{4,254}', login): raise HTTPException(400, '아이디 형식을 확인해 주세요.')
    if len(nick) < 2: raise HTTPException(400, '닉네임은 2자 이상이어야 합니다.')
    if len(data.password) < 8 or not re.search('[A-Za-z]',data.password) or not re.search('[0-9]',data.password):
        raise HTTPException(400, '비밀번호는 영문과 숫자를 포함한 8자 이상이어야 합니다.')
    user_id = uuid.uuid4().hex
    encoded = password_hash(data.password)
    with get_pool().acquire() as conn:
        try:
            with conn.cursor() as cur:
                cur.execute('INSERT INTO APP_USER(USER_ID,LOGIN_ID,PASSWORD_HASH) VALUES(:u,:l,:p)',u=user_id,l=login,p=encoded)
                cur.execute('INSERT INTO USER_PROFILE(USER_ID,NICKNAME) VALUES(:u,:n)',u=user_id,n=nick)
                set_interests(cur,user_id,data.sports)
                issue_session(cur,response,request,user_id,data.remember)
                user = user_record(cur,user_id)
            conn.commit()
        except oracledb.IntegrityError as exc:
            conn.rollback()
            if exc.args[0].code == 1: raise HTTPException(409, '이미 사용 중인 아이디 또는 닉네임입니다.')
            raise
        except Exception:
            conn.rollback(); raise
    return {'user':user}


@router.post('/login')
def login(data: Credentials, request: Request, response: Response):
    limit(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        cur.execute('SELECT USER_ID,PASSWORD_HASH FROM APP_USER WHERE LOGIN_ID=:l',l=data.login_id.strip().lower())
        row = cur.fetchone()
        valid = password_matches(data.password,row[1] if row else _DUMMY_HASH)
        if not row or not valid: raise HTTPException(401, '아이디 또는 비밀번호가 일치하지 않습니다.')
        issue_session(cur,response,request,row[0],data.remember)
        user=user_record(cur,row[0]);conn.commit()
    return {'user':user}


@router.get('/me')
def me(request: Request):
    with get_pool().acquire() as conn, conn.cursor() as cur:
        return {'user': user_record(cur,current_id(cur,request))}


@router.put('/interests')
def interests(data: Interests, request: Request):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user_id=current_id(cur,request)
        set_interests(cur,user_id,data.sports)
        user=user_record(cur,user_id);conn.commit()
    return {'user':user}


@router.post('/logout')
def logout(request: Request, response: Response):
    write_guard(request)
    token=request.cookies.get(COOKIE,'')
    with get_pool().acquire() as conn, conn.cursor() as cur:
        cur.execute('DELETE FROM AUTH_SESSION WHERE TOKEN_HASH=:t',t=hashlib.sha256(token.encode()).hexdigest());conn.commit()
    response.delete_cookie(COOKIE,path='/')
    return {'status':'ok'}
