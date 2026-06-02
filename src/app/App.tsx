import { useState, useRef, useCallback, type MutableRefObject } from 'react';
import type { FrameData, SimHandle } from '@/widgets/simulation-canvas';
import SimCanvas from '@/widgets/simulation-canvas';
import { EARTH, MARS } from '@/entities/planet';
import type { PlanetConfig } from '@/entities/planet';

const ALL_PLANETS: PlanetConfig[] = [EARTH, MARS];
import HUD from '@/widgets/hud';
import Controls from '@/widgets/controls';
import TitleBadge from '@/widgets/title-badge';
import Legend from '@/widgets/legend';
import FullscreenBtn from '@/widgets/fullscreen-btn';
import './App.css';

export default function App() {
  const [planet,     setPlanet]          = useState<PlanetConfig>(EARTH);
  const [noiseLevel, setNoiseLevelState] = useState(0);
  const [timeScale,  setTimeScaleState]  = useState(1);
  const [autoTarget, setAutoTargetState] = useState(true);
  const [frameData,  setFrameData]       = useState<FrameData | null>(null);

  const noiseLevelRef  = useRef(noiseLevel) as MutableRefObject<number>;
  const timeScaleRef   = useRef(timeScale)  as MutableRefObject<number>;
  const autoTargetRef  = useRef(autoTarget) as MutableRefObject<boolean>;
  const simHandleRef   = useRef<SimHandle | null>(null);

  const setNoiseLevel = useCallback((v: number)  => { noiseLevelRef.current = v; setNoiseLevelState(v); }, []);
  const setTimeScale  = useCallback((v: number)  => { timeScaleRef.current  = v; setTimeScaleState(v);  }, []);
  const setAutoTarget = useCallback((v: boolean) => { autoTargetRef.current = v; setAutoTargetState(v); }, []);

  const handleTargetSet = useCallback(() => setAutoTarget(false), [setAutoTarget]);
  const handleFrameData = useCallback((data: FrameData) => setFrameData(data), []);
  const handleSimReady  = useCallback((handle: SimHandle) => { simHandleRef.current = handle; }, []);
  const handleGeoTarget = useCallback((lat: number, lon: number) => {
    simHandleRef.current?.setGeoTarget(lat, lon);
    setAutoTarget(false);
  }, [setAutoTarget]);

  return (
    <div className="app">
      <SimCanvas
        planets={ALL_PLANETS}
        planet={planet}
        noiseLevelRef={noiseLevelRef}
        timeScaleRef={timeScaleRef}
        autoTargetRef={autoTargetRef}
        onFrameData={handleFrameData}
        onTargetSet={handleTargetSet}
        onSimReady={handleSimReady}
      />
      <TitleBadge frameData={frameData} />
      <HUD frameData={frameData} />
      <Controls
        planet={planet}
        noiseLevel={noiseLevel}
        timeScale={timeScale}
        setPlanet={setPlanet}
        setNoiseLevel={setNoiseLevel}
        setTimeScale={setTimeScale}
        onGeoTarget={handleGeoTarget}
      />
      <Legend />
      <FullscreenBtn />
    </div>
  );
}
