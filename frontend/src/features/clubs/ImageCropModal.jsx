// 1:1 비율 대표 사진 크롭 모달 (드래그 위치 이동 + 축소/확대 슬라이더 + Canvas 320x320 출력)
import { useEffect, useRef, useState } from 'react';
import Modal from '../../components/Modal.jsx';

const BOX_SIZE = 260;
const OUT_SIZE = 320;

export default function ImageCropModal({ fileUrl, onConfirm, onClose }) {
  const [imgSize, setImgSize] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);
  const imgRef = useRef(null);

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setImgSize({ w: img.naturalWidth, h: img.naturalHeight });
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    img.src = fileUrl;
  }, [fileUrl]);

  const baseScale = imgSize ? Math.max(BOX_SIZE / imgSize.w, BOX_SIZE / imgSize.h) : 1;
  const totalScale = baseScale * zoom;
  const dispW = imgSize ? imgSize.w * totalScale : BOX_SIZE;
  const dispH = imgSize ? imgSize.h * totalScale : BOX_SIZE;

  const clampOffset = (nx, ny, nextZoom = zoom) => {
    if (!imgSize) return { x: 0, y: 0 };
    const s = baseScale * nextZoom;
    const maxX = Math.max(0, (imgSize.w * s - BOX_SIZE) / 2);
    const maxY = Math.max(0, (imgSize.h * s - BOX_SIZE) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, nx)),
      y: Math.max(-maxY, Math.min(maxY, ny)),
    };
  };

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = { startX: e.clientX, startY: e.clientY, origX: offset.x, origY: offset.y };
  };

  const onPointerMove = (e) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(clampOffset(dragRef.current.origX + dx, dragRef.current.origY + dy));
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  const handleZoom = (next) => {
    const z = Math.max(1, Math.min(3, Number(next)));
    setZoom(z);
    setOffset((prev) => clampOffset(prev.x, prev.y, z));
  };

  const applyCrop = () => {
    if (!imgRef.current || !imgSize) return;
    const canvas = document.createElement('canvas');
    canvas.width = OUT_SIZE;
    canvas.height = OUT_SIZE;
    const ctx = canvas.getContext('2d');
    const ratio = OUT_SIZE / BOX_SIZE;
    const drawW = dispW * ratio;
    const drawH = dispH * ratio;
    const drawX = (OUT_SIZE - drawW) / 2 + offset.x * ratio;
    const drawY = (OUT_SIZE - drawH) / 2 + offset.y * ratio;
    ctx.fillStyle = '#e3f1f3';
    ctx.fillRect(0, 0, OUT_SIZE, OUT_SIZE);
    ctx.drawImage(imgRef.current, drawX, drawY, drawW, drawH);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    onConfirm(dataUrl);
  };

  return (
    <Modal
      title="대표 사진 영역 선택 (1:1)"
      onClose={onClose}
      className="cl-crop-modal"
      foot={
        <div className="modal-foot cl-foot-split">
          <button type="button" className="btn-ghost" onClick={onClose}>취소</button>
          <button type="button" className="btn-primary" disabled={!imgSize} onClick={applyCrop}>이 영역으로 적용</button>
        </div>
      }
    >
      <div className="cl-crop-wrap">
        <p className="cl-crop-hint">사진을 드래그해서 위치를 맞추고, 아래 슬라이더로 확대·축소하세요.</p>
        <div
          className="cl-crop-stage"
          style={{ width: BOX_SIZE, height: BOX_SIZE }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          {imgSize && (
            <img
              src={fileUrl}
              alt="선택한 대표 사진"
              draggable={false}
              style={{
                width: dispW,
                height: dispH,
                transform: `translate(${offset.x}px, ${offset.y}px)`,
              }}
            />
          )}
          <div className="cl-crop-grid" aria-hidden="true" />
        </div>
        <div className="cl-crop-zoom">
          <button type="button" className="btn-ghost" onClick={() => handleZoom((zoom - 0.2).toFixed(2))}>−</button>
          <input
            type="range"
            min={1}
            max={3}
            step={0.05}
            value={zoom}
            className="cl-range"
            aria-label="사진 확대·축소"
            onChange={(e) => handleZoom(e.target.value)}
          />
          <button type="button" className="btn-ghost" onClick={() => handleZoom((zoom + 0.2).toFixed(2))}>+</button>
        </div>
        <span className="cl-crop-zoom-val mono">{Math.round(zoom * 100)}%</span>
      </div>
    </Modal>
  );
}
