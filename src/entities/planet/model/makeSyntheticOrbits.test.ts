import { describe, it, expect } from 'vitest';
import { makeSyntheticOrbits } from './makeSyntheticOrbits.js';

const EARTH_PARAMS = {
  planeCount:     6,
  satsPerPlane:   4,
  inclinationDeg: 55,
  angularSpeed:   1.458e-4,
};

describe('makeSyntheticOrbits', () => {
  it('planeCount × satsPerPlane 개수의 궤도를 반환한다', () => {
    const orbits = makeSyntheticOrbits(EARTH_PARAMS);
    expect(orbits).toHaveLength(EARTH_PARAMS.planeCount * EARTH_PARAMS.satsPerPlane);
  });

  it('다른 planeCount/satsPerPlane에서도 정확한 개수를 반환한다', () => {
    const orbits = makeSyntheticOrbits({ ...EARTH_PARAMS, planeCount: 3, satsPerPlane: 8 });
    expect(orbits).toHaveLength(24);
  });

  it('모든 궤도의 inc가 inclinationDeg를 라디안 변환한 값과 일치한다', () => {
    const orbits = makeSyntheticOrbits(EARTH_PARAMS);
    const expectedInc = EARTH_PARAMS.inclinationDeg * Math.PI / 180;
    for (const orbit of orbits) {
      expect(orbit.inc).toBeCloseTo(expectedInc, 10);
    }
  });

  it('모든 궤도의 speed가 입력 angularSpeed와 일치한다', () => {
    const orbits = makeSyntheticOrbits(EARTH_PARAMS);
    for (const orbit of orbits) {
      expect(orbit.speed).toBe(EARTH_PARAMS.angularSpeed);
    }
  });

  it('궤도면의 RAAN이 0~2π에 균등 분포한다', () => {
    const orbits = makeSyntheticOrbits(EARTH_PARAMS);
    const { planeCount, satsPerPlane } = EARTH_PARAMS;
    for (let plane = 0; plane < planeCount; plane++) {
      const expected = (plane * 2 * Math.PI) / planeCount;
      const actual   = orbits[plane * satsPerPlane].raan;
      expect(actual).toBeCloseTo(expected, 10);
    }
  });

  it('같은 궤도면 내 위성들은 동일한 RAAN을 가진다', () => {
    const orbits = makeSyntheticOrbits(EARTH_PARAMS);
    const { satsPerPlane } = EARTH_PARAMS;
    for (let i = 1; i < satsPerPlane; i++) {
      expect(orbits[i].raan).toBeCloseTo(orbits[0].raan, 10);
    }
  });

  it('각 궤도 요소는 유한한 숫자다', () => {
    const orbits = makeSyntheticOrbits(EARTH_PARAMS);
    for (const { inc, raan, phase, speed } of orbits) {
      expect(isFinite(inc)).toBe(true);
      expect(isFinite(raan)).toBe(true);
      expect(isFinite(phase)).toBe(true);
      expect(isFinite(speed)).toBe(true);
    }
  });
});
