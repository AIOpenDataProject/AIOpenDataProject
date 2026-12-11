import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanPins, upsertPin } from './logic.js';
import { createPinRepository } from './pinStore.js';
import {
  attachPinPhotos,
  cleanPinPhoto,
  fitPhotoSize,
  isQuotaError,
  pinPhotoStorageKey,
  readPinPhotos,
  removePinPhoto,
  saveGuestPinWithPhotoFallback,
  saveMemberPinPhoto,
  writePinPhoto,
} from './pinPhoto.js';

const SAMPLE_IMG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const SAMPLE_IMG_2 = 'data:image/png;base64,iVBORw0KGgo=';
const POINT = { lat: 35.8203, lng: 127.1088, name: '덕진공원', memo: '산책로 입구' };

const memory = () => {
  const rows = new Map();
  return {
    getItem: (k) => (rows.has(k) ? rows.get(k) : null),
    setItem: (k, v) => rows.set(k, v),
    removeItem: (k) => rows.delete(k),
    has: (k) => rows.has(k),
  };
};

const quotaError = () => {
  const err = new Error('Storage quota exceeded');
  err.name = 'QuotaExceededError';
  return err;
};

test('긴 변 640px 기준으로 비율을 유지해 축소하고 작은 사진은 키우지 않는다', () => {
  assert.deepEqual(fitPhotoSize(1280, 960), { width: 640, height: 480 });
  assert.deepEqual(fitPhotoSize(900, 1800), { width: 320, height: 640 });
  assert.deepEqual(fitPhotoSize(400, 300), { width: 400, height: 300 });
  assert.deepEqual(fitPhotoSize(0, 100), { width: 0, height: 0 });
  assert.deepEqual(fitPhotoSize(NaN, 100), { width: 0, height: 0 });
});

test('사진 dataURL 형식만 허용하고 잘못된 값은 무시한다', () => {
  assert.equal(cleanPinPhoto(SAMPLE_IMG), SAMPLE_IMG);
  assert.equal(cleanPinPhoto('  ' + SAMPLE_IMG_2 + '  '), SAMPLE_IMG_2);
  assert.equal(cleanPinPhoto('javascript:alert(1)'), '');
  assert.equal(cleanPinPhoto('https://example.com/a.jpg'), '');
  assert.equal(cleanPinPhoto(''), '');
  assert.equal(cleanPinPhoto(null), '');
});

test('손님 핀은 photo 필드를 저장·수정·삭제하고 복원 시에도 유지한다', () => {
  const storage = memory();
  const repo = createPinRepository(storage);

  const saved = repo.save('guest', { ...POINT, photo: SAMPLE_IMG });
  assert.equal(saved[0].photo, SAMPLE_IMG);
  assert.equal(repo.list('guest')[0].photo, SAMPLE_IMG);

  // photo 키를 생략한 수정은 기존 사진을 유지
  const renamed = repo.save('guest', { ...POINT, id: saved[0].id, name: '덕진공원 동문' });
  assert.equal(renamed[0].photo, SAMPLE_IMG);

  // photo를 빈 문자열로 넘기면 사진 제거
  const cleared = repo.save('guest', { ...POINT, id: saved[0].id, name: '덕진공원 동문', photo: '' });
  assert.equal('photo' in cleared[0], false);

  // restore 시 사진 포함 핀 복원
  repo.remove('guest', saved[0].id);
  const restored = repo.restore('guest', { ...saved[0], photo: SAMPLE_IMG_2 }, 0);
  assert.equal(restored[0].photo, SAMPLE_IMG_2);

  // cleanPins는 잘못된 photo 값을 제거
  const cleaned = cleanPins([{ ...saved[0], photo: 'not-a-data-url' }]);
  assert.equal('photo' in cleaned[0], false);
  assert.equal(upsertPin([], { ...POINT, photo: SAMPLE_IMG })[0].photo, SAMPLE_IMG);
});

test('회원 사진 저장소는 사용자별로 분리되고 삭제 시 함께 제거된다', () => {
  const storage = memory();
  writePinPhoto(storage, 'user-1', 'm1', SAMPLE_IMG);
  writePinPhoto(storage, 'user-2', 'm1', SAMPLE_IMG_2);

  assert.deepEqual(readPinPhotos(storage, 'user-1'), { m1: SAMPLE_IMG });
  assert.deepEqual(readPinPhotos(storage, 'user-2'), { m1: SAMPLE_IMG_2 });

  const attached = attachPinPhotos(
    [{ id: 'm1', name: 'A' }, { id: 'm2', name: 'B' }],
    readPinPhotos(storage, 'user-1'),
  );
  assert.equal(attached[0].photo, SAMPLE_IMG);
  assert.equal('photo' in attached[1], false);

  removePinPhoto(storage, 'user-1', 'm1');
  assert.deepEqual(readPinPhotos(storage, 'user-1'), {});
  assert.equal(storage.has(pinPhotoStorageKey('user-1')), false);
  assert.deepEqual(readPinPhotos(storage, 'user-2'), { m1: SAMPLE_IMG_2 });
});

test('손상된 회원 사진 저장 데이터는 안전하게 빈 맵으로 처리한다', () => {
  const broken = { getItem: () => '{broken' };
  assert.deepEqual(readPinPhotos(broken, 'user-1'), {});
});

test('손님 저장 용량 초과 시 사진 없이 저장하고 photoDropped를 알린다', () => {
  const base = memory();
  const limited = {
    getItem: (k) => base.getItem(k),
    setItem: (k, v) => {
      if (v.includes('data:image/')) throw quotaError();
      base.setItem(k, v);
    },
  };
  const repo = createPinRepository(limited);
  const res = saveGuestPinWithPhotoFallback(repo, 'guest', { ...POINT, photo: SAMPLE_IMG });
  assert.equal(res.photoDropped, true);
  assert.equal(res.pins.length, 1);
  assert.equal('photo' in res.pins[0], false);
  assert.equal(repo.list('guest')[0].name, POINT.name);

  // 사진이 없는데도 용량 초과이면 그대로 오류를 던진다
  const alwaysFull = { getItem: () => null, setItem: () => { throw quotaError(); } };
  assert.throws(() => saveGuestPinWithPhotoFallback(createPinRepository(alwaysFull), 'guest', POINT), /quota/i);
  assert.equal(isQuotaError(quotaError()), true);
});

test('회원 사진 저장 용량 초과 시 기존 사진을 지우고 사진 없이 저장한다', () => {
  const base = memory();
  writePinPhoto(base, 'user-1', 'm1', SAMPLE_IMG);
  const fullOnWrite = {
    getItem: (k) => base.getItem(k),
    setItem: (k, v) => {
      if (v.includes(SAMPLE_IMG_2)) throw quotaError();
      base.setItem(k, v);
    },
    removeItem: (k) => base.removeItem(k),
  };

  const res = saveMemberPinPhoto(fullOnWrite, 'user-1', 'm1', SAMPLE_IMG_2);
  assert.deepEqual(res, { photo: '', photoDropped: true });
  assert.deepEqual(readPinPhotos(base, 'user-1'), {});
});
