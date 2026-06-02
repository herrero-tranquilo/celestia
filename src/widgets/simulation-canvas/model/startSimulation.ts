import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { trilaterate3D } from '@/features/trilateration';
import { geoToLocal } from './geoToLocal.js';
import type { SatelliteOrbit } from '@/entities/satellite';
import type { PlanetConfig } from '@/entities/planet';
import { sunDirection } from '@/shared/lib/astronomy.js';
import {
  Y_AXIS,
  computeInitialSimTime,
  worldToGeo,
  getVisibleSatellites,
  computePseudoranges,
  formatUTC,
} from './navigation.js';
import {
  SUN_DISTANCE,
  addLights,
  createStarField,
  createSun,
  createPlanet,
  createEquatorLine,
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
  removeObjects,
} from './satSystem.js';

export type { GeoCoords, VisibleSat, FrameData, SimCallbacks, SimHandle } from './types.js';

interface PlanetSatScene {
  config:     PlanetConfig;
  offset:     THREE.Vector3;
  orbits:     SatelliteOrbit[];
  orbitR:     number;
  kmPerUnit:  number;
  colors:     number[];
  hex:        string[];
  orbitLines: THREE.Line[];
  satMeshes:  THREE.Mesh[];
  natMeshes:  THREE.Mesh[];  // 자연위성 메시 (항상 씬에 존재)
}

const PLANET_SPACING = 900;

// ─── 메인 진입점 ─────────────────────────────────────────────
export async function startSimulation(
  canvas: HTMLCanvasElement,
  planets: PlanetConfig[],
  initialActivePlanet: PlanetConfig,
  { getNoise, getTimeScale, getAutoTarget, onFrameData, onTargetSet }: import('./types.js').SimCallbacks,
): Promise<import('./types.js').SimHandle> {
  const planetPositions = new Map<string, THREE.Vector3>(
    planets.map((p, i) => [p.name, new THREE.Vector3(i * PLANET_SPACING, 0, 0)]),
  );

  // 인공위성이 있는 행성만 궤도 데이터 로드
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

  const scene  = new THREE.Scene();
  const initialPos = (planetPositions.get(initialActivePlanet.name) ?? new THREE.Vector3()).clone();
  const camera = new THREE.PerspectiveCamera(55, w0 / h0, 1, 5_000_000);
  camera.position.set(initialPos.x, initialPos.y + 280, initialPos.z + 660);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance   = 160;
  controls.maxDistance   = 3600;
  controls.target.copy(initialPos);

  const clock = new THREE.Clock();
  let t = computeInitialSimTime();

  // ── 정적 씬 오브젝트 ──────────────────────────────────────
  const sunLight   = addLights(scene);
  const initialDir = sunDirection(t);
  sunLight.position.set(initialDir.x, initialDir.y, initialDir.z).multiplyScalar(SUN_DISTANCE);

  createStarField(scene);
  const sunGroup = createSun(scene, initialDir);

  const planetGroupMap = new Map<string, THREE.Group>();
  for (const p of planets) {
    const pos   = planetPositions.get(p.name)!;
    const group = createPlanet(scene, p);
    group.position.copy(pos);
    planetGroupMap.set(p.name, group);
    createEquatorLine(scene, p.sceneRadius, pos);
  }

  // ── 행성별 위성 씬 (영구 오브젝트) ───────────────────────
  const planetSatScenes: PlanetSatScene[] = planets.map((p, i) => {
    const offset    = planetPositions.get(p.name)!;
    const orbits    = allOrbits[i];
    const kmPerUnit = p.radiusKm / p.sceneRadius;
    const colors    = makeSatColors(orbits.length);
    const hex       = colors.map(c => `#${c.toString(16).padStart(6, '0')}`);
    const orbitR    = p.artificialSatellites
      ? Math.round(p.artificialSatellites.orbitRadiusKm / p.radiusKm * p.sceneRadius)
      : 0;
    return {
      config:     p,
      offset,
      orbits,
      orbitR,
      kmPerUnit,
      colors,
      hex,
      orbitLines: orbits.length > 0 ? createOrbitLines(scene, orbitR, orbits, colors, offset) : [],
      satMeshes:  orbits.length > 0 ? createSatelliteMeshes(scene, orbits, colors) : [],
      natMeshes:  p.naturalSatellites ? createNaturalSatMeshes(scene, p.naturalSatellites) : [],
    };
  });

  // ── 시뮬레이션 전용 오브젝트 (활성 행성만, 전환 시 교체) ──
  let activeSatScene = planetSatScenes.find(s => s.config.name === initialActivePlanet.name)!;
  let rangeSpheres   = activeSatScene.orbits.length > 0
    ? createRangeSpheres(scene, activeSatScene.orbits, activeSatScene.colors)
    : [];
  let signalLines    = activeSatScene.orbits.length > 0
    ? createSignalLines(scene, activeSatScene.orbits, activeSatScene.colors)
    : [];

  const { trueMesh, estMesh } = createReceiverMeshes(scene);
  const { errGeo, errLine }   = createErrorLine(scene);

  let manualTargetLocal: THREE.Vector3 | null = null;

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
    const rect    = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width)  *  2 - 1,
      -((event.clientY - rect.top)  / rect.height) *  2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(
      planetGroupMap.get(activeSatScene.config.name)!.userData.hitTarget, false,
    )[0];
    if (!hit) return;
    const { angularSpeed, sceneRadius } = activeSatScene.config;
    manualTargetLocal = hit.point.clone().sub(activeSatScene.offset)
      .normalize().multiplyScalar(sceneRadius)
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

    // 모든 행성의 인공위성 + 자연위성 위치 업데이트 (영구 오브젝트)
    for (const pss of planetSatScenes) {
      pss.orbits.forEach((orbit, i) => {
        const local = satPosition(pss.orbitR, orbit, t);
        pss.satMeshes[i].position.copy(local.clone().add(pss.offset));
        pss.satMeshes[i].rotation.x += dt * 1.4;
        pss.satMeshes[i].rotation.y += dt * 1.9;
      });

      (pss.config.naturalSatellites ?? []).forEach((natCfg, i) => {
        const local = naturalSatPosition(natCfg, t);
        pss.natMeshes[i].position.copy(local.clone().add(pss.offset));
      });
    }

    // 활성 행성의 시뮬레이션 계산 (인공위성이 있을 때만)
    const localSatPos = activeSatScene.orbits.map(orbit =>
      satPosition(activeSatScene.orbitR, orbit, t),
    );

    const localTruePos = getTargetPosition(t);
    trueMesh.position.copy(localTruePos.clone().add(activeSatScene.offset));

    if (localSatPos.length > 0) {
      const visibleSats     = getVisibleSatellites(localSatPos, localTruePos);
      const visibleLocalPos = visibleSats.map((s) => s.pos);
      const distances       = computePseudoranges(visibleLocalPos, localTruePos, getNoise());

      localSatPos.forEach((local, i) => {
        const vi        = visibleSats.findIndex((s) => s.index === i);
        const isVisible = vi !== -1;
        rangeSpheres[i].visible = isVisible;
        signalLines[i].visible  = isVisible;
        if (!isVisible) return;
        rangeSpheres[i].position.copy(local.clone().add(activeSatScene.offset));
        rangeSpheres[i].scale.setScalar(distances[vi]);
        signalLines[i].geometry.setFromPoints([
          local.clone().add(activeSatScene.offset),
          localTruePos.clone().add(activeSatScene.offset),
        ]);
      });

      const est      = visibleSats.length >= 4 ? trilaterate3D(visibleLocalPos, distances) : null;
      const estValid = est && isFinite(est.x) && isFinite(est.y) && isFinite(est.z);
      if (estValid) {
        estMesh.position.copy(est.clone().add(activeSatScene.offset));
        estMesh.visible = true;
        errGeo.setFromPoints([
          localTruePos.clone().add(activeSatScene.offset),
          est.clone().add(activeSatScene.offset),
        ]);
        errLine.visible = est.distanceTo(localTruePos) > 0.5;
      } else {
        estMesh.visible = false;
        errLine.visible = false;
      }

      const now = performance.now();
      if (now - lastHUDTime >= 100) {
        lastHUDTime = now;
        const trueGeo = worldToGeo(localTruePos, t, activeSatScene.config);
        const estGeo  = estValid ? worldToGeo(est, t, activeSatScene.config) : null;
        const errorKm = estValid ? est.distanceTo(localTruePos) * activeSatScene.kmPerUnit : null;
        onFrameData({
          visibleSats:  visibleSats.map((s) => ({ index: s.index, elevationDeg: s.elevation * 180 / Math.PI })),
          distancesKm:  distances.map((d) => d * activeSatScene.kmPerUnit),
          satCount:     activeSatScene.orbits.length,
          satHex:       activeSatScene.hex,
          trueGeo,
          estGeo,
          errorKm,
          utcStr:       formatUTC(t),
          timeScale:    getTimeScale(),
        });
      }
    }

    for (const [name, group] of planetGroupMap) {
      group.rotation.y = planets.find(p => p.name === name)!.angularSpeed * t;
    }

    const sd = sunDirection(t);
    sunGroup.position.set(sd.x, sd.y, sd.z).multiplyScalar(SUN_DISTANCE);
    sunLight.position.set(sd.x, sd.y, sd.z).multiplyScalar(SUN_DISTANCE);

    controls.update();
    renderer.render(scene, camera);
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

  // ── SimHandle ─────────────────────────────────────────────
  return {
    dispose() {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      canvas.removeEventListener('dblclick', handleDblClick);
      controls.dispose();
      renderer.dispose();
    },
    setGeoTarget(lat: number, lon: number) {
      const { sceneRadius, lonOffset } = activeSatScene.config;
      manualTargetLocal = geoToLocal(lat, lon, sceneRadius, lonOffset);
    },
    switchPlanet(newPlanet: PlanetConfig) {
      const newSatScene = planetSatScenes.find(s => s.config.name === newPlanet.name);
      if (!newSatScene || newSatScene === activeSatScene) return;

      // 시뮬레이션 전용 오브젝트만 교체 (orbit lines + sat meshes + nat meshes는 유지)
      removeObjects(scene, [...rangeSpheres, ...signalLines]);

      const prevOffset = activeSatScene.offset.clone();
      activeSatScene = newSatScene;
      manualTargetLocal = null;

      rangeSpheres = activeSatScene.orbits.length > 0
        ? createRangeSpheres(scene, activeSatScene.orbits, activeSatScene.colors)
        : [];
      signalLines = activeSatScene.orbits.length > 0
        ? createSignalLines(scene, activeSatScene.orbits, activeSatScene.colors)
        : [];

      trueMesh.visible = true;
      estMesh.visible  = false;
      errLine.visible  = false;

      const delta = activeSatScene.offset.clone().sub(prevOffset);
      camera.position.add(delta);
      controls.target.copy(activeSatScene.offset);
    },
  };
}
