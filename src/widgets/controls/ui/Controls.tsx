import { EARTH_RADIUS_KM } from '@/shared/config/constants.js';

const KM_PER_UNIT = EARTH_RADIUS_KM / 100;
const NOISE_MAX   = 3;
const TIME_MIN    = 1;
const TIME_MAX    = 86400;

interface Props {
  noiseLevel:    number;
  timeScale:     number;
  autoTarget:    boolean;
  setNoiseLevel: (v: number) => void;
  setTimeScale:  (v: number) => void;
  setAutoTarget: (v: boolean) => void;
}

export default function Controls({ noiseLevel, timeScale, autoTarget, setNoiseLevel, setTimeScale, setAutoTarget }: Props) {
  const noiseKm   = Math.round(noiseLevel * KM_PER_UNIT);
  const clampTime = (v: number) => Math.min(Math.max(Math.round(v), TIME_MIN), TIME_MAX);

  return (
    <div className="controls">
      <div className="ctrl-group">
        <label>NOISE</label>
        <input
          type="range"
          min={0}
          max={NOISE_MAX}
          step={0.01}
          value={noiseLevel}
          onChange={(e) => setNoiseLevel(parseFloat(e.target.value))}
        />
        <span>{noiseKm} km</span>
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
        <input
          type="checkbox"
          id="auto-target"
          checked={autoTarget}
          onChange={(e) => setAutoTarget(e.target.checked)}
        />
        <label htmlFor="auto-target" style={{ cursor: 'pointer', pointerEvents: 'auto' }}>
          AUTO TARGET
        </label>
      </div>
    </div>
  );
}
