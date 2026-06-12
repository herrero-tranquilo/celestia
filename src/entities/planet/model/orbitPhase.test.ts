import { describe, it, expect } from 'vitest';
import { orbitPhaseFromMeanLongitude } from './orbitPhase.js';
import { GMST_J2000_S } from '@/shared/config/constants.js';
import { EARTH } from './earth.js';
import { MARS } from './mars.js';

const TWO_PI = 2 * Math.PI;

/** 시각 t에서의 공전 각도 (planetOrbitPos와 동일한 식), 0~2π 정규화 */
function orbitAngleAt(angularSpeed: number, phase: number, t: number): number {
  return ((angularSpeed * t + phase) % TWO_PI + TWO_PI) % TWO_PI;
}

describe('orbitPhaseFromMeanLongitude', () => {
  it('J2000 시점(t = GMST_J2000_S)의 공전 각도가 평균 황경과 일치한다', () => {
    const w     = (2 * Math.PI) / (365.25 * 24 * 3600);
    const phase = orbitPhaseFromMeanLongitude(100.46457166, w);
    const angle = orbitAngleAt(w, phase, GMST_J2000_S);
    expect(angle).toBeCloseTo(100.46457166 * Math.PI / 180, 9);
  });

  it('음수 평균 황경도 처리한다', () => {
    const w     = (2 * Math.PI) / (686.97 * 24 * 3600);
    const phase = orbitPhaseFromMeanLongitude(-4.55343205, w);
    const angle = orbitAngleAt(w, phase, GMST_J2000_S);
    expect(angle).toBeCloseTo((360 - 4.55343205) * Math.PI / 180, 9);
  });
});

describe('행성 orbitPhase 캘리브레이션', () => {
  it('지구는 J2000 시점에 평균 황경 100.46°에 있다', () => {
    const angle = orbitAngleAt(EARTH.orbitAngularSpeed, EARTH.orbitPhase ?? 0, GMST_J2000_S);
    expect(angle * 180 / Math.PI).toBeCloseTo(100.46457166, 6);
  });

  it('화성은 J2000 시점에 평균 황경 355.45°에 있다', () => {
    const angle = orbitAngleAt(MARS.orbitAngularSpeed, MARS.orbitPhase ?? 0, GMST_J2000_S);
    expect(angle * 180 / Math.PI).toBeCloseTo(355.44656795, 6);
  });

  it('J2000 시점 지구-화성 각도차가 실제값(약 105°)과 일치한다', () => {
    const aE = orbitAngleAt(EARTH.orbitAngularSpeed, EARTH.orbitPhase ?? 0, GMST_J2000_S);
    const aM = orbitAngleAt(MARS.orbitAngularSpeed, MARS.orbitPhase ?? 0, GMST_J2000_S);
    const diff = ((aE - aM) % TWO_PI + TWO_PI) % TWO_PI * 180 / Math.PI;
    expect(diff).toBeCloseTo(100.46457166 - (-4.55343205), 6);
  });
});
