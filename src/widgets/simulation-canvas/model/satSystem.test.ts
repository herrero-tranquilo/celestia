import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { satPosition, makeSatColors, satColorsToHex, naturalSatPosition } from './satSystem.js';
import type { SatelliteOrbit } from '@/entities/satellite';
import type { NaturalSatelliteConfig } from '@/entities/planet';

const ORBIT_R = 417;

const CIRCULAR_ORBIT: SatelliteOrbit = {
  inc:   0,
  raan:  0,
  phase: 0,
  speed: 1e-4,
};

const INCLINED_ORBIT: SatelliteOrbit = {
  inc:   55 * Math.PI / 180,
  raan:  Math.PI / 3,
  phase: Math.PI / 6,
  speed: 1.458e-4,
};

describe('satPosition', () => {
  it('THREE.Vector3를 반환한다', () => {
    expect(satPosition(ORBIT_R, CIRCULAR_ORBIT, 0)).toBeInstanceOf(THREE.Vector3);
  });

  it('원궤도(inc=0)에서 벡터 길이가 항상 orbitR이다', () => {
    expect(satPosition(ORBIT_R, CIRCULAR_ORBIT, 0).length()).toBeCloseTo(ORBIT_R, 5);
    expect(satPosition(ORBIT_R, CIRCULAR_ORBIT, 1000).length()).toBeCloseTo(ORBIT_R, 5);
    expect(satPosition(ORBIT_R, CIRCULAR_ORBIT, 99999).length()).toBeCloseTo(ORBIT_R, 5);
  });

  it('경사 궤도에서도 벡터 길이가 항상 orbitR이다', () => {
    expect(satPosition(ORBIT_R, INCLINED_ORBIT, 0).length()).toBeCloseTo(ORBIT_R, 5);
    expect(satPosition(ORBIT_R, INCLINED_ORBIT, 5000).length()).toBeCloseTo(ORBIT_R, 5);
  });

  it('orbitR에 비례한 길이를 반환한다', () => {
    const orbit = { ...CIRCULAR_ORBIT, phase: Math.PI / 4 };
    expect(satPosition(200, orbit, 0).length()).toBeCloseTo(200, 3);
    expect(satPosition(500, orbit, 0).length()).toBeCloseTo(500, 3);
  });

  it('t가 달라지면 위치가 달라진다', () => {
    const pos0 = satPosition(ORBIT_R, INCLINED_ORBIT, 0);
    const pos1 = satPosition(ORBIT_R, INCLINED_ORBIT, 10000);
    expect(pos0.distanceTo(pos1)).toBeGreaterThan(0);
  });

  it('speed=0이면 t와 무관하게 같은 위치를 반환한다', () => {
    const staticOrbit: SatelliteOrbit = { ...CIRCULAR_ORBIT, speed: 0 };
    const pos0 = satPosition(ORBIT_R, staticOrbit, 0);
    const pos1 = satPosition(ORBIT_R, staticOrbit, 99999);
    expect(pos0.distanceTo(pos1)).toBeCloseTo(0, 10);
  });
});

const MOCK_NAT_SAT: NaturalSatelliteConfig = {
  name: 'TestMoon',
  sceneRadius: 10,
  sceneOrbitR: 300,
  angularSpeed: 1e-4,
  inclination: 0.1,
  raan: 0,
  phase: 0,
  color: 0xaaaaaa,
};

describe('naturalSatPosition', () => {
  it('THREE.Vector3를 반환한다', () => {
    expect(naturalSatPosition(MOCK_NAT_SAT, 0)).toBeInstanceOf(THREE.Vector3);
  });

  it('벡터 길이가 항상 sceneOrbitR이다', () => {
    expect(naturalSatPosition(MOCK_NAT_SAT, 0).length()).toBeCloseTo(MOCK_NAT_SAT.sceneOrbitR, 5);
    expect(naturalSatPosition(MOCK_NAT_SAT, 10000).length()).toBeCloseTo(MOCK_NAT_SAT.sceneOrbitR, 5);
  });

  it('t가 달라지면 위치가 달라진다', () => {
    const p0 = naturalSatPosition(MOCK_NAT_SAT, 0);
    const p1 = naturalSatPosition(MOCK_NAT_SAT, 10000);
    expect(p0.distanceTo(p1)).toBeGreaterThan(0);
  });

  it('angularSpeed=0이면 t와 무관하게 같은 위치를 반환한다', () => {
    const staticSat: NaturalSatelliteConfig = { ...MOCK_NAT_SAT, angularSpeed: 0 };
    const p0 = naturalSatPosition(staticSat, 0);
    const p1 = naturalSatPosition(staticSat, 99999);
    expect(p0.distanceTo(p1)).toBeCloseTo(0, 10);
  });
});

describe('makeSatColors', () => {
  it('요청한 개수만큼 색상을 반환한다', () => {
    expect(makeSatColors(24)).toHaveLength(24);
    expect(makeSatColors(1)).toHaveLength(1);
  });

  it('각 색상은 0~0xffffff 범위의 정수다', () => {
    for (const color of makeSatColors(10)) {
      expect(Number.isInteger(color)).toBe(true);
      expect(color).toBeGreaterThanOrEqual(0);
      expect(color).toBeLessThanOrEqual(0xffffff);
    }
  });

  it('count=0이면 빈 배열을 반환한다', () => {
    expect(makeSatColors(0)).toHaveLength(0);
  });

  it('서로 다른 위성에 서로 다른 색상을 부여한다', () => {
    const colors = makeSatColors(6);
    expect(new Set(colors).size).toBe(colors.length);
  });
});

describe('satColorsToHex', () => {
  it('#rrggbb 형식 문자열로 변환한다', () => {
    expect(satColorsToHex([0xff0000, 0x00ff00])).toEqual(['#ff0000', '#00ff00']);
  });

  it('작은 값은 0으로 패딩한다', () => {
    expect(satColorsToHex([0xff])).toEqual(['#0000ff']);
    expect(satColorsToHex([0x0])).toEqual(['#000000']);
  });

  it('입력 개수와 출력 개수가 같다', () => {
    expect(satColorsToHex(makeSatColors(24))).toHaveLength(24);
    expect(satColorsToHex([])).toHaveLength(0);
  });
});
