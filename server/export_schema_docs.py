"""Export the applied schema, conceptual model and logical ERD from Oracle metadata."""
import argparse
import html
import json
from pathlib import Path
from .app import config
from .app.db import get_pool


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--output',required=True)
    out=Path(parser.parse_args().output);out.mkdir(parents=True,exist_ok=True)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        cur.execute('SELECT table_name FROM user_tables ORDER BY table_name');tables=[r[0] for r in cur]
        cur.execute('SELECT table_name,column_name,data_type,data_length,data_precision,data_scale,nullable,char_used,char_length FROM user_tab_columns ORDER BY table_name,column_id')
        cols={t:[] for t in tables}
        for t,n,typ,length,precision,scale,nullable,char_used,char_length in cur:
            if t not in cols: continue
            size=str(precision)+((','+str(scale)) if scale else '') if precision else str(length)
            label=typ+('('+size+')' if typ in ['NUMBER','VARCHAR2','CHAR'] else '')
            if typ in ['VARCHAR2','CHAR']: label=typ+'('+str(char_length if char_used=='C' else length)+(' CHAR' if char_used=='C' else ' BYTE')+')'
            cols[t].append({'name':n,'type':label,'required':nullable=='N','keys':[]})
        cur.execute("SELECT c.table_name,cc.column_name,c.constraint_type FROM user_constraints c JOIN user_cons_columns cc ON c.constraint_name=cc.constraint_name WHERE c.constraint_type IN ('P','R','U')")
        for t,n,k in cur:
            if t not in cols: continue
            next(c for c in cols[t] if c['name']==n)['keys'].append({'P':'PK','R':'FK','U':'UK'}[k])
        cur.execute("SELECT c.table_name,cc.column_name,p.table_name,pc.column_name FROM user_constraints c JOIN user_cons_columns cc ON cc.constraint_name=c.constraint_name JOIN user_constraints p ON p.constraint_name=c.r_constraint_name JOIN user_cons_columns pc ON pc.constraint_name=p.constraint_name AND pc.position=cc.position WHERE c.constraint_type='R' ORDER BY c.table_name,cc.position")
        fks=[dict(child=c,column=n,parent=p,parent_column=pn) for c,n,p,pn in cur if c in cols and p in cols]
        cur.execute("SELECT c.table_name,c.constraint_name,c.constraint_type,cc.column_name,p.table_name,pc.column_name FROM user_constraints c JOIN user_cons_columns cc ON cc.constraint_name=c.constraint_name LEFT JOIN user_constraints p ON p.constraint_name=c.r_constraint_name LEFT JOIN user_cons_columns pc ON pc.constraint_name=p.constraint_name AND pc.position=cc.position WHERE c.table_name IN (SELECT table_name FROM user_tables) AND c.constraint_type IN ('P','U','R') ORDER BY c.table_name,c.constraint_name,cc.position")
        grouped={}
        for t,name,kind,column,parent,parent_column in cur:
            item=grouped.setdefault(name,dict(table=t,name=name,kind=kind,columns=[],parent=parent,parent_columns=[]))
            item['columns'].append(column)
            if parent:item['parent_columns'].append(parent_column)
        key_groups=list(grouped.values())
        counts={}
        for t in tables:cur.execute('SELECT COUNT(*) FROM '+t);counts[t]=cur.fetchone()[0]
        cur.execute("SELECT status,validated,COUNT(*) FROM user_constraints WHERE table_name IN (SELECT table_name FROM user_tables) GROUP BY status,validated")
        constraints=[dict(status=s,validated=v,count=n) for s,v,n in cur]
    metadata=dict(tables=cols,foreign_keys=fks,key_groups=key_groups,counts=counts,constraints=constraints)
    (out/'schema-metadata.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2),encoding='utf-8')
    sql='-- PLAYLIST application schema. Oracle XEPDB1. No credentials included.\n-- Run only on an empty application schema. Contains no DROP statements.\n\n'
    sql+='\n'.join((config.ROOT_DIR/'data/sql'/name).read_text(encoding='utf-8') for name in ['03_normalized_schema.sql','04_members.sql','05_activity.sql'])
    (out/'정규화_스키마.sql').write_text(sql,encoding='utf-8')
    conceptual='''# 개념적 스키마와 연결 구조

기준: 2026-11-03 최종 jimin-design-v2, Oracle PLAYLIST / XEPDB1.

회원은 로그인 식별자와 인증정보를 가지며 프로필과 관심 종목을 관리한다. 한 회원은 여러 세션으로 여러 기기에서 로그인할 수 있다. 장소와 종목은 다대다 관계이고, 장소별 채택 근거를 함께 저장한다. 화면의 장소 묶음(SITE)은 여러 실제 장소(PLACE)를 포함하며, 각 PLACE는 한 SITE에 소속된다. 같은 주소라는 이유만으로 모든 장소를 합치지 않고 검토된 v2 묶음 매핑을 사용한다.

공원은 장소의 하위 유형이다. 장소의 운영시간·휴무·신청방법·공원 시설 표현은 독립 목록이다. 자전거 코스는 순서가 있는 경유 기록으로 공통 경유지를 참조한다. 주차장과 화장실은 독립 시설이며, 장소와의 거리는 좌표로 계산한다(500m). 소유 관계로 오해할 FK는 두지 않는다.

```mermaid
erDiagram
    MEMBER ||--|| PROFILE : has
    MEMBER ||--o{ MEMBER_INTEREST : selects
    SPORT ||--o{ MEMBER_INTEREST : refers
    MEMBER ||--o{ SESSION : signs_in
    SITE ||--|{ PLACE : groups
    PLACE ||--o{ PLACE_SPORT : supports
    SPORT ||--o{ PLACE_SPORT : refers
    PLACE ||--o| PARK : subtype
    PLACE ||--o{ OPENING_HOURS : opens
    PLACE ||--o{ CLOSING_RULE : closes
    PLACE ||--o{ APPLICATION_METHOD : accepts
    PARK ||--o{ PARK_FACILITY : contains
    PARKING ||--o{ PARKING_HOURS : opens
    BIKE_ROUTE ||--|{ ROUTE_VISIT : orders
    WAYPOINT ||--o{ ROUTE_VISIT : refers
    TOILET {
        string id PK
        string name
        number latitude
        number longitude
    }
```

개념 모델의 MEMBER는 물리 테이블 APP_USER, PROFILE은 USER_PROFILE, MEMBER_INTEREST는 USER_SPORT_PREF, SESSION은 AUTH_SESSION에 해당한다. SITE–PLACE 관계는 N_SITE_PLACE가 저장한다. 앱은 PLACE마다 SITE를 하나씩 등록하지만, 현재 DDL은 모든 PLACE가 반드시 매핑을 가져야 한다는 전체 참여 조건까지 강제하지 않는다. 초기 이관에서 443곳 전부를 중복 없이 검증했다. 프로필 역시 가입 트랜잭션에서 정확히 하나를 만들며 FK 자체는 역방향 존재까지 강제하지 않는다.

## CSV 전체 이관

| CSV 관계 | 원본 행 수 | 복원 뷰 |
|---|---:|---|
| SPORT | 25 | V_N_SPORT |
| PLACE | 443 | V_N_PLACE |
| PLACE_SPORT | 500 | V_N_PLACE_SPORT |
| PARKING | 739 | V_N_PARKING |
| TOILET | 2,686 | V_N_TOILET |
| BIKE_ROUTE | 9 | V_N_BIKE_ROUTE |
| BIKE_ROUTE_POINT | 72 | V_N_BIKE_ROUTE_POINT |

원본 합계 4,474행. 기존 20개 테이블에 모임·일정용 6개를 추가해 저장 테이블은 26개, 호환 뷰는 7개다. 목록 분해 때문에 정규화 테이블의 합계 행 수는 CSV 합계와 다르다. 443개 실제 장소는 화면에서 370개 묶음으로 표시되고 경유 기록 72개는 공통 경유지 62개를 참조한다.

## DB 연결 범위

장소·종목·코스·주차장·화장실, 회원가입·로그인·프로필·관심 종목·세션은 Oracle에 연결되어 있다. 비밀번호는 scrypt 해시, 세션 토큰은 SHA-256 해시만 DB에 저장한다. 회원가입은 프로필·선호·세션까지 하나의 트랜잭션이다. 로그인 실패·중복 가입·잘못된 종목·로그아웃 후 토큰 재사용·다른 사이트에서의 쓰기 요청을 검증했다.

모임·참여·초대 코드·개인 일정·완료 표시는 Oracle DB에 저장한다. 공개 모임은 다른 회원과 공유하고 비공개 모임은 모임장·참여자만 목록에서 조회한다. 유효한 초대 코드로 미리보기와 참여가 가능하며 초대 코드 원문은 모임장에게만 반환한다. 개인 일정은 소유 회원에게만 반환한다.

모임은 호스트, 장소–종목의 유효한 조합, 제목·설명·시작/종료·정원을 가진다. 참여 관계는 회원과 모임의 다대다 관계다. 역할은 모임장 ID, 참여 상태는 탈퇴 시각, 모집 상태와 참여 인원은 시각·취소 여부·참여 행을 기반으로 계산한다. 개인 일정은 공통 일정과 장소 일정/코스 일정 하위 유형으로 구성한다. 모임 참여 일정을 개인 일정으로 중복 복사하지 않는다.

즐겨찾기는 브라우저에 저장된다. 지도는 간이 좌표 지도이고 날씨는 직접 선택 값이다.

```mermaid
erDiagram
    APP_USER ||--o{ EXERCISE_GROUP : hosts
    N_PLACE_SPORT ||--o{ EXERCISE_GROUP : valid_place_sport
    EXERCISE_GROUP ||--o{ GROUP_MEMBER : membership
    APP_USER ||--o{ GROUP_MEMBER : participates
    EXERCISE_GROUP ||--o| GROUP_INVITE : private_invite
    APP_USER ||--o{ PERSONAL_SCHEDULE : owns
    PERSONAL_SCHEDULE ||--o| SCHEDULE_SITE : site_subtype
    PERSONAL_SCHEDULE ||--o| SCHEDULE_ROUTE : route_subtype
    N_SITE ||--o{ SCHEDULE_SITE : refers
    N_SPORT ||--o{ SCHEDULE_SITE : refers
    N_BIKE_ROUTE ||--o{ SCHEDULE_ROUTE : refers
```

일정은 두 하위 유형 중 정확히 하나를 갖는다. 이 전체 참여·상호 배제 조건은 API 트랜잭션과 검증 도구가 관리한다. PK/FK만으로 역방향 존재나 두 테이블 간 배제를 강제하지는 않는다. 모임장은 참여 행을 함께 만드는 가입 트랜잭션으로 항상 참여한다. 참여·탈퇴·정원 변경은 같은 모임 행 잠금으로 직렬화해 정원 초과를 방지한다.

## 물리 테이블과 현재 행 수

| 테이블 | 행 수 |
|---|---:|
'''
    conceptual+='\n'.join('| '+t+' | '+str(counts[t])+' |' for t in tables)
    conceptual+='\n\n회원 테스트 계정은 검증 후 삭제하므로 표의 회원 행 수는 내보내기 시점 기준이다.\n'
    (out/'개념적_스키마.md').write_text(conceptual,encoding='utf-8')
    logical='# 논리 ER 다이어그램\n\n실제 Oracle PK/FK/UNIQUE와 열 메타데이터에서 생성했다. 필수 참여 등 업무 규칙은 개념적 스키마를 함께 참고한다.\n\n```mermaid\nerDiagram\n'
    foreign_keys=[g for g in key_groups if g['kind']=='R']
    for fk in foreign_keys:
        one=any(g['table']==fk['table'] and g['kind'] in ['P','U'] and g['columns']==fk['columns'] for g in key_groups)
        card='o|' if one else 'o{'
        logical+=f"    {fk['parent']} ||--{card} {fk['table']} : {'_'.join(fk['columns'])}\n"
    for t in tables:
        logical+='    '+t+' {\n'
        for c in cols[t]:
            dtype=c['type'].split('(')[0].split(' ')[0]
            keys=','.join(k for k in ['PK','FK','UK'] if k in c['keys'])
            logical+='        '+dtype+' '+c['name']+(' '+keys if keys else '')+' "'+c['type']+(' NOT NULL' if c['required'] else '')+'"\n'
        logical+='    }\n'
    logical+='```\n\nN_PARKING와 N_TOILET은 장소와 FK 관계가 없으며 거리로 조회한다. PK/UK 열을 함께 확인하면 각 FK의 중복 허용 범위를 알 수 있다.\n'
    (out/'논리_ERD.md').write_text(logical,encoding='utf-8')
    dot=['digraph schema {','graph [rankdir=LR, bgcolor="#F6F8FB",pad="0.5",nodesep="0.4",ranksep="1.0",splines=polyline,label="PLAYLIST / Oracle XEPDB1 — 2026-11-03\n'+str(len(tables))+' tables · 7 compatibility views · groups & schedules connected\n* NOT NULL · PK/UK may consist of multiple columns",labelloc=t,fontname="Malgun Gothic",fontsize=24];','node [shape=plain,fontname="Malgun Gothic"];','edge [color="#638191",arrowsize=0.7,fontname="Malgun Gothic",fontsize=9];']
    for t in tables:
        rows=['<TR><TD COLSPAN="3" BGCOLOR="#0F6E7E"><FONT COLOR="white"><B>'+t+'</B> · '+str(counts[t])+' rows</FONT></TD></TR>']
        for c in cols[t]:rows.append('<TR><TD ALIGN="LEFT">'+','.join(sorted(set(c['keys'])))+'</TD><TD ALIGN="LEFT">'+c['name']+'</TD><TD ALIGN="LEFT">'+html.escape(c['type'])+(' *' if c['required'] else '')+'</TD></TR>')
        dot.append(t+' [label=<<TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" CELLPADDING="5" BGCOLOR="white">'+''.join(rows)+'</TABLE>>];')
    for fk in foreign_keys:
        one=any(g['table']==fk['table'] and g['kind'] in ['P','U'] and g['columns']==fk['columns'] for g in key_groups)
        label=', '.join(fk['columns'])+' / 1 : '+('0..1' if one else '0..N')
        dot.append(fk['parent']+' -> '+fk['table']+' [label="'+label+'",tooltip="'+fk['table']+'('+','.join(fk['columns'])+') references '+fk['parent']+'('+','.join(fk['parent_columns'])+')"];')
    dot.append('}')
    (out/'logical-erd.dot').write_text('\n'.join(dot),encoding='utf-8')
    print('Exported',len(tables),'tables and',len(foreign_keys),'foreign key constraints to',out)


if __name__=='__main__':main()
