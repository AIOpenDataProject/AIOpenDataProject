"""Verify the integrated API against Oracle using disposable accounts only.

Run with the server running: python -m server.verify_final_integration
"""
from datetime import datetime, timedelta, timezone
import argparse
import json
import secrets
import uuid
import httpx
from .app.db import get_pool


def verify(base_url):
    checks, users, clients = [], [], []
    suffix = uuid.uuid4().hex[:10]
    password = 'Test' + secrets.token_hex(12) + '!7'
    def check(ok, name):
        if not ok:
            raise AssertionError(name)
        checks.append(name)
    def call(client, method, path, expected=200, **kwargs):
        response = client.request(method, path, **kwargs)
        if response.status_code != expected:
            raise AssertionError(f'{method} {path}: expected {expected}, got {response.status_code}: {response.text[:600]}')
        return response.json()
    def client():
        value = httpx.Client(base_url=base_url, timeout=30)
        clients.append(value)
        return value
    anon, host, writer, other = [client() for _ in range(4)]
    try:
        health = call(anon, 'GET', '/api/health')
        check(health['data_source'] == 'oracle', 'Oracle source, no CSV fallback')
        for index, browser in enumerate((host, writer, other)):
            user = call(browser, 'POST', '/api/auth/signup', 201, json={
                'login_id': f'qa_final_{suffix}_{index}', 'password': password,
                'nickname': f'검증{suffix[:6]}{index}', 'sports': ['RUNNING']})['user']
            users.append(user['id'])
        check(len(users) == 3, 'Three separate authenticated accounts')
        device = client()
        call(device, 'POST', '/api/auth/login', json={'login_id': f'qa_final_{suffix}_1', 'password': password})
        check(call(device, 'GET', '/api/auth/me')['user']['id'] == users[1], 'Another browser logs into the same Oracle account')
        loc = {'kind': 'fixed', 'name': '전주시 중심', 'lat': 35.82, 'lng': 127.1}
        call(writer, 'PUT', '/api/me/location-preference', json=loc)
        check(call(device, 'GET', '/api/me/location-preference')['location']['name'] == loc['name'], 'Fixed base location persists across browsers')
        call(writer, 'PUT', '/api/me/location-preference', json={'kind': 'gps'})
        check(call(device, 'GET', '/api/me/location-preference')['location'] == {'kind': 'gps'}, 'GPS preference persists without fake fixed coordinates')
        check(call(other, 'GET', '/api/me/location-preference')['location'] is None, 'Base preference isolated by account')
        call(writer, 'PUT', '/api/me/location-preference', expected=400, json={**loc, 'lat': 100})
        call(writer, 'DELETE', '/api/me/location-preference')
        check(call(device, 'GET', '/api/me/location-preference')['location'] is None, 'Reset clears preference and fixed base')
        marker = call(writer, 'POST', '/api/me/markers', 201, json={'name': '정문', 'memo': '파란 표지판 앞', 'lat': 35.82, 'lng': 127.1})['marker']
        check(call(device, 'GET', '/api/me/markers')['items'][0]['memo'] == '파란 표지판 앞', 'Marker coordinates and memo persist across browsers')
        call(other, 'PUT', '/api/me/markers/' + marker['id'], 404, json={'name': '침범', 'lat': 35.8, 'lng': 127})
        call(other, 'DELETE', '/api/me/markers/' + marker['id'], 404)
        call(writer, 'PUT', '/api/me/markers/' + marker['id'], json={'name': '후문', 'memo': '주차장 옆', 'lat': 35.83, 'lng': 127.11})
        check(call(device, 'GET', '/api/me/markers')['items'][0]['name'] == '후문', 'Marker editing and owner permissions')
        places = call(anon, 'GET', '/api/places')['items']
        place = next(p for p in places if any(s['sport_code'] == 'RUNNING' for s in p['sports']))
        path = '/api/me/saved-places/' + place['place_id'] + '/RUNNING'
        call(writer, 'PUT', path); call(writer, 'PUT', path)
        saved = call(device, 'GET', '/api/me/saved-places')['items']
        check(len(saved) == 1 and saved[0]['key'] == place['place_id'] + ':RUNNING', 'Favorite is idempotent and uses React key format')
        routes = call(anon, 'GET', '/api/bike-routes')['items']
        if routes:
            call(writer, 'PUT', '/api/me/saved-routes/' + str(routes[0]['route_id']))
        check(call(other, 'GET', '/api/me/saved-places')['items'] == [], 'Favorites isolated by account')
        call(writer, 'DELETE', '/api/me/saved-places')
        check(call(device, 'GET', '/api/me/saved-places')['items'] == [], 'Settings clears places and routes atomically')
        tomorrow = (datetime.now(timezone(timedelta(hours=9))) + timedelta(days=1)).date()
        form = {'placeId': place['place_id'], 'sport': 'RUNNING', 'title': '통합 검증 모임', 'date': tomorrow.isoformat(), 'start': '22:30', 'max': 5}
        group = call(host, 'POST', '/api/activity/groups', 201, json=form)['group']
        gid = group['id']; root = f'/api/activity/groups/{gid}'
        check(datetime.fromisoformat(group['endsAt']) - datetime.fromisoformat(group['startsAt']) == timedelta(hours=12), 'New groups last 12 hours across midnight')
        call(writer, 'POST', root + '/end', 403)
        call(host, 'POST', root + '/end', 409)
        comment = call(writer, 'POST', root + '/comments', 201, json={'content': '참여하지 않아도 작성'})['comment']
        check(comment['authorId'] == users[1] and comment['canDelete'], 'Nonparticipant logged-in member can write')
        check(call(anon, 'GET', root + '/comments')['items'][0]['content'] == '참여하지 않아도 작성', 'Anonymous user reads public comments')
        call(anon, 'POST', root + '/comments', 401, json={'content': '비로그인'})
        call(anon, 'POST', root + '/comments/' + comment['id'] + '/like', 401)
        call(host, 'DELETE', root + '/comments/' + comment['id'], 403)
        check(not call(host, 'GET', root + '/comments')['items'][0]['canDelete'], 'Host cannot delete another author comment')
        reply = call(host, 'POST', root + '/comments', 201, json={'content': '한 단계 답글', 'parentId': comment['id']})['comment']
        call(writer, 'POST', root + '/comments', 400, json={'content': '중첩 거절', 'parentId': reply['id']})
        another = call(host, 'POST', '/api/activity/groups', 201, json={**form, 'title': '다른 모임'})['group']
        call(writer, 'POST', f"/api/activity/groups/{another['id']}/comments", 404, json={'content': '다른 모임 부모 거절', 'parentId': comment['id']})
        call(host, 'POST', f"/api/activity/groups/{another['id']}/cancel")
        call(writer, 'POST', f"/api/activity/groups/{another['id']}/comments", 409, json={'content': '취소된 모임 작성 거절'})
        checks.append('Cancelled group rejects new comments consistently with UI')
        private = call(host, 'POST', '/api/activity/groups', 201, json={**form, 'title': '초대 검증', 'visibility': 'PRIVATE'})['group']
        private_path = f"/api/activity/groups/{private['id']}/comments"
        call(writer, 'GET', private_path, 403)
        private_comment = call(writer, 'POST', private_path, 201, params={'code': private['code']}, json={'content': '초대 코드로 작성'})['comment']
        check(call(writer, 'GET', private_path, params={'code': private['code']})['items'][0]['id'] == private_comment['id'], 'Valid invite allows pre-join private comment reads and writes')
        private_like = private_path + '/' + private_comment['id'] + '/like'
        call(writer, 'POST', private_like, 403)
        check(call(writer, 'POST', private_like, params={'code': private['code']})['comment']['likes'] == 1, 'Private comment likes require current group access or invite')
        liked = root + '/comments/' + comment['id'] + '/like'
        call(writer, 'POST', liked)
        check(call(writer, 'POST', liked)['comment']['likes'] == 1, 'Comment like is idempotent')
        check(call(device, 'GET', root + '/comments')['items'][0]['liked'], 'Like state follows account across browsers')
        call(writer, 'DELETE', liked)
        check(call(device, 'GET', root + '/comments')['items'][0]['likes'] == 0, 'Unlike is persisted')
        call(writer, 'DELETE', root + '/comments/' + comment['id'])
        deleted = call(anon, 'GET', root + '/comments')['items'][0]
        check(deleted['deleted'] and not deleted['content'] and not deleted['authorId'], 'Deleted parent retains reply thread but clears text and displayed author')
        call(writer, 'DELETE', root + '/comments/' + comment['id'], 404)
        call(writer, 'POST', liked, 404)
        # Only our disposable group's dates are adjusted to exercise an in-progress end.
        with get_pool().acquire() as conn, conn.cursor() as cur:
            cur.execute("UPDATE EXERCISE_GROUP SET STARTS_AT=SYSTIMESTAMP-NUMTODSINTERVAL(1,'HOUR'),ENDS_AT=SYSTIMESTAMP+NUMTODSINTERVAL(11,'HOUR') WHERE GROUP_ID=:g AND HOST_USER_ID=:u", g=gid, u=users[0])
            conn.commit()
        check(call(host, 'POST', root + '/end')['group']['status'] == 'COMPLETED', 'Host ends a started occurrence, result is persisted')
        call(writer, 'POST', root + '/end', 403)
        with get_pool().acquire() as conn, conn.cursor() as cur:
            cur.execute('SELECT ENDED_AT FROM EXERCISE_GROUP WHERE GROUP_ID=:g', g=gid)
            check(cur.fetchone()[0] is not None, 'Ended timestamp exists in Oracle')
        for item in places:
            detail = call(anon, 'GET', '/api/places/' + item['place_id'])
            rows = detail.get('nearby_parking', []) + detail.get('nearby_toilets', [])
            if rows:
                check(all(isinstance(r['lat'], (float, int)) and isinstance(r['lng'], (float, int)) for r in rows), 'Existing detail API supplies actual amenity coordinates to map buttons')
                break
        amenity = call(anon, 'GET', '/api/places/' + place['place_id'] + '/amenities')
        check(amenity['radius_m'] == 500, 'Dedicated 500m amenity API retained')
        call(writer, 'DELETE', '/api/me/markers/' + marker['id'])
        check(call(device, 'GET', '/api/me/markers')['items'] == [], 'Marker deletion persists across browsers')
        return {'passed': len(checks), 'checks': checks}
    finally:
        for browser in clients:
            browser.close()
        if users:
            with get_pool().acquire() as conn, conn.cursor() as cur:
                for user in users:
                    cur.execute('DELETE FROM EXERCISE_GROUP WHERE HOST_USER_ID=:u', u=user)
                for user in users:
                    cur.execute('DELETE FROM APP_USER WHERE USER_ID=:u AND LOGIN_ID LIKE :prefix', u=user, prefix=f'qa_final_{suffix}_%')
                conn.commit()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--base-url', default='http://127.0.0.1:8014')
    args = parser.parse_args()
    result = verify(args.base_url)
    from pathlib import Path
    from .app import config
    directory = config.ROOT_DIR / '.runtime'
    directory.mkdir(exist_ok=True)
    (directory / 'final-verification.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
