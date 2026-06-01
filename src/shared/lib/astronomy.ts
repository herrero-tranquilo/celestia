import { GMST_J2000_S } from '@/shared/config/constants.js';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

// ─── 태양 방향 (Meeus 간이) ───────────────────────────────────
// 씬 좌표계 관례: X = 춘분점, Y = 북극, Z = -동쪽
export function sunDirection(t: number): Vec3 {
  const d     = (t - GMST_J2000_S) / 86400;
  const L_deg = (280.460 + 0.9856474 * d) % 360;
  const g_rad = ((357.528 + 0.9856003 * d) % 360) * Math.PI / 180;
  const lam   = (L_deg + 1.915 * Math.sin(g_rad) + 0.020 * Math.sin(2 * g_rad)) * Math.PI / 180;
  const eps   = (23.439 - 0.0000004 * d) * Math.PI / 180;
  const alpha = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  const delta = Math.asin(Math.sin(eps) * Math.sin(lam));
  return {
    x:  Math.cos(delta) * Math.cos(alpha),
    y:  Math.sin(delta),
    z: -Math.cos(delta) * Math.sin(alpha),
  };
}

// ─── 달 방향 (Meeus 47장 주요 섭동항) ────────────────────────
// 단위벡터 반환. 실제 거리 스케일 적용은 호출부에서 한다.
export function moonDirection(t: number): Vec3 {
  const T    = (t - GMST_J2000_S) / (86400 * 36525);
  const norm = (x: number) => ((x % 360) + 360) % 360;
  const L0   = norm(218.3164477  + 481267.88123421 * T);
  const D    = norm(297.8501921  + 445267.1114034  * T);
  const M    = norm(357.5291092  +  35999.0502909  * T);
  const Mp   = norm(134.9633964  + 477198.8675055  * T);
  const F    = norm( 93.2720950  + 483202.0175233  * T);
  const deg  = (x: number) => x * Math.PI / 180;
  const Dr = deg(D), Mr = deg(M), Mpr = deg(Mp), Fr = deg(F);
  const E    = 1 - 0.002516 * T - 0.0000074 * T * T;

  const Sl =
    6288774 * Math.sin(Mpr) +
    1274027 * Math.sin(2*Dr - Mpr) +
     658314 * Math.sin(2*Dr) +
     213618 * Math.sin(2*Mpr) +
    -185116 * E * Math.sin(Mr) +
    -114332 * Math.sin(2*Fr) +
      58793 * Math.sin(2*Dr - 2*Mpr) +
      57066 * E * Math.sin(2*Dr - Mr - Mpr) +
      53322 * Math.sin(2*Dr + Mpr) +
      45758 * E * Math.sin(2*Dr - Mr) +
     -40923 * E * Math.sin(Mr - Mpr) +
     -34720 * Math.sin(Dr) +
     -30383 * E * Math.sin(Mr + Mpr) +
      15327 * Math.sin(2*Dr - 2*Fr) +
     -12528 * Math.sin(Mpr + 2*Fr);

  const Sb =
    5128122 * Math.sin(Fr) +
     280602 * Math.sin(Mpr + Fr) +
     277693 * Math.sin(Mpr - Fr) +
     173237 * Math.sin(2*Dr - Fr) +
      55413 * Math.sin(2*Dr - Mpr + Fr) +
      46271 * Math.sin(2*Dr - Mpr - Fr) +
      32573 * Math.sin(2*Dr + Fr) +
      17198 * Math.sin(2*Mpr + Fr) +
       9266 * Math.sin(2*Dr + Mpr - Fr) +
       8822 * Math.sin(2*Mpr - Fr);

  const lambda = deg(L0 + Sl / 1e6);
  const beta   = deg(Sb / 1e6);
  const eps    = deg(23.4393 - 0.0130 * T);
  const alpha  = Math.atan2(
    Math.sin(lambda) * Math.cos(eps) - Math.tan(beta) * Math.sin(eps),
    Math.cos(lambda),
  );
  const delta  = Math.asin(
    Math.sin(beta) * Math.cos(eps) + Math.cos(beta) * Math.sin(eps) * Math.sin(lambda),
  );
  return {
    x:  Math.cos(delta) * Math.cos(alpha),
    y:  Math.sin(delta),
    z: -Math.cos(delta) * Math.sin(alpha),
  };
}
