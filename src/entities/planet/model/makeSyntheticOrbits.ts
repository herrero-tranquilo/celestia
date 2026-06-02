import type { SatelliteOrbit } from '@/entities/satellite';

interface ConstellationParams {
  planeCount:     number;
  satsPerPlane:   number;
  inclinationDeg: number;
  angularSpeed:   number;
}

export function makeSyntheticOrbits(params: ConstellationParams): SatelliteOrbit[] {
  const { planeCount, satsPerPlane, inclinationDeg, angularSpeed } = params;
  const inc = inclinationDeg * Math.PI / 180;
  return Array.from({ length: planeCount * satsPerPlane }, (_, i) => {
    const plane = Math.floor(i / satsPerPlane);
    const slot  = i % satsPerPlane;
    return {
      inc,
      raan:  (plane * 2 * Math.PI) / planeCount,
      phase: (slot  * 2 * Math.PI) / satsPerPlane + plane * 0.34,
      speed: angularSpeed,
    };
  });
}
