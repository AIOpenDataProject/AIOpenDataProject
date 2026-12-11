// 모임 상세의 댓글: 목록, 쓰기('공개로 올리기' 선택), 답글(한 단계), 하트, 삭제.
// 규칙은 comments.js, 저장은 activity(로그인: 서버 API / 둘러보기: localActivity.js)가 한다.
import { useCallback, useEffect, useState } from 'react';
import { COMMENT_MAX, countComments, threadOf } from './comments.js';
import usePopOnTurnOn from '../../lib/usePopOnTurnOn.js';
import '../../components/heart.css';

const pad = (n) => String(n).padStart(2, '0');
function when(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return '방금';
  if (mins < 60) return `${mins}분 전`;
  if (mins < 60 * 24) return `${Math.floor(mins / 60)}시간 전`;
  return `${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 서버에 댓글 API가 아직 없으면(상원 작업 전) 404/405 가 온다
const notReady = (e) => (e.status === 404 || e.status === 405) && !e.code;

function Composer({ placeholder, showPublic, busy, onSubmit, onCancel, autoFocus }) {
  const [body, setBody] = useState('');
  const [isPublic, setPublic] = useState(false);
  const submit = async () => { if (await onSubmit(body, isPublic)) { setBody(''); setPublic(false); } };
  return (
    <div className="gm-composer">
      <textarea
        className="gm-input" rows={2} maxLength={COMMENT_MAX} value={body} placeholder={placeholder} autoFocus={autoFocus}
        aria-label={placeholder} onChange={(e) => setBody(e.target.value)}
      />
      <div className="gm-composer-row">
        {showPublic ? (
          <label className="gm-check">
            <input type="checkbox" checked={isPublic} onChange={(e) => setPublic(e.target.checked)} />
            공개
          </label>
        ) : <span />}
        <span className="gm-count mono">{body.length}/{COMMENT_MAX}</span>
        {onCancel && <button type="button" className="btn-ghost" onClick={onCancel}>취소</button>}
        <button type="button" className="btn-primary" disabled={busy || !body.trim()} onClick={submit}>등록</button>
      </div>
    </div>
  );
}

function Comment({ c, reply, canReply, busy, confirming, onReply, onLike, onAskDelete, onDelete, onCancelDelete }) {
  const pop = usePopOnTurnOn(!!c.liked);
  if (c.deleted) return <div className={`gm-comment deleted${reply ? ' reply' : ''}`}><p>삭제된 댓글입니다</p></div>;
  return (
    <div className={`gm-comment${reply ? ' reply' : ''}`}>
      <div className="gm-comment-head">
        <b>{c.name}</b>
        {c.isPublic && !reply && <em className="gm-public">공개</em>}
        <span>{when(c.createdAt)}</span>
      </div>
      <p className="gm-comment-body">{c.body}</p>
      <div className="gm-comment-actions">
        <button type="button" className={`gm-like heart-anim${c.liked ? ' on' : ''}${pop ? ' pop' : ''}`} aria-pressed={c.liked} aria-label={c.liked ? '하트 취소' : '하트'} disabled={busy} onClick={onLike}>
          <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M12 20s-7-4.4-9.2-8.6C1.3 8.3 3.1 5 6.4 5c2 0 3.6 1.2 4.6 2.6l1 1.3 1-1.3C14 6.2 15.6 5 17.6 5c3.3 0 5.1 3.3 3.6 6.4C19 15.6 12 20 12 20z" /></svg>
          {c.likes > 0 && <span>{c.likes}</span>}
        </button>
        {canReply && <button type="button" className="gm-link" onClick={onReply}>답글</button>}
        {c.canDelete && (confirming ? (
          <span className="gm-confirm">지울까요?
            <button type="button" className="gm-link danger" disabled={busy} onClick={onDelete}>지우기</button>
            <button type="button" className="gm-link" onClick={onCancelDelete}>아니요</button>
          </span>
        ) : <button type="button" className="gm-link" onClick={onAskDelete}>삭제</button>)}
      </div>
    </div>
  );
}

export default function GroupComments({ groupId, activity, participant, cancelled, toast, canComment = false, code = '' }) {
  const [list, setList] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ok | missing | error
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [replyTo, setReplyTo] = useState(null);
  const [confirmId, setConfirmId] = useState(null);
  const load = useCallback(() => activity.comments(groupId, code).then((data) => { setList(data.comments || []); setStatus('ok'); })
    .catch((e) => { setStatus(notReady(e) ? 'missing' : 'error'); setError(e.message); }), [activity, groupId, code]);
  useEffect(() => { setStatus('loading'); load(); }, [load]);

  const run = async (fn) => {
    if (busy) return false;
    setBusy(true);
    try { await fn(); await load(); return true; }
    catch (e) { toast(notReady(e) ? '댓글 서버가 아직 준비 중이에요.' : e.message); return false; }
    finally { setBusy(false); }
  };
  const write = (body, isPublic, parentId = null) => run(() => activity.addComment(groupId, { body: body.trim(), isPublic, parentId }, code))
    .then((ok) => { if (ok && parentId) setReplyTo(null); return ok; });
  const like = (c) => run(() => (c.liked ? activity.unlike(groupId, c.id, code) : activity.like(groupId, c.id, code)));
  const remove = (c) => run(() => activity.deleteComment(groupId, c.id)).then(() => setConfirmId(null));

  const thread = threadOf(list);
  const canWrite = canComment && !cancelled;
  const item = (c, reply) => (
    <Comment key={c.id} c={c} reply={reply} canReply={!reply && canWrite} busy={busy || !canComment} confirming={confirmId === c.id}
      onReply={() => setReplyTo(replyTo === c.id ? null : c.id)} onLike={() => like(c)}
      onAskDelete={() => setConfirmId(c.id)} onCancelDelete={() => setConfirmId(null)} onDelete={() => remove(c)} />
  );

  return (
    <div className="gm-box gm-comments">
      <h2>댓글{status === 'ok' && ` ${countComments(thread)}`}</h2>
      {status === 'loading' && <p className="gm-note">댓글을 불러오고 있어요.</p>}
      {status === 'missing' && <p className="gm-note">댓글 기능은 서버 준비 중이에요. '로그인 없이 둘러보기'에서 먼저 써 볼 수 있어요.</p>}
      {status === 'error' && <p className="gm-request-error" role="alert">{error}<button type="button" className="btn-ghost" onClick={load}>다시 조회</button></p>}
      {status === 'ok' && <>
        <p className="gm-note">
          번개 모임을 볼 수 있는 누구나 댓글을 읽고, 로그인한 모든 회원이 작성할 수 있어요. 삭제는 작성자만 가능해요.
        </p>
        {thread.map((c) => (
          <div key={c.id} className="gm-thread">
            {item(c, false)}
            {c.replies.map((r) => item(r, true))}
            {replyTo === c.id && (
              <Composer placeholder={`${c.name || '댓글'}님에게 답글`} busy={busy} autoFocus
                onSubmit={(body) => write(body, false, c.id)} onCancel={() => setReplyTo(null)} />
            )}
          </div>
        ))}
        {!thread.length && <p className="gm-note">아직 댓글이 없어요.</p>}
        {canWrite && <Composer placeholder="댓글을 남겨 주세요 (1000자)" busy={busy} onSubmit={(body, isPublic) => write(body, isPublic)} />}
        {participant && cancelled && <p className="gm-note">취소된 번개 모임에는 댓글을 쓸 수 없어요.</p>}
      </>}
    </div>
  );
}
