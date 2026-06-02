import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { trilaterate3D } from '@/features/trilateration';
import { geoToLocal } from './geoToLocal.js';
import type { SatelliteOrbit } from '@/entities/satellite';
import type { NaturalSatelliteConfig, PlanetConfig } from '@/entities/planet';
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
  artificial?: ArtificialSatSystem;
  natural?:    NaturalSatSystem;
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

  // ── 행성별 위성 씬 ────────────────────────────────────────
  const planetSatScenes: PlanetSatScene[] = planets.map((p, i) => {
    const offset = planetPositions.get(p.name)!;

    let artificial: ArtificialSatSystem | undefined;
    if (p.artificialSatellites) {
      const orbits    = allOrbits[i];
      const orbitR    = Math.round(p.artificialSatellites.orbitRadiusKm / p.radiusKm * p.sceneRadius);
      const kmPerUnit = p.radiusKm / p.sceneRadius;
      const colors    = makeSatColors(orbits.length);
      const hex       = colors.map(c => `#${c.toString(16).padStart(6, '0')}`);
      const { trueMesh, estMesh } = createReceiverMeshes(scene);
      const { errGeo, errLine }   = createErrorLine(scene);
      artificial = {
        orbits, orbitR, kmPerUnit, colors, hex,
        orbitLines:   createOrbitLines(scene, orbitR, orbits, colors, offset),
        satMeshes:    createSatelliteMeshes(scene, orbits, colors),
        rangeSpheres: createRangeSpheres(scene, orbits, colors),
        signalLines:  createSignalLines(scene, orbits, colors),
        trueMesh, estMesh, errGeo, errLine,
      };
    }

    let natural: NaturalSatSystem | undefined;
    if (p.naturalSatellites) {
      natural = {
        configs: p.naturalSatellites,
        meshes:  createNaturalSatMeshes(scene, p.naturalSatellites),
      };
    }

    return { config: p, offset, artificial, natural };
  });

  let activeSatScene = planetSatScenes.find(s => s.config.name === initialActivePlanet.name)!;
  let manualTargetLocal: THREE.Vector3 | null = null;

  // 초기 활성 행성 외 artificial 시뮬 오브젝트 숨기기
  for (const pss of planetSatScenes) {
    if (pss === activeSatScene || !pss.artificial) continue;
    const a = pss.artificial;
    a.rangeSpheres.forEach(m => { m.visible = false; });
    a.signalLines.forEach(m  => { m.visible = false; });
    a.trueMesh.visible = false;
    a.estMesh.visible  = false;
    a.errLine.visible  = false;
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

    // 모든 행성의 인공위성 + 자연위성 위치 업데이트
    for (const pss of planetSatScenes) {
      pss.artificial?.orbits.forEach((orbit, i) => {
        const local = satPosition(pss.artificial!.orbitR, orbit, t);
        pss.artificial!.satMeshes[i].position.copy(local.clone().add(pss.offset));
        pss.artificial!.satMeshes[i].rotation.x += dt * 1.4;
        pss.artificial!.satMeshes[i].rotation.y += dt * 1.9;
      });

      pss.natural?.configs.forEach((cfg, i) => {
        const local = naturalSatPosition(cfg, t);
        pss.natural!.meshes[i].position.copy(local.clone().add(pss.offset));
      });
    }

    // 활성 행성의 GPS 시뮬레이션
    const art = activeSatScene.artificial;
    if (art) {
      const localSatPos  = art.orbits.map(orbit => satPosition(art.orbitR, orbit, t));
      const localTruePos = getTargetPosition(t);
      art.trueMesh.position.copy(localTruePos.clone().add(activeSatScene.offset));

      const visibleSats     = getVisibleSatellites(localSatPos, localTruePos);
      const visibleLocalPos = visibleSats.map(s => s.pos);
      const distances       = computePseudoranges(visibleLocalPos, localTruePos, getNoise());

      localSatPos.forEach((local, i) => {
        const vi        = visibleSats.findIndex(s => s.index === i);
        const isVisible = vi !== -1;
        art.rangeSpheres[i].visible = isVisible;
        art.signalLines[i].visible  = isVisible;
        if (!isVisible) return;
        art.rangeSpheres[i].position.copy(local.clone().add(activeSatScene.offset));
        art.rangeSpheres[i].scale.setScalar(distances[vi]);
        art.signalLines[i].geometry.setFromPoints([
          local.clone().add(activeSatScene.offset),
          localTruePos.clone().add(activeSatScene.offset),
        ]);
      });

      const est      = visibleSats.length >= 4 ? trilaterate3D(visibleLocalPos, distances) : null;
      const estValid = est && isFinite(est.x) && isFinite(est.y) && isFinite(est.z);
      if (estValid) {
        art.estMesh.position.copy(est.clone().add(activeSatScene.offset));
        art.estMesh.visible = true;
        art.errGeo.setFromPoints([
          localTruePos.clone().add(activeSatScene.offset),
          est.clone().add(activeSatScene.offset),
        ]);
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

      // 이전 행성의 시뮬 오브젝트 숨기기
      const prevArt = activeSatScene.artificial;
      if (prevArt) {
        prevArt.rangeSpheres.forEach(m => { m.visible = false; });
        prevArt.signalLines.forEach(m  => { m.visible = false; });
        prevArt.trueMesh.visible = false;
        prevArt.estMesh.visible  = false;
        prevArt.errLine.visible  = false;
      }

      const prevOffset = activeSatScene.offset.clone();
      activeSatScene = newSatScene;
      manualTargetLocal = null;

      // 새 행성의 수신기 표시
      if (activeSatScene.artificial) {
        activeSatScene.artificial.trueMesh.visible = true;
      }

      const delta = activeSatScene.offset.clone().sub(prevOffset);
      camera.position.add(delta);
      controls.target.copy(activeSatScene.offset);
    },
  };
}
