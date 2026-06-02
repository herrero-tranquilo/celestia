import type { SatelliteOrbit } from '@/entities/satellite';

export interface SatelliteConstellation {
  fetchOrbits?: () => Promise<SatelliteOrbit[] | null>;
  makeSyntheticOrbits: () => SatelliteOrbit[];
  orbitRadiusKm: number;
}

export interface PlanetConfig {
  name: string;
  radiusKm: number;
  sceneRadius: number;
  angularSpeed: number;
  lonOffset: number;
  axialTilt: number;
  modelUrl?: string;
  defaultLat: number;
  defaultLon: number;
  constellation: SatelliteConstellation;
}
