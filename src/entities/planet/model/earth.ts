import {
  EARTH_RADIUS_KM,
  EARTH_ANGULAR_SPEED,
  GPS_ORBIT_RADIUS_KM,
  GPS_ANGULAR_SPEED,
  GPS_INCLINATION_DEG,
  GPS_PLANE_COUNT,
  GPS_SATS_PER_PLANE,
} from '@/shared/config/constants.js';
import { fetchGpsOrbits } from '@/entities/satellite';
import { makeSyntheticOrbits } from './makeSyntheticOrbits.js';
import { orbitPhaseFromMeanLongitude } from './orbitPhase.js';
import type { PlanetConfig } from './PlanetConfig.js';

const EARTH_ORBIT_ANGULAR_SPEED  = (2 * Math.PI) / (365.25 * 24 * 3600); // 365.25일 공전 주기
const EARTH_MEAN_LONGITUDE_J2000 = 100.46457166; // J2000 평균 황경 (°, JPL 근사 궤도 요소)
const MOON_ANGULAR_SPEED        = (2 * Math.PI) / (27.32  * 24 * 3600); // 27.32일 공전 주기

export const EARTH: PlanetConfig = {
  name:         'Earth',
  radiusKm:     EARTH_RADIUS_KM,
  sceneRadius:  100,
  angularSpeed: EARTH_ANGULAR_SPEED,
  lonOffset:    92.44,
  axialTilt:     23.44 * Math.PI / 180,
  orbitRadiusAU:      1.0,
  orbitAngularSpeed:  EARTH_ORBIT_ANGULAR_SPEED,
  orbitPhase:         orbitPhaseFromMeanLongitude(EARTH_MEAN_LONGITUDE_J2000, EARTH_ORBIT_ANGULAR_SPEED),
  modelUrl:      `${import.meta.env.BASE_URL}earth.glb`,
  dotColor:      0x9ecfff, // 창백한 푸른 점
  defaultLat:   37.57,
  defaultLon:   126.98,
  artificialSatellites: {
    fetchOrbits: fetchGpsOrbits,
    makeSyntheticOrbits: () => makeSyntheticOrbits({
      planeCount:     GPS_PLANE_COUNT,
      satsPerPlane:   GPS_SATS_PER_PLANE,
      inclinationDeg: GPS_INCLINATION_DEG,
      angularSpeed:   GPS_ANGULAR_SPEED,
    }),
    orbitRadiusKm: GPS_ORBIT_RADIUS_KM,
  },
  naturalSatellites: [
    {
      name:         'Moon',
      sceneRadius:  14,
      sceneOrbitR:  430,
      angularSpeed: MOON_ANGULAR_SPEED,
      inclination:  5.14 * Math.PI / 180,
      raan:         0,
      phase:        0,
      color:        0xb8b8b8,
    },
  ],
};
