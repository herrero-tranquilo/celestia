import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import {
  worldToGeo,
  getVisibleSatellites,
  computePseudoranges,
  formatUTC,
  computeInitialSimTime,
  simTimeFromDate,
} from './navigation.js';
import { geoToLocal } from './geoToLocal.js';
import { GMST_J2000_S } from '@/shared/config/constants.js';
import type { PlanetConfig } from '@/entities/planet';

const MOCK_PLANET = { angularSpeed: 7.272e-5, lonOffset: 92.44 } as PlanetConfig;
const R = 100;

describe('worldToGeo', () => {
  it('북극 방향 벡터(y=R)는 lat=90을 반환한다', () => {
    const { lat } = worldToGeo(new THREE.Vector3(0, R, 0), 0, MOCK_PLANET);
    expect(lat).toBeCloseTo(90, 4);
  });

  it('남극 방향 벡터(y=-R)는 lat=-90을 반환한다', () => {
    const { lat } = worldToGeo(new THREE.Vector3(0, -R, 0), 0, MOCK_PLANET);
    expect(lat).toBeCloseTo(-90, 4);
  });

  it('적도 벡터(y=0)는 lat=0을 반환한다', () => {
    const { lat } = worldToGeo(new THREE.Vector3(R, 0, 0), 0, MOCK_PLANET);
    expect(lat).toBeCloseTo(0, 4);
  });

  it('geoToLocal 역변환: t=0에서 원래 위경도를 복원한다', () => {
    const lat = 37.57, lon = 126.98;
    const localPos = geoToLocal(lat, lon, R, MOCK_PLANET.lonOffset);
    const result = worldToGeo(localPos, 0, MOCK_PLANET);
    expect(result.lat).toBeCloseTo(lat, 3);
    expect(result.lon).toBeCloseTo(lon, 3);
  });

  it('경도 결과가 항상 [-180, 180] 범위 안에 있다', () => {
    for (const lon of [-170, -90, 0, 90, 170]) {
      const pos = geoToLocal(0, lon, R, MOCK_PLANET.lonOffset);
      const { lon: lonOut } = worldToGeo(pos, 0, MOCK_PLANET);
      expect(lonOut).toBeGreaterThanOrEqual(-180);
      expect(lonOut).toBeLessThanOrEqual(180);
    }
  });
});

describe('getVisibleSatellites', () => {
  const truePos = new THREE.Vector3(R, 0, 0);

  it('정반대편 위성(고도 -90°)은 반환되지 않는다', () => {
    const satPos = [new THREE.Vector3(-400, 0, 0)];
    expect(getVisibleSatellites(satPos, truePos)).toHaveLength(0);
  });

  it('바로 위 위성(고도 90°)은 반환된다', () => {
    const visible = getVisibleSatellites([new THREE.Vector3(400, 0, 0)], truePos);
    expect(visible).toHaveLength(1);
    expect(visible[0].index).toBe(0);
  });

  it('반환 객체에 index, pos, elevation이 포함된다', () => {
    const [sat] = getVisibleSatellites([new THREE.Vector3(400, 0, 0)], truePos);
    expect(sat).toHaveProperty('index');
    expect(sat).toHaveProperty('pos');
    expect(sat).toHaveProperty('elevation');
  });

  it('elevation은 [-π/2, π/2] 범위의 라디안 값이다', () => {
    const [sat] = getVisibleSatellites([new THREE.Vector3(400, 0, 0)], truePos);
    expect(sat.elevation).toBeGreaterThanOrEqual(-Math.PI / 2 - 1e-9);
    expect(sat.elevation).toBeLessThanOrEqual(Math.PI / 2 + 1e-9);
  });

  it('여러 위성 중 지평선 아래 위성만 제외된다', () => {
    const satPos = [
      new THREE.Vector3(400, 0, 0),   // 바로 위 → visible
      new THREE.Vector3(-400, 0, 0),  // 반대편 → not visible
      new THREE.Vector3(200, 300, 0), // 위쪽 → visible
    ];
    const visible = getVisibleSatellites(satPos, truePos);
    expect(visible.length).toBeLessThan(satPos.length);
    expect(visible.some(s => s.index === 1)).toBe(false);
  });

  it('빈 위성 배열은 빈 결과를 반환한다', () => {
    expect(getVisibleSatellites([], truePos)).toHaveLength(0);
  });
});

describe('computePseudoranges', () => {
  it('satPos 개수만큼 값을 반환한다', () => {
    const truePos = new THREE.Vector3(0, 0, 0);
    const satPos  = Array.from({ length: 5 }, () => new THREE.Vector3(300, 400, 0));
    expect(computePseudoranges(satPos, truePos, 0)).toHaveLength(5);
  });

  it('noise=0이면 실제 거리와 정확히 같다', () => {
    const truePos = new THREE.Vector3(0, 0, 0);
    const satPos  = [new THREE.Vector3(300, 400, 0)]; // 거리 = 500
    const [d] = computePseudoranges(satPos, truePos, 0);
    expect(d).toBeCloseTo(500, 5);
  });

  it('빈 배열 입력은 빈 배열을 반환한다', () => {
    expect(computePseudoranges([], new THREE.Vector3(), 1)).toHaveLength(0);
  });
});

describe('formatUTC', () => {
  it('YYYY-MM-DD HH:mm:ss UTC 형식을 반환한다', () => {
    expect(formatUTC(0)).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} UTC$/);
  });

  it('다른 t 값은 다른 문자열을 반환한다', () => {
    expect(formatUTC(0)).not.toBe(formatUTC(3600));
  });
});

describe('computeInitialSimTime', () => {
  it('유한한 숫자를 반환한다', () => {
    const t = computeInitialSimTime();
    expect(typeof t).toBe('number');
    expect(isFinite(t)).toBe(true);
  });

  it('J2000(2000년) 이후의 양수 값이다', () => {
    expect(computeInitialSimTime()).toBeGreaterThan(0);
  });
});

describe('simTimeFromDate', () => {
  it('J2000 정오는 t = GMST_J2000_S를 반환한다', () => {
    const t = simTimeFromDate(new Date(Date.UTC(2000, 0, 1, 12, 0, 0)));
    expect(t).toBeCloseTo(GMST_J2000_S, 6);
  });

  it('formatUTC와 라운드트립이 성립한다', () => {
    const date = new Date(Date.UTC(2027, 1, 19, 6, 30, 0));
    expect(formatUTC(simTimeFromDate(date))).toBe('2027-02-19 06:30:00 UTC');
  });

  it('하루 차이는 t 기준 86400초 차이다', () => {
    const d1 = new Date(Date.UTC(2026, 5, 12));
    const d2 = new Date(Date.UTC(2026, 5, 13));
    expect(simTimeFromDate(d2) - simTimeFromDate(d1)).toBeCloseTo(86400, 6);
  });

  it('computeInitialSimTime과 일관된다 (현재 시각 기준)', () => {
    const now = new Date();
    expect(simTimeFromDate(now)).toBeCloseTo(computeInitialSimTime(), 0);
  });
});
