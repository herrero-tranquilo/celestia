import { useEffect, useRef } from 'react';
import { startSimulation, type FrameData, type SimHandle } from '../model/startSimulation.js';
import type { PlanetConfig } from '@/entities/planet';

interface Props {
  planet:         PlanetConfig;
  noiseLevelRef:  React.RefObject<number>;
  timeScaleRef:   React.RefObject<number>;
  autoTargetRef:  React.RefObject<boolean>;
  onFrameData:    (data: FrameData) => void;
  onTargetSet:    () => void;
  onSimReady?:    (handle: SimHandle) => void;
}

export default function SimCanvas({ planet, noiseLevelRef, timeScaleRef, autoTargetRef, onFrameData, onTargetSet, onSimReady }: Props) {
  const canvasRef      = useRef<HTMLCanvasElement>(null);
  const onFrameDataRef = useRef(onFrameData);
  const onTargetSetRef = useRef(onTargetSet);
  const onSimReadyRef  = useRef(onSimReady);

  onFrameDataRef.current = onFrameData;
  onTargetSetRef.current = onTargetSet;
  onSimReadyRef.current  = onSimReady;

  useEffect(() => {
    const canvas  = canvasRef.current!;
    let sim: SimHandle | null = null;
    let cancelled = false;

    startSimulation(canvas, planet, {
      getNoise:      () => noiseLevelRef.current!,
      getTimeScale:  () => timeScaleRef.current!,
      getAutoTarget: () => autoTargetRef.current!,
      onFrameData:   (data) => onFrameDataRef.current(data),
      onTargetSet:   ()     => onTargetSetRef.current(),
    }).then((s) => {
      if (cancelled) s.dispose();
      else { sim = s; onSimReadyRef.current?.(s); }
    });

    return () => {
      cancelled = true;
      sim?.dispose();
    };
  }, [planet]); // planet이 바뀌면 시뮬레이션 재시작

  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
    />
  );
}
