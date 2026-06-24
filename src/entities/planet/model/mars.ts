import { orbitPhaseFromMeanLongitude } from './orbitPhase.js';
import type { PlanetConfig } from './PlanetConfig.js';

const MARS_ORBIT_ANGULAR_SPEED = (2 * Math.PI) / (686.97 * 24 * 3600); // 686.97일 공전 주기
const MARS_MEAN_LONGITUDE_J2000 = -4.55343205; // J2000 평균 황경 (°, JPL 근사 궤도 요소)
const MARS_ANGULAR_SPEED       = (2 * Math.PI) / 88642;                // 자전: 24h 37m 22s
const PHOBOS_ANGULAR_SPEED = (2 * Math.PI) / (7.65  * 3600);    // 7.65h 공전 주기
const DEIMOS_ANGULAR_SPEED = (2 * Math.PI) / (30.3  * 3600);    // 30.3h 공전 주기

// 화성 sceneRadius=100, radiusKm=3389.5 → 1 scene unit = 33.895 km
const MARS_SCENE_PER_KM = 100 / 3389.5;

export const MARS: PlanetConfig = {
  name:         'Mars',
  radiusKm:     3389.5,
  sceneRadius:  100,
  angularSpeed: MARS_ANGULAR_SPEED,
  lonOffset:    0,
  axialTilt:     25.19 * Math.PI / 180,
  orbitRadiusAU:      1.524,
  orbitAngularSpeed:  MARS_ORBIT_ANGULAR_SPEED,
  orbitPhase:         orbitPhaseFromMeanLongitude(MARS_MEAN_LONGITUDE_J2000, MARS_ORBIT_ANGULAR_SPEED),
  modelUrl:      `${import.meta.env.BASE_URL}mars.glb`,
  dotColor:      0xff9d6f, // 붉은 점
  defaultLat:   0,
  defaultLon:   0,
  naturalSatellites: [
    {
      name:         'Phobos',
      sceneRadius:  3,
      sceneOrbitR:  Math.round(9376  * MARS_SCENE_PER_KM),  // ~277
      angularSpeed: PHOBOS_ANGULAR_SPEED,
      inclination:  1.08 * Math.PI / 180,
      raan:         0,
      phase:        0,
      color:        0x8b7355,
    },
    {
      name:         'Deimos',
      sceneRadius:  2,
      sceneOrbitR:  Math.round(23463 * MARS_SCENE_PER_KM),  // ~692
      angularSpeed: DEIMOS_ANGULAR_SPEED,
      inclination:  1.79 * Math.PI / 180,
      raan:         0,
      phase:        Math.PI,
      color:        0x9e8e75,
    },
  ],
};
