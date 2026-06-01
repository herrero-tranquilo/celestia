import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { trilaterate3D } from "./trilateration.js";
import { fetchGpsOrbits } from "./gpsAlmanac.js";

// ─── 상수 ────────────────────────────────────────────────────
const EARTH_R = 100; // 지구 반지름 (씬 단위): 렌더링과 계산의 단일 기준
const KM_PER_UNIT = 6371 / EARTH_R; // 씬 단위 → km 변환 계수 (1 unit ≈ 63.71 km)
// earth.glb 모델의 내부 기준 경도가 실제 그리니치(0°E)보다 동쪽으로 치우쳐 있다.
// 보정값 = 실제 경도 − 모델 표시 경도: 대한민국(실제 127°E)이 모델에서 34.56°E로 표시 → 127 − 34.56
const LON_OFFSET = 92.44;
const ORBIT_R = 417; // 위성 궤도 반지름: 실제 GPS 궤도(26,560 km) / 지구 반지름(6,371 km) ≈ 4.17 비율 적용
const SUN_R = EARTH_R * 3.5; // 실제는 지구 반지름의 약 109배지만 시각화용으로 압축
const SUN_DISTANCE = 2300; // 실제 태양 거리는 훨씬 크므로 시각화용으로 압축
const MOON_R = 14; // 달 반지름: 실제 비율은 0.273(≈27 units)이나 압축된 궤도 거리에서 자연스럽게 보이도록 축소 조정
const MOON_ORBIT_R = 430; // 실제 달 거리는 약 60 지구반지름이지만 시각화용으로 압축
const MIN_ELEVATION = (10 * Math.PI) / 180; // 지평선 위 10도 이상만 사용
const GPS_ORBIT_PERIOD = 11 * 3600 + 58 * 60; // GPS 공전 주기: 약 11시간 58분
const EARTH_ROTATION_PERIOD = 23 * 3600 + 56 * 60 + 4; // 지구 항성일: 약 23시간 56분 4초
const GPS_ANGULAR_SPEED = (2 * Math.PI) / GPS_ORBIT_PERIOD; // 실제 GPS 평균 각속도(rad/s)
const EARTH_ANGULAR_SPEED = (2 * Math.PI) / EARTH_ROTATION_PERIOD; // 실제 지구 자전 각속도(rad/s)
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const GMST_J2000_RAD = 4.894961213; // J2000.0 시점의 GMST = 280.46° (단위: rad)

// ─── 궤도 정의 ───────────────────────────────────────────────
// CelesTrak에서 실제 GPS TLE를 가져오면 실제 위성 궤도 요소를 사용한다.
// 실패 시 24기의 합성 궤도(6면×4기, 55° 경사)로 대체한다.
function makeSyntheticOrbits() {
  const PLANE_COUNT = 6, SATS_PER_PLANE = 4;
  return Array.from({ length: PLANE_COUNT * SATS_PER_PLANE }, (_, i) => {
    const plane = Math.floor(i / SATS_PER_PLANE);
    const slot  = i % SATS_PER_PLANE;
    return {
      inc:   (55 * Math.PI) / 180,
      raan:  (plane * 2 * Math.PI) / PLANE_COUNT,
      phase: (slot  * 2 * Math.PI) / SATS_PER_PLANE + plane * 0.34,
      speed: GPS_ANGULAR_SPEED,
    };
  });
}

const ORBITS = (await fetchGpsOrbits()) ?? makeSyntheticOrbits();
const SAT_COUNT = ORBITS.length;
const SAT_COLORS = Array.from({ length: SAT_COUNT }, (_, i) =>
  new THREE.Color().setHSL(i / SAT_COUNT, 0.9, 0.6).getHex(),
);
const SAT_HEX = SAT_COLORS.map((c) => `#${c.toString(16).padStart(6, "0")}`);

// ─── 렌더러 ──────────────────────────────────────────────────
// WebGL 렌더러를 생성하고 body에 캔버스를 붙인다.
// ACESFilmic 톤매핑으로 HDR 과노출을 부드럽게 압축한다.
function createRenderer() {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); // 레티나 대응, 4× 이상은 성능 낭비
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  document.body.appendChild(renderer.domElement);
  return renderer;
}

// ─── 씬 / 카메라 / 컨트롤 ────────────────────────────────────
// 씬, 원근 카메라, 마우스 궤도 컨트롤을 생성한다.
// dampingFactor가 작을수록 회전 후 관성이 오래 남는다.
function createSceneAndCamera(renderer) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    55,
    innerWidth / innerHeight,
    1,
    8000,
  );
  camera.position.set(0, 280, 660); // ORBIT_R(417) 바깥에서 시작 — 카메라~원점 거리 ≈ 715

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 160;
  controls.maxDistance = 3600;

  return { scene, camera, controls };
}

// ─── 조명 ────────────────────────────────────────────────────
// 환경광(전방향 약한 빛)으로 그림자 영역을 완전히 검게 만들지 않고,
// 방향광(태양)으로 지구 표면에 명암을 준다.
function addLights(scene) {
  scene.add(new THREE.AmbientLight(0x223344, 1.2));
  const sunLight = new THREE.DirectionalLight(0xffeedd, 4);
  scene.add(sunLight);
  return sunLight;
}

// ─── 별 배경 ─────────────────────────────────────────────────
// 5000개의 점을 7000 단위 공간에 무작위 배치해 우주 배경을 만든다.
function createStarField(scene) {
  const arr = new Float32Array(5000 * 3);
  for (let i = 0; i < arr.length; i++) arr[i] = (Math.random() - 0.5) * 7000;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  scene.add(
    new THREE.Points(
      geo,
      new THREE.PointsMaterial({ color: 0xffffff, size: 1.1 }),
    ),
  );
}

// ─── 태양 / 달 ────────────────────────────────────────────────
// 실제 천체 크기와 거리는 GPS 시각화와 함께 보기 어렵기 때문에 압축 스케일로 표시한다.
function createSun(scene, sunDir) {
  const sunGroup = new THREE.Group();
  sunGroup.position.copy(sunDir).multiplyScalar(SUN_DISTANCE);
  scene.add(sunGroup);

  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(SUN_R, 48, 48),
    new THREE.MeshBasicMaterial({ color: 0xfff1b8 }),
  );
  sunGroup.add(sun);

  const speckles = new Float32Array(450 * 3);
  for (let i = 0; i < 450; i++) {
    const theta = Math.random() * 2 * Math.PI;
    const z = Math.random() * 2 - 1;
    const r = Math.sqrt(1 - z * z) * SUN_R * 1.015;
    speckles[i * 3] = r * Math.cos(theta);
    speckles[i * 3 + 1] = z * SUN_R * 1.015;
    speckles[i * 3 + 2] = r * Math.sin(theta);
  }
  const speckleGeo = new THREE.BufferGeometry();
  speckleGeo.setAttribute("position", new THREE.BufferAttribute(speckles, 3));
  sunGroup.add(
    new THREE.Points(
      speckleGeo,
      new THREE.PointsMaterial({
        color: 0xffb347,
        size: 5,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      }),
    ),
  );

  new GLTFLoader().load(
    "/sun_3d_model.glb",
    (gltf) => {
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3()).length();
      const center = box.getCenter(new THREE.Vector3());
      if (size > 0) {
        model.position.sub(center);
        model.scale.setScalar((SUN_R * 2) / size);
      }
      model.traverse((child) => {
        if (!child.isMesh || !child.material) return;
        child.material.emissive = new THREE.Color(0xffa533);
        child.material.emissiveIntensity = 1.7;
        child.material.needsUpdate = true;
      });
      sun.visible = false;
      sunGroup.add(model);
    },
    undefined,
    (error) => {
      console.warn("Failed to load sun model", error);
    },
  );

  return sunGroup;
}

// ─── 달 위치 계산 (Meeus 간이 알고리즘) ──────────────────────
// Meeus "Astronomical Algorithms" 47장의 주요 섭동항을 이용해 황도 경도·위도를 구한 뒤
// 황도 → 적도 좌표로 변환한다. 태양과 동일한 씬 좌표계 관례(Z = -동쪽)를 적용한다.
//
// E 보정: 태양 평균 근점각 M이 포함된 항은 지구 궤도 이심률의 영향을 받으므로
// E = 1 - 0.002516T 로 계수를 조정한다.
function moonPosition(t) {
  const secondsSinceJ2000 = t - GMST_J2000_RAD / EARTH_ANGULAR_SPEED;
  const T  = secondsSinceJ2000 / (86400 * 36525); // J2000.0 기준 율리우스 세기

  // 기본 인수 (°) — 각도를 [0,360) 범위로 정규화
  const norm = x => ((x % 360) + 360) % 360;
  const L0 = norm(218.3164477  + 481267.88123421 * T); // 달 평균 황경
  const D  = norm(297.8501921  + 445267.1114034  * T); // 평균 이각
  const M  = norm(357.5291092  +  35999.0502909  * T); // 태양 평균 근점각
  const Mp = norm(134.9633964  + 477198.8675055  * T); // 달 평균 근점각
  const F  = norm( 93.2720950  + 483202.0175233  * T); // 위도 인수

  const r = x => x * Math.PI / 180;
  const Dr = r(D), Mr = r(M), Mpr = r(Mp), Fr = r(F);

  // 지구 궤도 이심률 보정 (M 포함 항에 적용)
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;

  // 황도 경도 섭동 Σl (단위: 10⁻⁶ °)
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

  // 황도 위도 섭동 Σb (단위: 10⁻⁶ °)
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

  const lambda = r(L0 + Sl / 1e6); // 황도 경도 (rad)
  const beta   = r(Sb / 1e6);       // 황도 위도 (rad)
  const eps    = r(23.4393 - 0.0130 * T); // 황도 경사각

  // 황도 → 적도: 적경 α, 적위 δ
  const alpha = Math.atan2(
    Math.sin(lambda) * Math.cos(eps) - Math.tan(beta) * Math.sin(eps),
    Math.cos(lambda),
  );
  const delta = Math.asin(
    Math.sin(beta) * Math.cos(eps) + Math.cos(beta) * Math.sin(eps) * Math.sin(lambda),
  );

  // 씬 좌표계 (X = 춘분점, Y = 북극, Z = -동쪽) + 시각화용 거리 적용
  return new THREE.Vector3(
    Math.cos(delta) * Math.cos(alpha),
    Math.sin(delta),
    -Math.cos(delta) * Math.sin(alpha),
  ).multiplyScalar(MOON_ORBIT_R);
}

function createMoonTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#9c9c9c";
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 90; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 3 + Math.random() * 18;
    const shade = 95 + Math.random() * 70;
    const gradient = ctx.createRadialGradient(x, y, r * 0.18, x, y, r);
    gradient.addColorStop(0, `rgba(${shade - 35}, ${shade - 35}, ${shade - 35}, 0.45)`);
    gradient.addColorStop(0.55, `rgba(${shade}, ${shade}, ${shade}, 0.22)`);
    gradient.addColorStop(1, "rgba(180, 180, 180, 0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fill();
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createMoon(scene) {
  const moonTexture = createMoonTexture();
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(MOON_R, 32, 32),
    new THREE.MeshPhongMaterial({
      color: 0xb8b8b8,
      map: moonTexture,
      bumpMap: moonTexture,
      bumpScale: 0.8,
      emissive: 0x000000,
      shininess: 2,
    }),
  );
  scene.add(moon);
  return moon;
}

// ─── 지구 ────────────────────────────────────────────────────
// 지구 본체 + 위경도 격자선 + 대기권 글로우를 씬에 추가한다.
// 대기권은 BackSide 반투명 구로 구현해 지구 가장자리에서만 빛이 산란되어 보인다.
function createEarth(scene) {
  const earthGroup = new THREE.Group();
  scene.add(earthGroup);

  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_R, 64, 64),
    new THREE.MeshPhongMaterial({
      color: 0x1155aa,
      emissive: 0x001022,
      specular: 0x336688,
      shininess: 20,
    }),
  );
  earthGroup.add(earth);
  earthGroup.userData.hitTarget = earth;

  const grid = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_R + 0.4, 20, 16),
    new THREE.MeshBasicMaterial({
      color: 0x224466,
      wireframe: true,
      transparent: true,
      opacity: 0.12,
    }),
  );
  earthGroup.add(grid);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(EARTH_R * 1.07, 32, 32),
    new THREE.MeshPhongMaterial({
      color: 0x3366ff,
      transparent: true,
      opacity: 0.06,
      side: THREE.BackSide,
    }),
  );
  earthGroup.add(atmosphere);

  new GLTFLoader().load(
    "/earth.glb",
    (gltf) => {
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      // getBoundingSphere()는 바운딩 박스 대각선 절반(= 실제 구 반지름 × √3)을 반환하므로
      // max(size)/2 로 실제 구 반지름을 직접 구해 스케일 오차를 막는다.
      const size = box.getSize(new THREE.Vector3());
      const modelRadius = Math.max(size.x, size.y, size.z) / 2;
      if (modelRadius > 0) {
        const scale = EARTH_R / modelRadius;
        model.scale.setScalar(scale);
        model.position.copy(center).multiplyScalar(-scale);
      }
      model.traverse((child) => {
        if (!child.isMesh) return;
        child.raycast = () => {};
      });
      earth.visible = false;
      grid.visible = false;
      atmosphere.visible = false;
      earthGroup.add(model);
    },
    undefined,
    (error) => {
      console.warn("Failed to load earth model", error);
    },
  );

  return earthGroup;
}

// ─── 적도선 ──────────────────────────────────────────────────
// 지구 자전축에 수직인 y=0 평면의 큰 원을 적도로 표시한다.
function createEquatorLine(scene) {
  const pts = [];
  for (let u = 0; u <= 2 * Math.PI + 0.01; u += 0.02) {
    pts.push(new THREE.Vector3(Math.cos(u), 0, Math.sin(u)));
  }

  const equator = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
    }),
  );
  equator.scale.setScalar(EARTH_R * 1.01);
  scene.add(equator);
  return equator;
}

// ─── 궤도 역학 ───────────────────────────────────────────────
// 궤도 경사각(inc), 승교점 적경(raan), 위상각 u 로 위성의 3D 위치를 반환한다.
// 케플러 원궤도: 적도 궤도를 먼저 raan으로 회전시킨 뒤 inc로 기울이는 회전 행렬을 적용한다.
function orbitPoint(inc, raan, u) {
  const [ci, si] = [Math.cos(inc), Math.sin(inc)];
  const [cr, sr] = [Math.cos(raan), Math.sin(raan)];
  const [cu, su] = [Math.cos(u), Math.sin(u)];
  return new THREE.Vector3(
    ORBIT_R * (cr * cu - sr * su * ci),
    ORBIT_R * su * si,
    ORBIT_R * (sr * cu + cr * su * ci),
  );
}

// 시각 t에서의 위성 위치 = 초기 위상 + 각속도 × 시간
function satPosition(orbit, t) {
  return orbitPoint(orbit.inc, orbit.raan, orbit.phase + orbit.speed * t);
}

// ─── 궤도 경로선 ─────────────────────────────────────────────
// 각 위성이 한 바퀴 도는 전체 경로를 반투명 선으로 표시한다.
function createOrbitLines(scene) {
  ORBITS.forEach((orbit, i) => {
    const pts = [];
    for (let u = 0; u <= 2 * Math.PI + 0.01; u += 0.03)
      pts.push(orbitPoint(orbit.inc, orbit.raan, u));
    scene.add(
      new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({
          color: SAT_COLORS[i],
          transparent: true,
          opacity: 0.18,
        }),
      ),
    );
  });
}

// ─── 위성 메시 ───────────────────────────────────────────────
// 위성을 팔면체(OctahedronGeometry)로 표현한다.
// 팔면체는 구보다 폴리곤 수가 적어 가볍고, 인공위성 외형을 연상시킨다.
function createSatelliteMeshes(scene) {
  return ORBITS.map((_, i) => {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(4.5, 0),
      new THREE.MeshPhongMaterial({
        color: SAT_COLORS[i],
        emissive: SAT_COLORS[i],
        emissiveIntensity: 0.7,
        shininess: 80,
      }),
    );
    scene.add(m);
    return m;
  });
}

// ─── 신호 거리 구 ────────────────────────────────────────────
// 각 위성을 중심으로 "의사거리" 반지름의 반투명 구를 씬에 추가한다.
// 4개의 구가 한 점에서 교차하는 지점이 수신기 위치를 나타낸다 (삼변측량 원리).
function createRangeSpheres(scene) {
  return ORBITS.map((_, i) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 32),
      new THREE.MeshBasicMaterial({
        color: SAT_COLORS[i],
        transparent: true,
        opacity: 0.033,
        side: THREE.DoubleSide,
        depthWrite: false, // 반투명 구끼리 겹칠 때 z-fighting 방지
      }),
    );
    scene.add(m);
    return m;
  });
}

// ─── 위성→수신기 신호선 ──────────────────────────────────────
// 위성에서 실제 수신기까지 전파가 도달하는 경로를 선으로 시각화한다.
function createSignalLines(scene) {
  return ORBITS.map((_, i) => {
    const geo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const line = new THREE.Line(
      geo,
      new THREE.LineBasicMaterial({
        color: SAT_COLORS[i],
        transparent: true,
        opacity: 0.4,
      }),
    );
    scene.add(line);
    return line;
  });
}

// ─── 수신기 메시 ─────────────────────────────────────────────
// 초록 구 = 지구 위를 이동하는 실제 수신기 위치
// 빨간 구 = 삼변측량으로 역산한 추정 위치
function createReceiverMeshes(scene) {
  const trueMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 16, 16),
    new THREE.MeshPhongMaterial({
      color: 0x00ff88,
      emissive: 0x00cc55,
      emissiveIntensity: 1.0,
    }),
  );
  scene.add(trueMesh);

  const estMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 16, 16),
    new THREE.MeshPhongMaterial({
      color: 0xff3333,
      emissive: 0xcc1111,
      emissiveIntensity: 1.0,
    }),
  );
  scene.add(estMesh);

  return { trueMesh, estMesh };
}

// ─── 오차 벡터선 ─────────────────────────────────────────────
// 실제 위치와 추정 위치 사이를 노란 선으로 연결해 오차의 방향과 크기를 보여준다.
function createErrorLine(scene) {
  const errGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(),
    new THREE.Vector3(),
  ]);
  const errLine = new THREE.Line(
    errGeo,
    new THREE.LineBasicMaterial({
      color: 0xffee00,
      transparent: true,
      opacity: 0.85,
    }),
  );
  scene.add(errLine);
  return { errGeo, errLine };
}

// ─── 노이즈 컨트롤 ───────────────────────────────────────────
// 슬라이더 값을 클럭 노이즈 크기로 사용한다.
// 실제 GPS에서 위성 클럭 오차·전리층 지연 등이 의사거리에 추가 편향을 만들어 위치 오차를 일으킨다.
function setupNoiseControl() {
  const noiseSlider = document.getElementById("noise-slider");
  const noiseValEl = document.getElementById("noise-value");
  let noiseLevel = 0;
  noiseSlider.addEventListener("input", () => {
    noiseLevel = parseFloat(noiseSlider.value);
    noiseValEl.textContent = Math.round(noiseLevel * KM_PER_UNIT);
  });
  // 클로저로 현재 노이즈 수준을 애니메이션 루프에 노출
  return () => noiseLevel;
}

// ─── 시간 배속 컨트롤 ─────────────────────────────────────────
// 실제 GPS 공전속도는 유지하고, 시뮬레이션 시간이 흐르는 속도만 조절한다.
function setupTimeControl() {
  const timeSlider = document.getElementById("time-slider");
  const timeInput = document.getElementById("time-value");
  let timeScale = parseFloat(timeSlider.value);

  const clampTimeScale = (value) =>
    THREE.MathUtils.clamp(
      Number.isFinite(value) ? value : 1,
      parseFloat(timeSlider.min),
      parseFloat(timeSlider.max),
    );

  const setTimeScale = (value, commitInput = true) => {
    timeScale = clampTimeScale(value);
    timeSlider.value = timeScale;
    if (commitInput) timeInput.value = timeScale.toFixed(0);
  };

  timeSlider.addEventListener("input", () => {
    setTimeScale(parseFloat(timeSlider.value));
  });

  timeInput.addEventListener("input", () => {
    setTimeScale(parseFloat(timeInput.value), false);
  });

  timeInput.addEventListener("change", () => {
    setTimeScale(parseFloat(timeInput.value));
  });

  setTimeScale(timeScale);

  return () => timeScale;
}

// ─── 시뮬레이션 시간 표시 ─────────────────────────────────────
// simTime은 J2000 기준 경과 초이므로 역산해 UTC 시각을 표시한다.
function updateTimeDisplay(simTime, timeScale) {
  const J2000_UTC = Date.UTC(2000, 0, 1, 12, 0, 0);
  const d = new Date(J2000_UTC + simTime * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  const utcStr = `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())} `
               + `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
  document.getElementById("title-badge").textContent = `${utcStr}  ·  ×${Math.round(timeScale)}`;
}

// ─── 목표물 위치 컨트롤 ─────────────────────────────────────────
// 자동 이동을 끄면 지구 표면 클릭 지점을 실제 수신기 위치로 사용한다.
// Raycaster는 화면 좌표의 마우스 클릭을 3D 광선으로 바꾸고, 지구 구와의 교점을 찾는다.
function setupTargetControl(renderer, camera, earth, getSimTime) {
  const autoTargetEl = document.getElementById("auto-target");
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let manualTargetLocal = null;
  const hitTarget = earth.userData.hitTarget ?? earth;

  renderer.domElement.addEventListener("dblclick", (event) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(hitTarget, false)[0];
    if (!hit) return;

    manualTargetLocal = hit.point
      .clone()
      .normalize()
      .multiplyScalar(EARTH_R)
      .applyAxisAngle(Y_AXIS, -earthRotationAngle(getSimTime()));
    autoTargetEl.checked = false;
  });

  return (t) =>
    autoTargetEl.checked || !manualTargetLocal
      ? computeTruePosition(t)
      : earthFixedToWorld(manualTargetLocal, t);
}

// ─── 수신기 실제 위치 계산 ───────────────────────────────────
// 지구 고정 좌표로 초기 위치를 정의하고, applyAxisAngle로 지구 자전을 반영한다.
// 모델 경도 = 실제 경도 − LON_OFFSET 으로 변환해야 시각적 위치와 표시 좌표가 일치한다.
function computeTruePosition(t) {
  const lat      = 37.57 * Math.PI / 180;              // 서울 위도
  const modelLon = (126.98 - LON_OFFSET) * Math.PI / 180; // 실제 126.98°E → 모델 경도
  const ef = new THREE.Vector3(
    EARTH_R * Math.cos(lat) * Math.cos(modelLon),
    EARTH_R * Math.sin(lat),
    EARTH_R * Math.cos(lat) * Math.sin(modelLon),
  );
  return ef.applyAxisAngle(Y_AXIS, earthRotationAngle(t));
}

function earthRotationAngle(t) {
  return t * EARTH_ANGULAR_SPEED;
}

function earthFixedToWorld(localPos, t) {
  return localPos.clone().applyAxisAngle(Y_AXIS, earthRotationAngle(t));
}

// ─── 세계 좌표 → 지리 좌표 변환 ──────────────────────────────
// 지구 자전만큼 역회전해 지구 고정(Earth-Fixed) 좌표를 구한 뒤 구면 좌표로 변환한다.
// LON_OFFSET으로 모델 내부 기준 경도를 실제 그리니치 본초자오선에 맞춘다.
function worldToGeo(worldPos, t) {
  const ef  = worldPos.clone().applyAxisAngle(Y_AXIS, -earthRotationAngle(t));
  const r   = ef.length();
  const lat = Math.asin(THREE.MathUtils.clamp(ef.y / r, -1, 1)) * (180 / Math.PI);
  // LON_OFFSET 보정 후 [-180, 180] 범위로 정규화
  const lon = (Math.atan2(ef.z, ef.x) * (180 / Math.PI) + LON_OFFSET + 180) % 360 - 180;
  return { lat, lon };
}

// ─── 의사거리 계산 ───────────────────────────────────────────
// 각 위성에서 수신기까지의 실거리에 균일 분포 노이즈를 더해 의사거리를 만든다.
// GPS 수신기는 전파 도달 시간으로 거리를 측정하므로 클럭 오차가 그대로 거리 오차가 된다.
function computePseudoranges(satPos, truePos, noiseLevel) {
  return satPos.map(
    (sp) => sp.distanceTo(truePos) + (Math.random() - 0.5) * 2 * noiseLevel,
  );
}

// ─── 위성 가시성 계산 ─────────────────────────────────────────
// 수신기 기준 지평선 아래에 있는 위성은 지구에 가려져 신호를 받을 수 없다.
// up·toSat = sin(고도각)이므로 10도 이상 떠 있는 위성만 계산에 사용한다.
function getVisibleSatellites(satPos, truePos) {
  const up = truePos.clone().normalize();
  return satPos
    .map((pos, index) => {
      const toSat = pos.clone().sub(truePos).normalize();
      const elevation = Math.asin(THREE.MathUtils.clamp(up.dot(toSat), -1, 1));
      return { index, pos, elevation, visible: elevation >= MIN_ELEVATION };
    })
    .filter((sat) => sat.visible);
}

// ─── HUD 갱신 ────────────────────────────────────────────────
// 매 프레임 가시 위성별 의사거리(km)와 위치 오차를 위도·경도로 렌더링한다.
// 실제 GPS 의사거리(≈20,000 km)와 같은 스케일이 나온다.
// 오차 색상: 50 km 미만(초록) → 300 km 미만(노랑) → 초과(빨강)
function updateHUD(visibleSats, distances, truePos, est, t) {
  const satDataEl = document.getElementById("sat-data");
  const errorEl   = document.getElementById("error-display");

  satDataEl.innerHTML =
    `<div class="sat-summary">VISIBLE: <b>${visibleSats.length}</b> / ${SAT_COUNT}</div>` +
    visibleSats
      .slice(0, 10)
      .map(
        (sat, i) =>
          `<div class="sat-row">
      <span class="dot" style="background:${SAT_HEX[sat.index]}"></span>
      SAT-${sat.index + 1} &nbsp;&nbsp; <b>${(distances[i] * KM_PER_UNIT).toFixed(0)}</b> km
      <span class="elev">${((sat.elevation * 180) / Math.PI).toFixed(0)}°</span>
    </div>`,
      )
      .join("");

  const trueGeo = worldToGeo(truePos, t);

  if (!est) {
    errorEl.innerHTML = `
      <div class="coord-row"><span class="coord-label">TRUE</span><span class="coord-val">${fgeo(trueGeo)}</span></div>
      <div class="error-val" style="color:#ff4444">NEED ≥4 SATELLITES</div>
    `;
    return Infinity;
  }

  const estGeo  = worldToGeo(est, t);
  const err     = est.distanceTo(truePos);           // 씬 단위 (errLine에 사용)
  const err_km  = err * KM_PER_UNIT;
  const errColor = err_km < 50 ? "#44ff88" : err_km < 300 ? "#ffee44" : "#ff4444";

  errorEl.innerHTML = `
    <div class="coord-row"><span class="coord-label">TRUE</span><span class="coord-val">${fgeo(trueGeo)}</span></div>
    <div class="coord-row"><span class="coord-label">EST</span><span class="coord-val">${fgeo(estGeo)}</span></div>
    <div class="error-val" style="color:${errColor}">ERROR: ${err_km.toFixed(1)} km</div>
  `;

  return err; // 씬 단위로 반환 (errLine 가시성 임계값에 사용)
}

// 위도·경도를 "25.71°N, 0.00°E" 형식으로 포맷
function fgeo({ lat, lon }) {
  return `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? "N" : "S"}, `
       + `${Math.abs(lon).toFixed(2)}°${lon >= 0 ? "E" : "W"}`;
}

// ─── 초기화 ──────────────────────────────────────────────────
const renderer = createRenderer();
const { scene, camera, controls } = createSceneAndCamera(renderer);

// ─── 실시간 동기화 ────────────────────────────────────────────
// 현재 UTC를 J2000.0 기준 경과 초로 변환한 뒤, J2000에서의 GMST 오프셋을 더해
// earthRotationAngle(t) = GMST(현재) 가 되는 초기 시뮬레이션 시각을 반환한다.
// GMST(t) = GMST_J2000 + ω_Earth × t  →  t₀ = t_J2000 + GMST_J2000 / ω_Earth
function computeInitialSimTime() {
  const J2000_UTC = Date.UTC(2000, 0, 1, 12, 0, 0); // J2000.0 = 2000-01-01 12:00 UTC
  const secondsSinceJ2000 = (Date.now() - J2000_UTC) / 1000;
  return secondsSinceJ2000 + GMST_J2000_RAD / EARTH_ANGULAR_SPEED;
}

// ─── 태양 방향 계산 (Meeus 간이 알고리즘) ────────────────────
// t (J2000 + GMST 오프셋 기반 시뮬레이션 초)에서 J2000 경과 일수를 역산한 뒤
// 황도 좌표 → 적도 좌표 → 씬 월드 좌표로 변환해 태양 방향 단위벡터를 반환한다.
//
// 씬 좌표계 관례: X = 춘분점, Y = 북극, Z = -동쪽
// (applyAxisAngle(Y, +θ)가 X를 (cosθ, 0, -sinθ) 방향으로 회전시키므로 east = -Z)
// 따라서 적경 α(동쪽 증가)에 대해 Z 성분에 -sin(α)를 사용한다.
function computeSunDirection(t) {
  const secondsSinceJ2000 = t - GMST_J2000_RAD / EARTH_ANGULAR_SPEED;
  const d = secondsSinceJ2000 / 86400; // J2000.0 이후 율리우스일 수

  // 황도 경도 λ (태양이 황도 위를 움직이는 각도)
  const L_deg = (280.460 + 0.9856474 * d) % 360;                // 평균 황경 (°)
  const g_rad = ((357.528 + 0.9856003 * d) % 360) * Math.PI / 180; // 평균 근점각 (rad)
  const lam   = (L_deg + 1.915 * Math.sin(g_rad) + 0.020 * Math.sin(2 * g_rad)) * Math.PI / 180;

  const eps = (23.439 - 0.0000004 * d) * Math.PI / 180; // 황도 경사각 ε

  // 황도 → 적도: 적경 α, 적위 δ
  const alpha = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam));
  const delta = Math.asin(Math.sin(eps) * Math.sin(lam));

  return new THREE.Vector3(
    Math.cos(delta) * Math.cos(alpha),          // X = 춘분점 방향
    Math.sin(delta),                             // Y = 북극 방향
    -Math.cos(delta) * Math.sin(alpha),          // Z = -동쪽 (씬 관례)
  );
}

// ─── 씬 오브젝트 생성 ─────────────────────────────────────────
const clock = new THREE.Clock();
let t = computeInitialSimTime(); // 태양·지구·위성 초기 방향 계산에도 사용

const sunLight = addLights(scene);
const initialSunDir = computeSunDirection(t);
sunLight.position.copy(initialSunDir).multiplyScalar(SUN_DISTANCE);

createStarField(scene);
const sun = createSun(scene, initialSunDir);
const earth = createEarth(scene);
const equatorLine = createEquatorLine(scene);
const moon = createMoon(scene);
createOrbitLines(scene);
const satMeshes = createSatelliteMeshes(scene);
const rangeSpheres = createRangeSpheres(scene);
const signalLines = createSignalLines(scene);
const { trueMesh, estMesh } = createReceiverMeshes(scene);
const { errGeo, errLine } = createErrorLine(scene);
const getNoiseLevel = setupNoiseControl();
const getTimeScale = setupTimeControl();

// ─── 애니메이션 루프 ─────────────────────────────────────────
const getTargetPosition = setupTargetControl(renderer, camera, earth, () => t);

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  const simDt = dt * getTimeScale();
  t += simDt;
  updateTimeDisplay(t, getTimeScale());

  // 위성 위치 갱신 및 메시 회전
  const satPos = ORBITS.map((orbit, i) => {
    const pos = satPosition(orbit, t);
    satMeshes[i].position.copy(pos);
    satMeshes[i].rotation.x += dt * 1.4;
    satMeshes[i].rotation.y += dt * 1.9;
    return pos;
  });

  // 실제 수신기 위치와 가시 위성만 골라 의사거리 계산
  const truePos = getTargetPosition(t);
  const visibleSats = getVisibleSatellites(satPos, truePos);
  const visiblePos = visibleSats.map((sat) => sat.pos);
  const distances = computePseudoranges(visiblePos, truePos, getNoiseLevel());
  trueMesh.position.copy(truePos);

  // 거리 구 반지름과 신호선 양 끝점 갱신
  satPos.forEach((sp, i) => {
    const visibleIndex = visibleSats.findIndex((sat) => sat.index === i);
    const isVisible = visibleIndex !== -1;
    rangeSpheres[i].visible = isVisible;
    signalLines[i].visible = isVisible;
    if (!isVisible) return;

    rangeSpheres[i].position.copy(sp);
    rangeSpheres[i].scale.setScalar(distances[visibleIndex]);
    signalLines[i].geometry.setFromPoints([sp, truePos]);
  });

  // 삼변측량으로 수신기 위치 추정 후 HUD·오차선 갱신
  const est =
    visibleSats.length >= 4 ? trilaterate3D(visiblePos, distances) : null;
  if (est && isFinite(est.x) && isFinite(est.y) && isFinite(est.z)) {
    estMesh.position.copy(est);
    estMesh.visible = true;

    const err = updateHUD(visibleSats, distances, truePos, est, t);
    errGeo.setFromPoints([truePos, est]);
    errLine.visible = err > 0.5; // 오차가 거의 없으면 선 숨김
  } else {
    estMesh.visible = false;
    errLine.visible = false;
    updateHUD(visibleSats, distances, truePos, null, t);
  }

  earth.rotation.y = earthRotationAngle(t); // 실제 지구 자전속도에 시간 배속 적용

  // 태양 위치를 Meeus 알고리즘으로 계산해 시각과 조명 방향을 매 프레임 갱신한다.
  const sunDir = computeSunDirection(t);
  sun.position.copy(sunDir).multiplyScalar(SUN_DISTANCE);
  sunLight.position.copy(sunDir).multiplyScalar(SUN_DISTANCE);

  moon.position.copy(moonPosition(t));
  moon.rotation.y += simDt * 0.00008;
  controls.update();
  renderer.render(scene, camera);
}

window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

animate();
