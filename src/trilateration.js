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
export function trilaterate3D(positions, distances) {
  if (positions.length < 4 || distances.length < 4) return null;

  const [p1] = positions;
  const [r1] = distances;

  // 위성 1 방정식을 위성 i 방정식에서 빼서 선형 행을 생성한다.
  // 결과: a·[x, y, z] = b  (제곱항 소거)
  const makeRow = (p, r) => ({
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
  const sol  = gaussElim(A, b);
  return sol ? new THREE.Vector3(sol[0], sol[1], sol[2]) : null;
}

// 행이 4개 이상인 과잉결정 문제를 AᵀA x = Aᵀb 형태의 3×3 문제로 바꾼다.
function normalEquations(rows) {
  const A = Array.from({ length: 3 }, () => Array(3).fill(0));
  const b = Array(3).fill(0);

  rows.forEach(({ a, b: rowB }) => {
    for (let r = 0; r < 3; r++) {
      b[r] += a[r] * rowB;
      for (let c = 0; c < 3; c++) A[r][c] += a[r] * a[c];
    }
  });

  return { A, b };
}

// ─── 가우스 소거법 (Gaussian Elimination) ───────────────────
// 3×3 행렬 A와 우변 벡터 b로 Ax = b의 해를 구한다.
//
// 부분 피벗팅(partial pivoting): 각 단계에서 피벗 열의 절댓값이 가장 큰 행을
// 위로 교환해 부동소수점 나눗셈 오차가 누적되는 것을 줄인다.
// 피벗 값이 1e-10 미만이면 행렬이 사실상 특이(singular)하므로 null을 반환한다.
function gaussElim(A, b) {
  const n = 3;
  const M = A.map((row, i) => [...row, b[i]]); // 확대행렬 [A|b]

  // 전진 소거: 각 열을 기준으로 아래 행의 해당 열 계수를 0으로 만든다.
  for (let c = 0; c < n; c++) {
    // 부분 피벗팅: 현재 열에서 절댓값이 가장 큰 행을 피벗 위치로 올린다.
    let pivot = c;
    for (let r = c + 1; r < n; r++) {
      if (Math.abs(M[r][c]) > Math.abs(M[pivot][c])) pivot = r;
    }
    [M[c], M[pivot]] = [M[pivot], M[c]];
    if (Math.abs(M[c][c]) < 1e-10) return null; // 특이행렬: 위성 배치가 일직선인 경우

    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / M[c][c]; // 소거 계수
      for (let j = c; j <= n; j++) M[r][j] -= f * M[c][j];
    }
  }

  // 후진 대입: 상삼각행렬에서 z → y → x 순서로 해를 역산한다.
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    x[i] = M[i][n];
    for (let j = i + 1; j < n; j++) x[i] -= M[i][j] * x[j];
    x[i] /= M[i][i];
  }
  return x;
}
