import { orbitPhaseFromMeanLongitude } from './orbitPhase.js';
import type { PlanetConfig } from './PlanetConfig.js';

const JUPITER_ORBIT_ANGULAR_SPEED  = (2 * Math.PI) / (4332.59 * 24 * 3600); // 4332.59일(11.86년) 공전 주기
const JUPITER_ANGULAR_SPEED        = (2 * Math.PI) / (9.925 * 3600);        // 자전: 9.925시간
const JUPITER_MEAN_LONGITUDE_J2000 = 34.39644051; // J2000 평균 황경 (°, JPL 근사 궤도 요소)

// 목성 sceneRadius=100, radiusKm=69911 → 1 scene unit = 699.11 km
const JUPITER_SCENE_PER_KM = 100 / 69911;

export const JUPITER: PlanetConfig = {
  name:         'Jupiter',
  radiusKm:     69911,
  sceneRadius:  100,
  angularSpeed: JUPITER_ANGULAR_SPEED,
  lonOffset:    0,
  axialTilt:     3.13 * Math.PI / 180,
  orbitRadiusAU:      5.204,
  orbitAngularSpeed:  JUPITER_ORBIT_ANGULAR_SPEED,
  orbitPhase:         orbitPhaseFromMeanLongitude(JUPITER_MEAN_LONGITUDE_J2000, JUPITER_ORBIT_ANGULAR_SPEED),
  modelUrl:      `${import.meta.env.BASE_URL}jupiter.glb`,
  color:         0xc8a06e, // 폴백: 갈색 줄무늬 톤
  dotColor:      0xffd9a0,
  defaultLat:   0,
  defaultLon:   0,
  naturalSatellites: [
    {
      name:         'Io',
      sceneRadius:  5,
      sceneOrbitR:  Math.round(421_700  * JUPITER_SCENE_PER_KM), // ~603
      angularSpeed: (2 * Math.PI) / (1.769 * 24 * 3600),
      inclination:  0.04 * Math.PI / 180,
      raan:         0,
      phase:        0,
      color:        0xd8c14a,
    },
    {
      name:         'Europa',
      sceneRadius:  4,
      sceneOrbitR:  Math.round(670_900  * JUPITER_SCENE_PER_KM), // ~960
      angularSpeed: (2 * Math.PI) / (3.551 * 24 * 3600),
      inclination:  0.47 * Math.PI / 180,
      raan:         0,
      phase:        Math.PI / 2,
      color:        0xcfc0aa,
    },
    {
      name:         'Ganymede',
      sceneRadius:  7,
      sceneOrbitR:  Math.round(1_070_400 * JUPITER_SCENE_PER_KM), // ~1531
      angularSpeed: (2 * Math.PI) / (7.155 * 24 * 3600),
      inclination:  0.20 * Math.PI / 180,
      raan:         0,
      phase:        Math.PI,
      color:        0x9a8c7c,
    },
    {
      name:         'Callisto',
      sceneRadius:  6,
      sceneOrbitR:  Math.round(1_882_700 * JUPITER_SCENE_PER_KM), // ~2693
      angularSpeed: (2 * Math.PI) / (16.689 * 24 * 3600),
      inclination:  0.19 * Math.PI / 180,
      raan:         0,
      phase:        3 * Math.PI / 2,
      color:        0x7a6f63,
    },
  ],
};
