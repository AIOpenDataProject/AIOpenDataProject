import { allComments } from './personalization.js';

const NETWORK_ERROR_MESSAGE = '인터넷 연결이 불안정해요. 잠시 후 다시 시도해 주세요.';
const SERVER_UNAVAILABLE_MESSAGE = '서버가 잠시 응답하지 않아요. 잠시 후 다시 시도해 주세요.';

// All application requests use the current site's FastAPI server and cookie session.
async function request(path, { method = 'GET', data, params } = {}) {
  const query = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') query.set(k, v); });
  let response;
  try {
    response = await fetch(path + (query.size ? `?${query}` : ''), {
      method, credentials: 'same-origin', cache: 'no-store',
      ...(data === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
    });
  } catch {
    const error = new Error(NETWORK_ERROR_MESSAGE);
    error.code = 'NETWORK';
    throw error;
  }
  let body;
  try { body = await response.json(); } catch { body = {}; }
  if (!response.ok) {
    const fallback = [502, 503, 504].includes(response.status)
      ? SERVER_UNAVAILABLE_MESSAGE
      : `요청에 실패했어요 (${response.status})`;
    const error = new Error(body?.error?.message || fallback);
    error.status = response.status;
    error.code = body?.error?.code;
    if (response.status === 401 && !['/api/auth/login', '/api/auth/signup', '/api/auth/me'].includes(path)) {
      if (typeof window !== 'undefined') window.dispatchEvent(new Event('playlist:session-expired'));
    }
    throw error;
  }
  return body;
}
const get = (path, params) => request(path, { params });
const post = (path, data = {}) => request(path, { method: 'POST', data });
const group = (id, suffix = '') => `/api/activity/groups/${encodeURIComponent(id)}${suffix}`;
export const api = {
  config: () => get('/api/config'), sports: () => get('/api/sports'),
  places: (params) => get('/api/places', params),
  place: (id, params) => get(`/api/places/${encodeURIComponent(id)}`, params),
  weather: (params) => get('/api/weather', params),
  recommendations: (params) => get('/api/recommendations', params),
  bikeRoutes: () => get('/api/bike-routes'),
  bikeRoute: (id, params) => get(`/api/bike-routes/${encodeURIComponent(id)}`, params),
  auth: {
    me: () => get('/api/auth/me'), login: (data) => post('/api/auth/login', data),
    signup: (data) => post('/api/auth/signup', data), logout: () => post('/api/auth/logout'),
    interests: (sports) => request('/api/auth/interests', { method: 'PUT', data: { sports } }),
  },
  me: {
    home: () => get('/api/me/location-preference'),
    saveHome: (data) => request('/api/me/location-preference', { method: 'PUT', data }),
    clearHome: () => request('/api/me/location-preference', { method: 'DELETE' }),
    saved: () => get('/api/me/saved-places'),
    clearSaved: () => request('/api/me/saved-places', { method: 'DELETE' }),
    write: (suffix, method, data) => request('/api/me' + suffix, { method, data }),
    markers: () => get('/api/me/markers'),
    saveMarker: (data, id) => request('/api/me/markers' + (id ? '/' + encodeURIComponent(id) : ''), { method: id ? 'PUT' : 'POST', data }),
    deleteMarker: (id) => request('/api/me/markers/' + encodeURIComponent(id), { method: 'DELETE' }),
  },
  activity: {
    state: () => get('/api/activity/state'),
    create: (data) => post('/api/activity/groups', data),
    edit: (id, data) => request(group(id), { method: 'PUT', data }),
    join: (id, code = '') => post(group(id, '/join'), { code }),
    leave: (id) => post(group(id, '/leave')),
    cancel: (id) => post(group(id, '/cancel')),
    regenerate: (id) => post(group(id, '/regenerate-code')),
    lookup: (code) => post('/api/activity/groups/lookup', { code }),
    end: (id) => post(group(id, '/end')),
    // 댓글 API (상원 담당, 07 SQL 이후). 서버가 아직 없으면 404 가 오고 화면이 '준비 중'으로 안내한다.
    comments: allComments,
    commentPage: (id, params) => get(group(id, '/comments'), params),
    addComment: (id, data, code = '') => request(group(id, '/comments'), { method: 'POST', params: { code }, data: { content: data.body, parentId: data.parentId || null } }),
    deleteComment: (id, cid) => request(group(id, `/comments/${encodeURIComponent(cid)}`), { method: 'DELETE' }),
    like: (id, cid, code = '') => request(group(id, `/comments/${encodeURIComponent(cid)}/like`), { method: 'POST', params: { code } }),
    unlike: (id, cid, code = '') => request(group(id, `/comments/${encodeURIComponent(cid)}/like`), { method: 'DELETE', params: { code } }),
  },
};

const routeCache = new Map();
export function cachedBikeRoute(routeId, { lat, lng, mode }) {
  const key = `${routeId}:${lat}:${lng}:${mode}`;
  if (!routeCache.has(key)) routeCache.set(key, api.bikeRoute(routeId, { lat, lng, mode }).catch((error) => {
    routeCache.delete(key); throw error;
  }));
  return routeCache.get(key);
}
