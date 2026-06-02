import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { geoToLocal } from './geoToLocal.js';

const R   = 100;
const LON = 92.44;

describe('geoToLocal', () => {
  it('반환 벡터의 길이가 항상 sceneRadius와 같다', () => {
    expect(geoToLocal(0, 0, R, LON).length()).toBeCloseTo(R, 5);
    expect(geoToLocal(37.57, 126.98, R, LON).length()).toBeCloseTo(R, 5);
    expect(geoToLocal(90, 0, R, LON).length()).toBeCloseTo(R, 5);
    expect(geoToLocal(-90, 0, R, LON).length()).toBeCloseTo(R, 5);
  });

  it('다른 sceneRadius는 비례해서 다른 벡터 길이를 만든다', () => {
    expect(geoToLocal(37.57, 126.98, 50, LON).length()).toBeCloseTo(50, 5);
    expect(geoToLocal(37.57, 126.98, 200, LON).length()).toBeCloseTo(200, 5);
  });

  it('북극(lat=90)은 y=sceneRadius, x≈0, z≈0이다', () => {
    const v = geoToLocal(90, 0, R, LON);
    expect(v.y).toBeCloseTo(R, 4);
    expect(v.x).toBeCloseTo(0, 4);
    expect(v.z).toBeCloseTo(0, 4);
  });

  it('남극(lat=-90)은 y=-sceneRadius이다', () => {
    const v = geoToLocal(-90, 0, R, LON);
    expect(v.y).toBeCloseTo(-R, 4);
  });

  it('다른 위경도 두 지점은 서로 다른 벡터를 반환한다', () => {
    const seoul  = geoToLocal(37.57,  126.98, R, LON);
    const london = geoToLocal(51.51, -0.13,   R, LON);
    expect(seoul.distanceTo(london)).toBeGreaterThan(1);
  });

  it('같은 위경도는 항상 동일한 벡터를 반환한다', () => {
    const a = geoToLocal(37.57, 126.98, R, LON);
    const b = geoToLocal(37.57, 126.98, R, LON);
    expect(a.distanceTo(b)).toBeCloseTo(0, 10);
  });

  it('위도 0인 점은 xz 평면(y=0)에 있다', () => {
    const v = geoToLocal(0, 126.98, R, LON);
    expect(v.y).toBeCloseTo(0, 10);
  });

  it('THREE.Vector3를 반환한다', () => {
    expect(geoToLocal(37.57, 126.98, R, LON)).toBeInstanceOf(THREE.Vector3);
  });
});
