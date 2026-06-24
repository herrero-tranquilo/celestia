import { orbitPhaseFromMeanLongitude } from './orbitPhase.js';
import type { PlanetConfig } from './PlanetConfig.js';

const VENUS_ORBIT_ANGULAR_SPEED  = (2 * Math.PI) / (224.70 * 24 * 3600);    // 224.70일 공전 주기
const VENUS_ANGULAR_SPEED        = -(2 * Math.PI) / (243.025 * 24 * 3600);  // 자전: 243.025일, 역행(음수)
const VENUS_MEAN_LONGITUDE_J2000 = 181.97909950; // J2000 평균 황경 (°, JPL 근사 궤도 요소)

export const VENUS: PlanetConfig = {
  name:         'Venus',
  radiusKm:     6051.8,
  sceneRadius:  100,
  angularSpeed: VENUS_ANGULAR_SPEED,
  lonOffset:    0,
  axialTilt:     2.64 * Math.PI / 180,
  orbitRadiusAU:      0.723,
  orbitAngularSpeed:  VENUS_ORBIT_ANGULAR_SPEED,
  orbitPhase:         orbitPhaseFromMeanLongitude(VENUS_MEAN_LONGITUDE_J2000, VENUS_ORBIT_ANGULAR_SPEED),
  modelUrl:      `${import.meta.env.BASE_URL}venus.glb`,
  color:         0xd9b27c, // 폴백: 황갈색 구름
  dotColor:      0xffe9b8,
  defaultLat:   0,
  defaultLon:   0,
};
