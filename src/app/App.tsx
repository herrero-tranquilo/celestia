import { useState, useRef, useCallback, type MutableRefObject } from 'react';
import type { FrameData } from '@/widgets/simulation-canvas';
import SimCanvas from '@/widgets/simulation-canvas';
import HUD from '@/widgets/hud';
import Controls from '@/widgets/controls';
import TitleBadge from '@/widgets/title-badge';
import Legend from '@/widgets/legend';
import './App.css';

export default function App() {
  const [noiseLevel, setNoiseLevelState] = useState(0);
  const [timeScale,  setTimeScaleState]  = useState(1);
  const [autoTarget, setAutoTargetState] = useState(true);
  const [frameData,  setFrameData]       = useState<FrameData | null>(null);

  const noiseLevelRef = useRef(noiseLevel) as MutableRefObject<number>;
  const timeScaleRef  = useRef(timeScale)  as MutableRefObject<number>;
  const autoTargetRef = useRef(autoTarget) as MutableRefObject<boolean>;

  const setNoiseLevel = useCallback((v: number)  => { noiseLevelRef.current = v; setNoiseLevelState(v); }, []);
  const setTimeScale  = useCallback((v: number)  => { timeScaleRef.current  = v; setTimeScaleState(v);  }, []);
  const setAutoTarget = useCallback((v: boolean) => { autoTargetRef.current = v; setAutoTargetState(v); }, []);

  const handleTargetSet = useCallback(() => setAutoTarget(false), [setAutoTarget]);
  const handleFrameData = useCallback((data: FrameData) => setFrameData(data), []);

  return (
    <div className="app">
      <SimCanvas
        noiseLevelRef={noiseLevelRef}
        timeScaleRef={timeScaleRef}
        autoTargetRef={autoTargetRef}
        onFrameData={handleFrameData}
        onTargetSet={handleTargetSet}
      />
      <TitleBadge frameData={frameData} />
      <HUD frameData={frameData} />
      <Controls
        noiseLevel={noiseLevel}
        timeScale={timeScale}
        autoTarget={autoTarget}
        setNoiseLevel={setNoiseLevel}
        setTimeScale={setTimeScale}
        setAutoTarget={setAutoTarget}
      />
      <Legend />
    </div>
  );
}
