// 모임 댓글 규칙. React와 상관없는 순수 함수만 둔다 (comments.test.js 로 검사).
// - 기본은 참여자(모임장 포함)만 읽고 쓴다. 쓸 때 '공개로 올리기'를 고르면 모임을 볼 수 있는 사람 모두가 읽는다.
// - 대댓글은 한 단계만. 대댓글의 공개 여부는 원래 댓글을 따른다.
// - 쓰기·답글은 참여자만, 하트는 그 댓글을 읽을 수 있는 사람 누구나.
// - 삭제는 작성자와 모임장. 수정은 없다. 지운 댓글에 답글이 있으면 "삭제된 댓글입니다"로 자리만 남긴다.

export const COMMENT_MAX = 300;

// 댓글 하나를 이 사람이 읽을 수 있는지. parent: 대댓글이면 원래 댓글
export function canRead(c, parent, participant) {
  if (participant) return true;
  return !!(parent || c).isPublic;
}

// 입력 검사. 문제가 있으면 안내 문구, 없으면 ''
export function commentProblem({ body, parentId }, { participant, cancelled, parent }) {
  if (!participant) return '모임 참여자만 댓글을 쓸 수 있어요.';
  if (cancelled) return '취소된 모임에는 댓글을 쓸 수 없어요.';
  const text = String(body || '').trim();
  if (!text) return '댓글 내용을 적어 주세요.';
  if (text.length > COMMENT_MAX) return `댓글은 ${COMMENT_MAX}자까지 쓸 수 있어요.`;
  if (parentId) {
    if (!parent || parent.deleted) return '답글을 달 댓글이 없어요.';
    if (parent.parentId) return '답글에는 다시 답글을 달 수 없어요.';
  }
  return '';
}

// 서버·체험 저장소가 돌려준 평평한 목록을 [{ ...댓글, replies: [...] }] 로 묶는다.
// 지워졌고 답글도 없는 댓글은 뺀다. 오래된 순.
export function threadOf(list) {
  const byTime = [...list].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  const tops = byTime.filter((c) => !c.parentId).map((c) => ({ ...c, replies: [] }));
  const index = new Map(tops.map((c) => [c.id, c]));
  for (const c of byTime) if (c.parentId && !c.deleted && index.has(c.parentId)) index.get(c.parentId).replies.push(c);
  return tops.filter((c) => !c.deleted || c.replies.length);
}

export const countComments = (thread) => thread.reduce((n, c) => n + (c.deleted ? 0 : 1) + c.replies.length, 0);
