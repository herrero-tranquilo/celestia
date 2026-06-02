import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { trilaterate3D } from '@/features/trilateration';
import { geoToLocal } from './geoToLocal.js';
import type { SatelliteOrbit } from '@/entities/satellite';
import type { PlanetConfig } from '@/entities/planet';
import { GMST_J2000_S, MIN_ELEVATION_RAD as MIN_ELEVATION } from '@/shared/config/constants.js';
import { sunDirection, moonDirection } from '@/shared/lib/astronomy.js';

export interface GeoCoords {
  lat: number;
  lon: number;
}

export interface VisibleSat {
  index: number;
  elevationDeg: number;
}

export interface FrameData {
  visibleSats:  VisibleSat[];
  distancesKm:  number[];
  satCount:     number;
  satHex:       string[];
  trueGeo:      GeoCoords;
  estGeo:       GeoCoords | null;
  errorKm:      number | null;
  utcStr:       string;
  timeScale:    number;
}

export interface SimCallbacks {
  getNoise:      () => number;
  getTimeScale:  () => number;
  getAutoTarget: () => boolean;
  onFrameData:   (data: FrameData) => void;
  onTargetSet:   () => void;
}

export interface SimHandle {
  dispose:      () => void;
  setGeoTarget: (lat: number, lon: number) => void;
  switchPlanet: (planet: PlanetConfig) => void;
}

const PLANET_SPACING = 900;
const SUN_R          = 350;
const SUN_DISTANCE   = 2300;
const MOON_R         = 14;
const MOON_ORBIT_R   = 430;
const Y_AXIS         = new THREE.Vector3(0, 1, 0);

function computeInitialSimTime() {
  const J2000_UTC = Date.UTC(2000, 0, 1, 12, 0, 0);
  return (Date.now() - J2000_UTC) / 1000 + GMST_J2000_S;
}

// ─── 씬 오브젝트 생성 헬퍼 ───────────────────────────────────
function addLights(scene: THREE.Scene) {
  scene.add(new THREE.AmbientLight(0x223344, 1.2));
  const sunLight = new THREE.DirectionalLight(0xffeedd, 4);
  scene.add(sunLight);
  return sunLight;
}

function createStarField(scene: THREE.Scene) {
  const arr = new Float32Array(5000 * 3);
  for (let i = 0; i < arr.length; i++) arr[i] = (Math.random() - 0.5) * 7000;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.1 })));
}

function createSun(scene: THREE.Scene, dir: { x: number; y: number; z: number }) {
  const sunGroup = new THREE.Group();
  sunGroup.position.set(dir.x, dir.y, dir.z).multiplyScalar(SUN_DISTANCE);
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
    speckles[i * 3]     = r * Math.cos(theta);
    speckles[i * 3 + 1] = z * SUN_R * 1.015;
    speckles[i * 3 + 2] = r * Math.sin(theta);
  }
  const speckleGeo = new THREE.BufferGeometry();
  speckleGeo.setAttribute('position', new THREE.BufferAttribute(speckles, 3));
  sunGroup.add(new THREE.Points(speckleGeo, new THREE.PointsMaterial({
    color: 0xffb347, size: 5, transparent: true, opacity: 0.55, depthWrite: false,
  })));

  new GLTFLoader().load('/sun_3d_model.glb', (gltf) => {
    const model = gltf.scene;
    const box   = new THREE.Box3().setFromObject(model);
    const size  = box.getSize(new THREE.Vector3()).length();
    if (size > 0) {
      model.position.sub(box.getCenter(new THREE.Vector3()));
      model.scale.setScalar((SUN_R * 2) / size);
    }
    model.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh || !mesh.material) return;
      const mat = mesh.material as THREE.MeshStandardMaterial;
      mat.emissive = new THREE.Color(0xffa533);
      mat.emissiveIntensity = 1.7;
      mat.needsUpdate = true;
    });
    sun.visible = false;
    sunGroup.add(model);
  }, undefined, (err) => console.warn('sun model 로드 실패', err));

  return sunGroup;
}

function createMoon(scene: THREE.Scene) {
  const size = 256;
  const cvs  = document.createElement('canvas');
  cvs.width = cvs.height = size;
  const ctx = cvs.getContext('2d')!;
  ctx.fillStyle = '#9c9c9c';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const r = 3 + Math.random() * 18;
    const s = 95 + Math.random() * 70;
    const g = ctx.createRadialGradient(x, y, r * 0.18, x, y, r);
    g.addColorStop(0, `rgba(${s-35},${s-35},${s-35},0.45)`);
    g.addColorStop(0.55, `rgba(${s},${s},${s},0.22)`);
    g.addColorStop(1, 'rgba(180,180,180,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cvs);
  tex.colorSpace = THREE.SRGBColorSpace;
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(MOON_R, 32, 32),
    new THREE.MeshPhongMaterial({ color: 0xb8b8b8, map: tex, bumpMap: tex, bumpScale: 0.8, shininess: 2 }),
  );
  scene.add(moon);
  return moon;
}

function createPlanet(scene: THREE.Scene, planet: PlanetConfig) {
  const { sceneRadius, modelUrl } = planet;
  const planetGroup = new THREE.Group();
  scene.add(planetGroup);

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(sceneRadius, 64, 64),
    new THREE.MeshPhongMaterial({ color: 0x1155aa, emissive: 0x001022, specular: 0x336688, shininess: 20 }),
  );
  planetGroup.add(sphere);
  planetGroup.userData.hitTarget = sphere;

  const grid = new THREE.Mesh(
    new THREE.SphereGeometry(sceneRadius + 0.4, 20, 16),
    new THREE.MeshBasicMaterial({ color: 0x224466, wireframe: true, transparent: true, opacity: 0.12 }),
  );
  planetGroup.add(grid);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(sceneRadius * 1.07, 32, 32),
    new THREE.MeshPhongMaterial({ color: 0x3366ff, transparent: true, opacity: 0.06, side: THREE.BackSide }),
  );
  planetGroup.add(atmosphere);

  if (modelUrl) {
    new GLTFLoader().load(modelUrl, (gltf) => {
      const model  = gltf.scene;
      const box    = new THREE.Box3().setFromObject(model);
      const size   = box.getSize(new THREE.Vector3());
      const radius = Math.max(size.x, size.y, size.z) / 2;
      if (radius > 0) {
        const scale = sceneRadius / radius;
        model.scale.setScalar(scale);
        model.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-scale);
      }
      model.traverse((child) => { if ((child as THREE.Mesh).isMesh) (child as THREE.Mesh).raycast = () => {}; });
      sphere.visible     = false;
      grid.visible       = false;
      atmosphere.visible = false;
      planetGroup.add(model);
    }, undefined, (err) => console.warn('planet model 로드 실패', err));
  }

  return planetGroup;
}

function createEquatorLine(scene: THREE.Scene, sceneRadius: number, position: THREE.Vector3) {
  const pts = [];
  for (let u = 0; u <= 2 * Math.PI + 0.01; u += 0.02)
    pts.push(new THREE.Vector3(Math.cos(u), 0, Math.sin(u)));
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
  );
  line.scale.setScalar(sceneRadius * 1.01);
  line.position.copy(position);
  scene.add(line);
}

// ─── 궤도 역학 ───────────────────────────────────────────────
function orbitPoint(orbitR: number, inc: number, raan: number, u: number) {
  const [ci, si] = [Math.cos(inc), Math.sin(inc)];
  const [cr, sr] = [Math.cos(raan), Math.sin(raan)];
  const [cu, su] = [Math.cos(u), Math.sin(u)];
  return new THREE.Vector3(
    orbitR * (cr * cu - sr * su * ci),
    orbitR * su * si,
    orbitR * (sr * cu + cr * su * ci),
  );
}

function satPosition(orbitR: number, orbit: SatelliteOrbit, t: number) {
  return orbitPoint(orbitR, orbit.inc, orbit.raan, orbit.phase + orbit.speed * t);
}

function createOrbitLines(
  scene: THREE.Scene,
  orbitR: number,
  ORBITS: SatelliteOrbit[],
  SAT_COLORS: number[],
  offset: THREE.Vector3,
): THREE.Line[] {
  return ORBITS.map((orbit, i) => {
    const pts = [];
    for (let u = 0; u <= 2 * Math.PI + 0.01; u += 0.03)
      pts.push(orbitPoint(orbitR, orbit.inc, orbit.raan, u).add(offset));
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: SAT_COLORS[i], transparent: true, opacity: 0.18 }),
    );
    scene.add(line);
    return line;
  });
}

function createSatelliteMeshes(scene: THREE.Scene, ORBITS: SatelliteOrbit[], SAT_COLORS: number[]): THREE.Mesh[] {
  return ORBITS.map((_, i) => {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(4.5, 0),
      new THREE.MeshPhongMaterial({
        color: SAT_COLORS[i], emissive: SAT_COLORS[i], emissiveIntensity: 0.7, shininess: 80,
      }),
    );
    scene.add(m);
    return m;
  });
}

function createRangeSpheres(scene: THREE.Scene, ORBITS: SatelliteOrbit[], SAT_COLORS: number[]): THREE.Mesh[] {
  return ORBITS.map((_, i) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 32),
      new THREE.MeshBasicMaterial({
        color: SAT_COLORS[i], transparent: true, opacity: 0.033,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    scene.add(m);
    return m;
  });
}

function createSignalLines(scene: THREE.Scene, ORBITS: SatelliteOrbit[], SAT_COLORS: number[]): THREE.Line[] {
  return ORBITS.map((_, i) => {
    const geo  = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
      color: SAT_COLORS[i], transparent: true, opacity: 0.4,
    }));
    scene.add(line);
    return line;
  });
}

function createReceiverMeshes(scene: THREE.Scene): { trueMesh: THREE.Mesh; estMesh: THREE.Mesh } {
  const trueMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 16, 16),
    new THREE.MeshPhongMaterial({ color: 0x00ff88, emissive: 0x00cc55, emissiveIntensity: 1.0 }),
  );
  const estMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 16, 16),
    new THREE.MeshPhongMaterial({ color: 0xff3333, emissive: 0xcc1111, emissiveIntensity: 1.0 }),
  );
  scene.add(trueMesh);
  scene.add(estMesh);
  return { trueMesh, estMesh };
}

function createErrorLine(scene: THREE.Scene): { errGeo: THREE.BufferGeometry; errLine: THREE.Line } {
  const errGeo  = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const errLine = new THREE.Line(errGeo, new THREE.LineBasicMaterial({
    color: 0xffee00, transparent: true, opacity: 0.85,
  }));
  scene.add(errLine);
  return { errGeo, errLine };
}

function removeObjects(scene: THREE.Scene, objects: (THREE.Mesh | THREE.Line)[]) {
  for (const obj of objects) {
    scene.remove(obj);
    obj.geometry.dispose();
  }
}

// ─── 위치 헬퍼 ───────────────────────────────────────────────
function worldToGeo(localPos: THREE.Vector3, t: number, planet: PlanetConfig): GeoCoords {
  const ef  = localPos.clone().applyAxisAngle(Y_AXIS, -planet.angularSpeed * t);
  const r   = ef.length();
  const lat = Math.asin(THREE.MathUtils.clamp(ef.y / r, -1, 1)) * (180 / Math.PI);
  const lon = (Math.atan2(ef.z, ef.x) * (180 / Math.PI) + planet.lonOffset + 180) % 360 - 180;
  return { lat, lon };
}

function getVisibleSatellites(satPos: THREE.Vector3[], truePos: THREE.Vector3) {
  const up = truePos.clone().normalize();
  return satPos
    .map((pos, index) => {
      const toSat     = pos.clone().sub(truePos).normalize();
      const elevation = Math.asin(THREE.MathUtils.clamp(up.dot(toSat), -1, 1));
      return { index, pos, elevation, visible: elevation >= MIN_ELEVATION };
    })
    .filter((s) => s.visible);
}

function computePseudoranges(satPos: THREE.Vector3[], truePos: THREE.Vector3, noiseLevel: number): number[] {
  return satPos.map((sp) => sp.distanceTo(truePos) + (Math.random() - 0.5) * 2 * noiseLevel);
}

function formatUTC(t: number): string {
  const J2000_UTC = Date.UTC(2000, 0, 1, 12, 0, 0);
  const d   = new Date(J2000_UTC + (t - GMST_J2000_S) * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth()+1)}-${pad(d.getUTCDate())} `
       + `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}

function makeSatColors(count: number) {
  return Array.from({ length: count }, (_, i) =>
    new THREE.Color().setHSL(i / count, 0.9, 0.6).getHex(),
  );
}

// ─── 메인 진입점 ─────────────────────────────────────────────
export async function startSimulation(
  canvas: HTMLCanvasElement,
  planets: PlanetConfig[],
  initialActivePlanet: PlanetConfig,
  { getNoise, getTimeScale, getAutoTarget, onFrameData, onTargetSet }: SimCallbacks,
): Promise<SimHandle> {
  // 행성별 씬 위치 (X축으로 배열)
  const planetPositions = new Map<string, THREE.Vector3>(
    planets.map((p, i) => [p.name, new THREE.Vector3(i * PLANET_SPACING, 0, 0)]),
  );

  const orbitCache = new Map<string, SatelliteOrbit[]>();

  // 활성 행성 상태 (가변)
  let activePlanet    = initialActivePlanet;
  let activePlanetPos = (planetPositions.get(activePlanet.name) ?? new THREE.Vector3()).clone();
  let { sceneRadius, radiusKm, angularSpeed, lonOffset, constellation } = activePlanet;
  let KM_PER_UNIT = radiusKm / sceneRadius;
  let ORBIT_R     = Math.round(constellation.orbitRadiusKm / radiusKm * sceneRadius);

  const initialOrbits = (await initialActivePlanet.constellation.fetchOrbits?.()) ?? initialActivePlanet.constellation.makeSyntheticOrbits();
  orbitCache.set(initialActivePlanet.name, initialOrbits);

  let ORBITS     = initialOrbits;
  let SAT_COUNT  = ORBITS.length;
  let SAT_COLORS = makeSatColors(SAT_COUNT);
  let SAT_HEX    = SAT_COLORS.map(c => `#${c.toString(16).padStart(6, '0')}`);

  // 렌더러 / 씬 / 카메라
  const w0 = canvas.clientWidth  || 800;
  const h0 = canvas.clientHeight || 600;

  const renderer = new THREE.WebGLRenderer({ antialias: true, canvas });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w0, h0, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene  = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, w0 / h0, 1, 8000);
  camera.position.set(activePlanetPos.x, activePlanetPos.y + 280, activePlanetPos.z + 660);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance   = 160;
  controls.maxDistance   = 3600;
  controls.target.copy(activePlanetPos);

  const clock = new THREE.Clock();
  let t = computeInitialSimTime();

  const sunLight   = addLights(scene);
  const initialDir = sunDirection(t);
  sunLight.position.set(initialDir.x, initialDir.y, initialDir.z).multiplyScalar(SUN_DISTANCE);

  createStarField(scene);
  const sunGroup = createSun(scene, initialDir);
  const moon     = createMoon(scene);

  // 모든 행성 그룹을 각자의 위치에 배치
  const planetGroupMap = new Map<string, THREE.Group>();
  for (const p of planets) {
    const pos   = planetPositions.get(p.name)!;
    const group = createPlanet(scene, p);
    group.position.copy(pos);
    planetGroupMap.set(p.name, group);
    createEquatorLine(scene, p.sceneRadius, pos);
  }

  // 활성 행성의 위성 시스템 (행성 전환 시 교체)
  let orbitLines   = createOrbitLines(scene, ORBIT_R, ORBITS, SAT_COLORS, activePlanetPos);
  let satMeshes    = createSatelliteMeshes(scene, ORBITS, SAT_COLORS);
  let rangeSpheres = createRangeSpheres(scene, ORBITS, SAT_COLORS);
  let signalLines  = createSignalLines(scene, ORBITS, SAT_COLORS);
  const { trueMesh, estMesh } = createReceiverMeshes(scene);
  const { errGeo, errLine }   = createErrorLine(scene);

  let manualTargetLocal: THREE.Vector3 | null = null;

  function getDefaultPosition(t_val: number) {
    return geoToLocal(activePlanet.defaultLat, activePlanet.defaultLon, sceneRadius, lonOffset)
      .applyAxisAngle(Y_AXIS, angularSpeed * t_val);
  }

  function getTargetPosition(t_val: number) {
    if (getAutoTarget() || !manualTargetLocal) return getDefaultPosition(t_val);
    return manualTargetLocal.clone().applyAxisAngle(Y_AXIS, angularSpeed * t_val);
  }

  function handleDblClick(event: MouseEvent) {
    const rect    = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width)  *  2 - 1,
      -((event.clientY - rect.top)  / rect.height) *  2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);
    const activePlanetGroup = planetGroupMap.get(activePlanet.name)!;
    const hit = raycaster.intersectObject(activePlanetGroup.userData.hitTarget, false)[0];
    if (!hit) return;
    const localHit = hit.point.clone().sub(activePlanetPos);
    manualTargetLocal = localHit.normalize().multiplyScalar(sceneRadius)
      .applyAxisAngle(Y_AXIS, -angularSpeed * t);
    onTargetSet();
  }
  canvas.addEventListener('dblclick', handleDblClick);

  let lastHUDTime = 0;
  let animId: number;

  function animate() {
    animId = requestAnimationFrame(animate);
    const dt    = clock.getDelta();
    const simDt = dt * getTimeScale();
    t += simDt;

    // 위성 시뮬레이션 (로컬 좌표 기준, 렌더링은 offset 적용)
    const localSatPos = ORBITS.map((orbit, i) => {
      const local = satPosition(ORBIT_R, orbit, t);
      satMeshes[i].position.copy(local.clone().add(activePlanetPos));
      satMeshes[i].rotation.x += dt * 1.4;
      satMeshes[i].rotation.y += dt * 1.9;
      return local;
    });

    const localTruePos = getTargetPosition(t);
    trueMesh.position.copy(localTruePos.clone().add(activePlanetPos));

    const visibleSats     = getVisibleSatellites(localSatPos, localTruePos);
    const visibleLocalPos = visibleSats.map((s) => s.pos);
    const distances       = computePseudoranges(visibleLocalPos, localTruePos, getNoise());

    localSatPos.forEach((local, i) => {
      const vi        = visibleSats.findIndex((s) => s.index === i);
      const isVisible = vi !== -1;
      rangeSpheres[i].visible = isVisible;
      signalLines[i].visible  = isVisible;
      if (!isVisible) return;
      rangeSpheres[i].position.copy(local.clone().add(activePlanetPos));
      rangeSpheres[i].scale.setScalar(distances[vi]);
      signalLines[i].geometry.setFromPoints([
        local.clone().add(activePlanetPos),
        localTruePos.clone().add(activePlanetPos),
      ]);
    });

    const est      = visibleSats.length >= 4 ? trilaterate3D(visibleLocalPos, distances) : null;
    const estValid = est && isFinite(est.x) && isFinite(est.y) && isFinite(est.z);
    if (estValid) {
      estMesh.position.copy(est.clone().add(activePlanetPos));
      estMesh.visible = true;
      const err = est.distanceTo(localTruePos);
      errGeo.setFromPoints([
        localTruePos.clone().add(activePlanetPos),
        est.clone().add(activePlanetPos),
      ]);
      errLine.visible = err > 0.5;
    } else {
      estMesh.visible = false;
      errLine.visible = false;
    }

    // 모든 행성 자전
    for (const [name, group] of planetGroupMap) {
      const p = planets.find(p => p.name === name)!;
      group.rotation.y = p.angularSpeed * t;
    }

    const sd = sunDirection(t);
    sunGroup.position.set(sd.x, sd.y, sd.z).multiplyScalar(SUN_DISTANCE);
    sunLight.position.set(sd.x, sd.y, sd.z).multiplyScalar(SUN_DISTANCE);

    // 달은 항상 지구(첫 번째 행성) 공전
    const earthPos = planetPositions.get(planets[0].name)!;
    const md = moonDirection(t);
    moon.position.set(
      earthPos.x + md.x * MOON_ORBIT_R,
      earthPos.y + md.y * MOON_ORBIT_R,
      earthPos.z + md.z * MOON_ORBIT_R,
    );
    moon.rotation.y += simDt * 0.00008;

    controls.update();
    renderer.render(scene, camera);

    const now = performance.now();
    if (now - lastHUDTime >= 100) {
      lastHUDTime = now;
      const trueGeo = worldToGeo(localTruePos, t, activePlanet);
      const estGeo  = estValid ? worldToGeo(est, t, activePlanet) : null;
      const errorKm = estValid ? est.distanceTo(localTruePos) * KM_PER_UNIT : null;
      onFrameData({
        visibleSats:  visibleSats.map((s) => ({ index: s.index, elevationDeg: s.elevation * 180 / Math.PI })),
        distancesKm:  distances.map((d) => d * KM_PER_UNIT),
        satCount:     SAT_COUNT,
        satHex:       SAT_HEX,
        trueGeo,
        estGeo,
        errorKm,
        utcStr:       formatUTC(t),
        timeScale:    getTimeScale(),
      });
    }
  }

  const resizeObserver = new ResizeObserver((entries) => {
    const { width, height } = entries[0].contentRect;
    if (width === 0 || height === 0) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  });
  resizeObserver.observe(canvas);

  animate();

  return {
    dispose() {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      canvas.removeEventListener('dblclick', handleDblClick);
      controls.dispose();
      renderer.dispose();
    },
    setGeoTarget(lat: number, lon: number) {
      manualTargetLocal = geoToLocal(lat, lon, sceneRadius, lonOffset);
    },
    switchPlanet(newPlanet: PlanetConfig) {
      if (newPlanet.name === activePlanet.name) return;

      // 구 위성 시스템 제거
      removeObjects(scene, [...orbitLines, ...satMeshes, ...rangeSpheres, ...signalLines]);
      orbitLines = []; satMeshes = []; rangeSpheres = []; signalLines = [];
      trueMesh.visible = false;
      estMesh.visible  = false;
      errLine.visible  = false;

      // 활성 행성 상태 업데이트
      const prevPlanetPos = activePlanetPos.clone();
      activePlanet    = newPlanet;
      activePlanetPos = (planetPositions.get(newPlanet.name) ?? new THREE.Vector3()).clone();
      ({ sceneRadius, radiusKm, angularSpeed, lonOffset, constellation } = activePlanet);
      KM_PER_UNIT = radiusKm / sceneRadius;
      ORBIT_R     = Math.round(constellation.orbitRadiusKm / radiusKm * sceneRadius);
      manualTargetLocal = null;

      // 카메라를 새 행성 위치로 이동
      const delta = activePlanetPos.clone().sub(prevPlanetPos);
      camera.position.add(delta);
      controls.target.copy(activePlanetPos);

      // 궤도 데이터 로드 후 새 위성 시스템 생성
      const buildSatSystem = async () => {
        let newOrbits = orbitCache.get(newPlanet.name);
        if (!newOrbits) {
          newOrbits = (await newPlanet.constellation.fetchOrbits?.()) ?? newPlanet.constellation.makeSyntheticOrbits();
          orbitCache.set(newPlanet.name, newOrbits);
        }

        ORBITS     = newOrbits;
        SAT_COUNT  = ORBITS.length;
        SAT_COLORS = makeSatColors(SAT_COUNT);
        SAT_HEX    = SAT_COLORS.map(c => `#${c.toString(16).padStart(6, '0')}`);

        orbitLines   = createOrbitLines(scene, ORBIT_R, ORBITS, SAT_COLORS, activePlanetPos);
        satMeshes    = createSatelliteMeshes(scene, ORBITS, SAT_COLORS);
        rangeSpheres = createRangeSpheres(scene, ORBITS, SAT_COLORS);
        signalLines  = createSignalLines(scene, ORBITS, SAT_COLORS);
        trueMesh.visible = true;
      };

      buildSatSystem();
    },
  };
}
