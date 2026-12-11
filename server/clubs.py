"""정기 운동 모임(EXERCISE_CLUB), 모임장 승인제·조건 제한, 반복 일정 생성 및 하이브리드 AI 소개글 API."""
from datetime import date, datetime, time, timedelta, timezone
import json
import os
import re
import secrets
import urllib.request
import uuid
from typing import Literal, Optional

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
import oracledb

from .auth import current_id, limit, write_guard
from .app.db import get_pool

KST = timezone(timedelta(hours=9))
ENDS_AFTER_HOURS = 12
TIME_FORMAT = 'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM'


def timestamp(day: str, clock: str) -> datetime:
    try:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", day) or not re.fullmatch(r"\d{2}:\d{2}", clock):
            raise ValueError()
        return datetime.combine(date.fromisoformat(day), time.fromisoformat(clock), KST)
    except ValueError:
        raise HTTPException(400, "날짜와 시간을 확인해 주세요.")


def iso(value: datetime) -> str:
    return value.isoformat(timespec="seconds")


def rows(cur):
    keys = [c[0].lower() for c in cur.description]
    return [dict(zip(keys, r)) for r in cur.fetchall()]

router = APIRouter(prefix="/api/clubs", tags=["정기 모임"])

_club_tables_ready = False
_group_club_cols_ready = False


class ClubForm(BaseModel):
    title: str = Field(min_length=2, max_length=100)
    sport: str = Field(min_length=1, max_length=32)
    desc: str = Field(default="", max_length=2000)
    coverImage: Optional[str] = Field(default=None, max_length=160000)
    regionName: str = Field(min_length=1, max_length=60)
    radiusKm: int = Field(default=5)
    homePlaceId: Optional[str] = Field(default=None, max_length=32)
    homeLat: Optional[float] = None
    homeLng: Optional[float] = None
    homePlaceName: Optional[str] = Field(default=None, max_length=50)
    scheduleText: str = Field(default="", max_length=100)
    ageLabel: str = Field(default="누구나", max_length=40)
    ageMin: Optional[int] = Field(default=None, ge=10, le=99)
    ageMax: Optional[int] = Field(default=None, ge=10, le=99)
    genderLimit: Literal["ALL", "F", "M"] = "ALL"
    strictCondition: bool = False
    joinMode: Literal["DIRECT", "APPROVAL"] = "DIRECT"
    joinQuestion: str = Field(default="", max_length=200)
    maxMembers: Optional[int] = Field(default=30, ge=3, le=100)
    visibility: Literal["PUBLIC", "PRIVATE"] = "PUBLIC"


class ClubJoinBody(BaseModel):
    code: str = Field(default="", max_length=6)
    answer: str = Field(default="", max_length=300)
    age: Optional[int] = Field(default=None, ge=10, le=99)
    gender: Optional[Literal["F", "M"]] = None
    bio: str = Field(default="", max_length=120)


class ReviewBody(BaseModel):
    decision: Literal["APPROVE", "REJECT"]


class CodeBody(BaseModel):
    code: str = Field(default="", max_length=6)


class ClubSessionForm(BaseModel):
    placeId: Optional[str] = Field(default=None, max_length=32)
    meetLat: Optional[float] = None
    meetLng: Optional[float] = None
    meetName: Optional[str] = Field(default=None, max_length=50)
    title: str = Field(min_length=2, max_length=100)
    desc: str = Field(default="", max_length=2000)
    date: str
    start: str
    max: int = Field(default=12, ge=2, le=30)
    sessionType: Literal["REGULAR", "LIGHTNING"] = "REGULAR"
    membersOnly: bool = False
    repeatCount: int = Field(default=1, ge=1, le=6)
    repeatIntervalDays: int = Field(default=7)


class AiDraftRequest(BaseModel):
    title: str = Field(default="", max_length=100)
    sportName: str = Field(default="운동", max_length=40)
    regionName: str = Field(default="전북", max_length=60)
    homePlaceName: str = Field(default="", max_length=60)
    scheduleText: str = Field(default="", max_length=100)
    ageLabel: str = Field(default="누구나", max_length=40)
    genderLimit: Literal["ALL", "F", "M"] = "ALL"
    joinMode: Literal["DIRECT", "APPROVAL"] = "DIRECT"
    keywords: str = Field(default="", max_length=200)


SPORT_TONE_HINTS = {
    "러닝": ("가볍게 몸을 풀고 각자 페이스에 맞춰 함께 뛰어요.", "러닝화와 물만 챙겨 오시면 됩니다."),
    "배드민턴": ("난타부터 복식 게임까지 실력 상관없이 즐겁게 쳐요.", "라켓과 실내 운동화(또는 배드민턴화)를 준비해 주세요."),
    "풋살": ("승부욕보다 매너와 안전을 우선으로 즐겁게 공 차요.", "풋살화와 개인 음료를 챙겨 오세요."),
    "축구": ("부상 없이 즐겁게 패스하고 뛰는 동네 축구 모임이에요.", "축구화(또는 풋살화)와 유니폼/여벌 옷을 준비해 주세요."),
    "테니스": ("랠리와 게임을 번갈아 하며 실력을 함께 키워가요.", "개인 라켓과 테니스화를 챙겨 와 주세요."),
    "농구": ("가볍게 슛 연습 후 3대3·5대5 반코트 게임을 진행해요.", "농구화와 수건, 물을 챙겨 오시면 좋아요."),
    "헬스": ("혼자 하면 작심삼일이 되기 쉬운 운동을 서로 응원하며 꾸준히 해요.", "운동복과 실내 운동화를 준비해 주세요."),
    "자전거": ("전북 자전거길과 공원 코스를 안전하게 함께 라이딩해요.", "헬멧과 전조등/후미등 등 기본 안전 장비를 꼭 착용해 주세요."),
    "등산": ("무리하지 않는 속도로 풍경을 즐기며 함께 산행해요.", "등산화, 물, 계절에 맞는 여벌 겉옷을 챙겨 주세요."),
}


def build_smart_draft(req: AiDraftRequest) -> str:
    title = req.title.strip() or f"{req.regionName} {req.sportName} 모임"
    sport = req.sportName.strip() or "운동"
    region = req.regionName.strip() or "전북"
    place = req.homePlaceName.strip()
    schedule = req.scheduleText.strip()
    keywords = req.keywords.strip()

    activity_line, gear_line = SPORT_TONE_HINTS.get(
        sport,
        (f"초보자부터 경험자까지 부담 없이 {sport}을 함께 즐기는 모임이에요.", "편한 운동복과 개인 음료를 챙겨 오시면 됩니다."),
    )

    gender_text = {"ALL": "", "F": "여성 ", "M": "남성 "}[req.genderLimit]
    who_line = f"{req.ageLabel} {gender_text}이웃이라면 누구나 환영해요." if req.ageLabel != "누구나" or gender_text else "실력과 연령에 상관없이 꾸준히 운동하고 싶은 이웃 누구나 환영해요."

    lines = [f"안녕하세요! {region}에서 활동하는 '{title}'입니다.", "", f"🏃 주요 활동", f"- {activity_line}"]
    if keywords:
        lines.append(f"- {keywords}")

    lines.append("")
    lines.append("📍 일정 및 장소")
    if schedule:
        lines.append(f"- 정기 활동: {schedule}")
    else:
        lines.append("- 정기 모임과 번개 일정을 수시로 열어 시간 맞을 때 자유롭게 참여해요.")
    if place:
        lines.append(f"- 자주 모이는 곳: {place} ({region} 일대)")
    else:
        lines.append(f"- 활동 지역: {region} 인근 운동시설 및 공원")

    lines.append("")
    lines.append("🤝 이런 분과 함께하고 싶어요")
    lines.append(f"- {who_line}")
    lines.append(f"- {gear_line}")
    if req.joinMode == "APPROVAL":
        lines.append("- 가입 신청 시 간단한 자기소개를 남겨 주시면 모임장이 빠르게 확인 후 승인해 드려요.")
    else:
        lines.append("- 부담 없이 바로 가입하고 다가오는 일정에 참여해 보세요!")

    return "\n".join(lines)[:500]


def try_llm_draft(req: AiDraftRequest) -> Optional[str]:
    """GEMINI_API_KEY가 설정된 경우에만 짧은 타임아웃으로 LLM 초안을 시도하고, 실패 시 None 반환."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None
    prompt = (
        "한국어 운동 정기 모임 소개글을 300~450자 이내로 친근하고 깔끔하게 작성해 줘. "
        "모임명, 종목, 지역, 일정, 자주 모이는 장소, 참여 대상 정보를 자연스럽게 녹여 줘.\n"
        f"- 모임명: {req.title}\n- 종목: {req.sportName}\n- 지역: {req.regionName}\n"
        f"- 자주 모이는 장소: {req.homePlaceName or '미정'}\n- 정기 주기: {req.scheduleText or '자유'}\n"
        f"- 대상: {req.ageLabel}, 성별={req.genderLimit}\n- 추가 키워드: {req.keywords or '없음'}"
    )
    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={api_key}"
    payload = json.dumps({"contents": [{"parts": [{"text": prompt}]}]}).encode("utf-8")
    try:
        http_req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(http_req, timeout=5) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        text = data["candidates"][0]["content"]["parts"][0]["text"].strip()
        return text[:500] if text else None
    except Exception:
        return None


def require_club_tables(cur):
    global _club_tables_ready
    if not _club_tables_ready:
        cur.execute("SELECT COUNT(*) FROM USER_TABLES WHERE TABLE_NAME='EXERCISE_CLUB'")
        _club_tables_ready = bool(cur.fetchone()[0])
    if not _club_tables_ready:
        raise HTTPException(503, "DB에 정기 모임 테이블이 아직 없어요. data/sql/11_regular_clubs.sql 을 먼저 실행해 주세요.")


def has_group_club_columns(cur):
    global _group_club_cols_ready
    if not _group_club_cols_ready:
        cur.execute("SELECT COUNT(*) FROM USER_TAB_COLUMNS WHERE TABLE_NAME='EXERCISE_GROUP' AND COLUMN_NAME='CLUB_ID'")
        _group_club_cols_ready = bool(cur.fetchone()[0])
    return _group_club_cols_ready


def club_invite_code(cur, club_id, replace=False):
    previous = None
    if replace:
        cur.execute("SELECT INVITE_CODE FROM CLUB_INVITE WHERE CLUB_ID=:c", c=club_id)
        row = cur.fetchone()
        previous = row[0] if row else None
    for _ in range(12):
        code = f"{secrets.randbelow(1000000):06d}"
        if code == previous:
            continue
        try:
            if replace and previous is not None:
                cur.execute("UPDATE CLUB_INVITE SET INVITE_CODE=:code WHERE CLUB_ID=:c", code=code, c=club_id)
            else:
                cur.execute("INSERT INTO CLUB_INVITE(CLUB_ID, INVITE_CODE) VALUES(:c, :code)", c=club_id, code=code)
            return code
        except oracledb.IntegrityError as exc:
            if exc.args[0].code != 1:
                raise
    raise HTTPException(503, "초대 코드를 생성하지 못했습니다. 다시 시도해 주세요.")


def validate_club(cur, form: ClubForm):
    title = form.title.strip()
    if len(title) < 2:
        raise HTTPException(400, "모임 이름은 2자 이상 입력해 주세요.")
    region = form.regionName.strip()
    if not region:
        raise HTTPException(400, "활동 지역을 선택해 주세요.")
    if form.radiusKm not in (3, 5, 10, 20):
        raise HTTPException(400, "활동 범위는 3, 5, 10, 20km 중에서 선택해 주세요.")
    if form.ageMin is not None and form.ageMax is not None and form.ageMin > form.ageMax:
        raise HTTPException(400, "나이 범위의 최소값이 최대값보다 클 수 없습니다.")
    cur.execute("SELECT COUNT(*) FROM N_SPORT WHERE SPORT_CODE=:s", s=form.sport)
    if not cur.fetchone()[0]:
        raise HTTPException(400, "운동 종목을 확인해 주세요.")
    if form.homePlaceId:
        cur.execute("SELECT COUNT(*) FROM N_PLACE WHERE PLACE_ID=:p", p=form.homePlaceId)
        if not cur.fetchone()[0]:
            raise HTTPException(400, "선택한 시설을 찾을 수 없습니다.")
    lat, lng = form.homeLat, form.homeLng
    if (lat is None) != (lng is None):
        raise HTTPException(400, "지도 위치 좌표가 올바르지 않습니다.")
    if lat is not None and not (33 <= lat <= 39 and 124 <= lng <= 132):
        raise HTTPException(400, "지도 위치는 한국 범위 내에서 선택해 주세요.")
    cover = (form.coverImage or "").strip() or None
    if cover and not cover.startswith("data:image/"):
        raise HTTPException(400, "대표 사진 형식이 올바르지 않습니다.")
    if form.maxMembers is None:
        cur.execute(
            "SELECT NULLABLE FROM USER_TAB_COLUMNS WHERE TABLE_NAME='EXERCISE_CLUB' AND COLUMN_NAME='MAX_MEMBERS'"
        )
        column = cur.fetchone()
        if not column or column[0] != "Y":
            raise HTTPException(503, "정원 제한 없음 기능을 사용하려면 DB 마이그레이션을 먼저 실행해 주세요.")
    return dict(
        s=form.sport,
        t=title,
        d=form.desc.strip() or None,
        img=cover,
        r=region,
        rad=form.radiusKm,
        hp=form.homePlaceId or None,
        hlat=round(lat, 6) if lat is not None else None,
        hlng=round(lng, 6) if lng is not None else None,
        hname=(form.homePlaceName or "").strip() or None,
        sched=form.scheduleText.strip() or None,
        alabel=form.ageLabel.strip() or "누구나",
        amin=form.ageMin,
        amax=form.ageMax,
        gen=form.genderLimit,
        strict="Y" if form.strictCondition else "N",
        jmode=form.joinMode,
        jq=form.joinQuestion.strip() or None,
        maxm=form.maxMembers,
    )


def joined_members_fit(cur, club_id, max_members, *, additional=0):
    if max_members is None:
        return True
    cur.execute("SELECT COUNT(*) FROM CLUB_MEMBER WHERE CLUB_ID=:c AND MEMBER_STATUS='JOINED'", c=club_id)
    return cur.fetchone()[0] + additional <= max_members


def club_profiles(cur, user_ids):
    if not user_ids:
        return []
    binds = {f"u{i}": u for i, u in enumerate(sorted(set(user_ids)))}
    cur.execute(
        "SELECT USER_ID, NICKNAME FROM USER_PROFILE WHERE USER_ID IN (" + ",".join(":" + k for k in binds) + ")",
        binds,
    )
    return [dict(id=u, nickname=n, color="#0F6E7E") for u, n in cur]


def serialize_club(cur, rec, user_id, include_sessions=False):
    cid = rec["club_id"]
    cur.execute(
        """SELECT USER_ID, ROLE, MEMBER_STATUS, JOIN_ANSWER, APPLICANT_AGE, APPLICANT_GENDER, BIO,
                  TO_CHAR(JOINED_AT,'YYYY-MM-DD"T"HH24:MI:SS'),
                  TO_CHAR(LEFT_AT,'YYYY-MM-DD"T"HH24:MI:SS')
           FROM CLUB_MEMBER WHERE CLUB_ID=:c ORDER BY JOINED_AT, USER_ID""",
        c=cid,
    )
    all_members = [
        dict(
            userId=u,
            role=role,
            status=st,
            answer=ans or "",
            age=age,
            gender=gen,
            bio=bio or "",
            joinedAt=ja,
            leftAt=la,
        )
        for u, role, st, ans, age, gen, bio, ja, la in cur
    ]
    joined_members = [m for m in all_members if m["status"] == "JOINED"]
    is_host = rec["host_user_id"] == user_id
    my_row = next((m for m in all_members if m["userId"] == user_id), None)
    my_status = "HOST" if is_host else (my_row["status"] if my_row else None)
    pending = [m for m in all_members if m["status"] == "PENDING"] if is_host else []

    recruiting_count = 0
    sessions = []
    if has_group_club_columns(cur):
        cur.execute(
            """SELECT g.GROUP_ID, g.HOST_USER_ID, g.PLACE_ID, g.MEET_LAT, g.MEET_LNG, g.MEET_NAME,
                      g.SPORT_CODE, g.TITLE, g.DESCRIPTION, g.SESSION_TYPE, g.MEMBERS_ONLY,
                      TO_CHAR(g.STARTS_AT AT TIME ZONE 'Asia/Seoul','YYYY-MM-DD') AS event_date,
                      TO_CHAR(g.STARTS_AT AT TIME ZONE 'Asia/Seoul','HH24:MI') AS start_time,
                      g.CAPACITY,
                      CASE WHEN g.CANCELLED_AT IS NOT NULL THEN 1 ELSE 0 END AS cancelled,
                      CASE WHEN g.STARTS_AT + NUMTODSINTERVAL(12,'HOUR') <= SYSTIMESTAMP THEN 1 ELSE 0 END AS ended,
                      (SELECT COUNT(*) FROM GROUP_MEMBER gm WHERE gm.GROUP_ID=g.GROUP_ID AND gm.LEFT_AT IS NULL) AS member_count,
                      (SELECT COUNT(*) FROM GROUP_MEMBER gm WHERE gm.GROUP_ID=g.GROUP_ID AND gm.USER_ID=:u AND gm.LEFT_AT IS NULL) AS joined_by_me
               FROM EXERCISE_GROUP g
               WHERE g.CLUB_ID=:c AND g.CANCELLED_AT IS NULL
               ORDER BY g.STARTS_AT ASC""",
            c=cid,
            u=user_id or "",
        )
        raw_sessions = rows(cur)
        for s in raw_sessions:
            is_open = not s["ended"] and not s["cancelled"] and s["member_count"] < s["capacity"]
            if is_open:
                recruiting_count += 1
            if include_sessions:
                masked = s["members_only"] == "Y" and my_status not in ("HOST", "JOINED")
                sessions.append(
                    dict(
                        id=s["group_id"],
                        clubId=cid,
                        hostId=s["host_user_id"],
                        placeId=s["place_id"] or "",
                        meet=(
                            dict(lat=float(s["meet_lat"]), lng=float(s["meet_lng"]), name=s["meet_name"] or "")
                            if not s["place_id"] and s["meet_lat"] is not None
                            else None
                        ),
                        sport=s["sport_code"],
                        title="모임에만 공개된 일정이에요." if masked else s["title"],
                        desc="" if masked else (s["description"] or ""),
                        sessionType=s["session_type"],
                        membersOnly=s["members_only"] == "Y",
                        masked=masked,
                        date=s["event_date"],
                        start=s["start_time"],
                        max=s["capacity"],
                        memberCount=s["member_count"],
                        joinedByMe=bool(s["joined_by_me"]),
                        hostedByMe=bool(user_id and s["host_user_id"] == user_id),
                        status="COMPLETED" if s["ended"] else ("FULL" if s["member_count"] >= s["capacity"] else "RECRUITING"),
                    )
                )

    home_spot = None
    if rec["home_lat"] is not None and rec["home_lng"] is not None:
        home_spot = dict(lat=float(rec["home_lat"]), lng=float(rec["home_lng"]), name=rec["home_place_name"] or "")

    raw_cover = rec.get("cover_image")
    cover_str = raw_cover.read() if hasattr(raw_cover, "read") else (raw_cover or "")
    return dict(
        id=cid,
        hostId=rec["host_user_id"],
        sport=rec["sport_code"],
        title=rec["title"],
        desc=rec["description"] or "",
        coverImage=cover_str,
        regionName=rec["region_name"],
        radiusKm=rec["radius_km"],
        homePlaceId=rec["home_place_id"] or "",
        homePlaceName=rec["home_place_name"] or "",
        homeSpot=home_spot,
        scheduleText=rec["schedule_text"] or "",
        ageLabel=rec["age_label"],
        ageMin=rec["age_min"],
        ageMax=rec["age_max"],
        genderLimit=rec["gender_limit"],
        strictCondition=rec["strict_condition"] == "Y",
        joinMode=rec["join_mode"],
        joinQuestion=rec["join_question"] or "",
        maxMembers=rec["max_members"],
        memberCount=len(joined_members),
        recruitingSessions=recruiting_count,
        status=rec["status"],
        visibility="PRIVATE" if rec["invite_code"] else "PUBLIC",
        code=rec["invite_code"] if is_host else "",
        myStatus=my_status,
        members=joined_members,
        pendingMembers=pending,
        sessions=sessions if include_sessions else [],
        createdAt=rec["created_at"],
    )


CLUB_SELECT = """
SELECT c.CLUB_ID, c.HOST_USER_ID, c.SPORT_CODE, c.TITLE, c.DESCRIPTION, c.COVER_IMAGE,
       c.REGION_NAME, c.RADIUS_KM, c.HOME_PLACE_ID, c.HOME_LAT, c.HOME_LNG, c.HOME_PLACE_NAME,
       c.SCHEDULE_TEXT, c.AGE_LABEL, c.AGE_MIN, c.AGE_MAX, c.GENDER_LIMIT,
       c.STRICT_CONDITION, c.JOIN_MODE, c.JOIN_QUESTION, c.MAX_MEMBERS, c.STATUS,
       TO_CHAR(c.CREATED_AT,'YYYY-MM-DD"T"HH24:MI:SS') AS created_at,
       i.INVITE_CODE
FROM EXERCISE_CLUB c
LEFT JOIN CLUB_INVITE i ON i.CLUB_ID = c.CLUB_ID
"""


@router.post("/ai-draft")
def ai_draft(req: AiDraftRequest):
    """하이브리드 AI 소개글 생성: GEMINI_API_KEY가 있으면 LLM, 없으면 스마트 초안 생성기 사용."""
    llm_text = try_llm_draft(req)
    if llm_text:
        return {"draft": llm_text, "source": "llm"}
    return {"draft": build_smart_draft(req), "source": "smart"}


@router.get("")
def list_clubs(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    with get_pool().acquire() as conn, conn.cursor() as cur:
        require_club_tables(cur)
        user_id = current_id(cur, request)
        cur.execute(
            CLUB_SELECT
            + """ WHERE c.STATUS = 'ACTIVE' AND (
                    i.CLUB_ID IS NULL OR c.HOST_USER_ID = :u OR EXISTS (
                      SELECT 1 FROM CLUB_MEMBER m WHERE m.CLUB_ID = c.CLUB_ID AND m.USER_ID = :u AND m.MEMBER_STATUS IN ('JOINED','PENDING')
                    )
                  ) ORDER BY c.CREATED_AT DESC""",
            u=user_id,
        )
        clubs = [serialize_club(cur, r, user_id, include_sessions=False) for r in rows(cur)]
        uids = [m["userId"] for c in clubs for m in (c["members"] + c["pendingMembers"])]
        return dict(clubs=clubs, profiles=club_profiles(cur, uids))


@router.post("", status_code=201)
def create_club(form: ClubForm, request: Request):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        require_club_tables(cur)
        user_id = current_id(cur, request)
        v = validate_club(cur, form)
        cid = "C" + uuid.uuid4().hex[:15].upper()
        cur.execute(
            """INSERT INTO EXERCISE_CLUB(
                 CLUB_ID, HOST_USER_ID, SPORT_CODE, TITLE, DESCRIPTION, COVER_IMAGE,
                 REGION_NAME, RADIUS_KM, HOME_PLACE_ID, HOME_LAT, HOME_LNG, HOME_PLACE_NAME,
                 SCHEDULE_TEXT, AGE_LABEL, AGE_MIN, AGE_MAX, GENDER_LIMIT,
                 STRICT_CONDITION, JOIN_MODE, JOIN_QUESTION, MAX_MEMBERS
               ) VALUES(
                 :c, :u, :s, :t, :d, :img,
                 :r, :rad, :hp, :hlat, :hlng, :hname,
                 :sched, :alabel, :amin, :amax, :gen,
                 :strict, :jmode, :jq, :maxm
               )""",
            c=cid,
            u=user_id,
            **v,
        )
        cur.execute(
            "INSERT INTO CLUB_MEMBER(CLUB_ID, USER_ID, ROLE, MEMBER_STATUS) VALUES(:c, :u, 'HOST', 'JOINED')",
            c=cid,
            u=user_id,
        )
        if form.visibility == "PRIVATE":
            club_invite_code(cur, cid)
        cur.execute(CLUB_SELECT + " WHERE c.CLUB_ID=:c", c=cid)
        club = serialize_club(cur, rows(cur)[0], user_id, include_sessions=True)
        conn.commit()
        return dict(club=club, profiles=club_profiles(cur, [user_id]))


@router.get("/{club_id}")
def get_club(club_id: str, request: Request, response: Response, code: str = ""):
    response.headers["Cache-Control"] = "no-store"
    with get_pool().acquire() as conn, conn.cursor() as cur:
        require_club_tables(cur)
        user_id = current_id(cur, request)
        cur.execute(CLUB_SELECT + " WHERE c.CLUB_ID=:c", c=club_id)
        data = rows(cur)
        if not data:
            raise HTTPException(404, "존재하지 않는 정기 모임입니다.")
        rec = data[0]
        club = serialize_club(cur, rec, user_id, include_sessions=True)
        if rec["invite_code"] and club["myStatus"] not in ("HOST", "JOINED", "PENDING"):
            if not (code and secrets.compare_digest(code, rec["invite_code"])):
                raise HTTPException(403, "초대 전용 정기 모임입니다. 초대 코드를 입력해 주세요.")
        uids = [m["userId"] for m in (club["members"] + club["pendingMembers"])]
        return dict(club=club, profiles=club_profiles(cur, uids))


@router.put("/{club_id}")
def update_club(club_id: str, form: ClubForm, request: Request):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        require_club_tables(cur)
        user_id = current_id(cur, request)
        cur.execute("SELECT CLUB_ID FROM EXERCISE_CLUB WHERE CLUB_ID=:c FOR UPDATE WAIT 5", c=club_id)
        if not cur.fetchone():
            raise HTTPException(404, "존재하지 않는 정기 모임입니다.")
        cur.execute(CLUB_SELECT + " WHERE c.CLUB_ID=:c", c=club_id)
        rec = rows(cur)[0]
        if rec["host_user_id"] != user_id:
            raise HTTPException(403, "모임장만 수정할 수 있습니다.")
        v = validate_club(cur, form)
        if not joined_members_fit(cur, club_id, v["maxm"]):
            raise HTTPException(409, "현재 멤버 수보다 정원을 줄일 수 없습니다.")
        cur.execute(
            """UPDATE EXERCISE_CLUB
               SET SPORT_CODE=:s, TITLE=:t, DESCRIPTION=:d, COVER_IMAGE=:img, REGION_NAME=:r, RADIUS_KM=:rad,
                   HOME_PLACE_ID=:hp, HOME_LAT=:hlat, HOME_LNG=:hlng, HOME_PLACE_NAME=:hname,
                   SCHEDULE_TEXT=:sched, AGE_LABEL=:alabel, AGE_MIN=:amin, AGE_MAX=:amax,
                   GENDER_LIMIT=:gen, STRICT_CONDITION=:strict, JOIN_MODE=:jmode,
                   JOIN_QUESTION=:jq, MAX_MEMBERS=:maxm, UPDATED_AT=SYSTIMESTAMP
               WHERE CLUB_ID=:c""",
            c=club_id,
            **v,
        )
        if form.visibility == "PRIVATE" and not rec["invite_code"]:
            club_invite_code(cur, club_id)
        elif form.visibility == "PUBLIC":
            cur.execute("DELETE FROM CLUB_INVITE WHERE CLUB_ID=:c", c=club_id)
        cur.execute(CLUB_SELECT + " WHERE c.CLUB_ID=:c", c=club_id)
        club = serialize_club(cur, rows(cur)[0], user_id, include_sessions=True)
        conn.commit()
        uids = [m["userId"] for m in (club["members"] + club["pendingMembers"])]
        return dict(club=club, profiles=club_profiles(cur, uids))


@router.post("/lookup")
def lookup_club(body: CodeBody, request: Request, response: Response):
    limit(request)
    response.headers["Cache-Control"] = "no-store"
    with get_pool().acquire() as conn, conn.cursor() as cur:
        require_club_tables(cur)
        user_id = current_id(cur, request)
        cur.execute(
            "SELECT i.CLUB_ID FROM CLUB_INVITE i JOIN EXERCISE_CLUB c ON c.CLUB_ID=i.CLUB_ID WHERE i.INVITE_CODE=:code AND c.STATUS='ACTIVE'",
            code=body.code,
        )
        row = cur.fetchone()
        if not row:
            raise HTTPException(404, "이 코드로 열린 정기 모임이 없습니다.")
        cur.execute(CLUB_SELECT + " WHERE c.CLUB_ID=:c", c=row[0])
        club = serialize_club(cur, rows(cur)[0], user_id, include_sessions=True)
        uids = [m["userId"] for m in (club["members"] + club["pendingMembers"])]
        return dict(club=club, profiles=club_profiles(cur, uids))


@router.post("/{club_id}/join")
def join_club(club_id: str, body: ClubJoinBody, request: Request):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        require_club_tables(cur)
        user_id = current_id(cur, request)
        cur.execute("SELECT CLUB_ID FROM EXERCISE_CLUB WHERE CLUB_ID=:c FOR UPDATE WAIT 5", c=club_id)
        if not cur.fetchone():
            raise HTTPException(404, "존재하지 않는 정기 모임입니다.")
        cur.execute(CLUB_SELECT + " WHERE c.CLUB_ID=:c", c=club_id)
        rec = rows(cur)[0]
        if rec["status"] != "ACTIVE":
            raise HTTPException(409, "종료된 정기 모임입니다.")
        if rec["invite_code"] and not (body.code and secrets.compare_digest(body.code, rec["invite_code"])):
            raise HTTPException(403, "유효한 초대 코드가 필요합니다.")

        cur.execute("SELECT MEMBER_STATUS FROM CLUB_MEMBER WHERE CLUB_ID=:c AND USER_ID=:u", c=club_id, u=user_id)
        existing = cur.fetchone()
        if existing and existing[0] == "JOINED":
            raise HTTPException(409, "이미 가입한 모임입니다.")
        if existing and existing[0] == "PENDING":
            raise HTTPException(409, "모임장 승인을 기다리고 있어요.")

        # 조건 제한 검사 (STRICT_CONDITION == 'Y')
        if rec["strict_condition"] == "Y":
            if rec["gender_limit"] in ("F", "M"):
                if body.gender != rec["gender_limit"]:
                    label = "여성" if rec["gender_limit"] == "F" else "남성"
                    raise HTTPException(403, f"이 모임은 {label} 이웃만 가입할 수 있어요.")
            if rec["age_min"] is not None or rec["age_max"] is not None:
                if body.age is None:
                    raise HTTPException(400, "가입 조건 확인을 위해 나이를 입력해 주세요.")
                if (rec["age_min"] is not None and body.age < rec["age_min"]) or (
                    rec["age_max"] is not None and body.age > rec["age_max"]
                ):
                    raise HTTPException(403, f"이 모임은 {rec['age_label']} 조건에 맞는 이웃만 가입할 수 있어요.")

        if not joined_members_fit(cur, club_id, rec["max_members"], additional=1):
            raise HTTPException(409, "모임 정원이 가득 찼습니다.")

        next_status = "PENDING" if rec["join_mode"] == "APPROVAL" else "JOINED"
        if next_status == "PENDING" and rec["join_question"] and not body.answer.strip():
            raise HTTPException(400, "모임장 승인 가입을 위해 질문 답변을 작성해 주세요.")

        if existing:
            cur.execute(
                """UPDATE CLUB_MEMBER
                   SET MEMBER_STATUS=:st, JOIN_ANSWER=:ans, APPLICANT_AGE=:age, APPLICANT_GENDER=:gen,
                       BIO=:bio, JOINED_AT=SYSTIMESTAMP, LEFT_AT=NULL
                   WHERE CLUB_ID=:c AND USER_ID=:u""",
                st=next_status,
                ans=body.answer.strip() or None,
                age=body.age,
                gen=body.gender,
                bio=body.bio.strip() or None,
                c=club_id,
                u=user_id,
            )
        else:
            cur.execute(
                """INSERT INTO CLUB_MEMBER(CLUB_ID, USER_ID, ROLE, MEMBER_STATUS, JOIN_ANSWER, APPLICANT_AGE, APPLICANT_GENDER, BIO)
                   VALUES(:c, :u, 'MEMBER', :st, :ans, :age, :gen, :bio)""",
                c=club_id,
                u=user_id,
                st=next_status,
                ans=body.answer.strip() or None,
                age=body.age,
                gen=body.gender,
                bio=body.bio.strip() or None,
            )

        cur.execute(CLUB_SELECT + " WHERE c.CLUB_ID=:c", c=club_id)
        club = serialize_club(cur, rows(cur)[0], user_id, include_sessions=True)
        conn.commit()
        uids = [m["userId"] for m in (club["members"] + club["pendingMembers"])]
        return dict(club=club, profiles=club_profiles(cur, uids), joinedStatus=next_status)


@router.post("/{club_id}/members/{target_user_id}/review")
def review_member(club_id: str, target_user_id: str, body: ReviewBody, request: Request):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        require_club_tables(cur)
        user_id = current_id(cur, request)
        cur.execute("SELECT HOST_USER_ID, MAX_MEMBERS FROM EXERCISE_CLUB WHERE CLUB_ID=:c FOR UPDATE WAIT 5", c=club_id)
        row = cur.fetchone()
        if not row:
            raise HTTPException(404, "존재하지 않는 정기 모임입니다.")
        host_id, max_members = row
        if host_id != user_id:
            raise HTTPException(403, "모임장만 가입 신청을 승인·거절할 수 있습니다.")

        if body.decision == "APPROVE":
            if not joined_members_fit(cur, club_id, max_members, additional=1):
                raise HTTPException(409, "정원이 가득 차서 더 이상 승인할 수 없습니다.")
            cur.execute(
                "UPDATE CLUB_MEMBER SET MEMBER_STATUS='JOINED', JOINED_AT=SYSTIMESTAMP WHERE CLUB_ID=:c AND USER_ID=:u AND MEMBER_STATUS='PENDING'",
                c=club_id,
                u=target_user_id,
            )
        else:
            cur.execute(
                "UPDATE CLUB_MEMBER SET MEMBER_STATUS='REJECTED' WHERE CLUB_ID=:c AND USER_ID=:u AND MEMBER_STATUS='PENDING'",
                c=club_id,
                u=target_user_id,
            )
        if not cur.rowcount:
            raise HTTPException(404, "대기 중인 가입 신청을 찾을 수 없습니다.")

        cur.execute(CLUB_SELECT + " WHERE c.CLUB_ID=:c", c=club_id)
        club = serialize_club(cur, rows(cur)[0], user_id, include_sessions=True)
        conn.commit()
        uids = [m["userId"] for m in (club["members"] + club["pendingMembers"])]
        return dict(club=club, profiles=club_profiles(cur, uids))


@router.delete("/{club_id}/members/{target_user_id}", status_code=204)
def remove_club_member(club_id: str, target_user_id: str, request: Request):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        require_club_tables(cur)
        user_id = current_id(cur, request)
        cur.execute("SELECT HOST_USER_ID FROM EXERCISE_CLUB WHERE CLUB_ID=:c", {"c": club_id})
        row = cur.fetchone()
        if not row:
            raise HTTPException(404, "존재하지 않는 정기 모임입니다.")
        if row[0] != user_id:
            raise HTTPException(403, "모임장만 멤버를 추방할 수 있어요.")
        if target_user_id == user_id:
            raise HTTPException(409, "모임장은 자신을 추방할 수 없어요.")

        cur.execute(
            """UPDATE CLUB_MEMBER
               SET MEMBER_STATUS='LEFT', LEFT_AT=CURRENT_TIMESTAMP
               WHERE CLUB_ID=:c AND USER_ID=:u AND MEMBER_STATUS='JOINED' AND ROLE <> 'HOST'""",
            {"c": club_id, "u": target_user_id},
        )
        if not cur.rowcount:
            raise HTTPException(404, "가입된 멤버를 찾을 수 없어요.")
        conn.commit()
    return Response(status_code=204)


@router.post("/{club_id}/leave")
def leave_club(club_id: str, request: Request):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        require_club_tables(cur)
        user_id = current_id(cur, request)
        cur.execute("SELECT HOST_USER_ID FROM EXERCISE_CLUB WHERE CLUB_ID=:c", c=club_id)
        row = cur.fetchone()
        if not row:
            raise HTTPException(404, "존재하지 않는 정기 모임입니다.")
        if row[0] == user_id:
            raise HTTPException(409, "모임장은 탈퇴 대신 모임 종료를 이용해 주세요.")
        cur.execute(
            "UPDATE CLUB_MEMBER SET MEMBER_STATUS='LEFT', LEFT_AT=SYSTIMESTAMP WHERE CLUB_ID=:c AND USER_ID=:u AND MEMBER_STATUS IN ('JOINED','PENDING')",
            c=club_id,
            u=user_id,
        )
        if not cur.rowcount:
            raise HTTPException(409, "가입되어 있지 않은 모임입니다.")
        conn.commit()
        return {"status": "ok"}


@router.post("/{club_id}/close")
def close_club(club_id: str, request: Request):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        require_club_tables(cur)
        user_id = current_id(cur, request)
        cur.execute("SELECT HOST_USER_ID FROM EXERCISE_CLUB WHERE CLUB_ID=:c", c=club_id)
        row = cur.fetchone()
        if not row:
            raise HTTPException(404, "존재하지 않는 정기 모임입니다.")
        if row[0] != user_id:
            raise HTTPException(403, "모임장만 모임을 종료할 수 있습니다.")
        cur.execute("UPDATE EXERCISE_CLUB SET STATUS='CLOSED', UPDATED_AT=SYSTIMESTAMP WHERE CLUB_ID=:c", c=club_id)
        conn.commit()
        return {"status": "ok"}


@router.delete("/{club_id}", status_code=204)
def delete_club(club_id: str, request: Request):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        require_club_tables(cur)
        user_id = current_id(cur, request)
        cur.execute(
            "DELETE FROM EXERCISE_CLUB WHERE CLUB_ID=:c AND HOST_USER_ID=:u",
            {"c": club_id, "u": user_id},
        )
        if not cur.rowcount:
            cur.execute("SELECT 1 FROM EXERCISE_CLUB WHERE CLUB_ID=:c", {"c": club_id})
            if cur.fetchone():
                raise HTTPException(403, "모임을 만든 사람만 삭제할 수 있어요.")
            raise HTTPException(404, "존재하지 않는 정기 모임입니다.")
        conn.commit()
    return Response(status_code=204)


@router.post("/{club_id}/sessions", status_code=201)
def create_club_sessions(club_id: str, form: ClubSessionForm, request: Request):
    """정기 모임 내부에 단일 또는 반복 일정(최대 6회)을 일괄 생성하여 EXERCISE_GROUP에 저장."""
    write_guard(request)
    if form.repeatIntervalDays not in (7, 14):
        raise HTTPException(400, "반복 간격은 매주(7일) 또는 격주(14일)만 선택할 수 있어요.")
    with get_pool().acquire() as conn, conn.cursor() as cur:
        require_club_tables(cur)
        if not has_group_club_columns(cur):
            raise HTTPException(503, "DB에 일정 연동 컬럼(CLUB_ID)이 없어요. data/sql/11_regular_clubs.sql 을 실행해 주세요.")
        user_id = current_id(cur, request)
        cur.execute(CLUB_SELECT + " WHERE c.CLUB_ID=:c", c=club_id)
        data = rows(cur)
        if not data:
            raise HTTPException(404, "존재하지 않는 정기 모임입니다.")
        rec = data[0]
        if rec["status"] != "ACTIVE":
            raise HTTPException(409, "종료된 정기 모임에는 일정을 만들 수 없습니다.")
        cur.execute(
            "SELECT 1 FROM CLUB_MEMBER WHERE CLUB_ID=:c AND USER_ID=:u AND MEMBER_STATUS='JOINED'",
            c=club_id,
            u=user_id,
        )
        if not cur.fetchone():
            raise HTTPException(403, "가입한 멤버만 모임 일정을 열 수 있어요.")

        base_start = timestamp(form.date, form.start)
        if base_start <= datetime.now(KST):
            raise HTTPException(400, "시작 시간은 현재 이후여야 합니다.")

        place_id = form.placeId or rec["home_place_id"] or None
        meet_lat, meet_lng, meet_name = form.meetLat, form.meetLng, (form.meetName or "").strip() or None
        if not place_id and meet_lat is None and rec["home_lat"] is not None:
            meet_lat, meet_lng, meet_name = float(rec["home_lat"]), float(rec["home_lng"]), rec["home_place_name"] or rec["region_name"]
        if not place_id and (meet_lat is None or meet_lng is None or not meet_name):
            raise HTTPException(400, "일정 장소(시설 또는 지도 위치)를 선택해 주세요.")

        created_ids = []
        for idx in range(form.repeatCount):
            st = base_start + timedelta(days=idx * form.repeatIntervalDays)
            en = st + timedelta(hours=ENDS_AFTER_HOURS)
            gid = "G" + uuid.uuid4().hex[:15].upper()
            cur.execute(
                """INSERT INTO EXERCISE_GROUP(
                     GROUP_ID, HOST_USER_ID, PLACE_ID, MEET_LAT, MEET_LNG, MEET_NAME,
                     SPORT_CODE, TITLE, DESCRIPTION, STARTS_AT, ENDS_AT, CAPACITY,
                     CLUB_ID, SESSION_TYPE, MEMBERS_ONLY
                   ) VALUES(
                     :g, :u, :p, :y, :x, :m, :s, :t, :d,
                     TO_TIMESTAMP_TZ(:a, '""" + TIME_FORMAT + """'),
                     TO_TIMESTAMP_TZ(:b, '""" + TIME_FORMAT + """'),
                     :n, :cid, :stype, :monly
                   )""",
                g=gid,
                u=user_id,
                p=place_id,
                y=round(meet_lat, 6) if meet_lat is not None else None,
                x=round(meet_lng, 6) if meet_lng is not None else None,
                m=meet_name,
                s=rec["sport_code"],
                t=form.title.strip(),
                d=form.desc.strip() or None,
                a=iso(st),
                b=iso(en),
                n=form.max,
                cid=club_id,
                stype=form.sessionType,
                monly="Y" if form.membersOnly else "N",
            )
            cur.execute("INSERT INTO GROUP_MEMBER(GROUP_ID, USER_ID) VALUES(:g, :u)", g=gid, u=user_id)
            created_ids.append(gid)

        cur.execute(CLUB_SELECT + " WHERE c.CLUB_ID=:c", c=club_id)
        club = serialize_club(cur, rows(cur)[0], user_id, include_sessions=True)
        conn.commit()
        uids = [m["userId"] for m in (club["members"] + club["pendingMembers"])]
        return dict(createdIds=created_ids, club=club, profiles=club_profiles(cur, uids))
