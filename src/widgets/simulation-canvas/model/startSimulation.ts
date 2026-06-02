import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import type { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { trilaterate3D } from '@/features/trilateration';
import { geoToLocal } from './geoToLocal.js';
import type { SatelliteOrbit } from '@/entities/satellite';
import type { NaturalSatelliteConfig, PlanetConfig } from '@/entities/planet';
import { SUN_SCENE_DISTANCE } from '@/shared/config/constants.js';
import {
  Y_AXIS,
  computeInitialSimTime,
  worldToGeo,
  getVisibleSatellites,
  computePseudoranges,
  formatUTC,
} from './navigation.js';
import {
  addLights,
  createStarField,
  createSun,
  createPlanet,
  createEquatorLine,
  createPlanetLabel,
} from './sceneObjects.js';
import {
  makeSatColors,
  satPosition,
  naturalSatPosition,
  createOrbitLines,
  createSatelliteMeshes,
  createNaturalSatMeshes,
  createRangeSpheres,
  createSignalLines,
  createReceiverMeshes,
  createErrorLine,
} from './satSystem.js';

export type { GeoCoords, VisibleSat, FrameData, SimCallbacks, SimHandle } from './types.js';

interface ArtificialSatSystem {
  orbits:       SatelliteOrbit[];
  orbitR:       number;
  kmPerUnit:    number;
  colors:       number[];
  hex:          string[];
  orbitLines:   THREE.Line[];
  satMeshes:    THREE.Mesh[];
  rangeSpheres: THREE.Mesh[];
  signalLines:  THREE.Line[];
  trueMesh:     THREE.Mesh;
  estMesh:      THREE.Mesh;
  errGeo:       THREE.BufferGeometry;
  errLine:      THREE.Line;
}

interface NaturalSatSystem {
  configs: NaturalSatelliteConfig[];
  meshes:  THREE.Mesh[];
}

interface PlanetSatScene {
  config:      PlanetConfig;
  offset:      THREE.Vector3;
  tiltGroup:   THREE.Group;   // 황도 기준 틸트 그룹 (모든 행성 오브젝트의 부모)
  spinGroup:   THREE.Group;   // 자전 그룹
  label:       CSS2DObject;
  artificial?: ArtificialSatSystem;
  natural?:    NaturalSatSystem;
}

// ─── 메인 진입점 ─────────────────────────────────────────────
export async function startSimulation(
  canvas: HTMLCanvasElement,
  planets: PlanetConfig[],
  initialActivePlanet: PlanetConfig,
  { getNoise, getTimeScale, getAutoTarget, onFrameData, onTargetSet }: import('./types.js').SimCallbacks,
): Promise<import('./types.js').SimHandle> {
  const planetPositions = new Map<string, THREE.Vector3>(
    planets.map(p => [p.name, new THREE.Vector3(p.orbitRadiusAU * SUN_SCENE_DISTANCE, 0, 0)]),
  );

  const allOrbits = await Promise.all(
    planets.map(async p =>
      p.artificialSatellites
        ? (await p.artificialSatellites.fetchOrbits?.()) ?? p.artificialSatellites.makeSyntheticOrbits()
        : [],
    ),
  );

  // ── 렌더러 / 씬 / 카메라 ──────────────────────────────────
  const w0 = canvas.clientWidth  || 800;
  const h0 = canvas.clientHeight || 600;

  const renderer = new THREE.WebGLRenderer({ antialias: true, canvas, logarithmicDepthBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w0, h0, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(w0, h0);
  labelRenderer.domElement.style.cssText = 'position:absolute;inset:0;pointer-events:none';
  canvas.parentElement?.appendChild(labelRenderer.domElement);

  const scene  = new THREE.Scene();
  const initialPos = (planetPositions.get(initialActivePlanet.name) ?? new THREE.Vector3()).clone();
  const camera = new THREE.PerspectiveCamera(55, w0 / h0, 1, 5_000_000);
  // 태양은 -X 방향 → 카메라를 +X 쪽에 두면 지구 너머 태양을 바라보게 됨
  camera.position.set(initialPos.x + 660, initialPos.y + 280, initialPos.z);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance   = 160;
  controls.maxDistance   = 3600;
  controls.target.copy(initialPos);

  const clock = new THREE.Clock();
  let t = computeInitialSimTime();

  // ── 정적 씬 오브젝트 ──────────────────────────────────────
  const sunLight = addLights(scene);
  // 태양은 원점(0,0,0), 행성들은 +X 방향 → 빛은 -X에서 +X 방향으로
  sunLight.position.set(-1, 0, 0);

  createStarField(scene);
  createSun(scene);

  // ── 행성별 씬 구성 ────────────────────────────────────────
  const planetSatScenes: PlanetSatScene[] = planets.map((p, i) => {
    const offset = planetPositions.get(p.name)!;

    // tiltGroup: 황도 기준 자전축 기울기 적용
    const { tiltGroup, spinGroup } = createPlanet(p);
    tiltGroup.position.copy(offset);
    tiltGroup.rotation.z = p.axialTilt;
    scene.add(tiltGroup);

    // 적도선은 tiltGroup 자식 (tilted, 자전 불필요)
    createEquatorLine(tiltGroup, p.sceneRadius);

    let artificial: ArtificialSatSystem | undefined;
    if (p.artificialSatellites) {
      const orbits    = allOrbits[i];
      const orbitR    = Math.round(p.artificialSatellites.orbitRadiusKm / p.radiusKm * p.sceneRadius);
      const kmPerUnit = p.radiusKm / p.sceneRadius;
      const colors    = makeSatColors(orbits.length);
      const hex       = colors.map(c => `#${c.toString(16).padStart(6, '0')}`);
      const { trueMesh, estMesh } = createReceiverMeshes(tiltGroup);
      const { errGeo, errLine }   = createErrorLine(tiltGroup);
      artificial = {
        orbits, orbitR, kmPerUnit, colors, hex,
        orbitLines:   createOrbitLines(tiltGroup, orbitR, orbits, colors, new THREE.Vector3()),
        satMeshes:    createSatelliteMeshes(tiltGroup, orbits, colors),
        rangeSpheres: createRangeSpheres(tiltGroup, orbits, colors),
        signalLines:  createSignalLines(tiltGroup, orbits, colors),
        trueMesh, estMesh, errGeo, errLine,
      };
    }

    let natural: NaturalSatSystem | undefined;
    if (p.naturalSatellites) {
      natural = {
        configs: p.naturalSatellites,
        meshes:  createNaturalSatMeshes(tiltGroup, p.naturalSatellites),
      };
    }

    const label = createPlanetLabel(scene, p.name, p.sceneRadius, offset);
    label.visible = (p.name === initialActivePlanet.name);

    return { config: p, offset, tiltGroup, spinGroup, label, artificial, natural };
  });

  let activeSatScene = planetSatScenes.find(s => s.config.name === initialActivePlanet.name)!;
  let manualTargetLocal: THREE.Vector3 | null = null;

  // 초기 활성 행성 외 오브젝트 숨기기
  for (const pss of planetSatScenes) {
    if (pss === activeSatScene) continue;
    if (pss.artificial) {
      const a = pss.artificial;
      a.rangeSpheres.forEach(m => { m.visible = false; });
      a.signalLines.forEach(m  => { m.visible = false; });
      a.trueMesh.visible = false;
      a.estMesh.visible  = false;
      a.errLine.visible  = false;
    }
    pss.natural?.meshes.forEach(m => { m.visible = false; });
  }

  function getDefaultPosition(t_val: number) {
    const { defaultLat, defaultLon, sceneRadius, lonOffset, angularSpeed } = activeSatScene.config;
    return geoToLocal(defaultLat, defaultLon, sceneRadius, lonOffset)
      .applyAxisAngle(Y_AXIS, angularSpeed * t_val);
  }

  function getTargetPosition(t_val: number) {
    if (getAutoTarget() || !manualTargetLocal) return getDefaultPosition(t_val);
    return manualTargetLocal.clone().applyAxisAngle(Y_AXIS, activeSatScene.config.angularSpeed * t_val);
  }

  function handleDblClick(event: MouseEvent) {
    if (!activeSatScene.artificial) return;
    const rect    = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width)  *  2 - 1,
      -((event.clientY - rect.top)  / rect.height) *  2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(
      activeSatScene.tiltGroup.userData.hitTarget, false,
    )[0];
    if (!hit) return;
    const { angularSpeed, sceneRadius } = activeSatScene.config;
    // hit.point는 월드 좌표 → tiltGroup 로컬 좌표로 변환
    const localHit = activeSatScene.tiltGroup.worldToLocal(hit.point.clone());
    manualTargetLocal = localHit.normalize().multiplyScalar(sceneRadius)
      .applyAxisAngle(Y_AXIS, -angularSpeed * t);
    onTargetSet();
  }
  canvas.addEventListener('dblclick', handleDblClick);

  // ── 애니메이션 루프 ───────────────────────────────────────
  let lastHUDTime = 0;
  let animId: number;

  function animate() {
    animId = requestAnimationFrame(animate);
    const dt    = clock.getDelta();
    const simDt = dt * getTimeScale();
    t += simDt;

    // 모든 행성 자전 + 위성 위치 업데이트
    for (const pss of planetSatScenes) {
      pss.spinGroup.rotation.y = pss.config.angularSpeed * t;

      pss.artificial?.orbits.forEach((orbit, i) => {
        const local = satPosition(pss.artificial!.orbitR, orbit, t);
        pss.artificial!.satMeshes[i].position.copy(local);
        pss.artificial!.satMeshes[i].rotation.x += dt * 1.4;
        pss.artificial!.satMeshes[i].rotation.y += dt * 1.9;
      });

      pss.natural?.configs.forEach((cfg, i) => {
        pss.natural!.meshes[i].position.copy(naturalSatPosition(cfg, t));
      });
    }

    // 활성 행성의 GPS 시뮬레이션
    const art = activeSatScene.artificial;
    if (art) {
      const localSatPos  = art.orbits.map(orbit => satPosition(art.orbitR, orbit, t));
      const localTruePos = getTargetPosition(t);
      art.trueMesh.position.copy(localTruePos);

      const visibleSats     = getVisibleSatellites(localSatPos, localTruePos);
      const visibleLocalPos = visibleSats.map(s => s.pos);
      const distances       = computePseudoranges(visibleLocalPos, localTruePos, getNoise());

      localSatPos.forEach((local, i) => {
        const vi        = visibleSats.findIndex(s => s.index === i);
        const isVisible = vi !== -1;
        art.rangeSpheres[i].visible = isVisible;
        art.signalLines[i].visible  = isVisible;
        if (!isVisible) return;
        art.rangeSpheres[i].position.copy(local);
        art.rangeSpheres[i].scale.setScalar(distances[vi]);
        art.signalLines[i].geometry.setFromPoints([local, localTruePos]);
      });

      const est      = visibleSats.length >= 4 ? trilaterate3D(visibleLocalPos, distances) : null;
      const estValid = est && isFinite(est.x) && isFinite(est.y) && isFinite(est.z);
      if (estValid) {
        art.estMesh.position.copy(est);
        art.estMesh.visible = true;
        art.errGeo.setFromPoints([localTruePos, est]);
        art.errLine.visible = est.distanceTo(localTruePos) > 0.5;
      } else {
        art.estMesh.visible = false;
        art.errLine.visible = false;
      }

      const now = performance.now();
      if (now - lastHUDTime >= 100) {
        lastHUDTime = now;
        const trueGeo = worldToGeo(localTruePos, t, activeSatScene.config);
        const estGeo  = estValid ? worldToGeo(est, t, activeSatScene.config) : null;
        const errorKm = estValid ? est.distanceTo(localTruePos) * art.kmPerUnit : null;
        onFrameData({
          visibleSats:  visibleSats.map(s => ({ index: s.index, elevationDeg: s.elevation * 180 / Math.PI })),
          distancesKm:  distances.map(d => d * art.kmPerUnit),
          satCount:     art.orbits.length,
          satHex:       art.hex,
          trueGeo,
          estGeo,
          errorKm,
          utcStr:       formatUTC(t),
          timeScale:    getTimeScale(),
        });
      }
    }

    controls.update();
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  }

  const resizeObserver = new ResizeObserver((entries) => {
    const { width, height } = entries[0].contentRect;
    if (width === 0 || height === 0) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    labelRenderer.setSize(width, height);
  });
  resizeObserver.observe(canvas);

  animate();

  // ── SimHandle ─────────────────────────────────────────────
  return {
    dispose() {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      canvas.removeEventListener('dblclick', handleDblClick);
      controls.dispose();
      renderer.dispose();
      labelRenderer.domElement.remove();
    },
    setGeoTarget(lat: number, lon: number) {
      const { sceneRadius, lonOffset } = activeSatScene.config;
      manualTargetLocal = geoToLocal(lat, lon, sceneRadius, lonOffset);
    },
    switchPlanet(newPlanet: PlanetConfig) {
      const newSatScene = planetSatScenes.find(s => s.config.name === newPlanet.name);
      if (!newSatScene || newSatScene === activeSatScene) return;

      const prevArt = activeSatScene.artificial;
      if (prevArt) {
        prevArt.rangeSpheres.forEach(m => { m.visible = false; });
        prevArt.signalLines.forEach(m  => { m.visible = false; });
        prevArt.trueMesh.visible = false;
        prevArt.estMesh.visible  = false;
        prevArt.errLine.visible  = false;
      }
      activeSatScene.natural?.meshes.forEach(m => { m.visible = false; });
      activeSatScene.label.visible = false;

      activeSatScene = newSatScene;
      manualTargetLocal = null;

      if (activeSatScene.artificial) {
        activeSatScene.artificial.trueMesh.visible = true;
      }
      activeSatScene.natural?.meshes.forEach(m => { m.visible = true; });
      activeSatScene.label.visible = true;

      const o = activeSatScene.offset;
      camera.position.set(o.x + 660, o.y + 280, o.z);
      controls.target.copy(o);
    },
  };
}
