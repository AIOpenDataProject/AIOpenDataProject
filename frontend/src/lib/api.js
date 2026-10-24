// 서버 API 호출 모음. 주소는 모두 /api 로 시작한다.

async function get(path, params = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') query.set(key, value);
  }
  const res = await fetch(`${path}?${query}`);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error?.message || `요청 실패 (${res.status})`);
  return body;
}

export const api = {
  config: () => get('/api/config'),
  sports: () => get('/api/sports'),
  places: (params) => get('/api/places', params),
  place: (id, params) => get(`/api/places/${encodeURIComponent(id)}`, params),
  weather: (params) => get('/api/weather', params),
  recommendations: (params) => get('/api/recommendations', params),
  bikeRoutes: () => get('/api/bike-routes'),
  bikeRoute: (id, params) => get(`/api/bike-routes/${encodeURIComponent(id)}`, params),
};

// 자전거 코스 상세는 같은 조건이면 다시 부르지 않음 (지도 점선·상세 화면이 같이 씀)
const routeCache = new Map();
export function cachedBikeRoute(routeId, { lat, lng, mode }) {
  const key = `${routeId}:${lat}:${lng}:${mode}`;
  if (!routeCache.has(key)) {
    routeCache.set(key, api.bikeRoute(routeId, { lat, lng, mode }).catch((e) => {
      routeCache.delete(key);
      throw e;
    }));
  }
  return routeCache.get(key);
}
