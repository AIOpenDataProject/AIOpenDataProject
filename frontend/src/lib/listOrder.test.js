import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applySavedOrder, insertAt, mergeReorderedSubset, moveItem } from './listOrder.js';
import { createPinRepository, readPinOrder, writePinOrder } from '../features/map/pinStore.js';

const memoryStorage = () => {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
  };
};

test('moveItem moves an item without mutating the original array', () => {
  const list = ['a', 'b', 'c', 'd'];
  assert.deepEqual(moveItem(list, 0, 2), ['b', 'c', 'a', 'd']);
  assert.deepEqual(moveItem(list, 3, 1), ['a', 'd', 'b', 'c']);
  assert.deepEqual(moveItem(list, 1, 1), ['a', 'b', 'c', 'd']);
  assert.deepEqual(moveItem(list, -1, 2), ['a', 'b', 'c', 'd']);
  assert.deepEqual(list, ['a', 'b', 'c', 'd']);
});

test('mergeReorderedSubset reorders only visible items while keeping hidden items in place', () => {
  const full = ['A', 'B', 'C', 'D', 'E'];
  assert.deepEqual(mergeReorderedSubset(full, ['D', 'B']), ['A', 'D', 'C', 'B', 'E']);
  assert.deepEqual(mergeReorderedSubset(full, ['E', 'D', 'C', 'B', 'A']), ['E', 'D', 'C', 'B', 'A']);
});

test('applySavedOrder applies saved order and keeps newly added items at the front', () => {
  const items = [{ id: 'new1' }, { id: 'a' }, { id: 'b' }, { id: 'c' }];
  const ordered = applySavedOrder(items, ['c', 'a', 'removed', 'b'], (x) => x.id);
  assert.deepEqual(ordered.map((x) => x.id), ['new1', 'c', 'a', 'b']);
});

test('insertAt restores a removed item at its previous index without duplicates', () => {
  assert.deepEqual(insertAt(['a', 'c'], 'b', 1), ['a', 'b', 'c']);
  assert.deepEqual(insertAt(['a', 'b'], 'c', 99), ['a', 'b', 'c']);
  assert.deepEqual(insertAt(['a', 'b'], 'a', 0), ['a', 'b']);
});

test('pinStore persists reordered pins, restores removed pins, and stores member pin order', () => {
  const storage = memoryStorage();
  const repo = createPinRepository(storage);
  const p1 = repo.save('guest', { lat: 35.81, lng: 127.11, name: '첫째' })[0];
  const p2 = repo.save('guest', { lat: 35.82, lng: 127.12, name: '둘째' })[0];
  const p3 = repo.save('guest', { lat: 35.83, lng: 127.13, name: '셋째' })[0];
  assert.deepEqual(repo.list('guest').map((p) => p.id), [p3.id, p2.id, p1.id]);

  const reordered = repo.reorder('guest', [p1.id, p3.id]);
  assert.deepEqual(reordered.map((p) => p.id), [p1.id, p2.id, p3.id]);
  assert.deepEqual(createPinRepository(storage).list('guest').map((p) => p.id), [p1.id, p2.id, p3.id]);

  repo.remove('guest', p2.id);
  assert.deepEqual(repo.list('guest').map((p) => p.id), [p1.id, p3.id]);
  repo.restore('guest', p2, 1);
  assert.deepEqual(repo.list('guest').map((p) => p.id), [p1.id, p2.id, p3.id]);

  writePinOrder(storage, 'member1', [p2.id, p1.id]);
  assert.deepEqual(readPinOrder(storage, 'member1'), [p2.id, p1.id]);
});
