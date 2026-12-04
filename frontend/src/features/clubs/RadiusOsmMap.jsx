// OpenStreetMap 타일 기반 활동 범위 미리보기 지도 (카카오맵 미사용, 슬라이더에 따라 원형 반경이 실시간으로 확대·축소)
import { useMemo } from 'react';

const TILE_SIZE = 256;
const ZOOM = 10; // 전북 생활권(3km~20km)이 한눈에 보이는 고정 줌 레벨

function latLngToWorldPx(lat, lng, z) {
  const n = 2 ** z;
  const x = ((lng + 180) / 360) * n * TILE_SIZE;
  const latRad = (lat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) *
    n *
    TILE_SIZE;
  return { x, y };
}

export default function RadiusOsmMap({ lat, lng, radiusKm = 5, label = '' }) {
  const layout = useMemo(() => {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const world = latLngToWorldPx(lat, lng, ZOOM);
    const centerTileX = Math.floor(world.x / TILE_SIZE);
    const centerTileY = Math.floor(world.y / TILE_SIZE);
    const offsetX = world.x - centerTileX * TILE_SIZE;
    const offsetY = world.y - centerTileY * TILE_SIZE;

    const tiles = [];
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        const tx = centerTileX + dx;
        const ty = centerTileY + dy;
        tiles.push({
          key: `${tx}-${ty}`,
          src: `https://tile.openstreetmap.org/${ZOOM}/${tx}/${ty}.png`,
          left: dx * TILE_SIZE - offsetX,
          top: dy * TILE_SIZE - offsetY,
        });
      }
    }

    // 실제 축척 계산: metersPerPixel = 156543.03392 * cos(lat) / 2^ZOOM
    const mpp = (156543.03392 * Math.cos((lat * Math.PI) / 180)) / (2 ** ZOOM);
    const rawDiameter = ((radiusKm * 1000) / mpp) * 2;
    const diameterPx = Math.max(46, Math.min(310, Math.round(rawDiameter)));
    return { tiles, diameterPx };
  }, [lat, lng, radiusKm]);

  if (!layout) return null;

  return (
    <div className="cl-osm-wrap" aria-label={`${label || '활동 지역'} 반경 ${radiusKm}km OpenStreetMap`}>
      <div className="cl-osm-tiles">
        {layout.tiles.map((t) => (
          <img
            key={t.key}
            src={t.src}
            alt=""
            className="cl-osm-tile"
            style={{ transform: `translate(${t.left}px, ${t.top}px)` }}
            loading="lazy"
            draggable={false}
          />
        ))}
      </div>

      {/* 슬라이더 값에 따라 부드럽게 커지고 줄어드는 반경 원 */}
      <div
        className="cl-osm-circle"
        style={{ width: layout.diameterPx, height: layout.diameterPx }}
        aria-hidden="true"
      />
      <div className="cl-osm-pin" aria-hidden="true">
        <span />
      </div>

      <span className="cl-radius-badge">
        {label ? `${label} · ` : ''}반경 {radiusKm}km
      </span>
      <span className="cl-osm-attr">© OpenStreetMap</span>
    </div>
  );
}
