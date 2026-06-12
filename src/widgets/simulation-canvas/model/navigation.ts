import * as THREE from 'three';
import type { PlanetConfig } from '@/entities/planet';
import { GMST_J2000_S, MIN_ELEVATION_RAD as MIN_ELEVATION } from '@/shared/config/constants.js';
import type { GeoCoords } from './types.js';

export const Y_AXIS = new THREE.Vector3(0, 1, 0);

const J2000_UTC = Date.UTC(2000, 0, 1, 12, 0, 0);

/** UTC Date → 시뮬레이터 시간 t (formatUTC의 역변환) */
export function simTimeFromDate(date: Date): number {
  return (date.getTime() - J2000_UTC) / 1000 + GMST_J2000_S;
}

export function computeInitialSimTime(): number {
  return simTimeFromDate(new Date());
}

export function worldToGeo(localPos: THREE.Vector3, t: number, planet: PlanetConfig): GeoCoords {
  const ef  = localPos.clone().applyAxisAngle(Y_AXIS, -planet.angularSpeed * t);
  const r   = ef.length();
  const lat = Math.asin(THREE.MathUtils.clamp(ef.y / r, -1, 1)) * (180 / Math.PI);
  const lon = (Math.atan2(ef.z, ef.x) * (180 / Math.PI) + planet.lonOffset + 180) % 360 - 180;
  return { lat, lon };
}

export function getVisibleSatellites(satPos: THREE.Vector3[], truePos: THREE.Vector3) {
  const up = truePos.clone().normalize();
  return satPos
    .map((pos, index) => {
      const toSat     = pos.clone().sub(truePos).normalize();
      const elevation = Math.asin(THREE.MathUtils.clamp(up.dot(toSat), -1, 1));
      return { index, pos, elevation, visible: elevation >= MIN_ELEVATION };
    })
    .filter((s) => s.visible);
}

export function computePseudoranges(
  satPos: THREE.Vector3[],
  truePos: THREE.Vector3,
  noiseLevel: number,
): number[] {
  return satPos.map((sp) => sp.distanceTo(truePos) + (Math.random() - 0.5) * 2 * noiseLevel);
}

export function formatUTC(t: number): string {
  const d   = new Date(J2000_UTC + (t - GMST_J2000_S) * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())} `
       + `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}
