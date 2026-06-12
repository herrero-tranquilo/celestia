import { GMST_J2000_S } from '@/shared/config/constants.js';

/**
 * J2000.0 시점의 평균 황경(mean longitude, °)으로부터 orbitPhase를 계산한다.
 *
 * 시뮬레이터 시간은 t = secondsSinceJ2000 + GMST_J2000_S 로 정의되므로,
 * J2000 시점(t = GMST_J2000_S)에 공전 각도 ω·t + phase가 평균 황경과
 * 일치하려면 phase = L − ω·GMST_J2000_S 이어야 한다.
 *
 * 원궤도 근사(이심률 무시)이므로 실제 위치와 수 도(°) 이내의 오차가 있다.
 */
export function orbitPhaseFromMeanLongitude(
  meanLongitudeDegJ2000: number,
  orbitAngularSpeed: number,
): number {
  return meanLongitudeDegJ2000 * Math.PI / 180 - orbitAngularSpeed * GMST_J2000_S;
}
