// All application requests use the current site's FastAPI server and cookie session.
async function request(path, { method = 'GET', data, params } = {}) {
  const query = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') query.set(k, v); });
  const response = await fetch(path + (query.size ? `?${query}` : ''), {
    method, credentials: 'same-origin', cache: 'no-store',
    ...(data === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) }),
  });
  let body;
  try { body = await response.json(); } catch { body = {}; }
  if (!response.ok) {
    const error = new Error(body.error?.message || `요청에 실패했어요 (${response.status})`);
    error.status = response.status;
    error.code = body.error?.code;
    if (response.status === 401 && !['/api/auth/login', '/api/auth/signup', '/api/auth/me'].includes(path)) {
      window.dispatchEvent(new Event('playlist:session-expired'));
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
  activity: {
    state: () => get('/api/activity/state'),
    create: (data) => post('/api/activity/groups', data),
    edit: (id, data) => request(group(id), { method: 'PUT', data }),
    join: (id, code = '') => post(group(id, '/join'), { code }),
    leave: (id) => post(group(id, '/leave')),
    cancel: (id) => post(group(id, '/cancel')),
    regenerate: (id) => post(group(id, '/regenerate-code')),
    lookup: (code) => post('/api/activity/groups/lookup', { code }),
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
