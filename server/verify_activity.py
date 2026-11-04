"""Run real Oracle integration checks; remove only our temporary test records."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime,timedelta,timezone
import json
import secrets
import threading
from unittest.mock import patch
from fastapi.testclient import TestClient
from .app.main import app
from .app.db import get_pool
from .app import config


def main():
    clients=[];users=[];groups=[];checks=[]
    def check(condition,label):
        assert condition,label
        checks.append(label)
    def call(c,method,path,data=None,status=200):
        res=c.request(method,'/api/activity'+path,json=data)
        assert res.status_code==status,(method,path,res.status_code,res.text)
        return res.json()
    def view(c):return call(c,'GET','/state')
    def one(c,gid):return next(g for g in view(c)['groups'] if g['id']==gid)
    with get_pool().acquire() as conn,conn.cursor() as cur:
        cur.execute('SELECT USER_ID FROM APP_USER');existing_users={r[0] for r in cur}
    try:
        suffix=secrets.token_hex(5)
        for n in range(3):
            c=TestClient(app);clients.append(c)
            res=c.post('/api/auth/signup',json=dict(login_id=f'qa_{suffix}_{n}',password='Verify123!'+suffix,nickname='검증'+suffix[:6]+str(n),sports=['RUNNING']))
            assert res.status_code==201,res.text;users.append(res.json()['user']['id'])
        host,a,b=clients
        check(host.get('/api/health').json()['data_source']=='oracle','Oracle integration mode')
        check(TestClient(app).get('/api/activity/state').status_code==401,'Anonymous activity read rejected')
        check(TestClient(app).post('/api/activity/groups',json=dict(placeId='PARK_018247',sport='RUNNING',title='로그인 필요',date='2027-01-01',start='19:00',end='20:00',max=2)).status_code==401,'Anonymous activity write rejected')
        day=(datetime.now(timezone(timedelta(hours=9)))+timedelta(days=3)).date().isoformat()
        form=dict(placeId='PARK_018247',sport='RUNNING',title='임시 통합 검증 모임',desc='검증 후 삭제',date=day,start='19:00',end='20:00',max=2,visibility='PUBLIC')
        call(host,'POST','/groups',dict(form,sport='NOT_A_SPORT'),status=400);checks.append('Unsupported place/sport rejected')
        call(host,'POST','/groups',dict(form,date='2020-01-01'),status=400);checks.append('Past group start rejected')
        call(host,'POST','/groups',dict(form,end='18:00'),status=400);checks.append('Reversed group time rejected')
        r=call(host,'POST','/groups',form,status=201);gid=r['group']['id'];groups.append(gid)
        check(r['group']['start']=='19:00' and r['group']['date']==day,'KST group date/time round trip')
        check(len(r['group']['members'])==1 and r['group']['members'][0]['role']=='HOST','Host joins atomically; role derived')
        check(one(a,gid)['title']==form['title'],'Public group shared across accounts')
        check(any(p['id']==users[0] and p['nickname'] for p in view(a)['profiles']),'Participant display names available')
        check(all('loginId' not in p for p in view(a)['profiles']),'Other account login identifiers not disclosed')
        call(a,'PUT','/groups/'+gid,form,status=403);checks.append('Only host may edit')
        call(a,'POST','/groups/'+gid+'/cancel',{},status=403);checks.append('Only host may cancel')
        call(host,'POST','/groups/'+gid+'/leave',{},status=409);checks.append('Host cannot leave its own group')
        barrier=threading.Barrier(2)
        def race(c):
            barrier.wait();return c.post('/api/activity/groups/'+gid+'/join',json={}).status_code
        with ThreadPoolExecutor(max_workers=2) as pool:codes=list(pool.map(race,[a,b]))
        check(sorted(codes)==[200,409],'Concurrent last-seat joins serialize without overbooking')
        active=[m for m in one(host,gid)['members'] if m['status']=='JOINED']
        check(len(active)==2 and one(host,gid)['status']=='FULL','Participant count and FULL state derived')
        winner=a if codes[0]==200 else b;loser=b if winner is a else a
        call(winner,'POST','/groups/'+gid+'/join',{},status=409);checks.append('Duplicate participation rejected')
        call(winner,'POST','/groups/'+gid+'/leave',{});check(one(host,gid)['status']=='RECRUITING','Leaving reopens capacity')
        call(winner,'POST','/groups/'+gid+'/join',{});check(len(one(host,gid)['members'])==2,'Rejoin updates existing membership')
        call(host,'PUT','/groups/'+gid,dict(form,max=3,title='수정한 모임'))
        check(one(loser,gid)['max']==3 and one(loser,gid)['title']=='수정한 모임','Host edits shared across clients')
        call(loser,'POST','/groups/'+gid+'/join',{})
        call(host,'PUT','/groups/'+gid,dict(form,max=2),status=409);checks.append('Capacity cannot shrink below joined count')
        r=call(host,'POST','/groups',dict(form,visibility='PRIVATE',max=4),status=201);private=r['group']['id'];groups.append(private);code=r['group']['code']
        check(len(code)==6 and code.isdigit(),'Private invite code generated')
        check(not any(g['id']==private for g in view(a)['groups']),'Private group hidden from uninvited users')
        call(a,'POST','/groups/'+private+'/preview',{'code':'WRONG'},status=403);checks.append('Private preview requires code')
        call(a,'POST','/groups/'+private+'/join',{},status=403);checks.append('Private participation requires code')
        found=call(a,'POST','/groups/lookup',{'code':code})
        check(found['group']['id']==private and found['group']['code']=='','Code lookup grants preview without disclosing host code')
        call(a,'POST','/groups/'+private+'/regenerate-code',{},status=403);checks.append('Only host may rotate invite code')
        with patch('server.activity.secrets.randbelow',side_effect=[int(code),(int(code)+1)%1000000]) as random_code:
            fresh=call(host,'POST','/groups/'+private+'/regenerate-code',{})['group']['code']
            check(random_code.call_count==2,'Code rotation cannot reuse previous code')
        check(fresh!=code,'Invite rotation changes code')
        call(a,'POST','/groups/lookup',{'code':code},status=404);checks.append('Old invite code revoked')
        call(a,'POST','/groups/'+private+'/join',{'code':code},status=403);checks.append('Old code cannot join')
        call(a,'POST','/groups/'+private+'/join',{'code':fresh})
        check(any(g['id']==private for g in view(a)['groups']),'Joined member may see private group')
        check(one(a,private)['code']=='','Joined member cannot retrieve invite code')
        call(host,'PUT','/groups/'+private,dict(form,visibility='PUBLIC',max=4))
        check(any(g['id']==private for g in view(b)['groups']),'Changing visibility to PUBLIC shares group')
        call(host,'POST','/groups/'+private+'/cancel',{})
        check(one(a,private)['status']=='CANCELLED','Cancellation visible to participants')
        check(len(one(a,private)['members'])==2,'Cancellation retains participation records')
        call(b,'POST','/groups/'+private+'/join',{},status=409);checks.append('Cancelled group rejects new join')
        schedules=call(host,'GET','/state')['schedules']
        check(not schedules,'Group participation does not duplicate personal schedule data')
        with get_pool().acquire() as conn,conn.cursor() as cur:
            cur.execute("SELECT sp.SITE_ID FROM N_SITE_PLACE sp JOIN N_PLACE_SPORT ps ON ps.PLACE_ID=sp.PLACE_ID WHERE ps.SPORT_CODE='RUNNING' AND ROWNUM=1");site=cur.fetchone()[0]
        sf=dict(siteId=site,sport='RUNNING',date=day,time='10:30',dur=60,memo='개인 메모')
        schedule=call(host,'POST','/schedules',sf,status=201)['id']
        row=next(s for s in view(host)['schedules'] if s['id']==schedule)
        check(row['date']==day and row['time']=='10:30' and row['sport']=='RUNNING','Site schedule round trip')
        check(row['siteName'] and row['siteId']==site,'Schedule place name resolved from normalized reference')
        overlap=call(host,'POST','/schedules',dict(sf,time='11:00'),status=201)
        check(overlap['overlap'],'Overlapping personal schedules are saved with a warning')
        call(host,'DELETE','/schedules/'+overlap['id'])
        check(not any(s['id']==schedule for s in view(a)['schedules']),'Personal schedules hidden from other users')
        call(a,'PUT','/schedules/'+schedule,sf,status=404);checks.append('Other user cannot edit schedule')
        call(a,'PATCH','/schedules/'+schedule,{'done':True},status=404);checks.append('Other user cannot mark schedule done')
        call(a,'DELETE','/schedules/'+schedule,status=404);checks.append('Other user cannot delete schedule')
        call(host,'PATCH','/schedules/'+schedule,{'done':True});check(view(host)['schedules'][0]['done'],'Completion persists')
        call(host,'PUT','/schedules/'+schedule,dict(sf,siteId='R1',sport='CYCLING',time='11:00'))
        row=view(host)['schedules'][0]
        check(row['siteId']=='R1' and row['sport']=='CYCLING' and row['done'],'Route subtype switch preserves completion')
        with get_pool().acquire() as conn,conn.cursor() as cur:
            cur.execute('SELECT COUNT(*) FROM SCHEDULE_SITE WHERE SCHEDULE_ID=:s',s=schedule);check(cur.fetchone()[0]==0,'Old schedule subtype removed')
            cur.execute('SELECT COUNT(*) FROM SCHEDULE_ROUTE WHERE SCHEDULE_ID=:s',s=schedule);check(cur.fetchone()[0]==1,'Exactly one schedule target')
        call(host,'PUT','/schedules/'+schedule,dict(sf,siteId='R1',sport='RUNNING'),status=400);checks.append('Route requires cycling; sport not redundantly stored')
        check(view(host)['schedules'][0]['siteId']=='R1','Invalid edit rolls back schedule target')
        call(host,'PUT','/schedules/'+schedule,dict(sf,time='09:00',memo='수정한 메모'))
        check(view(host)['schedules'][0]['memo']=='수정한 메모' and view(host)['schedules'][0]['siteId']==site,'Schedule update persists with site target')
        call(host,'POST','/schedules',dict(sf,sport='NOT_A_SPORT'),status=400);checks.append('Unsupported site/sport schedule rejected')
        call(host,'POST','/schedules',dict(sf,dur=-1),status=400);checks.append('Invalid duration rejected')
        blocked=host.post('/api/activity/schedules',json=sf,headers={'Origin':'https://foreign.invalid'})
        check(blocked.status_code==403,'Cross-origin activity write rejected')
        clone=TestClient(app);clone.cookies.update(host.cookies)
        check(any(s['id']==schedule for s in view(clone)['schedules']),'Schedule available in a separate authenticated client')
        call(host,'DELETE','/schedules/'+schedule);check(not view(host)['schedules'],'Schedule deletion persists')
        with get_pool().acquire() as conn,conn.cursor() as cur:
            cur.execute('SELECT COUNT(*) FROM SCHEDULE_SITE WHERE SCHEDULE_ID=:s',s=schedule);check(cur.fetchone()[0]==0,'Schedule subtype cascades on delete')
            cur.execute("SELECT ROUND((CAST(EXPIRES_AT AS DATE)-CAST(SYSTIMESTAMP AS DATE))*86400) FROM AUTH_SESSION WHERE USER_ID=:u",u=users[0])
            ttl=cur.fetchone()[0];check(42500<ttl<=43200,'Session duration based on Oracle clock, independent of client timezone')
            for name,sql,code in [
              ('Composite place/sport FK enforced',"INSERT INTO EXERCISE_GROUP SELECT '__probe__',HOST_USER_ID,PLACE_ID,'NOT_A_SPORT',TITLE,DESCRIPTION,STARTS_AT,ENDS_AT,CAPACITY,CREATED_AT,UPDATED_AT,CANCELLED_AT FROM EXERCISE_GROUP WHERE GROUP_ID=:g",2291),
              ('Group capacity CHECK enforced','UPDATE EXERCISE_GROUP SET CAPACITY=31 WHERE GROUP_ID=:g',2290)]:
                cur.execute('SAVEPOINT probe')
                try:
                    try:cur.execute(sql,g=gid)
                    except Exception as e:check(getattr(e.args[0],'code',None)==code,name)
                    else:raise AssertionError(name)
                finally:cur.execute('ROLLBACK TO probe')
    finally:
        with get_pool().acquire() as conn,conn.cursor() as cur:
            for gid in groups:cur.execute('DELETE FROM EXERCISE_GROUP WHERE GROUP_ID=:g AND HOST_USER_ID=:u',g=gid,u=users[0])
            for uid in users:cur.execute('DELETE FROM APP_USER WHERE USER_ID=:u',u=uid)
            conn.commit()
            cur.execute('SELECT USER_ID FROM APP_USER');remaining={r[0] for r in cur}
            assert existing_users<=remaining and not set(users)&remaining,'Existing users must be retained; test users removed'
    report=dict(status='ok',checks=checks,temporary_records_removed=True,existing_members_retained=True)
    (config.ROOT_DIR/'docs/activity-validation.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    print(json.dumps(report,indent=2))


if __name__=='__main__':main()
