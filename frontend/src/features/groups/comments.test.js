// 실행: frontend 폴더에서 npm test
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canRead, commentProblem, COMMENT_MAX, countComments, threadOf } from './comments.js';
import { createLocalActivity, resetLocalGroups } from './localActivity.js';

test('공개 모임 댓글은 참여하지 않아도 읽는다', () => {
  const pub = { id: 'a', isPublic: true };
  const priv = { id: 'b', isPublic: false };
  assert.equal(canRead(priv, null, true), true);
  assert.equal(canRead(priv, null, false), true);
  assert.equal(canRead(pub, null, false), true);
  assert.equal(canRead({ id: 'r', parentId: 'a', isPublic: false }, pub, false), true); // 답글은 원래 댓글을 따른다
});

test('쓰기 검사: 로그인 회원, 1000자, 답글은 한 단계', () => {
  const ok = { authenticated: true, cancelled: false, parent: null };
  assert.equal(commentProblem({ body: '안녕하세요' }, ok), '');
  assert.match(commentProblem({ body: '안녕' }, { ...ok, authenticated: false }), /로그인/);
  assert.match(commentProblem({ body: '  ' }, ok), /내용/);
  assert.match(commentProblem({ body: 'ㄱ'.repeat(COMMENT_MAX + 1) }, ok), /1000자/);
  assert.match(commentProblem({ body: '답', parentId: 'r' }, { ...ok, parent: { id: 'r', parentId: 'x' } }), /다시 답글/);
  assert.match(commentProblem({ body: '답', parentId: 'r' }, { ...ok, cancelled: true }), /취소/);
});

test('지운 댓글은 답글이 있을 때만 자리를 남긴다', () => {
  const t = threadOf([
    { id: 'a', createdAt: '1', deleted: true },
    { id: 'a1', parentId: 'a', createdAt: '2' },
    { id: 'b', createdAt: '3', deleted: true },
    { id: 'c', createdAt: '4' },
  ]);
  assert.deepEqual(t.map((c) => c.id), ['a', 'c']);
  assert.equal(t[0].replies.length, 1);
  assert.equal(countComments(t), 2);
});

test('둘러보기: 참여하지 않은 회원도 읽고 쓰고 하트를 누른다', async () => {
  resetLocalGroups();
  const api = createLocalActivity();
  const { comments } = await api.comments('g1');
  assert.deepEqual(comments.map((c) => c.id).sort(), ['c1', 'c2', 'c3', 'c4']);
  assert.equal((await api.addComment('g1', { body: '저도 갈래요' })).comment.body, '저도 갈래요');
  // 공개 댓글에는 하트를 누를 수 있다
  const liked = await api.like('g1', 'c1');
  assert.equal(liked.comment.likes, 3);
  assert.equal(liked.comment.liked, true);
  assert.equal((await api.unlike('g1', 'c1')).comment.likes, 2);
  assert.equal((await api.like('g1', 'c4')).comment.liked, true);
});

test('둘러보기: 참여하면 댓글·답글을 쓰고, 작성자는 지울 수 있다', async () => {
  resetLocalGroups();
  const api = createLocalActivity();
  await api.join('g1');
  assert.equal((await api.comments('g1')).comments.length, 4);
  const { comment } = await api.addComment('g1', { body: '조끼 색이 뭐예요?', isPublic: false });
  assert.equal(comment.canDelete, true);
  const reply = (await api.addComment('g1', { body: '답글', parentId: 'c1', isPublic: false })).comment;
  assert.equal(reply.isPublic, true); // 원래 댓글이 공개라서 답글도 공개
  await assert.rejects(api.addComment('g1', { body: '답의 답', parentId: reply.id }), /다시 답글/);
  await assert.rejects(api.deleteComment('g1', 'c1'), /작성자/);
  await api.deleteComment('g1', comment.id);
  const after = (await api.comments('g1')).comments.find((c) => c.id === comment.id);
  assert.equal(after.deleted, true);
  assert.equal(after.body, '');
});

test('둘러보기: 지난 모임 댓글과 모임 끝내기', async () => {
  resetLocalGroups();
  const api = createLocalActivity();
  const past = (await api.state()).groups.find((g) => g.id === 'g10');
  assert.ok(past, '손님이 참여했던 예시 지난 모임');
  assert.equal((await api.comments('g10')).comments.length, 2);
  // 내가 만든 모임은 시작 전에는 끝낼 수 없다
  const d = new Date(Date.now() + 864e5);
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const made = await api.create({ placeId: 'P', sport: 'RUNNING', title: '내 모임', date: day, start: '10:00', max: 4 });
  await assert.rejects(api.end(made.group.id), /시작 시간 이후/);
});
