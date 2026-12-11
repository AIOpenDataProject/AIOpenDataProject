export const PIN_PHOTO_MAX_EDGE = 640;
export const PIN_PHOTO_QUALITY = 0.8;

export const pinPhotoStorageKey = (owner) => 'playlist.map.pins.photo.v1:' + encodeURIComponent(owner);

export function cleanPinPhoto(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return /^data:image\/[a-z0-9.+-]+;base64,/i.test(trimmed) ? trimmed : '';
}

export function fitPhotoSize(width, height, maxEdge = PIN_PHOTO_MAX_EDGE) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return { width: 0, height: 0 };
  }
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export function compressPinPhoto(file, { maxEdge = PIN_PHOTO_MAX_EDGE, quality = PIN_PHOTO_QUALITY } = {}) {
  return new Promise((resolve, reject) => {
    if (!file) { reject(new Error('사진을 선택해 주세요.')); return; }
    const url = URL.createObjectURL(file);
    const img = new Image();
    const cleanup = () => URL.revokeObjectURL(url);
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const size = fitPhotoSize(w, h, maxEdge);
        if (!size.width || !size.height) {
          cleanup();
          reject(new Error('사진 크기를 확인할 수 없어요.'));
          return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = size.width;
        canvas.height = size.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          cleanup();
          reject(new Error('사진을 처리할 수 없어요.'));
          return;
        }
        ctx.drawImage(img, 0, 0, size.width, size.height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        cleanup();
        resolve(dataUrl);
      } catch (err) {
        cleanup();
        reject(err);
      }
    };
    img.onerror = () => {
      cleanup();
      reject(new Error('사진을 불러오지 못했어요.'));
    };
    img.src = url;
  });
}

export function isQuotaError(err) {
  if (!err) return false;
  if (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED') return true;
  if (err.code === 22 || err.code === 1014) return true;
  return /quota/i.test(String(err.message || ''));
}

export function readPinPhotos(storage, owner) {
  if (!owner || !storage) return {};
  try {
    const raw = storage.getItem(pinPhotoStorageKey(owner));
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out = {};
    for (const [id, value] of Object.entries(parsed)) {
      const cleaned = cleanPinPhoto(value);
      if (id && cleaned) out[id] = cleaned;
    }
    return out;
  } catch {
    return {};
  }
}

function persistPhotoMap(storage, owner, map) {
  const key = pinPhotoStorageKey(owner);
  if (Object.keys(map).length === 0 && typeof storage.removeItem === 'function') {
    storage.removeItem(key);
    return;
  }
  storage.setItem(key, JSON.stringify(map));
}

export function writePinPhoto(storage, owner, id, photo) {
  if (!owner || !storage || !id) return;
  const map = readPinPhotos(storage, owner);
  const cleaned = cleanPinPhoto(photo);
  if (cleaned) map[id] = cleaned;
  else delete map[id];
  persistPhotoMap(storage, owner, map);
}

export function removePinPhoto(storage, owner, id) {
  if (!owner || !storage || !id) return;
  try {
    const map = readPinPhotos(storage, owner);
    if (!(id in map)) return;
    delete map[id];
    persistPhotoMap(storage, owner, map);
  } catch {
    /* ignore */
  }
}

export function attachPinPhotos(pins, photoMap) {
  if (!Array.isArray(pins)) return [];
  if (!photoMap || typeof photoMap !== 'object') return pins;
  return pins.map((p) => {
    const photo = cleanPinPhoto(photoMap[p.id]);
    return photo ? { ...p, photo } : p;
  });
}

export function saveGuestPinWithPhotoFallback(repo, owner, value) {
  try {
    return { pins: repo.save(owner, value), photoDropped: false };
  } catch (err) {
    if (isQuotaError(err) && cleanPinPhoto(value?.photo)) {
      return { pins: repo.save(owner, { ...value, photo: '' }), photoDropped: true };
    }
    throw err;
  }
}

export function saveMemberPinPhoto(storage, owner, id, photo) {
  const cleaned = cleanPinPhoto(photo);
  if (!cleaned) {
    removePinPhoto(storage, owner, id);
    return { photo: '', photoDropped: false };
  }
  try {
    writePinPhoto(storage, owner, id, cleaned);
    return { photo: cleaned, photoDropped: false };
  } catch (err) {
    if (isQuotaError(err)) {
      removePinPhoto(storage, owner, id);
      return { photo: '', photoDropped: true };
    }
    throw err;
  }
}
