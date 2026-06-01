import { useState, useRef, useCallback } from 'react';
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
  const [frameData,  setFrameData]       = useState(null);

  const noiseLevelRef = useRef(noiseLevel);
  const timeScaleRef  = useRef(timeScale);
  const autoTargetRef = useRef(autoTarget);

  const setNoiseLevel = useCallback((v) => { noiseLevelRef.current = v; setNoiseLevelState(v); }, []);
  const setTimeScale  = useCallback((v) => { timeScaleRef.current  = v; setTimeScaleState(v);  }, []);
  const setAutoTarget = useCallback((v) => { autoTargetRef.current = v; setAutoTargetState(v); }, []);

  const handleTargetSet = useCallback(() => setAutoTarget(false), [setAutoTarget]);
  const handleFrameData = useCallback((data) => setFrameData(data), []);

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
