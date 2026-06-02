// ─── 물리·천문 상수 ───────────────────────────────────────────
// 실제 측정값이나 국제 표준에서 비롯된 값들.
// 씬 스케일(EARTH_R 등)과 무관하므로 렌더링 코드와 분리해 관리한다.

// ── 지구 ──────────────────────────────────────────────────────
export const EARTH_RADIUS_KM       = 6371;                                  // 지구 평균 반지름 (km)
export const EARTH_ROTATION_PERIOD = 23 * 3600 + 56 * 60 + 4;              // 항성일: 23h 56m 4s (s)
export const EARTH_ANGULAR_SPEED   = (2 * Math.PI) / EARTH_ROTATION_PERIOD; // 자전 각속도 (rad/s)

// J2000.0(2000-01-01 12:00 UTC) 시점의 그리니치 항성시 (GMST)
export const GMST_J2000_RAD = 4.894961213; // 280.46° → rad

// 시뮬레이터 t = secondsSinceJ2000 + GMST_J2000_S 로 정의된다.
// earthRotationAngle(t) = t × ω_Earth 가 현재 GMST와 일치하도록 하는 시간 오프셋 (s).
export const GMST_J2000_S = GMST_J2000_RAD / EARTH_ANGULAR_SPEED;

// ── 씬 스케일 ─────────────────────────────────────────────────
// 지구 sceneRadius=100 기준. 1 scene unit = 63.71 km
export const EARTH_SCENE_RADIUS  = 100;
export const SCENE_KM_PER_UNIT   = EARTH_RADIUS_KM / EARTH_SCENE_RADIUS;

// ── 태양 ──────────────────────────────────────────────────────
export const SUN_RADIUS_KM    = 696_000;                                   // 태양 반지름 (km)
export const SUN_DISTANCE_KM  = 149_597_870;                               // 지구-태양 평균 거리, 1 AU (km)
export const SUN_SCENE_RADIUS  = Math.round(SUN_RADIUS_KM   / SCENE_KM_PER_UNIT); // ~10,922 scene units
export const SUN_SCENE_DISTANCE = Math.round(SUN_DISTANCE_KM / SCENE_KM_PER_UNIT); // ~2,348,000 scene units

// ── GPS ───────────────────────────────────────────────────────
export const GPS_ORBIT_PERIOD    = 11 * 3600 + 58 * 60;             // 공전 주기: 11h 58m (s)
export const GPS_ORBIT_RADIUS_KM = 26560;                            // 궤도 반지름 ≈ 지구 반지름 × 4.17 (km)
export const GPS_ANGULAR_SPEED   = (2 * Math.PI) / GPS_ORBIT_PERIOD; // 평균 공전 각속도 (rad/s)
export const GPS_INCLINATION_DEG = 55;                               // 궤도 경사각 (°)
export const GPS_PLANE_COUNT     = 6;                                // 궤도면 수
export const GPS_SATS_PER_PLANE  = 4;                                // 궤도면당 기준 위성 수

// 지평선 아래 위성은 지구에 가려 신호 수신 불가 — 10° 이상만 사용
export const MIN_ELEVATION_DEG = 10;
export const MIN_ELEVATION_RAD = MIN_ELEVATION_DEG * Math.PI / 180;
