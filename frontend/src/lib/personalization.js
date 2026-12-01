import { api } from './api.js';

export function homeFromServer(location) {
  if (!location) return null;
  if (location.kind === 'gps') return { kind: 'gps' };
  const label = location.name;
  return { kind: 'fixed', id: 'muni:' + label.replace(/ 중심$/, ''), label, lat: location.lat, lng: location.lng };
}
export const homeToServer = (home) => home.kind === 'gps' ? { kind: 'gps' }
  : { kind: 'fixed', name: home.label, lat: home.lat, lng: home.lng };

export function savedTarget(key) {
  const match = /^([^:]+):([^:]+)$/.exec(key);
  if (!match) throw new Error('저장할 장소를 확인해 주세요.');
  const [, place, sport] = match;
  const route = /^ROUTE_(\d+)$/.exec(place);
  return route ? '/saved-routes/' + route[1] : '/saved-places/' + encodeURIComponent(place) + '/' + encodeURIComponent(sport);
}
export const setSaved = (key, on) => api.me.write(savedTarget(key), on ? 'PUT' : 'DELETE');

// UI boundary: the existing thread view consumes body/name, while the public
// API retains its documented content/authorName fields for other clients.
export const commentForView = (c) => ({ ...c, body: c.content, name: c.authorName, userId: c.authorId, isPublic: true });
export async function allComments(id, code = '') {
  const items = [];
  let offset = 0;
  while (true) {
    const page = await api.activity.commentPage(id, { offset, limit: 100, code });
    items.push(...page.items);
    offset += page.items.length;
    if (!page.items.length || offset >= page.total) break;
  }
  return { comments: items.map(commentForView) };
}
