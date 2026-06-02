import { makeSyntheticOrbits } from './makeSyntheticOrbits.js';
import type { PlanetConfig } from './PlanetConfig.js';

const MARS_RADIUS_KM      = 3389.5;
const MARS_ROTATION_S     = 88642;                                       // 24h 37m 22s
const MARS_ANGULAR_SPEED  = (2 * Math.PI) / MARS_ROTATION_S;
const MARS_ORBIT_RADIUS_KM = 14140;                                      // GPS 비율 스케일
const MARS_SAT_PERIOD_S   = 51038;                                       // 케플러 법칙 근사
const MARS_SAT_SPEED      = (2 * Math.PI) / MARS_SAT_PERIOD_S;

export const MARS: PlanetConfig = {
  name:         'Mars',
  radiusKm:     MARS_RADIUS_KM,
  sceneRadius:  100,
  angularSpeed: MARS_ANGULAR_SPEED,
  lonOffset:    0,
  axialTilt:    25.19 * Math.PI / 180,
  modelUrl:     '/mars.glb',
  defaultLat:   0,
  defaultLon:   0,
  constellation: {
    makeSyntheticOrbits: () => makeSyntheticOrbits({
      planeCount:     6,
      satsPerPlane:   4,
      inclinationDeg: 55,
      angularSpeed:   MARS_SAT_SPEED,
    }),
    orbitRadiusKm: MARS_ORBIT_RADIUS_KM,
  },
};
