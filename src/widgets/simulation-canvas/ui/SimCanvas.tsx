import { useEffect, useRef } from 'react';
import { startSimulation, type FrameData, type SimHandle } from '../model/startSimulation.js';

interface Props {
  noiseLevelRef:  React.RefObject<number>;
  timeScaleRef:   React.RefObject<number>;
  autoTargetRef:  React.RefObject<boolean>;
  onFrameData:    (data: FrameData) => void;
  onTargetSet:    () => void;
}

export default function SimCanvas({ noiseLevelRef, timeScaleRef, autoTargetRef, onFrameData, onTargetSet }: Props) {
  const canvasRef      = useRef<HTMLCanvasElement>(null);
  const onFrameDataRef = useRef(onFrameData);
  const onTargetSetRef = useRef(onTargetSet);

  onFrameDataRef.current = onFrameData;
  onTargetSetRef.current = onTargetSet;

  useEffect(() => {
    const canvas  = canvasRef.current!;
    let sim: SimHandle | null = null;
    let cancelled = false;

    startSimulation(canvas, {
      getNoise:      () => noiseLevelRef.current!,
      getTimeScale:  () => timeScaleRef.current!,
      getAutoTarget: () => autoTargetRef.current!,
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
