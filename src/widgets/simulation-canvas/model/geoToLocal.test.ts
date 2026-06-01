import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { geoToLocal } from './geoToLocal.js';

const EARTH_R = 100;

describe('geoToLocal', () => {
  it('반환 벡터의 길이가 항상 EARTH_R(100)이다', () => {
    expect(geoToLocal(0, 0).length()).toBeCloseTo(EARTH_R, 5);
    expect(geoToLocal(37.57, 126.98).length()).toBeCloseTo(EARTH_R, 5);
    expect(geoToLocal(90, 0).length()).toBeCloseTo(EARTH_R, 5);
    expect(geoToLocal(-90, 0).length()).toBeCloseTo(EARTH_R, 5);
  });

  it('북극(lat=90)은 y=EARTH_R, x≈0, z≈0이다', () => {
    const v = geoToLocal(90, 0);
    expect(v.y).toBeCloseTo(EARTH_R, 4);
    expect(v.x).toBeCloseTo(0, 4);
    expect(v.z).toBeCloseTo(0, 4);
  });

  it('남극(lat=-90)은 y=-EARTH_R이다', () => {
    const v = geoToLocal(-90, 0);
    expect(v.y).toBeCloseTo(-EARTH_R, 4);
  });

  it('다른 위경도 두 지점은 서로 다른 벡터를 반환한다', () => {
    const seoul  = geoToLocal(37.57,  126.98);
    const london = geoToLocal(51.51, -0.13);
    expect(seoul.distanceTo(london)).toBeGreaterThan(1);
  });

  it('같은 위경도는 항상 동일한 벡터를 반환한다', () => {
    const a = geoToLocal(37.57, 126.98);
    const b = geoToLocal(37.57, 126.98);
    expect(a.distanceTo(b)).toBeCloseTo(0, 10);
  });

  it('위도 0, 같은 경도 두 점은 xz 평면(y=0)에 있다', () => {
    const v = geoToLocal(0, 126.98);
    expect(v.y).toBeCloseTo(0, 10);
  });

  it('서울 좌표가 THREE.Vector3를 반환한다', () => {
    expect(geoToLocal(37.57, 126.98)).toBeInstanceOf(THREE.Vector3);
  });
});
