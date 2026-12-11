import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { moveItem } from '../lib/listOrder.js';
import useBackClose from '../lib/useBackClose.js';
import useLongPress from './useLongPress.js';
import './EditableList.css';

function findScrollParent(node) {
  let el = node?.parentElement;
  while (el && el !== document.body && el !== document.documentElement) {
    const style = window.getComputedStyle(el);
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 2) {
      return el;
    }
    el = el.parentElement;
  }
  return null;
}

export function EditToggleButton({ editing, onToggle, disabled = false }) {
  return (
    <button
      type="button"
      className={`ed-toggle${editing ? ' on' : ''}`}
      aria-pressed={editing}
      disabled={disabled}
      onClick={onToggle}
    >
      {editing ? '완료' : '편집'}
    </button>
  );
}

export function DeleteActionSheet({ item, onConfirm, onClose }) {
  useBackClose(Boolean(item), onClose);
  // 길게 누른 손가락을 떼는 순간 따라오는 click 이 방금 뜬 시트의 버튼·배경에 떨어지지 않게,
  // 열린 직후 잠깐은 누름을 무시한다.
  const openedAt = useRef(0);
  useEffect(() => { if (item) openedAt.current = Date.now(); }, [item]);
  const settled = () => Date.now() - openedAt.current > 450;

  useEffect(() => {
    if (!item) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="ed-sheet-backdrop"
      role="presentation"
      onClick={() => { if (settled()) onClose(); }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div
        className="ed-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`${item.label} 삭제`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="ed-sheet-title">{item.label}</div>
        <button
          type="button"
          className="ed-sheet-btn danger"
          onClick={() => {
            if (!settled()) return;
            onConfirm();
            onClose();
          }}
        >
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v5M14 11v5" />
          </svg>
          삭제
        </button>
        <button type="button" className="ed-sheet-btn" autoFocus onClick={() => { if (settled()) onClose(); }}>
          취소
        </button>
      </div>
    </div>,
    document.body,
  );
}

function EditableRow({
  item,
  id,
  label,
  index,
  total,
  editing,
  canReorder,
  dragging,
  shiftY,
  dragDy,
  setNodeRef,
  onDelete,
  onLongPressItem,
  onHandlePointerDown,
  onHandlePointerMove,
  onHandlePointerUp,
  onHandleKeyDown,
  renderItem,
  itemClassName,
}) {
  const longPress = useLongPress(() => onLongPressItem(item, index), {
    delay: 500,
    moveTolerance: 10,
    disabled: editing,
  });

  const blockClickInEdit = useCallback((e) => {
    if (!editing) return;
    e.preventDefault();
    e.stopPropagation();
  }, [editing]);

  let style;
  if (dragging) {
    style = { transform: `translate3d(0, ${dragDy}px, 0) scale(1.01)` };
  } else if (shiftY) {
    style = { transform: `translate3d(0, ${shiftY}px, 0)` };
  }

  return (
    <div
      ref={(el) => setNodeRef(id, el)}
      data-ed-key={id}
      className={[
        'ed-item',
        editing ? 'is-editing' : '',
        dragging ? 'is-dragging' : '',
        shiftY !== null && !dragging ? 'is-shifting' : '',
        itemClassName || '',
      ].filter(Boolean).join(' ')}
      style={style}
      {...(editing ? {} : longPress)}
    >
      {editing && (
        <button
          type="button"
          className="ed-del"
          aria-label={`${label} 삭제`}
          onClick={(e) => {
            e.stopPropagation();
            onDelete(item, index);
          }}
        >
          <span className="ed-del-circle" aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path d="M2.5 6h7" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </span>
        </button>
      )}
      <div
        className="ed-content"
        onClickCapture={editing ? blockClickInEdit : undefined}
      >
        <div className={editing ? 'ed-content-inner' : undefined}>
          {renderItem(item, index, { editing })}
        </div>
      </div>
      {editing && canReorder && (
        <button
          type="button"
          className="ed-handle"
          data-ed-handle={id}
          aria-label={`${label} 순서 변경`}
          aria-roledescription="순서 변경 손잡이"
          title="끌거나 위아래 방향키로 순서 변경"
          disabled={total < 2}
          onTouchStart={(e) => e.stopPropagation()}
          onTouchEnd={(e) => e.stopPropagation()}
          onPointerDown={(e) => onHandlePointerDown(e, index)}
          onPointerMove={onHandlePointerMove}
          onPointerUp={onHandlePointerUp}
          onPointerCancel={onHandlePointerUp}
          onKeyDown={(e) => onHandleKeyDown(e, index, id)}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M5 7h14M5 12h14M5 17h14" />
          </svg>
        </button>
      )}
    </div>
  );
}

export default function EditableList({
  items,
  getKey,
  getLabel,
  editing = false,
  onReorder,
  onDelete,
  renderItem,
  className = '',
  itemClassName = '',
  ariaLabel,
}) {
  const listRef = useRef(null);
  const nodeRefs = useRef(new Map());
  const dragRef = useRef(null);
  const [dragState, setDragState] = useState(null); // { id, fromIndex, toIndex, dy, step }
  const [menuTarget, setMenuTarget] = useState(null); // { item, index, label }
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const setNodeRef = useCallback((id, el) => {
    if (el) nodeRefs.current.set(id, el);
    else nodeRefs.current.delete(id);
  }, []);

  useEffect(() => {
    if (!editing) {
      dragRef.current = null;
      setDragState(null);
    }
  }, [editing]);

  const onHandlePointerDown = useCallback((e, fromIndex) => {
    if (!editing || !onReorder || itemsRef.current.length < 2) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const currentItems = itemsRef.current;
    const rects = currentItems.map((it) => {
      const id = getKey(it);
      const el = nodeRefs.current.get(id);
      const r = el?.getBoundingClientRect();
      return r
        ? { id, top: r.top, height: r.height, mid: r.top + r.height / 2 }
        : { id, top: 0, height: 0, mid: 0 };
    });

    const cur = rects[fromIndex];
    if (!cur || !cur.height) return;

    let step = cur.height;
    if (fromIndex + 1 < rects.length && rects[fromIndex + 1].top > cur.top) {
      step = rects[fromIndex + 1].top - cur.top;
    } else if (fromIndex - 1 >= 0 && cur.top > rects[fromIndex - 1].top) {
      step = cur.top - rects[fromIndex - 1].top;
    }

    const scrollEl = findScrollParent(listRef.current);
    const startScrollTop = scrollEl ? scrollEl.scrollTop : 0;

    try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }

    const session = {
      id: cur.id,
      pointerId: e.pointerId,
      fromIndex,
      toIndex: fromIndex,
      startY: e.clientY,
      startScrollTop,
      scrollEl,
      rects,
      step,
      dy: 0,
    };
    dragRef.current = session;
    setDragState({ id: cur.id, fromIndex, toIndex: fromIndex, dy: 0, step });
  }, [editing, onReorder, getKey]);

  const onHandlePointerMove = useCallback((e) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();

    // 스크롤 영역 가장자리에 닿으면 천천히 스크롤
    if (d.scrollEl) {
      const sr = d.scrollEl.getBoundingClientRect();
      const edge = 44;
      if (e.clientY < sr.top + edge) d.scrollEl.scrollTop -= 8;
      else if (e.clientY > sr.bottom - edge) d.scrollEl.scrollTop += 8;
    }

    const scrollDelta = d.scrollEl ? d.scrollEl.scrollTop - d.startScrollTop : 0;
    const dy = (e.clientY - d.startY) + scrollDelta;
    const dragCenter = d.rects[d.fromIndex].mid + dy;

    let nextIndex = d.fromIndex;
    if (dy > 0) {
      for (let i = d.fromIndex + 1; i < d.rects.length; i += 1) {
        if (dragCenter > d.rects[i].mid) nextIndex = i;
        else break;
      }
    } else if (dy < 0) {
      for (let i = d.fromIndex - 1; i >= 0; i -= 1) {
        if (dragCenter < d.rects[i].mid) nextIndex = i;
        else break;
      }
    }

    d.dy = dy;
    d.toIndex = nextIndex;
    setDragState({ id: d.id, fromIndex: d.fromIndex, toIndex: nextIndex, dy, step: d.step });
  }, []);

  const onHandlePointerUp = useCallback((e) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
    dragRef.current = null;
    setDragState(null);

    if (e.type !== 'pointercancel' && d.toIndex !== d.fromIndex && onReorder) {
      const ids = itemsRef.current.map(getKey);
      onReorder(moveItem(ids, d.fromIndex, d.toIndex));
    }
  }, [onReorder, getKey]);

  const onHandleKeyDown = useCallback((e, index, id) => {
    if (!editing || !onReorder) return;
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    const delta = e.key === 'ArrowUp' ? -1 : 1;
    const nextIndex = index + delta;
    if (nextIndex < 0 || nextIndex >= itemsRef.current.length) return;
    e.preventDefault();
    e.stopPropagation();
    const ids = itemsRef.current.map(getKey);
    onReorder(moveItem(ids, index, nextIndex));
    requestAnimationFrame(() => {
      listRef.current?.querySelector(`[data-ed-handle="${CSS.escape(id)}"]`)?.focus();
    });
  }, [editing, onReorder, getKey]);

  const handleLongPressItem = useCallback((item, index) => {
    setMenuTarget({ item, index, label: getLabel(item) });
  }, [getLabel]);

  if (!items.length) return null;

  return (
    <>
      <div
        ref={listRef}
        className={`ed-list${editing ? ' is-editing' : ''}${dragState ? ' is-reordering' : ''}${className ? ` ${className}` : ''}`}
        aria-label={ariaLabel}
      >
        {items.map((item, index) => {
          const id = getKey(item);
          const label = getLabel(item);
          const isDragging = dragState?.id === id;
          let shiftY = null;
          if (dragState && !isDragging) {
            if (dragState.fromIndex < dragState.toIndex && index > dragState.fromIndex && index <= dragState.toIndex) {
              shiftY = -dragState.step;
            } else if (dragState.fromIndex > dragState.toIndex && index >= dragState.toIndex && index < dragState.fromIndex) {
              shiftY = dragState.step;
            } else {
              shiftY = 0;
            }
          }

          return (
            <EditableRow
              key={id}
              item={item}
              id={id}
              label={label}
              index={index}
              total={items.length}
              editing={editing}
              canReorder={Boolean(onReorder)}
              dragging={isDragging}
              shiftY={shiftY}
              dragDy={isDragging ? dragState.dy : 0}
              setNodeRef={setNodeRef}
              onDelete={onDelete}
              onLongPressItem={handleLongPressItem}
              onHandlePointerDown={onHandlePointerDown}
              onHandlePointerMove={onHandlePointerMove}
              onHandlePointerUp={onHandlePointerUp}
              onHandleKeyDown={onHandleKeyDown}
              renderItem={renderItem}
              itemClassName={itemClassName}
            />
          );
        })}
      </div>

      <DeleteActionSheet
        item={menuTarget}
        onConfirm={() => {
          if (menuTarget) onDelete(menuTarget.item, menuTarget.index);
        }}
        onClose={() => setMenuTarget(null)}
      />
    </>
  );
}
