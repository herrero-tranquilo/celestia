import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { computeOrbitScale, setSatSceneActive } from './planetSatScene.js';
import type { ArtificialSatSystem, PlanetSatScene } from './planetSatScene.js';
import type { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { PlanetConfig } from '@/entities/planet';

describe('computeOrbitScale', () => {
  const planet = {
    radiusKm: 6371,
    sceneRadius: 120,
    artificialSatellites: { orbitRadiusKm: 26560 },
  } as PlanetConfig;

  it('orbitR은 실제 비율을 scene 단위로 환산해 반올림한 값이다', () => {
    const { orbitR } = computeOrbitScale(planet);
    expect(orbitR).toBe(Math.round(26560 / 6371 * 120));
  });

  it('kmPerUnit은 radiusKm / sceneRadius이다', () => {
    const { kmPerUnit } = computeOrbitScale(planet);
    expect(kmPerUnit).toBeCloseTo(6371 / 120, 10);
  });
});

// ── setSatSceneActive ──────────────────────────────────────────
function makeArtificial(): ArtificialSatSystem {
  return {
    rangeSpheres: [new THREE.Mesh(), new THREE.Mesh()],
    signalLines:  [new THREE.Line(), new THREE.Line()],
    trueMesh:     new THREE.Mesh(),
    estMesh:      new THREE.Mesh(),
    errLine:      new THREE.Line(),
  } as unknown as ArtificialSatSystem;
}

function makeSatScene(): PlanetSatScene {
  return {
    artificial: makeArtificial(),
    natural:    { configs: [], meshes: [new THREE.Mesh()] },
    label:      { visible: true } as CSS2DObject,
  } as unknown as PlanetSatScene;
}

describe('setSatSceneActive', () => {
  it('비활성화 시 GPS 시각화·자연위성을 숨긴다', () => {
    const s = makeSatScene();
    setSatSceneActive(s, false);

    const a = s.artificial!;
    a.rangeSpheres.forEach(m => expect(m.visible).toBe(false));
    a.signalLines.forEach(m  => expect(m.visible).toBe(false));
    expect(a.trueMesh.visible).toBe(false);
    expect(a.estMesh.visible).toBe(false);
    expect(a.errLine.visible).toBe(false);
    s.natural!.meshes.forEach(m => expect(m.visible).toBe(false));
  });

  it('레이블은 비활성 행성에서도 항상 보인다', () => {
    const s = makeSatScene();
    setSatSceneActive(s, false);
    expect(s.label.visible).toBe(true);
    setSatSceneActive(s, true);
    expect(s.label.visible).toBe(true);
  });

  it('활성화 시 수신기·자연위성만 켜고 나머지는 루프가 관리하도록 둔다', () => {
    const s = makeSatScene();
    setSatSceneActive(s, false);
    setSatSceneActive(s, true);

    const a = s.artificial!;
    expect(a.trueMesh.visible).toBe(true);
    s.natural!.meshes.forEach(m => expect(m.visible).toBe(true));
    // 범위구·신호선·추정위치·오차선은 애니메이션 루프가 매 프레임 결정
    a.rangeSpheres.forEach(m => expect(m.visible).toBe(false));
    a.signalLines.forEach(m  => expect(m.visible).toBe(false));
    expect(a.estMesh.visible).toBe(false);
    expect(a.errLine.visible).toBe(false);
  });

  it('artificial이 없는 행성에서도 동작한다', () => {
    const s = {
      natural: { configs: [], meshes: [new THREE.Mesh()] },
      label:   { visible: true } as CSS2DObject,
    } as unknown as PlanetSatScene;
    expect(() => setSatSceneActive(s, false)).not.toThrow();
    s.natural!.meshes.forEach(m => expect(m.visible).toBe(false));
  });
});
