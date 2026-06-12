import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { planetOrbitPos, antiSunCameraPos } from './planetOrbit.js';
import { SUN_SCENE_DISTANCE } from '@/shared/config/constants.js';
import type { PlanetConfig } from '@/entities/planet';

const BASE: PlanetConfig = {
  name: 'TestPlanet',
  radiusKm: 6371,
  sceneRadius: 120,
  angularSpeed: 1e-4,
  lonOffset: 0,
  axialTilt: 0.41,
  orbitRadiusAU: 1,
  orbitAngularSpeed: 2e-7,
  defaultLat: 37.5,
  defaultLon: 127,
};

describe('planetOrbitPos', () => {
  it('THREE.Vector3를 반환한다', () => {
    expect(planetOrbitPos(BASE, 0)).toBeInstanceOf(THREE.Vector3);
  });

  it('벡터 길이가 항상 orbitRadiusAU * SUN_SCENE_DISTANCE이다', () => {
    const r = BASE.orbitRadiusAU * SUN_SCENE_DISTANCE;
    expect(planetOrbitPos(BASE, 0).length()).toBeCloseTo(r, 5);
    expect(planetOrbitPos(BASE, 1e6).length()).toBeCloseTo(r, 5);
    const far = { ...BASE, orbitRadiusAU: 1.52 };
    expect(planetOrbitPos(far, 0).length()).toBeCloseTo(1.52 * SUN_SCENE_DISTANCE, 5);
  });

  it('황도면(y=0) 위에 있다', () => {
    expect(planetOrbitPos(BASE, 0).y).toBe(0);
    expect(planetOrbitPos(BASE, 12345).y).toBe(0);
  });

  it('t=0, phase 미지정이면 +x 방향이다', () => {
    const pos = planetOrbitPos(BASE, 0);
    expect(pos.x).toBeCloseTo(SUN_SCENE_DISTANCE, 5);
    expect(pos.z).toBeCloseTo(0, 5);
  });

  it('orbitPhase가 적용된다 (phase=π/2 → +z 방향)', () => {
    const p   = { ...BASE, orbitPhase: Math.PI / 2 };
    const pos = planetOrbitPos(p, 0);
    expect(pos.x).toBeCloseTo(0, 5);
    expect(pos.z).toBeCloseTo(SUN_SCENE_DISTANCE, 5);
  });

  it('orbitAngularSpeed=0이면 t와 무관하게 같은 위치다', () => {
    const p = { ...BASE, orbitAngularSpeed: 0 };
    expect(planetOrbitPos(p, 0).distanceTo(planetOrbitPos(p, 99999))).toBeCloseTo(0, 10);
  });

  it('t가 달라지면 위치가 달라진다', () => {
    expect(planetOrbitPos(BASE, 0).distanceTo(planetOrbitPos(BASE, 1e6))).toBeGreaterThan(0);
  });
});

describe('antiSunCameraPos', () => {
  it('행성 위치에서 태양 반대 방향으로 660만큼 떨어지고 y=280이다', () => {
    const pos = antiSunCameraPos(new THREE.Vector3(1000, 0, 0));
    expect(pos.x).toBeCloseTo(1660, 5);
    expect(pos.y).toBeCloseTo(280, 5);
    expect(pos.z).toBeCloseTo(0, 5);
  });

  it('어떤 방향이든 수평 거리는 660이다', () => {
    const planet = new THREE.Vector3(300, 0, -400); // 길이 500
    const pos    = antiSunCameraPos(planet);
    const horizontal = new THREE.Vector3(pos.x - planet.x, 0, pos.z - planet.z);
    expect(horizontal.length()).toBeCloseTo(660, 5);
    expect(pos.y).toBeCloseTo(280, 5);
  });

  it('태양(원점) 기준으로 행성보다 항상 바깥쪽에 있다', () => {
    const planet = new THREE.Vector3(-2000, 0, 1500);
    const pos    = antiSunCameraPos(planet);
    const planar = new THREE.Vector3(pos.x, 0, pos.z);
    expect(planar.length()).toBeGreaterThan(planet.length());
  });

  it('입력 벡터를 변형하지 않는다', () => {
    const planet = new THREE.Vector3(1000, 0, 0);
    antiSunCameraPos(planet);
    expect(planet.x).toBe(1000);
    expect(planet.y).toBe(0);
    expect(planet.z).toBe(0);
  });
});
