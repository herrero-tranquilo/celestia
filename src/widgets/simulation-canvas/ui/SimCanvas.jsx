import { useEffect, useRef } from 'react';
import { startSimulation } from '../model/startSimulation.js';

export default function SimCanvas({ noiseLevelRef, timeScaleRef, autoTargetRef, onFrameData, onTargetSet }) {
  const canvasRef      = useRef(null);
  const onFrameDataRef = useRef(onFrameData);
  const onTargetSetRef = useRef(onTargetSet);

  onFrameDataRef.current = onFrameData;
  onTargetSetRef.current = onTargetSet;

  useEffect(() => {
    const canvas    = canvasRef.current;
    let sim         = null;
    let cancelled   = false;

    startSimulation(canvas, {
      getNoise:      () => noiseLevelRef.current,
      getTimeScale:  () => timeScaleRef.current,
      getAutoTarget: () => autoTargetRef.current,
      onFrameData:   (data) => onFrameDataRef.current(data),
      onTargetSet:   ()     => onTargetSetRef.current(),
    }).then((s) => {
      if (cancelled) s.dispose();
      else sim = s;
    });

    return () => {
      cancelled = true;
      sim?.dispose();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
    />
  );
}
