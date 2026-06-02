import { useState } from 'react';
import { EARTH, MARS, type PlanetConfig } from '@/entities/planet';

const TIME_MIN  = 1;
const TIME_MAX  = 86400;

const PLANETS: PlanetConfig[] = [EARTH, MARS];

type GeoState = 'idle' | 'loading' | 'error';

interface Props {
  planet:       PlanetConfig;
  timeScale:    number;
  setPlanet:    (p: PlanetConfig) => void;
  setTimeScale: (v: number) => void;
  onGeoTarget:  (lat: number, lon: number) => void;
}

export default function Controls({ planet, timeScale, setPlanet, setTimeScale, onGeoTarget }: Props) {
  const clampTime = (v: number) => Math.min(Math.max(Math.round(v), TIME_MIN), TIME_MAX);

  const [geoState, setGeoState] = useState<GeoState>('idle');

  function handleGeoClick() {
    if (!navigator.geolocation) { setGeoState('error'); return; }
    setGeoState('loading');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onGeoTarget(pos.coords.latitude, pos.coords.longitude);
        setGeoState('idle');
      },
      () => setGeoState('error'),
      { timeout: 10000 },
    );
  }

  const GEO_LABEL: Record<GeoState, string> = {
    idle:    '현재 위치',
    loading: '위치 확인 중…',
    error:   '위치 오류',
  };

  return (
    <div className="controls">
      <div className="ctrl-group">
        <label>PLANET</label>
        <select
          value={planet.name}
          onChange={(e) => setPlanet(PLANETS.find(p => p.name === e.target.value) ?? EARTH)}
        >
          {PLANETS.map(p => <option key={p.name} value={p.name}>{p.name}</option>)}
        </select>
      </div>

      <div className="ctrl-sep" />

      <div className="ctrl-group">
        <label>×TIME</label>
        <input
          type="range"
          min={TIME_MIN}
          max={TIME_MAX}
          step={1}
          value={timeScale}
          onChange={(e) => setTimeScale(clampTime(parseFloat(e.target.value)))}
        />
        <input
          type="number"
          min={TIME_MIN}
          max={TIME_MAX}
          value={timeScale}
          onChange={(e) => setTimeScale(clampTime(parseFloat(e.target.value)))}
        />
      </div>

      <div className="ctrl-sep" />

      <div className="ctrl-group">
        <button
          onClick={handleGeoClick}
          disabled={geoState === 'loading'}
        >
          {GEO_LABEL[geoState]}
        </button>
      </div>
    </div>
  );
}
