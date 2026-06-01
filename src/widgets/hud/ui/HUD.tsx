import type { FrameData } from '@/widgets/simulation-canvas';

interface Props { frameData: FrameData | null; }

function fgeo({ lat, lon }: { lat: number; lon: number }) {
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'}, `
       + `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`;
}

export default function HUD({ frameData }: Props) {
  if (!frameData) {
    return (
      <div className="panel hud">
        <div className="sat-summary">위성 데이터 로딩 중…</div>
      </div>
    );
  }

  const { visibleSats, distancesKm, satCount, satHex, trueGeo, estGeo, errorKm } = frameData;

  const errColor = errorKm === null
    ? '#ff4444'
    : errorKm < 50 ? '#44ff88' : errorKm < 300 ? '#ffee44' : '#ff4444';

  return (
    <div className="panel hud">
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
          {errorKm !== null
            ? `ERROR: ${errorKm.toFixed(1)} km`
            : 'NEED ≥4 SATELLITES'}
        </div>
      </div>
    </div>
  );
}
