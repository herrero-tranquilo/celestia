import * as THREE from 'three';
import type { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { SatelliteOrbit } from '@/entities/satellite';
import type { NaturalSatelliteConfig, PlanetConfig } from '@/entities/planet';
import { createPlanet, createEquatorLine, createPlanetLabel } from './sceneObjects.js';
import { createFarDot } from './farDot.js';
import type { FarDot } from './farDot.js';
import {
  makeSatColors,
  satColorsToHex,
  createOrbitLines,
  createSatelliteMeshes,
  createNaturalSatMeshes,
  createRangeSpheres,
  createSignalLines,
  createReceiverMeshes,
  createErrorLine,
} from './satSystem.js';

export interface ArtificialSatSystem {
  orbits:       SatelliteOrbit[];
  orbitR:       number;
  kmPerUnit:    number;
  colors:       number[];
  hex:          string[];
  orbitLines:   THREE.Line[];
  satMeshes:    THREE.Mesh[];
  rangeSpheres: THREE.Mesh[];
  signalLines:  THREE.Line[];
  trueMesh:     THREE.Mesh;
  estMesh:      THREE.Mesh;
  errGeo:       THREE.BufferGeometry;
  errLine:      THREE.Line;
}

export interface NaturalSatSystem {
  configs: NaturalSatelliteConfig[];
  meshes:  THREE.Mesh[];
}

export interface PlanetSatScene {
  config:      PlanetConfig;
  offset:      THREE.Vector3;
  tiltGroup:   THREE.Group;   // 황도 기준 틸트 그룹 (모든 행성 오브젝트의 부모)
  spinGroup:   THREE.Group;   // 자전 그룹
  label:       CSS2DObject;
  farDot:      FarDot;
  artificial?: ArtificialSatSystem;
  natural?:    NaturalSatSystem;
}

/** 실제 km 비율을 scene 단위로 환산한 궤도 반지름과 단위 환산 계수 */
export function computeOrbitScale(p: PlanetConfig): { orbitR: number; kmPerUnit: number } {
  return {
    orbitR:    Math.round(p.artificialSatellites!.orbitRadiusKm / p.radiusKm * p.sceneRadius),
    kmPerUnit: p.radiusKm / p.sceneRadius,
  };
}

/** 행성 1개의 씬 오브젝트(행성·인공위성·자연위성·레이블)를 생성해 scene에 추가 */
export function buildPlanetSatScene(
  scene: THREE.Scene,
  p: PlanetConfig,
  orbits: SatelliteOrbit[],
  offset: THREE.Vector3,
): PlanetSatScene {
  // tiltGroup: 황도 기준 자전축 기울기 적용
  const { tiltGroup, spinGroup } = createPlanet(p);
  tiltGroup.position.copy(offset);
  tiltGroup.rotation.z = p.axialTilt;
  scene.add(tiltGroup);

  // 적도선은 tiltGroup 자식 (tilted, 자전 불필요)
  createEquatorLine(tiltGroup, p.sceneRadius);

  let artificial: ArtificialSatSystem | undefined;
  if (p.artificialSatellites) {
    const { orbitR, kmPerUnit } = computeOrbitScale(p);
    const colors = makeSatColors(orbits.length);
    const { trueMesh, estMesh } = createReceiverMeshes(tiltGroup);
    const { errGeo, errLine }   = createErrorLine(tiltGroup);
    artificial = {
      orbits, orbitR, kmPerUnit, colors,
      hex:          satColorsToHex(colors),
      orbitLines:   createOrbitLines(tiltGroup, orbitR, orbits, colors, new THREE.Vector3()),
      satMeshes:    createSatelliteMeshes(tiltGroup, orbits, colors),
      rangeSpheres: createRangeSpheres(tiltGroup, orbits, colors),
      signalLines:  createSignalLines(tiltGroup, orbits, colors),
      trueMesh, estMesh, errGeo, errLine,
    };
  }

  let natural: NaturalSatSystem | undefined;
  if (p.naturalSatellites) {
    natural = {
      configs: p.naturalSatellites,
      meshes:  createNaturalSatMeshes(tiltGroup, p.naturalSatellites),
    };
  }

  const label  = createPlanetLabel(tiltGroup, p.name, p.sceneRadius);
  const farDot = createFarDot(tiltGroup, p.dotColor ?? 0xffffff);

  return { config: p, offset, tiltGroup, spinGroup, label, farDot, artificial, natural };
}

/**
 * 행성 활성/비활성 전환 시 가시성 토글.
 * 활성화 시 범위구·신호선·추정위치·오차선은 건드리지 않는다 (애니메이션 루프가 매 프레임 결정).
 * 궤도선·위성 메시·이름 레이블은 비활성 행성에서도 항상 보인다.
 */
export function setSatSceneActive(pss: PlanetSatScene, active: boolean): void {
  if (pss.artificial) {
    const a = pss.artificial;
    if (!active) {
      a.rangeSpheres.forEach(m => { m.visible = false; });
      a.signalLines.forEach(m  => { m.visible = false; });
      a.estMesh.visible = false;
      a.errLine.visible = false;
    }
    a.trueMesh.visible = active;
  }
  pss.natural?.meshes.forEach(m => { m.visible = active; });
}
