"""모임 댓글 API. 공개 모임은 누구나 읽고 모든 회원이 작성하며, 작성자만 삭제한다.

초대 전용 및 지난 모임은 기존 activity의 접근 권한을 재사용한다.
읽기는 작성시간·댓글 ID 오름차순이며 offset과 limit으로 나눈다.
"""
import uuid

from fastapi import APIRouter, HTTPException, Query, Request, Response
from pydantic import BaseModel, Field, field_validator

from .activity import get_group, lock_group, require_visible
from .app.db import get_pool
from .auth import COOKIE, current_id, write_guard

router = APIRouter(prefix="/api/activity/groups", tags=["모임 댓글"])


class CommentInput(BaseModel):
    model_config = {"extra": "forbid"}
    content: str = Field(min_length=1, max_length=1000)
    parentId: str | None = Field(default=None, min_length=1, max_length=32)

    @field_validator("content")
    @classmethod
    def trim_content(cls, value):
        value = value.strip()
        if not value:
            raise ValueError("댓글 내용을 입력해 주세요.")
        return value


class Comment(BaseModel):
    parentId: str | None = None
    likes: int = 0
    liked: bool = False
    canDelete: bool = False
    deleted: bool = False
    id: str
    groupId: str
    authorId: str
    authorName: str
    content: str
    createdAt: str


class CommentList(BaseModel):
    items: list[Comment]
    total: int
    offset: int
    limit: int


class CommentResult(BaseModel):
    comment: Comment


COMMENT_SELECT = """
    SELECT c.COMMENT_ID, c.GROUP_ID, c.AUTHOR_USER_ID,
           COALESCE(p.NICKNAME, '회원'), c.CONTENT,
           TO_CHAR(c.CREATED_AT AT TIME ZONE 'Asia/Seoul',
                   'YYYY-MM-DD"T"HH24:MI:SSTZH:TZM')
     , c.PARENT_COMMENT_ID, c.DELETED_AT,
           (SELECT COUNT(*) FROM GROUP_COMMENT_LIKE l WHERE l.COMMENT_ID=c.COMMENT_ID)
    FROM GROUP_COMMENT c
    LEFT JOIN USER_PROFILE p ON p.USER_ID = c.AUTHOR_USER_ID
"""


def serialize_comment(row, viewer=None, liked_ids=()):
    result = dict(zip(("id", "groupId", "authorId", "authorName", "content", "createdAt"), row[:6]))
    deleted = len(row) > 7 and row[7] is not None
    result.update(parentId=row[6] if len(row) > 6 else None, deleted=deleted,
                  canDelete=not deleted and viewer == result['authorId'],
                  likes=0 if deleted else (row[8] if len(row) > 8 else 0),
                  liked=not deleted and result['id'] in liked_ids)
    if deleted:
        result.update(content='', authorName='', authorId='')
    return result


def optional_user(cur, request):
    if not request.cookies.get(COOKIE):
        return None
    try:
        return current_id(cur, request)
    except HTTPException as exc:
        if exc.status_code != 401:
            raise
        return None


@router.get("/{group_id}/comments", response_model=CommentList)
def list_comments(
    group_id: str,
    request: Request,
    response: Response,
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    code: str = Query("", max_length=6),
):
    """공개 모임은 비로그인도 조회한다. 비공개·지난 모임은 기존 접근 규칙을 따른다."""
    response.headers["Cache-Control"] = "no-store"
    with get_pool().acquire() as conn, conn.cursor() as cur:
        viewer = optional_user(cur, request)
        require_visible(cur, get_group(cur, group_id), viewer, code)
        cur.execute("SELECT COUNT(*) FROM GROUP_COMMENT WHERE GROUP_ID=:g", g=group_id)
        total = cur.fetchone()[0]
        cur.execute(
            COMMENT_SELECT + """ WHERE c.GROUP_ID=:g
            ORDER BY c.CREATED_AT, c.COMMENT_ID
            OFFSET :start_row ROWS FETCH NEXT :page_size ROWS ONLY""",
            g=group_id, start_row=offset, page_size=limit,
        )
        rows = list(cur)
        liked_ids = set()
        if viewer:
            cur.execute("SELECT l.COMMENT_ID FROM GROUP_COMMENT_LIKE l JOIN GROUP_COMMENT c ON c.COMMENT_ID=l.COMMENT_ID WHERE c.GROUP_ID=:g AND l.USER_ID=:u", g=group_id, u=viewer)
            liked_ids = {r[0] for r in cur}
        return dict(items=[serialize_comment(row, viewer, liked_ids) for row in rows], total=total, offset=offset, limit=limit)


@router.post("/{group_id}/comments", status_code=201, response_model=CommentResult)
def create_comment(
    group_id: str,
    data: CommentInput,
    request: Request,
    response: Response,
    code: str = Query("", max_length=6),
):
    """모임에 접근 가능한 모든 로그인 회원이 작성한다. 참여 여부는 제한하지 않는다."""
    write_guard(request)
    response.headers["Cache-Control"] = "no-store"
    with get_pool().acquire() as conn, conn.cursor() as cur:
        author = current_id(cur, request)
        record = lock_group(cur, group_id)
        require_visible(cur, record, author, code)
        if record['cancelled']:
            raise HTTPException(409, '취소된 모임에는 댓글을 쓸 수 없습니다.')
        if data.parentId:
            cur.execute("SELECT PARENT_COMMENT_ID,DELETED_AT FROM GROUP_COMMENT WHERE COMMENT_ID=:id AND GROUP_ID=:g FOR UPDATE", id=data.parentId, g=group_id)
            parent = cur.fetchone()
            if parent is None or parent[1] is not None:
                raise HTTPException(404, '답글을 달 댓글이 없습니다.')
            if parent[0] is not None:
                raise HTTPException(400, '답글에는 다시 답글을 달 수 없습니다.')
        comment_id = uuid.uuid4().hex
        cur.execute(
            """INSERT INTO GROUP_COMMENT (COMMENT_ID,GROUP_ID,AUTHOR_USER_ID,CONTENT,PARENT_COMMENT_ID)
            VALUES (:id,:g,:u,:content,:parent)""",
            id=comment_id, g=group_id, u=author, content=data.content, parent=data.parentId,
        )
        cur.execute(COMMENT_SELECT + " WHERE c.COMMENT_ID=:id", id=comment_id)
        comment = serialize_comment(cur.fetchone(), author)
        conn.commit()
        return {"comment": comment}


@router.delete("/{group_id}/comments/{comment_id}")
def delete_comment(group_id: str, comment_id: str, request: Request):
    """작성자 본인만 삭제한다. 모임장도 다른 사람의 댓글을 삭제할 수 없다."""
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        author = current_id(cur, request)
        cur.execute(
            "SELECT AUTHOR_USER_ID FROM GROUP_COMMENT WHERE COMMENT_ID=:id AND GROUP_ID=:g AND DELETED_AT IS NULL FOR UPDATE",
            id=comment_id, g=group_id,
        )
        row = cur.fetchone()
        if row is None:
            raise HTTPException(404, "존재하지 않는 댓글입니다.")
        if row[0] != author:
            raise HTTPException(403, "댓글 작성자만 삭제할 수 있습니다.")
        cur.execute(
            "UPDATE GROUP_COMMENT SET CONTENT='[삭제된 댓글]',DELETED_AT=SYSTIMESTAMP WHERE COMMENT_ID=:id AND GROUP_ID=:g AND AUTHOR_USER_ID=:u AND DELETED_AT IS NULL",
            id=comment_id, g=group_id, u=author,
        )
        if cur.rowcount != 1:
            raise HTTPException(404, "이미 삭제된 댓글입니다.")
        conn.commit()
        return {"status": "ok"}


def set_comment_like(group_id, comment_id, request, on, code=''):
    write_guard(request)
    with get_pool().acquire() as conn, conn.cursor() as cur:
        user = current_id(cur, request)
        require_visible(cur, lock_group(cur, group_id), user, code)
        cur.execute('SELECT COMMENT_ID FROM GROUP_COMMENT WHERE COMMENT_ID=:id AND GROUP_ID=:g AND DELETED_AT IS NULL FOR UPDATE', id=comment_id, g=group_id)
        if cur.fetchone() is None:
            raise HTTPException(404, '존재하지 않는 댓글입니다.')
        if on:
            cur.execute("""MERGE INTO GROUP_COMMENT_LIKE t USING (SELECT :id COMMENT_ID,:u USER_ID FROM dual) s
                ON(t.COMMENT_ID=s.COMMENT_ID AND t.USER_ID=s.USER_ID)
                WHEN NOT MATCHED THEN INSERT(COMMENT_ID,USER_ID) VALUES(s.COMMENT_ID,s.USER_ID)""", id=comment_id, u=user)
        else:
            cur.execute('DELETE FROM GROUP_COMMENT_LIKE WHERE COMMENT_ID=:id AND USER_ID=:u', id=comment_id, u=user)
        cur.execute(COMMENT_SELECT + ' WHERE c.COMMENT_ID=:id', id=comment_id)
        result = serialize_comment(cur.fetchone(), user, {comment_id} if on else set())
        conn.commit()
        return {'comment': result}


@router.post('/{group_id}/comments/{comment_id}/like', response_model=CommentResult)
def like_comment(group_id: str, comment_id: str, request: Request, code: str = Query("", max_length=6)):
    return set_comment_like(group_id, comment_id, request, True, code)


@router.delete('/{group_id}/comments/{comment_id}/like', response_model=CommentResult)
def unlike_comment(group_id: str, comment_id: str, request: Request, code: str = Query("", max_length=6)):
    return set_comment_like(group_id, comment_id, request, False, code)
