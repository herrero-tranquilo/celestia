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
import type { PlanetConfig } from './PlanetConfig.js';

export const EARTH: PlanetConfig = {
  name:         'Earth',
  radiusKm:     EARTH_RADIUS_KM,
  sceneRadius:  100,
  angularSpeed: EARTH_ANGULAR_SPEED,
  lonOffset:    92.44,
  axialTilt:    23.44 * Math.PI / 180,
  modelUrl:     '/earth.glb',
  defaultLat:   37.57,
  defaultLon:   126.98,
  constellation: {
    fetchOrbits: fetchGpsOrbits,
    makeSyntheticOrbits: () => makeSyntheticOrbits({
      planeCount:     GPS_PLANE_COUNT,
      satsPerPlane:   GPS_SATS_PER_PLANE,
      inclinationDeg: GPS_INCLINATION_DEG,
      angularSpeed:   GPS_ANGULAR_SPEED,
    }),
    orbitRadiusKm: GPS_ORBIT_RADIUS_KM,
  },
};
