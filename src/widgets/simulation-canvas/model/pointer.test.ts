import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { pointerToNDC } from './pointer.js';

const RECT = { left: 0, top: 0, width: 800, height: 600 };

describe('pointerToNDC', () => {
  it('THREE.Vector2를 반환한다', () => {
    expect(pointerToNDC(0, 0, RECT)).toBeInstanceOf(THREE.Vector2);
  });

  it('중앙 클릭은 (0, 0)이다', () => {
    const ndc = pointerToNDC(400, 300, RECT);
    expect(ndc.x).toBeCloseTo(0, 10);
    expect(ndc.y).toBeCloseTo(0, 10);
  });

  it('좌상단은 (-1, 1), 우하단은 (1, -1)이다', () => {
    const tl = pointerToNDC(0, 0, RECT);
    expect(tl.x).toBeCloseTo(-1, 10);
    expect(tl.y).toBeCloseTo(1, 10);

    const br = pointerToNDC(800, 600, RECT);
    expect(br.x).toBeCloseTo(1, 10);
    expect(br.y).toBeCloseTo(-1, 10);
  });

  it('rect의 left/top 오프셋을 반영한다', () => {
    const rect = { left: 100, top: 50, width: 800, height: 600 };
    const ndc  = pointerToNDC(500, 350, rect); // rect 내부 중앙
    expect(ndc.x).toBeCloseTo(0, 10);
    expect(ndc.y).toBeCloseTo(0, 10);
  });
});
