"""Verify start-time history access against Oracle using disposable accounts."""
from datetime import datetime, timedelta, timezone
import json
import secrets
import uuid
import httpx
from .app import config
from .app.db import get_pool


def verify(base='http://127.0.0.1:8014'):
    users, clients, checks = [], [], []
    suffix = uuid.uuid4().hex[:8]
    def check(ok, message):
        if not ok: raise AssertionError(message)
        checks.append(message)
    def call(client, method, path, status=200, **kwargs):
        response = client.request(method, path, **kwargs)
        assert response.status_code == status, (method,path,response.status_code,response.text[:400])
        return response.json()
    for _ in range(5): clients.append(httpx.Client(base_url=base,timeout=20))
    host, member, left, outsider, anon = clients
    groups = []
    try:
        for index, client in enumerate(clients[:4]):
            user = call(client,'POST','/api/auth/signup',201,json={
                'login_id':f'qa_history_{suffix}_{index}', 'password':'Test'+secrets.token_hex(12)+'7!',
                'nickname':'검증'+suffix[:5]+str(index),'sports':['RUNNING']})['user']
            users.append(user['id'])
        tomorrow = (datetime.now(timezone(timedelta(hours=9)))+timedelta(days=1)).date().isoformat()
        for private in [False,True]:
            made=call(host,'POST','/api/activity/groups',201,json={
                'placeId':None,'meetLat':35.82,'meetLng':127.1,'meetName':'검증 위치',
                'sport':'RUNNING','title':'시작 시점 이력 검증','desc':'이 내용은 이력에 유지',
                'date':tomorrow,'start':'19:00','max':6,'visibility':'PRIVATE' if private else 'PUBLIC'})['group']
            groups.append(made['id']); path='/api/activity/groups/'+made['id']; code=made['code'] or ''
            for client in [member,left]:call(client,'POST',path+'/join',json={'code':code})
            call(left,'POST',path+'/leave')
            call(outsider,'POST',path+'/preview',json={'code':code})
            call(member,'POST',path+'/comments',201,json={'content':'집결 정보 보존'})
            with get_pool().acquire() as conn,conn.cursor() as cur:
                cur.execute("UPDATE EXERCISE_GROUP SET STARTS_AT=SYSTIMESTAMP-NUMTODSINTERVAL(1,'MINUTE'),ENDS_AT=SYSTIMESTAMP+NUMTODSINTERVAL(11,'HOUR') WHERE GROUP_ID=:g AND HOST_USER_ID=:u",g=made['id'],u=users[0]);conn.commit()
            for index,client in enumerate(clients[:4]):
                state=call(client,'GET','/api/activity/state')
                found=next((g for g in state['groups'] if g['id']==made['id']),None)
                check(bool(found)==(index<2),f'{private=}: start-time history visibility for user {index}')
                call(client,'POST',path+'/preview',200 if index<2 else 403,json={'code':code})
                comments=call(client,'GET',path+'/comments',200 if index<2 else 403,params={'code':code})
                if found:
                    check(found['inHistory'] and found['status']=='IN_PROGRESS',f'{private=}: archive at start before actual end')
                    check(found['desc']=='이 내용은 이력에 유지',f'{private=}: description retained')
                    check(comments['items'][0]['content']=='집결 정보 보존',f'{private=}: comment retained')
            call(anon,'GET',path+'/comments',403,params={'code':code})
            call(outsider,'POST',path+'/comments',403,params={'code':code},json={'content':'접근 차단'})
            call(member,'POST',path+'/leave',409)
            call(outsider,'POST',path+'/join',409,json={'code':code})
            if private: call(outsider,'POST','/api/activity/groups/lookup',403,json={'code':code})
            call(member,'POST',path+'/comments',201,json={'content':'시작 후에도 참여자는 이력에 댓글 가능'})
            with get_pool().acquire() as conn,conn.cursor() as cur:
                cur.execute('SELECT TITLE,DESCRIPTION,ENDED_AT FROM EXERCISE_GROUP WHERE GROUP_ID=:g',g=made['id']);row=cur.fetchone()
                check(row==('시작 시점 이력 검증','이 내용은 이력에 유지',None),f'{private=}: Oracle row preserved without forced completion or deletion')
                cur.execute('SELECT COUNT(*) FROM GROUP_MEMBER WHERE GROUP_ID=:g',g=made['id']);check(cur.fetchone()[0]==3,f'{private=}: joined and left participation history preserved')
                cur.execute('SELECT COUNT(*) FROM GROUP_COMMENT WHERE GROUP_ID=:g',g=made['id']);check(cur.fetchone()[0]==2,f'{private=}: all comments preserved')
        return {'passed':len(checks),'checks':checks}
    finally:
        for client in clients:client.close()
        if users:
            with get_pool().acquire() as conn,conn.cursor() as cur:
                for gid in groups:cur.execute('DELETE FROM EXERCISE_GROUP WHERE GROUP_ID=:g AND HOST_USER_ID=:u',g=gid,u=users[0])
                for user in users:cur.execute('DELETE FROM APP_USER WHERE USER_ID=:u AND LOGIN_ID LIKE :l',u=user,l=f'qa_history_{suffix}_%')
                conn.commit()


if __name__=='__main__':
    report=verify()
    (config.ROOT_DIR/'.runtime/history-start-verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(report,ensure_ascii=False,indent=2))
