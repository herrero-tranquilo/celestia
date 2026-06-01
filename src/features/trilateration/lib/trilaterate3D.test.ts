import { describe, it, expect } from 'vitest';
import * as THREE from 'three';
import { trilaterate3D } from './trilaterate3D.js';

// 수신기에서 각 위성까지의 정확한 유클리드 거리를 계산한다.
function exactDistances(positions: THREE.Vector3[], receiver: THREE.Vector3) {
  return positions.map((p: THREE.Vector3) => p.distanceTo(receiver));
}

describe('trilaterate3D', () => {
  // ── 입력 유효성 ────────────────────────────────────────────

  it('위성이 4기 미만이면 null을 반환한다', () => {
    const pos  = [new THREE.Vector3(417,0,0), new THREE.Vector3(0,417,0), new THREE.Vector3(-417,0,0)];
    const dist = [417, 417, 417];
    expect(trilaterate3D(pos, dist)).toBeNull();
  });

  it('거리 배열이 4 미만이면 null을 반환한다', () => {
    const pos = [
      new THREE.Vector3(417,0,0), new THREE.Vector3(0,417,0),
      new THREE.Vector3(-417,0,0), new THREE.Vector3(0,0,417),
    ];
    expect(trilaterate3D(pos, [1,2,3])).toBeNull();
  });

  // ── 정확해(exact solution) ─────────────────────────────────

  it('위성 4기, 수신기 북극점(0,100,0)을 정확히 역산한다', () => {
    const receiver = new THREE.Vector3(0, 100, 0);
    const positions = [
      new THREE.Vector3(417, 0,   0),
      new THREE.Vector3(0,  417,  0),
      new THREE.Vector3(-417,0,   0),
      new THREE.Vector3(0,  0,  417),
    ];
    const result = trilaterate3D(positions, exactDistances(positions, receiver));

    expect(result).not.toBeNull();
    expect(result!.x).toBeCloseTo(0,   4);
    expect(result!.y).toBeCloseTo(100, 4);
    expect(result!.z).toBeCloseTo(0,   4);
  });

  it('위성 4기, 임의 위치(60,70,-50)를 정확히 역산한다', () => {
    const receiver = new THREE.Vector3(60, 70, -50);
    const positions = [
      new THREE.Vector3( 417,    0,    0),
      new THREE.Vector3(   0,  417,    0),
      new THREE.Vector3(-200,  300, -200),
      new THREE.Vector3( 100, -300,  350),
    ];
    const result = trilaterate3D(positions, exactDistances(positions, receiver));

    expect(result).not.toBeNull();
    expect(result!.x).toBeCloseTo(60,  4);
    expect(result!.y).toBeCloseTo(70,  4);
    expect(result!.z).toBeCloseTo(-50, 4);
  });

  it('적도 위치(100,0,0)를 정확히 역산한다', () => {
    const receiver = new THREE.Vector3(100, 0, 0);
    const positions = [
      new THREE.Vector3(417,   0,   0),
      new THREE.Vector3(  0, 417,   0),
      new THREE.Vector3(  0,   0, 417),
      new THREE.Vector3(-300, 200, -200),
    ];
    const result = trilaterate3D(positions, exactDistances(positions, receiver));

    expect(result).not.toBeNull();
    expect(result!.x).toBeCloseTo(100, 4);
    expect(result!.y).toBeCloseTo(0,   4);
    expect(result!.z).toBeCloseTo(0,   4);
  });

  // ── 과잉결정계(overdetermined) ─────────────────────────────

  it('위성 6기(최소자승)도 올바른 위치를 역산한다', () => {
    const receiver = new THREE.Vector3(30, 80, 40);
    const positions = [
      new THREE.Vector3( 417,    0,    0),
      new THREE.Vector3(   0,  417,    0),
      new THREE.Vector3(-417,    0,    0),
      new THREE.Vector3(   0,    0,  417),
      new THREE.Vector3( 300,  300,    0),
      new THREE.Vector3(-200,  200, -300),
    ];
    const result = trilaterate3D(positions, exactDistances(positions, receiver));

    expect(result).not.toBeNull();
    expect(result!.x).toBeCloseTo(30, 3);
    expect(result!.y).toBeCloseTo(80, 3);
    expect(result!.z).toBeCloseTo(40, 3);
  });

  it('위성 8기(최소자승) 결과가 기준점에서 1e-3 이내다', () => {
    const receiver = new THREE.Vector3(-40, 90, 20);
    const positions = [
      new THREE.Vector3( 417,    0,    0),
      new THREE.Vector3(   0,  417,    0),
      new THREE.Vector3(-417,    0,    0),
      new THREE.Vector3(   0,    0,  417),
      new THREE.Vector3( 300,  250, -100),
      new THREE.Vector3(-200, -300,  200),
      new THREE.Vector3( 100,  350,  250),
      new THREE.Vector3(-350,  150, -150),
    ];
    const result = trilaterate3D(positions, exactDistances(positions, receiver));

    expect(result).not.toBeNull();
    expect(result!.distanceTo(receiver)).toBeLessThan(1e-3);
  });

  // ── 노이즈 내성 ────────────────────────────────────────────

  it('의사거리에 노이즈 ±2가 섞여도 실제 위치 6 이내로 수렴한다', () => {
    const receiver = new THREE.Vector3(0, 100, 0);
    const positions = [
      new THREE.Vector3(417, 0, 0), new THREE.Vector3(0, 417, 0),
      new THREE.Vector3(-417, 0, 0), new THREE.Vector3(0, 0, 417),
      new THREE.Vector3(300, 300, 0), new THREE.Vector3(-200, 200, -300),
    ];
    const noise = 2;
    // 재현 가능한 결정적 노이즈 사용
    const distances = exactDistances(positions, receiver).map((d: number, i: number) =>
      d + noise * (i % 2 === 0 ? 1 : -1),
    );
    const result = trilaterate3D(positions, distances);

    expect(result).not.toBeNull();
    expect(result!.distanceTo(receiver)).toBeLessThan(noise * 3);
  });

  // ── 특이 행렬 ──────────────────────────────────────────────

  it('위성이 모두 동일 직선 위에 있으면(특이 행렬) null을 반환한다', () => {
    const positions = [
      new THREE.Vector3(100, 0, 0),
      new THREE.Vector3(200, 0, 0),
      new THREE.Vector3(300, 0, 0),
      new THREE.Vector3(400, 0, 0),
    ];
    expect(trilaterate3D(positions, [50, 150, 250, 350])).toBeNull();
  });

  it('위성 4기가 모두 동일 평면이면 z 정보가 없어 null을 반환한다', () => {
    // 모든 위성의 z=0 → 방정식의 z 계수가 모두 0 → 특이 행렬
    const receiver = new THREE.Vector3(50, 50, 0);
    const positions = [
      new THREE.Vector3( 417,    0, 0),
      new THREE.Vector3(   0,  417, 0),
      new THREE.Vector3(-417,    0, 0),
      new THREE.Vector3(   0, -417, 0),
    ];
    expect(trilaterate3D(positions, exactDistances(positions, receiver))).toBeNull();
  });
});
