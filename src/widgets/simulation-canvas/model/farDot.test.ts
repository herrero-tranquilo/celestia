import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { farDotOpacity, createFarDot, FAR_DOT_NEAR_RATIO, FAR_DOT_FAR_RATIO } from './farDot.js';

describe('farDotOpacity', () => {
  const R = 100; // sceneRadius

  it('가까우면(비율 ≤ NEAR) 0이다 — 실제 메시가 보이는 거리', () => {
    expect(farDotOpacity(0, R)).toBe(0);
    expect(farDotOpacity(R * FAR_DOT_NEAR_RATIO, R)).toBe(0);
    expect(farDotOpacity(3600, R)).toBe(0); // OrbitControls maxDistance에서도 숨김
  });

  it('멀면(비율 ≥ FAR) 1이다 — 행성이 서브픽셀로 사라지는 거리', () => {
    expect(farDotOpacity(R * FAR_DOT_FAR_RATIO, R)).toBe(1);
    expect(farDotOpacity(1_230_000, R)).toBe(1); // 회합 시 지구-화성 거리
  });

  it('중간 구간에서는 선형으로 페이드한다', () => {
    const mid = R * (FAR_DOT_NEAR_RATIO + FAR_DOT_FAR_RATIO) / 2;
    expect(farDotOpacity(mid, R)).toBeCloseTo(0.5, 10);
  });

  it('0~1 범위를 벗어나지 않는다', () => {
    expect(farDotOpacity(1e12, R)).toBe(1);
    expect(farDotOpacity(-5, R)).toBe(0);
  });

  it('sceneRadius에 비례해 임계 거리가 달라진다', () => {
    expect(farDotOpacity(200 * FAR_DOT_NEAR_RATIO, 200)).toBe(0);
    expect(farDotOpacity(200 * FAR_DOT_FAR_RATIO, 200)).toBe(1);
  });
});

describe('createFarDot', () => {
  it('parent에 추가된 THREE.Points를 반환한다', () => {
    const parent = new THREE.Group();
    const { dot } = createFarDot(parent, 0xffa477);
    expect(dot).toBeInstanceOf(THREE.Points);
    expect(parent.children).toContain(dot);
  });

  it('화면 크기 고정(sizeAttenuation=false)·투명 머티리얼을 사용한다', () => {
    const { material } = createFarDot(new THREE.Group(), 0xffa477);
    expect(material.sizeAttenuation).toBe(false);
    expect(material.transparent).toBe(true);
    expect(material.depthWrite).toBe(false);
    // 행성 중심에 위치하므로 자기 행성 메시에 가려지지 않아야 한다
    expect(material.depthTest).toBe(false);
  });

  it('지정한 색상이 적용된다', () => {
    const { material } = createFarDot(new THREE.Group(), 0xffa477);
    expect(material.color.getHex()).toBe(0xffa477);
  });

  it('초기 opacity는 0이다 (가까운 행성에서 깜빡임 방지)', () => {
    const { material, dot } = createFarDot(new THREE.Group(), 0xffffff);
    expect(material.opacity).toBe(0);
    expect(dot.visible).toBe(false);
  });
});
