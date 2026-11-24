import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groupRefreshDelay, isHistory, visibleTo, segmentGroups, publicGroups, myActiveGroups, statusOf } from './logic.js';

const at = new Date('2026-11-24T19:00:00+09:00');
const group = {
  id:'history', hostId:'host', startsAt:at.toISOString(), endsAt:'2026-11-25T07:00:00+09:00',
  date:'2026-11-24', start:'19:00', max:5, title:'이력 보존', desc:'집결 정보', visibility:'PUBLIC',
  members:[{userId:'host',status:'JOINED'},{userId:'member',status:'JOINED'},{userId:'left',status:'LEFT'}],
  place:{place_id:'P',name:'공원',municipality:'전주시'},
};

test('at the exact start time the record moves to history without deleting its contents', () => {
  const before = new Date(+at - 1);
  assert.equal(isHistory(group, before), false);
  assert.equal(segmentGroups([group], 'all', 'member', before).length, 1);
  assert.equal(isHistory(group, at), true);
  for (const tab of ['all','mine','joined']) assert.equal(segmentGroups([group], tab, 'host', at).length, 0);
  const record = segmentGroups([group], 'past', 'member', at)[0];
  assert.equal(record, group);
  assert.equal(record.desc, '집결 정보');
  assert.equal(record.members.length, 3);
  assert.equal(statusOf(record, at), 'IN_PROGRESS');
});

test('started records are visible only to the host and members still joined at start', () => {
  for (const visibility of ['PUBLIC','PRIVATE']) {
    const g = {...group, visibility};
    for (const id of ['host','member']) assert.equal(visibleTo(g,id,at),true);
    for (const id of ['left','outsider','']) {
      assert.equal(visibleTo(g,id,at),false);
      assert.deepEqual(segmentGroups([g],'past',id,at),[]);
    }
  }
  assert.deepEqual(publicGroups([group],at),[]);
  assert.deepEqual(myActiveGroups([group],'member',at),[]);
});

test('the next boundary refresh handles start, overnight end and server history flags', () => {
  assert.equal(groupRefreshDelay([group],new Date(+at-25)),26);
  assert.equal(groupRefreshDelay([group],new Date(+at-120000)),60000);
  assert.equal(isHistory({...group,inHistory:true},new Date(+at-60000)),true);
  const end = new Date(group.endsAt);
  assert.equal(groupRefreshDelay([group],new Date(+end-30)),31);
});
