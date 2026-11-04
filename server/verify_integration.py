"""Exercise Oracle-backed HTTP endpoints using an isolated, disposable account."""
import json
import secrets
import uuid
from fastapi.testclient import TestClient
from .app.main import app
from .app.db import get_pool


def main():
    client=TestClient(app)
    suffix=uuid.uuid4().hex[:10]
    login='test_'+suffix
    nickname='검증'+suffix[:8]
    password='Test'+secrets.token_hex(12)+'7!'
    user_id=None
    checks=[]
    def check(condition,name):
        assert condition,name
        checks.append(name)
    try:
        check(client.get('/api/health').json()['data_source']=='oracle','Oracle data source')
        d=client.get('/api/v2/data');check(d.status_code==200,'V2 data API')
        check(d.json()['counts']==dict(placeRows=443,sites=370,parking=739,toilets=2686),'Latest complete dataset')
        check(sum(len(s['facs']) for s in d.json()['sites'])==443,'V2 covers all places')
        check(client.get('/api/auth/me').status_code==401,'Anonymous session rejected')
        body=dict(login_id=login,password=password,nickname=nickname,sports=['RUNNING'])
        res=client.post('/api/auth/signup',json=body)
        check(res.status_code==201,'Signup persists')
        user_id=res.json()['user']['id']; token=client.cookies.get('playlist_session')
        check('HttpOnly' in res.headers['set-cookie'],'HttpOnly session cookie')
        check(client.get('/api/auth/me').json()['user']['likes']==['RUNNING'],'Session profile and interests')
        with get_pool().acquire() as conn, conn.cursor() as cur:
            cur.execute('SELECT PASSWORD_HASH FROM APP_USER WHERE USER_ID=:u',u=user_id)
            encoded=cur.fetchone()[0]
            check(encoded.startswith('scrypt$') and password not in encoded,'Password hash only')
            cur.execute('SELECT TOKEN_HASH FROM AUTH_SESSION WHERE USER_ID=:u',u=user_id)
            check(all(token!=row[0] for row in cur),'Session token hash only')
        check(client.post('/api/auth/signup',json=body).status_code==409,'Duplicate login rejected')
        check(client.post('/api/auth/signup',json=dict(body,login_id=login+'2')).status_code==409,'Duplicate nickname rejected')
        with get_pool().acquire() as conn, conn.cursor() as cur:
            cur.execute('SELECT COUNT(*) FROM APP_USER WHERE LOGIN_ID=:l',l=login+'2')
            check(cur.fetchone()[0]==0,'Failed signup rolled back')
        check(client.put('/api/auth/interests',json={'sports':['NOT_A_SPORT']}).status_code==400,'Invalid sport rejected')
        check(client.get('/api/auth/me').json()['user']['likes']==['RUNNING'],'Invalid change preserves interests')
        res=client.put('/api/auth/interests',json={'sports':['TENNIS','RUNNING']})
        check(res.status_code==200 and set(res.json()['user']['likes'])=={'TENNIS','RUNNING'},'Interests update in Oracle')
        check(client.post('/api/auth/logout',json={}).status_code==200,'Logout')
        check(client.get('/api/auth/me').status_code==401,'Logged-out session denied')
        other=TestClient(app)
        check(other.post('/api/auth/login',json={'login_id':login,'password':'Wrong123!'}).status_code==401,'Wrong password rejected')
        res=other.post('/api/auth/login',json={'login_id':login,'password':password,'remember':True})
        check(res.status_code==200,'Login from separate client')
        check('Max-Age=604800' in res.headers['set-cookie'],'Remember cookie lifetime')
        check(set(other.get('/api/auth/me').json()['user']['likes'])=={'TENNIS','RUNNING'},'Interests shared across clients')
        check(other.put('/api/auth/interests',json={'sports':['RUNNING']},headers={'Origin':'https://foreign.invalid'}).status_code==403,'Cross-origin write denied')
        revoked=TestClient(app);revoked.cookies.set('playlist_session',token)
        check(revoked.get('/api/auth/me').status_code==401,'Revoked token cannot be reused')
        https=TestClient(app,base_url='https://app.example')
        res=https.post('/api/auth/login',json={'login_id':login,'password':password},headers={'Origin':'https://app.example'})
        check(res.status_code==200 and 'Secure' in res.headers['set-cookie'],'HTTPS Secure cookie and origin')
    finally:
        if user_id:
            with get_pool().acquire() as conn, conn.cursor() as cur:
                cur.execute('DELETE FROM APP_USER WHERE USER_ID=:u AND LOGIN_ID=:l',u=user_id,l=login);conn.commit()
    report={'status':'ok','checks':checks,'test_account_removed':True}
    from .app import config
    (config.ROOT_DIR/'docs/integration-validation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(report,indent=2))


if __name__=='__main__':main()
