import * as THREE from 'three';

// 카메라 거리 / sceneRadius 비율 기준.
// NEAR(300): 메시 시직경 ~6px — 점이 페이드인 시작 (OrbitControls maxDistance 3600 = 비율 36 << NEAR)
// FAR(600): 메시 ~3px 이하로 식별 불가 — 점 완전 표시
export const FAR_DOT_NEAR_RATIO = 300;
export const FAR_DOT_FAR_RATIO  = 600;

/** 카메라 거리에 따른 원거리 점 불투명도 (0~1, NEAR~FAR 비율 구간에서 선형 페이드) */
export function farDotOpacity(camDistance: number, sceneRadius: number): number {
  const ratio = camDistance / sceneRadius;
  return THREE.MathUtils.clamp(
    (ratio - FAR_DOT_NEAR_RATIO) / (FAR_DOT_FAR_RATIO - FAR_DOT_NEAR_RATIO), 0, 1,
  );
}

export interface FarDot {
  dot:      THREE.Points;
  material: THREE.PointsMaterial;
}

/**
 * 원거리에서 행성을 실제 밤하늘처럼 화면 크기 고정 점으로 표시.
 * 행성 그룹(parent)의 원점에 위치하며, opacity는 매 프레임 farDotOpacity로 갱신한다.
 */
export function createFarDot(parent: THREE.Object3D, color: number): FarDot {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0]), 3));

  const material = new THREE.PointsMaterial({
    color,
    size: 7,                 // px (sizeAttenuation=false → 화면 크기 고정)
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false, // 행성 중심에 위치 — 자기 행성 메시에 가려지지 않도록
  });

  const dot = new THREE.Points(geometry, material);
  dot.visible = false;
  parent.add(dot);
  return { dot, material };
}
