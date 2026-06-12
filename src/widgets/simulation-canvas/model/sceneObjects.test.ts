import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { createPlanet } from './sceneObjects.js';
import type { PlanetConfig } from '@/entities/planet';

const BASE = {
  name: 'TestPlanet',
  radiusKm: 6371,
  sceneRadius: 100,
  angularSpeed: 1e-4,
  lonOffset: 0,
  axialTilt: 0,
  orbitRadiusAU: 1,
  orbitAngularSpeed: 1e-7,
  defaultLat: 0,
  defaultLon: 0,
} as PlanetConfig;

function sphereMaterial(tiltGroup: THREE.Group): THREE.MeshPhongMaterial {
  const sphere = tiltGroup.userData.hitTarget as THREE.Mesh;
  return sphere.material as THREE.MeshPhongMaterial;
}

describe('createPlanet', () => {
  it('tiltGroup과 spinGroup을 반환하고 hitTarget을 설정한다', () => {
    const { tiltGroup, spinGroup } = createPlanet(BASE);
    expect(tiltGroup.children).toContain(spinGroup);
    expect(tiltGroup.userData.hitTarget).toBeInstanceOf(THREE.Mesh);
  });

  it('config.color가 구체 색상으로 적용된다', () => {
    const { tiltGroup } = createPlanet({ ...BASE, color: 0xd9b27c });
    expect(sphereMaterial(tiltGroup).color.getHex()).toBe(0xd9b27c);
  });

  it('color 미지정 시 기본 색상(0x1155aa)을 사용한다', () => {
    const { tiltGroup } = createPlanet(BASE);
    expect(sphereMaterial(tiltGroup).color.getHex()).toBe(0x1155aa);
  });

  it('구체 반지름이 sceneRadius와 일치한다', () => {
    const { tiltGroup } = createPlanet({ ...BASE, sceneRadius: 250 });
    const sphere = tiltGroup.userData.hitTarget as THREE.Mesh;
    expect((sphere.geometry as THREE.SphereGeometry).parameters.radius).toBe(250);
  });
});
