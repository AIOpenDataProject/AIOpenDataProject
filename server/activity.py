"""Transactional Oracle storage for groups, participation, and personal schedules."""
from datetime import date, datetime, time, timedelta, timezone
from typing import Optional
import re
import secrets
import uuid

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field
import oracledb

from .auth import current_id, limit, write_guard
from .app.db import get_pool

router=APIRouter(prefix='/api/activity',tags=['모임·일정'])
KST=timezone(timedelta(hours=9))
ENDS_AFTER_HOURS=12  # 종료 시간을 따로 받지 않고 시작하고 12시간 뒤를 끝으로 본다 (지난 모임으로 이동)
TIME_FORMAT='YYYY-MM-DD"T"HH24:MI:SSTZH:TZM'


class GroupForm(BaseModel):
    # 등록된 시설을 고르면 placeId, 지도에서 직접 고르면 placeId 없이 meetLat·meetLng·meetName
    placeId: Optional[str]=Field(default=None,max_length=32)
    meetLat: Optional[float]=None
    meetLng: Optional[float]=None
    meetName: Optional[str]=Field(default=None,max_length=50)
    sport: str=Field(min_length=1,max_length=32)
    title: str=Field(min_length=2,max_length=100)
    desc: str=Field(default='',max_length=2000)
    date: str
    start: str
    end: Optional[str]=None  # 예전 화면 호환용. 받아도 쓰지 않는다 (끝나는 시각 = 시작 + 12시간)
    max: int=Field(ge=2,le=30)
    visibility: str='PUBLIC'


class Code(BaseModel):
    code: str=Field(default='',max_length=6)


class ScheduleForm(BaseModel):
    siteId: str=Field(min_length=1,max_length=32)
    sport: str=Field(min_length=1,max_length=32)
    date: str
    time: str
    dur: int=Field(ge=15,le=720)
    memo: str=Field(default='',max_length=1000)


class Done(BaseModel):
    done: bool


def timestamp(day, clock):
    try:
        if not re.fullmatch(r'\d{4}-\d{2}-\d{2}',day) or not re.fullmatch(r'\d{2}:\d{2}',clock):raise ValueError()
        return datetime.combine(date.fromisoformat(day),time.fromisoformat(clock),KST)
    except ValueError:raise HTTPException(400,'날짜와 시간을 확인해 주세요.')


def iso(value):return value.isoformat(timespec='seconds')


def rows(cur):
    keys=[c[0].lower() for c in cur.description]
    return [dict(zip(keys,r)) for r in cur.fetchall()]


GROUP_SELECT_BASE="""SELECT g.GROUP_ID,g.HOST_USER_ID,g.PLACE_ID,{meet}g.SPORT_CODE,g.TITLE,g.DESCRIPTION,
 TO_CHAR(g.STARTS_AT AT TIME ZONE 'Asia/Seoul','YYYY-MM-DD') AS event_date,
 TO_CHAR(g.STARTS_AT AT TIME ZONE 'Asia/Seoul','HH24:MI') AS start_time,
 TO_CHAR(g.ENDS_AT AT TIME ZONE 'Asia/Seoul','HH24:MI') AS end_time,
 g.CAPACITY, TO_CHAR(g.CREATED_AT,'YYYY-MM-DD"T"HH24:MI:SS') AS created_at,
 CASE WHEN g.CANCELLED_AT IS NOT NULL THEN 1 ELSE 0 END AS cancelled,
 CASE WHEN g.STARTS_AT<=SYSTIMESTAMP THEN 1 ELSE 0 END AS started,
 CASE WHEN {ended}g.STARTS_AT+NUMTODSINTERVAL(12,'HOUR')<=SYSTIMESTAMP THEN 1 ELSE 0 END AS ended,
 i.INVITE_CODE FROM EXERCISE_GROUP g LEFT JOIN GROUP_INVITE i ON i.GROUP_ID=g.GROUP_ID """
GROUP_SELECT=GROUP_SELECT_BASE.format(meet='',ended='')  # 06·07 SQL 실행 전 DB용 (지도 위치·끝낸 시각 칸 없음)
_meet_ready=False
_ended_ready=False


def has_meet_columns(cur):
    """06_group_meet_point.sql 을 실행해서 지도 위치 칸(MEET_LAT 등)이 있는지. 실행 전 DB에서도 기존 기능은 그대로 동작한다."""
    global _meet_ready
    if not _meet_ready:
        cur.execute("SELECT COUNT(*) FROM USER_TAB_COLUMNS WHERE TABLE_NAME='EXERCISE_GROUP' AND COLUMN_NAME='MEET_LAT'")
        _meet_ready=bool(cur.fetchone()[0])
    return _meet_ready


def has_ended_column(cur):
    """상원의 07 SQL로 EXERCISE_GROUP.ENDED_AT(모임장이 끝낸 시각)이 생겼는지. 없으면 '모임 끝내기'만 503, 나머지는 그대로."""
    global _ended_ready
    if not _ended_ready:
        cur.execute("SELECT COUNT(*) FROM USER_TAB_COLUMNS WHERE TABLE_NAME='EXERCISE_GROUP' AND COLUMN_NAME='ENDED_AT'")
        _ended_ready=bool(cur.fetchone()[0])
    return _ended_ready


def group_select(cur):
    return GROUP_SELECT_BASE.format(meet='g.MEET_LAT,g.MEET_LNG,g.MEET_NAME,' if has_meet_columns(cur) else '',
                                    ended='g.ENDED_AT IS NOT NULL OR ' if has_ended_column(cur) else '')


def serialize_group(cur, record, user_id):
    cur.execute("""SELECT USER_ID,
      TO_CHAR(JOINED_AT,'YYYY-MM-DD"T"HH24:MI:SS'),
      TO_CHAR(LEFT_AT,'YYYY-MM-DD"T"HH24:MI:SS') FROM GROUP_MEMBER
      WHERE GROUP_ID=:g ORDER BY JOINED_AT,USER_ID""",g=record['group_id'])
    members=[dict(userId=u,role='HOST' if u==record['host_user_id'] else 'MEMBER',
                  status='LEFT' if left else 'JOINED',joinedAt=joined,leftAt=left) for u,joined,left in cur]
    count=sum(m['status']=='JOINED' for m in members)
    meet=None
    if not record['place_id'] and record.get('meet_lat') is not None:
        meet=dict(lat=float(record['meet_lat']),lng=float(record['meet_lng']),name=record.get('meet_name') or '')
    return dict(id=record['group_id'],hostId=record['host_user_id'],placeId=record['place_id'] or '',meet=meet,
        sport=record['sport_code'],title=record['title'],desc=record['description'] or '',
        date=record['event_date'],start=record['start_time'],max=record['capacity'],
        status='CANCELLED' if record['cancelled'] else 'COMPLETED' if record['ended'] else ('FULL' if count>=record['capacity'] else 'RECRUITING'),
        members=members,visibility='PRIVATE' if record['invite_code'] else 'PUBLIC',
        code=record['invite_code'] if user_id==record['host_user_id'] else '',
        createdAt=record['created_at'],demo=False)


def profiles(cur, groups):
    ids={m['userId'] for g in groups for m in g['members']}
    if not ids:return []
    # Return only public display names of people in the visible groups, never logins/passwords.
    binds={f'u{i}':u for i,u in enumerate(sorted(ids))}
    cur.execute('SELECT USER_ID,NICKNAME FROM USER_PROFILE WHERE USER_ID IN ('+','.join(':'+k for k in binds)+')',binds)
    return [dict(id=u,nickname=n,color='#0F6E7E') for u,n in cur]


def get_group(cur, group_id):
    cur.execute(group_select(cur)+' WHERE g.GROUP_ID=:g',g=group_id)
    data=rows(cur)
    if not data:raise HTTPException(404,'존재하지 않는 모임입니다.')
    return data[0]


def member(cur, group_id, user_id):
    cur.execute('SELECT LEFT_AT FROM GROUP_MEMBER WHERE GROUP_ID=:g AND USER_ID=:u',g=group_id,u=user_id)
    row=cur.fetchone()
    return row is not None and row[0] is None


def allowed(cur, record, user_id, code=''):
    """종료된 모임은 공개 여부나 초대 코드와 관계없이 참여자에게만 반환한다."""
    if record['ended']:
        return record['host_user_id']==user_id or member(cur,record['group_id'],user_id)
    return (not record['invite_code'] or record['host_user_id']==user_id or
            member(cur,record['group_id'],user_id) or
            bool(not record['cancelled'] and code and secrets.compare_digest(code,record['invite_code'])))


def require_visible(cur, record, user_id, code=''):
    """상세·초대 코드 조회에도 동일한 종료 모임 접근 권한을 적용한다."""
    if not allowed(cur,record,user_id,code):
        message='종료된 모임은 참여했던 회원만 볼 수 있어요.' if record['ended'] else '유효한 참여 코드가 필요합니다.'
        raise HTTPException(403,message)


def lock_group(cur, group_id):
    cur.execute('SELECT GROUP_ID FROM EXERCISE_GROUP WHERE GROUP_ID=:g FOR UPDATE WAIT 5',g=group_id)
    if not cur.fetchone():raise HTTPException(404,'존재하지 않는 모임입니다.')
    return get_group(cur,group_id)


def require_host(record,user_id):
    if record['host_user_id']!=user_id:raise HTTPException(403,'모임을 만든 사람만 변경할 수 있습니다.')


def require_future(record):
    if record['cancelled']:raise HTTPException(409,'취소된 모임입니다.')
    if record['started']:raise HTTPException(409,'이미 시작한 모임은 변경할 수 없습니다.')


def validate_group(cur, form):
    title=form.title.strip()
    if len(title)<2:raise HTTPException(400,'모임 제목은 2자 이상이어야 합니다.')
    if form.visibility not in ['PUBLIC','PRIVATE']:raise HTTPException(400,'공개 범위를 확인해 주세요.')
    start=timestamp(form.date,form.start)
    end=start+timedelta(hours=ENDS_AFTER_HOURS)
    if start<=datetime.now(KST):raise HTTPException(400,'시작 시간은 현재 이후여야 합니다.')
    meet=dict(lat=None,lng=None,name=None)
    if form.placeId:
        cur.execute('SELECT COUNT(*) FROM N_PLACE_SPORT WHERE PLACE_ID=:p AND SPORT_CODE=:s',p=form.placeId,s=form.sport)
        if not cur.fetchone()[0]:raise HTTPException(400,'이 시설에서 지원하는 운동 종목을 골라 주세요.')
    else:
        if not has_meet_columns(cur):
            raise HTTPException(503,'DB에 지도 위치 칸이 아직 없어요. data/sql/06_group_meet_point.sql 을 먼저 실행해 주세요.')
        # 지도에서 고른 위치: 한국 범위 좌표와 이름이 있어야 하고, 종목은 전체 종목 중에서 고른다
        name=(form.meetName or '').strip()
        if form.meetLat is None or form.meetLng is None or not (33<=form.meetLat<=39 and 124<=form.meetLng<=132):
            raise HTTPException(400,'지도에서 모임 위치를 다시 골라 주세요.')
        if not name:raise HTTPException(400,'지도에서 고른 위치의 이름을 적어 주세요.')
        cur.execute('SELECT COUNT(*) FROM N_SPORT WHERE SPORT_CODE=:s',s=form.sport)
        if not cur.fetchone()[0]:raise HTTPException(400,'운동 종목을 확인해 주세요.')
        meet=dict(lat=round(form.meetLat,6),lng=round(form.meetLng,6),name=name)
    return dict(p=form.placeId or None,y=meet['lat'],x=meet['lng'],m=meet['name'],s=form.sport,t=title,d=form.desc.strip() or None,a=iso(start),b=iso(end),n=form.max)


def meet_sql(cur, values):
    """INSERT 에 넣을 지도 위치 칸. 06 SQL 실행 전 DB면 칸을 빼고 바인드 값도 지운다."""
    if has_meet_columns(cur):return 'MEET_LAT,MEET_LNG,MEET_NAME,',':y,:x,:m,'
    for key in ['y','x','m']:values.pop(key,None)
    return '',''


def invite_code(cur, group_id, replace=False):
    previous=None
    if replace:
        cur.execute('SELECT INVITE_CODE FROM GROUP_INVITE WHERE GROUP_ID=:g',g=group_id)
        previous=cur.fetchone()[0]
    for _ in range(12):
        code=f'{secrets.randbelow(1000000):06d}'
        if code==previous:continue
        try:
            if replace:cur.execute('UPDATE GROUP_INVITE SET INVITE_CODE=:c WHERE GROUP_ID=:g',c=code,g=group_id)
            else:cur.execute('INSERT INTO GROUP_INVITE(GROUP_ID,INVITE_CODE) VALUES(:g,:c)',g=group_id,c=code)
            return code
        except oracledb.IntegrityError as exc:
            if exc.args[0].code!=1:raise
    raise HTTPException(503,'참여 코드를 생성하지 못했습니다. 다시 시도해 주세요.')


def group_result(cur, group_id, user_id):
    group=serialize_group(cur,get_group(cur,group_id),user_id)
    return dict(group=group,profiles=profiles(cur,[group]))


def schedule_rows(cur,user_id):
    cur.execute("""SELECT s.SCHEDULE_ID,s.USER_ID,
      TO_CHAR(s.STARTS_AT AT TIME ZONE 'Asia/Seoul','YYYY-MM-DD') AS event_date,
      TO_CHAR(s.STARTS_AT AT TIME ZONE 'Asia/Seoul','HH24:MI') AS event_time,
      s.DURATION_MIN,s.MEMO,s.IS_DONE,ss.SITE_ID,ss.SPORT_CODE,n.SITE_NAME,sr.ROUTE_ID,r.ROUTE_NAME
      FROM PERSONAL_SCHEDULE s LEFT JOIN SCHEDULE_SITE ss ON ss.SCHEDULE_ID=s.SCHEDULE_ID
      LEFT JOIN N_SITE n ON n.SITE_ID=ss.SITE_ID LEFT JOIN SCHEDULE_ROUTE sr ON sr.SCHEDULE_ID=s.SCHEDULE_ID
      LEFT JOIN N_BIKE_ROUTE r ON r.ROUTE_ID=sr.ROUTE_ID
      WHERE s.USER_ID=:u ORDER BY s.STARTS_AT,s.SCHEDULE_ID""",u=user_id)
    return [dict(id=r['schedule_id'],owner=r['user_id'],date=r['event_date'],time=r['event_time'],
        dur=r['duration_min'],memo=r['memo'] or '',done=r['is_done']=='Y',
        siteId=r['site_id'] or 'R'+str(r['route_id']),siteName=r['site_name'] or r['route_name'],
        sport=r['sport_code'] or 'CYCLING') for r in rows(cur)]


@router.get('/state')
def state(request:Request,response:Response):
    response.headers['Cache-Control']='no-store'
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request)
        cur.execute(group_select(cur)+''' WHERE i.GROUP_ID IS NULL OR g.HOST_USER_ID=:u OR EXISTS
          (SELECT 1 FROM GROUP_MEMBER m WHERE m.GROUP_ID=g.GROUP_ID AND m.USER_ID=:u AND m.LEFT_AT IS NULL)
          ORDER BY g.STARTS_AT,g.GROUP_ID''',u=user_id)
        groups=[serialize_group(cur,r,user_id) for r in rows(cur) if allowed(cur,r,user_id)]
        return dict(groups=groups,profiles=profiles(cur,groups),schedules=schedule_rows(cur,user_id))


@router.post('/groups',status_code=201)
def create_group(form:GroupForm,request:Request):
    write_guard(request)
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request);values=validate_group(cur,form);group_id=uuid.uuid4().hex
        values.update(g=group_id,u=user_id)
        meet_cols,meet_vals=meet_sql(cur,values)
        cur.execute('''INSERT INTO EXERCISE_GROUP(GROUP_ID,HOST_USER_ID,PLACE_ID,'''+meet_cols+'''SPORT_CODE,TITLE,DESCRIPTION,STARTS_AT,ENDS_AT,CAPACITY)
         VALUES(:g,:u,:p,'''+meet_vals+''':s,:t,:d,TO_TIMESTAMP_TZ(:a,\''''+TIME_FORMAT+'''\'),TO_TIMESTAMP_TZ(:b,\''''+TIME_FORMAT+'''\'),:n)''',values)
        cur.execute('INSERT INTO GROUP_MEMBER(GROUP_ID,USER_ID) VALUES(:g,:u)',g=group_id,u=user_id)
        if form.visibility=='PRIVATE':invite_code(cur,group_id)
        result=group_result(cur,group_id,user_id);conn.commit();return result


@router.put('/groups/{group_id}')
def edit_group(group_id:str,form:GroupForm,request:Request):
    write_guard(request)
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request);record=lock_group(cur,group_id)
        require_host(record,user_id);require_future(record)
        values=validate_group(cur,form)
        cur.execute('SELECT COUNT(*) FROM GROUP_MEMBER WHERE GROUP_ID=:g AND LEFT_AT IS NULL',g=group_id)
        if values['n']<cur.fetchone()[0]:raise HTTPException(409,'현재 참여 인원보다 정원을 줄일 수 없습니다.')
        values['g']=group_id
        meet_set='MEET_LAT=:y,MEET_LNG=:x,MEET_NAME=:m,' if meet_sql(cur,values)[0] else ''
        cur.execute('''UPDATE EXERCISE_GROUP SET PLACE_ID=:p,'''+meet_set+'''SPORT_CODE=:s,TITLE=:t,DESCRIPTION=:d,
          STARTS_AT=TO_TIMESTAMP_TZ(:a,\''''+TIME_FORMAT+'''\'),ENDS_AT=TO_TIMESTAMP_TZ(:b,\''''+TIME_FORMAT+'''\'),CAPACITY=:n,UPDATED_AT=SYSTIMESTAMP WHERE GROUP_ID=:g''',values)
        if form.visibility=='PRIVATE' and not record['invite_code']:invite_code(cur,group_id)
        elif form.visibility=='PUBLIC':cur.execute('DELETE FROM GROUP_INVITE WHERE GROUP_ID=:g',g=group_id)
        result=group_result(cur,group_id,user_id);conn.commit();return result


@router.post('/groups/lookup')
def lookup(code:Code,request:Request,response:Response):
    limit(request);response.headers['Cache-Control']='no-store'
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request)
        cur.execute('SELECT i.GROUP_ID FROM GROUP_INVITE i JOIN EXERCISE_GROUP g ON g.GROUP_ID=i.GROUP_ID WHERE i.INVITE_CODE=:c AND g.CANCELLED_AT IS NULL',c=code.code)
        row=cur.fetchone()
        if not row:raise HTTPException(404,'이 코드로 열린 모임이 없습니다.')
        require_visible(cur,get_group(cur,row[0]),user_id,code.code)
        return group_result(cur,row[0],user_id)


@router.post('/groups/{group_id}/preview')
def preview(group_id:str,code:Code,request:Request,response:Response):
    limit(request);response.headers['Cache-Control']='no-store'
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request);record=get_group(cur,group_id)
        require_visible(cur,record,user_id,code.code)
        return group_result(cur,group_id,user_id)


@router.post('/groups/{group_id}/join')
def join(group_id:str,code:Code,request:Request):
    write_guard(request)
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request);record=lock_group(cur,group_id)
        require_future(record)
        if not allowed(cur,record,user_id,code.code):raise HTTPException(403,'유효한 참여 코드가 필요합니다.')
        if member(cur,group_id,user_id):raise HTTPException(409,'이미 참여한 모임입니다.')
        cur.execute('SELECT COUNT(*) FROM GROUP_MEMBER WHERE GROUP_ID=:g AND LEFT_AT IS NULL',g=group_id)
        if cur.fetchone()[0]>=record['capacity']:raise HTTPException(409,'정원이 가득 찼습니다.')
        cur.execute('UPDATE GROUP_MEMBER SET JOINED_AT=SYSTIMESTAMP,LEFT_AT=NULL WHERE GROUP_ID=:g AND USER_ID=:u',g=group_id,u=user_id)
        if not cur.rowcount:cur.execute('INSERT INTO GROUP_MEMBER(GROUP_ID,USER_ID) VALUES(:g,:u)',g=group_id,u=user_id)
        result=group_result(cur,group_id,user_id);conn.commit();return result


@router.post('/groups/{group_id}/leave')
def leave(group_id:str,request:Request):
    write_guard(request)
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request);record=lock_group(cur,group_id)
        require_future(record)
        if record['host_user_id']==user_id:raise HTTPException(409,'모임장은 참여 취소 대신 모임을 취소해 주세요.')
        cur.execute('UPDATE GROUP_MEMBER SET LEFT_AT=SYSTIMESTAMP WHERE GROUP_ID=:g AND USER_ID=:u AND LEFT_AT IS NULL',g=group_id,u=user_id)
        if not cur.rowcount:raise HTTPException(409,'참여 중인 모임이 아닙니다.')
        conn.commit();return {'status':'ok'}


@router.post('/groups/{group_id}/cancel')
def cancel(group_id:str,request:Request):
    write_guard(request)
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request);record=lock_group(cur,group_id)
        require_host(record,user_id);require_future(record)
        cur.execute('UPDATE EXERCISE_GROUP SET CANCELLED_AT=SYSTIMESTAMP,UPDATED_AT=SYSTIMESTAMP WHERE GROUP_ID=:g',g=group_id)
        conn.commit();return {'status':'ok'}


@router.post('/groups/{group_id}/end')
def end_group(group_id:str,request:Request):
    """모임장이 시작 이후 모임을 바로 끝낸다. 07 SQL(ENDED_AT 칸) 실행 전이면 503."""
    write_guard(request)
    with get_pool().acquire() as conn,conn.cursor() as cur:
        if not has_ended_column(cur):
            raise HTTPException(503,'DB에 모임 끝낸 시각 칸(ENDED_AT)이 아직 없어요. 07 SQL을 먼저 실행해 주세요.')
        user_id=current_id(cur,request);record=lock_group(cur,group_id)
        require_host(record,user_id)
        if record['cancelled']:raise HTTPException(409,'취소된 모임입니다.')
        if not record['started']:raise HTTPException(409,'시작 시간 이후에 끝낼 수 있습니다.')
        if record['ended']:raise HTTPException(409,'이미 끝난 모임입니다.')
        cur.execute('UPDATE EXERCISE_GROUP SET ENDED_AT=SYSTIMESTAMP,UPDATED_AT=SYSTIMESTAMP WHERE GROUP_ID=:g',g=group_id)
        result=group_result(cur,group_id,user_id);conn.commit();return result


@router.post('/groups/{group_id}/regenerate-code')
def regenerate(group_id:str,request:Request):
    write_guard(request)
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request);record=lock_group(cur,group_id)
        require_host(record,user_id);require_future(record)
        if not record['invite_code']:raise HTTPException(409,'초대 전용 모임만 코드를 변경할 수 있습니다.')
        invite_code(cur,group_id,replace=True)
        result=group_result(cur,group_id,user_id);conn.commit();return result


def validate_schedule(cur,form):
    start=timestamp(form.date,form.time)
    if form.siteId.startswith('R'):
        if not re.fullmatch(r'R[0-9]+',form.siteId) or form.sport!='CYCLING':raise HTTPException(400,'자전거 코스는 자전거 종목으로 등록해 주세요.')
        route=int(form.siteId[1:]);cur.execute('SELECT COUNT(*) FROM N_BIKE_ROUTE WHERE ROUTE_ID=:r',r=route)
        if not cur.fetchone()[0]:raise HTTPException(400,'존재하지 않는 자전거 코스입니다.')
        return start,route
    cur.execute('''SELECT COUNT(*) FROM N_SITE_PLACE sp JOIN N_PLACE_SPORT ps ON ps.PLACE_ID=sp.PLACE_ID
      WHERE sp.SITE_ID=:s AND ps.SPORT_CODE=:c''',s=form.siteId,c=form.sport)
    if not cur.fetchone()[0]:raise HTTPException(400,'이 장소에서 지원하는 운동 종목을 골라 주세요.')
    return start,None


def target(cur,schedule_id,form,route):
    cur.execute('DELETE FROM SCHEDULE_SITE WHERE SCHEDULE_ID=:s',s=schedule_id)
    cur.execute('DELETE FROM SCHEDULE_ROUTE WHERE SCHEDULE_ID=:s',s=schedule_id)
    if route is not None:cur.execute('INSERT INTO SCHEDULE_ROUTE VALUES(:s,:r)',s=schedule_id,r=route)
    else:cur.execute('INSERT INTO SCHEDULE_SITE VALUES(:s,:p,:c)',s=schedule_id,p=form.siteId,c=form.sport)


def overlaps(cur,user_id,start,duration,schedule_id):
    cur.execute('''SELECT COUNT(*) FROM PERSONAL_SCHEDULE WHERE USER_ID=:u AND SCHEDULE_ID<>:s
      AND STARTS_AT<TO_TIMESTAMP_TZ(:a,\''''+TIME_FORMAT+'''\')+NUMTODSINTERVAL(:d,'MINUTE')
      AND STARTS_AT+NUMTODSINTERVAL(DURATION_MIN,'MINUTE')>TO_TIMESTAMP_TZ(:a,\''''+TIME_FORMAT+'''\')''',u=user_id,s=schedule_id,a=iso(start),d=duration)
    return cur.fetchone()[0]>0


def own_schedule(cur,schedule_id,user_id):
    cur.execute('SELECT SCHEDULE_ID FROM PERSONAL_SCHEDULE WHERE SCHEDULE_ID=:s AND USER_ID=:u FOR UPDATE WAIT 5',s=schedule_id,u=user_id)
    if not cur.fetchone():raise HTTPException(404,'일정을 찾을 수 없습니다.')


@router.post('/schedules',status_code=201)
def create_schedule(form:ScheduleForm,request:Request):
    write_guard(request)
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request);start,route=validate_schedule(cur,form);schedule_id=uuid.uuid4().hex
        cur.execute('''INSERT INTO PERSONAL_SCHEDULE(SCHEDULE_ID,USER_ID,STARTS_AT,DURATION_MIN,MEMO)
          VALUES(:s,:u,TO_TIMESTAMP_TZ(:a,\''''+TIME_FORMAT+'''\'),:d,:m)''',s=schedule_id,u=user_id,a=iso(start),d=form.dur,m=form.memo.strip() or None)
        target(cur,schedule_id,form,route)
        overlap=overlaps(cur,user_id,start,form.dur,schedule_id)
        conn.commit();return {'id':schedule_id,'overlap':overlap}


@router.put('/schedules/{schedule_id}')
def edit_schedule(schedule_id:str,form:ScheduleForm,request:Request):
    write_guard(request)
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request);own_schedule(cur,schedule_id,user_id);start,route=validate_schedule(cur,form)
        cur.execute('''UPDATE PERSONAL_SCHEDULE SET STARTS_AT=TO_TIMESTAMP_TZ(:a,\''''+TIME_FORMAT+'''\'),DURATION_MIN=:d,MEMO=:m,UPDATED_AT=SYSTIMESTAMP WHERE SCHEDULE_ID=:s''',a=iso(start),d=form.dur,m=form.memo.strip() or None,s=schedule_id)
        target(cur,schedule_id,form,route)
        overlap=overlaps(cur,user_id,start,form.dur,schedule_id)
        conn.commit();return {'id':schedule_id,'overlap':overlap}


@router.patch('/schedules/{schedule_id}')
def mark_done(schedule_id:str,data:Done,request:Request):
    write_guard(request)
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request);own_schedule(cur,schedule_id,user_id)
        cur.execute('UPDATE PERSONAL_SCHEDULE SET IS_DONE=:d,UPDATED_AT=SYSTIMESTAMP WHERE SCHEDULE_ID=:s',d='Y' if data.done else 'N',s=schedule_id)
        conn.commit();return {'status':'ok'}


@router.delete('/schedules/{schedule_id}')
def delete_schedule(schedule_id:str,request:Request):
    write_guard(request)
    with get_pool().acquire() as conn,conn.cursor() as cur:
        user_id=current_id(cur,request);own_schedule(cur,schedule_id,user_id)
        cur.execute('DELETE FROM PERSONAL_SCHEDULE WHERE SCHEDULE_ID=:s',s=schedule_id)
        conn.commit();return {'status':'ok'}
