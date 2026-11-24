"""모임과 모임장의 참여 행을 같은 트랜잭션에서 생성."""
import uuid

TIME_FORMAT = 'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM'


def insert_group(cur, user_id, values, meet_columns, meet_parameters):
    """호출자가 검증한 값으로 저장한다. 커밋은 호출자가 전체 작업 완료 후 수행한다."""
    group_id = uuid.uuid4().hex
    binds = dict(values, g=group_id, u=user_id)
    cur.execute(
        f"""INSERT INTO EXERCISE_GROUP
        (GROUP_ID,HOST_USER_ID,PLACE_ID,{meet_columns}SPORT_CODE,TITLE,DESCRIPTION,STARTS_AT,ENDS_AT,CAPACITY)
        VALUES (:g,:u,:p,{meet_parameters}:s,:t,:d,
                TO_TIMESTAMP_TZ(:a,'{TIME_FORMAT}'),TO_TIMESTAMP_TZ(:b,'{TIME_FORMAT}'),:n)""",
        binds,
    )
    cur.execute("INSERT INTO GROUP_MEMBER(GROUP_ID,USER_ID) VALUES(:g,:u)", g=group_id, u=user_id)
    return group_id
