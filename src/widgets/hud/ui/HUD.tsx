import type { FrameData } from '@/widgets/simulation-canvas';
import type { PlanetConfig } from '@/entities/planet';

const NOISE_MAX = 3;

interface Props {
  frameData:     FrameData | null;
  planet:        PlanetConfig;
  noiseLevel:    number;
  setNoiseLevel: (v: number) => void;
}

function fgeo({ lat, lon }: { lat: number; lon: number }) {
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, `
       + `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
}

export default function HUD({ frameData, planet, noiseLevel, setNoiseLevel }: Props) {
  if (!planet.artificialSatellites) return null;

  const kmPerUnit = planet.radiusKm / planet.sceneRadius;
  const noiseKm   = Math.round(noiseLevel * kmPerUnit);

  const { visibleSats, distancesKm, satCount, satHex, trueGeo, estGeo, errorKm } =
    frameData ?? { visibleSats: [], distancesKm: [], satCount: 0, satHex: [], trueGeo: null, estGeo: null, errorKm: null };

  const errColor = errorKm === null
    ? '#ff4444'
    : errorKm < 50 ? '#44ff88' : errorKm < 300 ? '#ffee44' : '#ff4444';

  return (
    <div className="panel hud">
      {/* 위성 데이터 */}
      {frameData ? (
        <>
          <div className="sat-summary">
            VISIBLE: <b>{visibleSats.length}</b> / {satCount}
          </div>
          {visibleSats.slice(0, 10).map((sat, i) => (
            <div className="sat-row" key={sat.index}>
              <span className="dot" style={{ background: satHex[sat.index] }} />
              SAT-{sat.index + 1}&nbsp;&nbsp;
              <b>{distancesKm[i]?.toFixed(0)}</b> km
              <span className="elev">{sat.elevationDeg.toFixed(0)}°</span>
            </div>
          ))}
          {trueGeo && (
            <div className="error-section">
              <div className="coord-row">
                <span className="coord-label">TRUE</span>
                <span className="coord-val">{fgeo(trueGeo)}</span>
              </div>
              {estGeo && (
                <div className="coord-row">
                  <span className="coord-label">EST</span>
                  <span className="coord-val">{fgeo(estGeo)}</span>
                </div>
              )}
              <div className="error-val" style={{ color: errColor }}>
                {errorKm !== null ? `ERROR: ${errorKm.toFixed(1)} km` : 'NEED ≥4 SATELLITES'}
              </div>
            </div>
          )}
        </>
      ) : (
        <div className="sat-summary">위성 데이터 로딩 중…</div>
      )}

      {/* 노이즈 슬라이더 */}
      <div className="hud-sep" />
      <div className="hud-noise">
        <span className="hud-noise-label">NOISE</span>
        <input
          type="range"
          min={0}
          max={NOISE_MAX}
          step={0.01}
          value={noiseLevel}
          onChange={(e) => setNoiseLevel(parseFloat(e.target.value))}
        />
        <span className="hud-noise-val">{noiseKm} km</span>
      </div>

      {/* 색상 범례 */}
      <div className="hud-sep" />
      <div className="hud-legend">
        <div className="legend-item">
          <span className="legend-dot" style={{ background: '#00ff88' }} />
          실제 수신기
        </div>
        <div className="legend-item">
          <span className="legend-dot" style={{ background: '#ff3333' }} />
          삼변측량 추정
        </div>
        <div className="legend-item">
          <span className="legend-dot" style={{ background: '#ffee00', borderRadius: 0, width: 12, height: 2 }} />
          위치 오차
        </div>
      </div>
    </div>
  );
}
