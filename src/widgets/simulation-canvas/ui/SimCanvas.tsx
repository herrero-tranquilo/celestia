import { useEffect, useRef } from 'react';
import { startSimulation, type FrameData, type SimHandle } from '../model/startSimulation.js';
import type { PlanetConfig } from '@/entities/planet';

interface Props {
  planets:       PlanetConfig[];
  planet:        PlanetConfig;
  noiseLevelRef: React.RefObject<number>;
  timeScaleRef:  React.RefObject<number>;
  autoTargetRef: React.RefObject<boolean>;
  onFrameData:   (data: FrameData) => void;
  onTargetSet:   () => void;
  onSimReady?:   (handle: SimHandle) => void;
}

export default function SimCanvas({ planets, planet, noiseLevelRef, timeScaleRef, autoTargetRef, onFrameData, onTargetSet, onSimReady }: Props) {
  const canvasRef      = useRef<HTMLCanvasElement>(null);
  const simRef         = useRef<SimHandle | null>(null);
  const onFrameDataRef = useRef(onFrameData);
  const onTargetSetRef = useRef(onTargetSet);
  const onSimReadyRef  = useRef(onSimReady);
  const planetRef      = useRef(planet);

  onFrameDataRef.current = onFrameData;
  onTargetSetRef.current = onTargetSet;
  onSimReadyRef.current  = onSimReady;

  // 시뮬레이션 최초 1회 시작
  useEffect(() => {
    const canvas        = canvasRef.current!;
    const initialPlanet = planetRef.current;
    let cancelled       = false;

    startSimulation(canvas, planets, initialPlanet, {
      getNoise:      () => noiseLevelRef.current!,
      getTimeScale:  () => timeScaleRef.current!,
      getAutoTarget: () => autoTargetRef.current!,
      onFrameData:   (data) => onFrameDataRef.current(data),
      onTargetSet:   ()     => onTargetSetRef.current(),
    }).then((s) => {
      if (cancelled) { s.dispose(); return; }
      simRef.current = s;
      onSimReadyRef.current?.(s);
      // 로딩 중 행성이 바뀐 경우 반영
      if (planetRef.current.name !== initialPlanet.name) {
        s.switchPlanet(planetRef.current);
      }
    });

    return () => {
      cancelled = true;
      simRef.current?.dispose();
      simRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // 행성 변경 시 switchPlanet 호출
  useEffect(() => {
    planetRef.current = planet;
    simRef.current?.switchPlanet(planet);
  }, [planet]);

  return (
    <canvas
      ref={canvasRef}
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
    />
  );
}
