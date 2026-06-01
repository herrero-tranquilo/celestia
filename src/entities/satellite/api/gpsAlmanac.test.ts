import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchGpsOrbits, parseTLEEpoch } from './gpsAlmanac.js';

// CelesTrak에서 실제로 가져온 샘플 TLE 데이터 (4기)
const SAMPLE_TLE_4 = `GPS BIIR-5  (PRN 22)
1 26407U 00040A   26150.58242625  .00000046  00000+0  00000+0 0  9999
2 26407  54.8538 215.8617 0121278 302.3883 230.2243  2.00557636189594
GPS BIIR-8  (PRN 16)
1 27663U 03005A   26150.17055096  .00000045  00000+0  00000+0 0  9996
2 27663  54.8850 215.6848 0147924  53.0309 317.9648  2.00561627170956
GPS BIIR-11 (PRN 19)
1 28190U 04009A   26150.43123292 -.00000059  00000+0  00000+0 0  9996
2 28190  54.8450 276.4045 0115349 172.3136 180.4501  2.00555422162588
GPS BIIR-13 (PRN 02)
1 28474U 04045A   26150.35212506 -.00000093  00000+0  00000+0 0  9997
2 28474  55.1472 325.6141 0169819 315.9574  44.6584  2.00555253158070`;

// 2행 형식 (이름 줄 없음)
const SAMPLE_TLE_2LINE = `1 26407U 00040A   26150.58242625  .00000046  00000+0  00000+0 0  9999
2 26407  54.8538 215.8617 0121278 302.3883 230.2243  2.00557636189594
1 27663U 03005A   26150.17055096  .00000045  00000+0  00000+0 0  9996
2 27663  54.8850 215.6848 0147924  53.0309 317.9648  2.00561627170956
1 28190U 04009A   26150.43123292 -.00000059  00000+0  00000+0 0  9996
2 28190  54.8450 276.4045 0115349 172.3136 180.4501  2.00555422162588
1 28474U 04045A   26150.35212506 -.00000093  00000+0  00000+0 0  9997
2 28474  55.1472 325.6141 0169819 315.9574  44.6584  2.00555253158070`;

const DEG = Math.PI / 180;

// fetch를 모킹하는 헬퍼
function mockFetch(body: string, ok = true, status = 200) {
  vi.stubGlobal('fetch', vi.fn(() =>
    Promise.resolve({ ok, status, text: () => Promise.resolve(body) }),
  ));
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

// ── parseTLEEpoch ────────────────────────────────────────────

describe('parseTLEEpoch', () => {
  it('2026년 150.58…일을 J2000 기준 초로 올바르게 변환한다', () => {
    const result = parseTLEEpoch('26150.58242625');
    // 독립적으로 계산한 기댓값
    const expected = (
      Date.UTC(2026, 0, 1) + 149.58242625 * 86400e3 - Date.UTC(2000, 0, 1, 12, 0, 0)
    ) / 1000;
    expect(result).toBeCloseTo(expected, 0);
  });

  it('2000년 이후 2자리 연도(00~56)를 2000년대로 파싱한다', () => {
    // "00001.00000000" → 2000-01-01 00:00 UTC
    const result = parseTLEEpoch('00001.00000000');
    const expected = (Date.UTC(2000, 0, 1) - Date.UTC(2000, 0, 1, 12, 0, 0)) / 1000;
    expect(result).toBeCloseTo(expected, 0);
  });

  it('57 이상 연도는 1900년대로 파싱한다', () => {
    // "99365.00000000" → 1999-12-31 00:00 UTC
    const result = parseTLEEpoch('99365.00000000');
    const expected = (Date.UTC(1999, 0, 1) + 364 * 86400e3 - Date.UTC(2000, 0, 1, 12, 0, 0)) / 1000;
    expect(result).toBeCloseTo(expected, 0);
  });

  it('소수 일수가 시각에 정확히 반영된다', () => {
    // day 1.5 = 1월 1일 정오 (12:00 UTC)
    const result = parseTLEEpoch('26001.50000000');
    const expected = (
      Date.UTC(2026, 0, 1) + 0.5 * 86400e3 - Date.UTC(2000, 0, 1, 12, 0, 0)
    ) / 1000;
    expect(result).toBeCloseTo(expected, 1);
  });
});

// ── fetchGpsOrbits ───────────────────────────────────────────

describe('fetchGpsOrbits', () => {
  it('정상 TLE 응답에서 궤도 배열을 반환한다', async () => {
    mockFetch(SAMPLE_TLE_4);
    const orbits = await fetchGpsOrbits();

    expect(orbits).not.toBeNull();
    expect(orbits!).toHaveLength(4);
  });

  it('파싱된 궤도에 inc / raan / phase / speed가 포함된다', async () => {
    mockFetch(SAMPLE_TLE_4);
    const orbits = await fetchGpsOrbits();
    const first = orbits![0];

    expect(first).toHaveProperty('inc');
    expect(first).toHaveProperty('raan');
    expect(first).toHaveProperty('phase');
    expect(first).toHaveProperty('speed');
  });

  it('경사각이 실제 GPS 위성 범위(54°–56°) 안에 있다', async () => {
    mockFetch(SAMPLE_TLE_4);
    const orbits = await fetchGpsOrbits();

    for (const orbit of orbits!) {
      expect(orbit.inc / DEG).toBeGreaterThan(54);
      expect(orbit.inc / DEG).toBeLessThan(56);
    }
  });

  it('평균 운동이 GPS 공전 주기(약 43,080 s)와 일치한다', async () => {
    mockFetch(SAMPLE_TLE_4);
    const orbits = await fetchGpsOrbits();

    for (const orbit of orbits!) {
      const period = (2 * Math.PI) / orbit.speed; // 초
      expect(period).toBeGreaterThan(43000);
      expect(period).toBeLessThan(43200);
    }
  });

  it('이름 줄 없는 2행 형식도 올바르게 파싱한다', async () => {
    mockFetch(SAMPLE_TLE_2LINE);
    const orbits = await fetchGpsOrbits();

    expect(orbits).not.toBeNull();
    expect(orbits).toHaveLength(4);
  });

  it('HTTP 오류 시 null을 반환한다', async () => {
    mockFetch('', false, 404);
    const orbits = await fetchGpsOrbits();
    expect(orbits).toBeNull();
  });

  it('빈 응답에서 null을 반환한다', async () => {
    mockFetch('');
    const orbits = await fetchGpsOrbits();
    expect(orbits).toBeNull();
  });

  it('위성이 4기 미만이면 null을 반환한다', async () => {
    const tooFew = SAMPLE_TLE_4.split('\n').slice(0, 6).join('\n'); // 위성 2기만
    mockFetch(tooFew);
    const orbits = await fetchGpsOrbits();
    expect(orbits).toBeNull();
  });

  it('네트워크 오류(reject) 시 null을 반환한다', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('network error'))));
    const orbits = await fetchGpsOrbits();
    expect(orbits).toBeNull();
  });

  it('타임아웃 시 null을 반환한다', async () => {
    // AbortSignal을 관찰해 abort 시 AbortError로 reject한다
    vi.stubGlobal('fetch', vi.fn((_, { signal } = {}) =>
      new Promise((_, reject) =>
        signal?.addEventListener('abort', () =>
          reject(Object.assign(new Error('AbortError'), { name: 'AbortError' })),
        ),
      ),
    ));
    const promise = fetchGpsOrbits();
    await vi.runAllTimersAsync(); // setTimeout(abort, 5000) 실행 후 Promise 체인 플러시
    const orbits = await promise;
    expect(orbits).toBeNull();
  }, 10000);
});
