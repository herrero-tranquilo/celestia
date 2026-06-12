import * as THREE from 'three';
import type { PlanetConfig } from '@/entities/planet';
import { SUN_SCENE_DISTANCE } from '@/shared/config/constants.js';

/** 시각 t에서 행성의 공전 위치 (황도면, y=0) */
export function planetOrbitPos(p: PlanetConfig, t: number): THREE.Vector3 {
  const angle = p.orbitAngularSpeed * t + (p.orbitPhase ?? 0);
  const r     = p.orbitRadiusAU * SUN_SCENE_DISTANCE;
  return new THREE.Vector3(r * Math.cos(angle), 0, r * Math.sin(angle));
}

/** 태양 반대 방향(Anti-Sun)에서 행성을 바라보는 카메라 위치 */
export function antiSunCameraPos(planetPos: THREE.Vector3): THREE.Vector3 {
  const awayFromSun = planetPos.clone().normalize();
  return planetPos.clone().addScaledVector(awayFromSun, 660).setY(280);
}
