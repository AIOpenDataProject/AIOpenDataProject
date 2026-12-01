import assert from 'node:assert/strict';
import { test } from 'node:test';
import { api } from './api.js';
import { allComments, homeFromServer, homeToServer, savedTarget } from './personalization.js';

test('GPS and fixed home settings retain their meaning across the API boundary', () => {
  assert.deepEqual(homeToServer({kind:'gps'}), {kind:'gps'});
  assert.deepEqual(homeFromServer({kind:'gps'}), {kind:'gps'});
  const view = homeFromServer({kind:'fixed', name:'전주시 중심', lat:35.8, lng:127.1});
  assert.equal(view.id, 'muni:전주시');
  assert.deepEqual(homeToServer(view), {kind:'fixed', name:'전주시 중심', lat:35.8, lng:127.1});
  assert.equal(homeFromServer(null), null);
});

test('saved route keys use the route API while place keys retain the sport', () => {
  assert.equal(savedTarget('ROUTE_15:CYCLING'), '/saved-routes/15');
  assert.equal(savedTarget('PARK_0001:RUNNING'), '/saved-places/PARK_0001/RUNNING');
  assert.throws(() => savedTarget('malformed'));
});

test('the thread adapter reads every page and forwards private invite codes', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    calls.push(url);
    const second = new URL(url, 'http://localhost').searchParams.get('offset') === '1';
    return new Response(JSON.stringify({items:[{id:second?'r':'p', parentId:second?'p':null,
      authorId:'u', authorName:'작성자', content:second?'답글':'원댓글'}], total:2}), {status:200});
  });
  const {comments} = await allComments('private-group', '123456');
  assert.deepEqual(comments.map((c) => [c.id,c.body,c.name]), [['p','원댓글','작성자'], ['r','답글','작성자']]);
  assert.equal(comments[1].parentId, 'p');
  assert.ok(calls.every((url) => new URL(url, 'http://localhost').searchParams.get('code') === '123456'));
});

test('posting a comment uses server fields and forwards the invite without trusting client author IDs', async (t) => {
  let sent;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    sent = {url, options}; return new Response('{}', {status:201});
  });
  await api.activity.addComment('g', {body:'내용',parentId:'p',userId:'forged',isPublic:false}, '123456');
  assert.deepEqual(JSON.parse(sent.options.body), {content:'내용',parentId:'p'});
  assert.equal(sent.options.credentials, 'same-origin');
  assert.equal(new URL(sent.url, 'http://localhost').searchParams.get('code'), '123456');
});
