import type { SatelliteOrbit } from '@/entities/satellite';

export interface SatelliteConstellation {
  fetchOrbits?: () => Promise<SatelliteOrbit[] | null>;
  makeSyntheticOrbits: () => SatelliteOrbit[];
  orbitRadiusKm: number;
}

export interface NaturalSatelliteConfig {
  name: string;
  sceneRadius: number;    // 렌더링 구체 반지름 (scene units)
  sceneOrbitR: number;    // 궤도 반지름 (scene units)
  angularSpeed: number;   // rad/s
  inclination: number;    // rad
  raan: number;           // rad
  phase: number;          // 초기 위상 rad
  color: number;          // 기본 색상 hex
}

export interface PlanetConfig {
  name: string;
  radiusKm: number;
  sceneRadius: number;
  angularSpeed: number;
  lonOffset: number;
  axialTilt: number;
  orbitRadiusAU: number;      // 태양으로부터의 공전 반지름 (AU)
  orbitAngularSpeed: number;  // 공전 각속도 (rad/s)
  orbitPhase?: number;        // 초기 공전 위상 (rad), 기본값 0
  modelUrl?: string;
  color?: number;             // 구체 폴백 색상 — 모델 로드 전/실패 시 (기본 0x1155aa)
  dotColor?: number;          // 원거리 점 표시 색상 (기본 0xffffff)
  defaultLat: number;
  defaultLon: number;
  artificialSatellites?: SatelliteConstellation;
  naturalSatellites?: NaturalSatelliteConfig[];
}
