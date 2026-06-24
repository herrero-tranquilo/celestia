import { orbitPhaseFromMeanLongitude } from './orbitPhase.js';
import type { PlanetConfig } from './PlanetConfig.js';

const MERCURY_ORBIT_ANGULAR_SPEED  = (2 * Math.PI) / (87.97 * 24 * 3600);   // 87.97일 공전 주기
const MERCURY_ANGULAR_SPEED        = (2 * Math.PI) / (58.646 * 24 * 3600);  // 자전: 58.646일 (항성일)
const MERCURY_MEAN_LONGITUDE_J2000 = 252.25032350; // J2000 평균 황경 (°, JPL 근사 궤도 요소)

export const MERCURY: PlanetConfig = {
  name:         'Mercury',
  radiusKm:     2439.7,
  sceneRadius:  100,
  angularSpeed: MERCURY_ANGULAR_SPEED,
  lonOffset:    0,
  axialTilt:     0.034 * Math.PI / 180,
  orbitRadiusAU:      0.387,
  orbitAngularSpeed:  MERCURY_ORBIT_ANGULAR_SPEED,
  orbitPhase:         orbitPhaseFromMeanLongitude(MERCURY_MEAN_LONGITUDE_J2000, MERCURY_ORBIT_ANGULAR_SPEED),
  modelUrl:      `${import.meta.env.BASE_URL}mercury.glb`,
  color:         0x8c8c94, // 모델 로드 전/실패 시 폴백: 회색 암석
  dotColor:      0xc9c9cf,
  defaultLat:   0,
  defaultLon:   0,
};
