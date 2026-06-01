import * as THREE from 'three';

// ─── 삼변측량 (Trilateration) ────────────────────────────────
// 4개 이상의 위성 3D 위치와 각 위성까지의 측정 거리(의사거리)로 수신기 위치를 역산한다.
//
// 원리:
//   위성 i에서 수신기 P = (x, y, z)까지의 거리 방정식:
//     (x - xi)² + (y - yi)² + (z - zi)² = ri²
//
//   위성 1의 방정식을 나머지 세 방정식에서 빼면 x²·y²·z² 항이 소거되어
//   Ax = b 형태의 선형 연립방정식 3개가 된다.
//   이를 가우스 소거법으로 풀면 (x, y, z)를 구할 수 있다.
//
//   최소 4개 위성이 필요한 이유: 미지수가 x, y, z 3개이므로 방정식도 3개가 필요하고,
//   뺄셈에 기준이 되는 방정식 1개를 더해 총 4개의 거리 측정값이 요구된다.
//   위성이 5개 이상이면 모든 선형 방정식을 최소자승 형태로 압축해 더 안정적으로 푼다.

interface LinearRow { a: number[]; b: number; }

export function trilaterate3D(
  positions: THREE.Vector3[],
  distances: number[],
): THREE.Vector3 | null {
  if (positions.length < 4 || distances.length < 4) return null;

  const [p1] = positions;
  const [r1] = distances;

  const makeRow = (p: THREE.Vector3, r: number): LinearRow => ({
    a: [2 * (p.x - p1.x), 2 * (p.y - p1.y), 2 * (p.z - p1.z)],
    b: r1 * r1 - r * r
      + p.x * p.x - p1.x * p1.x
      + p.y * p.y - p1.y * p1.y
      + p.z * p.z - p1.z * p1.z,
  });

  const rows = positions.slice(1).map((p, i) => makeRow(p, distances[i + 1]));
  const { A, b } = rows.length === 3
    ? { A: rows.map(r => r.a), b: rows.map(r => r.b) }
    : normalEquations(rows);
  const sol = gaussElim(A, b);
  return sol ? new THREE.Vector3(sol[0], sol[1], sol[2]) : null;
}

function normalEquations(rows: LinearRow[]): { A: number[][]; b: number[] } {
  const A: number[][] = Array.from({ length: 3 }, () => Array(3).fill(0));
  const b: number[]   = Array(3).fill(0);

  rows.forEach(({ a, b: rowB }) => {
    for (let r = 0; r < 3; r++) {
      b[r] += a[r] * rowB;
      for (let c = 0; c < 3; c++) A[r][c] += a[r] * a[c];
    }
  });

  return { A, b };
}

// ─── 가우스 소거법 (Gaussian Elimination) ───────────────────
// 부분 피벗팅으로 수치 안정성을 높인다. 특이행렬이면 null 반환.
function gaussElim(A: number[][], b: number[]): number[] | null {
  const n = 3;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) {
      if (Math.abs(M[r][c]) > Math.abs(M[pivot][c])) pivot = r;
    }
    [M[c], M[pivot]] = [M[pivot], M[c]];
    if (Math.abs(M[c][c]) < 1e-10) return null;

    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c];
      for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
    }
  }

  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    x[i] = M[i][n];
    for (let j = i + 1; j < n; j++) x[i] -= M[i][j] * x[j];
    x[i] /= M[i][i];
  }
  return x;
}
