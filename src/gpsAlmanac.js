// ─── 실제 GPS TLE 가져오기 (CelesTrak) ──────────────────────
// CelesTrak의 GPS-OPS 보완 TLE 파일을 fetch해 { inc, raan, phase, speed } 형태로 반환한다.
// 네트워크 실패·CORS 오류 시 null을 반환해 합성 궤도로 폴백하도록 한다.

const TLE_URL = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=GPS-OPS&FORMAT=TLE';
const TIMEOUT_MS = 5000;

// 이 상수들은 main.js의 값과 동일해야 phase 역산이 올바르게 된다.
const _EARTH_ANGULAR_SPEED = (2 * Math.PI) / (23 * 3600 + 56 * 60 + 4);
const _GMST_J2000_RAD = 4.894961213;
// 우리 시뮬레이터 t = secondsSinceJ2000 + GMST_offset 이므로 궤도 위상 역산에 필요하다.
const _GMST_OFFSET = _GMST_J2000_RAD / _EARTH_ANGULAR_SPEED;

export async function fetchGpsOrbits() {
  try {
    const controller = new AbortController();
    const tid = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const res = await fetch(TLE_URL, { signal: controller.signal });
    clearTimeout(tid);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    const orbits = parseTLEs(text);
    if (!orbits) throw new Error('TLE 파싱 결과 없음');
    console.info(`[GPS] CelesTrak에서 위성 ${orbits.length}기 궤도 요소 로드 완료`);
    return orbits;
  } catch (e) {
    console.warn('[GPS] TLE fetch 실패, 합성 궤도로 대체합니다:', e.message);
    return null;
  }
}

// ─── TLE 파싱 ─────────────────────────────────────────────────
// 2행 또는 3행(이름+2행) 형식을 모두 처리한다.
// 각 위성 항목에서 inc, raan, argP, M0, n을 추출해 시뮬레이터 형식으로 변환한다.
function parseTLEs(text) {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  const orbits = [];

  let i = 0;
  while (i < lines.length) {
    const l1 = lines[i];
    const l2 = lines[i + 1];
    if (l1?.startsWith('1 ') && l2?.startsWith('2 ')) {
      try {
        const orbit = tleLinesToOrbit(l1, l2);
        if (orbit) orbits.push(orbit);
      } catch {
        // 잘못된 행 건너뜀
      }
      i += 2;
    } else {
      i++;
    }
  }

  return orbits.length >= 4 ? orbits : null;
}

function tleLinesToOrbit(line1, line2) {
  const epochJ2000 = parseTLEEpoch(line1.substring(18, 32).trim());

  const inc  = parseFloat(line2.substring(8,  16)) * Math.PI / 180; // 궤도 경사각 (rad)
  const raan = parseFloat(line2.substring(17, 25)) * Math.PI / 180; // 승교점 적경 (rad)
  const argP = parseFloat(line2.substring(34, 42)) * Math.PI / 180; // 근점 편각 (rad)
  const M0   = parseFloat(line2.substring(43, 51)) * Math.PI / 180; // 에포크 시 평균 근점각 (rad)
  // 평균 운동: rev/day → rad/s
  const n    = parseFloat(line2.substring(52, 63)) * 2 * Math.PI / 86400;

  if (!isFinite(inc) || !isFinite(raan) || !isFinite(n) || n <= 0) return null;

  // 시뮬레이터의 t는 secondsSinceJ2000 + _GMST_OFFSET 이므로,
  // satPosition 에서 (phase + speed*t)가 올바른 위도 인수를 주려면:
  // u(t) = argP + M0 + n*(secondsSinceJ2000 - epochJ2000)
  //      = argP + M0 + n*(t - _GMST_OFFSET - epochJ2000)
  //      = [argP + M0 - n*(epochJ2000 + _GMST_OFFSET)] + n*t
  const phase = argP + M0 - n * (epochJ2000 + _GMST_OFFSET);

  return { inc, raan, phase, speed: n };
}

// TLE 에포크 "YYDDD.DDDDDDDDD" → J2000.0 기준 경과 초 (테스트용 내보내기 포함)
export function parseTLEEpoch(epochStr) {
  const year2d  = parseInt(epochStr.substring(0, 2), 10);
  // GPS 위성은 1980년대 이후 발사 → 57 이상이면 1900년대 (현재까지는 해당 없음, 예외 처리용)
  const year    = year2d >= 57 ? 1900 + year2d : 2000 + year2d;
  const dayFrac = parseFloat(epochStr.substring(2)); // 연내 일수 (1-based, 소수 포함)

  const yearStartUTC = Date.UTC(year, 0, 1);
  const epochUTC     = yearStartUTC + (dayFrac - 1) * 86400e3;
  const J2000_UTC    = Date.UTC(2000, 0, 1, 12, 0, 0);
  return (epochUTC - J2000_UTC) / 1000;
}
