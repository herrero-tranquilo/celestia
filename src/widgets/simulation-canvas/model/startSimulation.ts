import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { trilaterate3D } from '@/features/trilateration';
import { geoToLocal } from './geoToLocal.js';
import type { SatelliteOrbit } from '@/entities/satellite';
import type { PlanetConfig } from '@/entities/planet';
import { sunDirection, moonDirection } from '@/shared/lib/astronomy.js';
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
  createMoon,
  createPlanet,
  createEquatorLine,
} from './sceneObjects.js';
import {
  makeSatColors,
  satPosition,
  createOrbitLines,
  createSatelliteMeshes,
  createRangeSpheres,
  createSignalLines,
  createReceiverMeshes,
  createErrorLine,
  removeObjects,
} from './satSystem.js';

export type { GeoCoords, VisibleSat, FrameData, SimCallbacks, SimHandle } from './types.js';

const PLANET_SPACING = 900;
const MOON_ORBIT_R   = 430;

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
  const orbitCache = new Map<string, SatelliteOrbit[]>();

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

  // ── 렌더러 / 씬 / 카메라 ──────────────────────────────────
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

  // ── 정적 씬 오브젝트 ──────────────────────────────────────
  const sunLight   = addLights(scene);
  const initialDir = sunDirection(t);
  sunLight.position.set(initialDir.x, initialDir.y, initialDir.z).multiplyScalar(SUN_DISTANCE);

  createStarField(scene);
  const sunGroup = createSun(scene, initialDir);
  const moon     = createMoon(scene);

  const planetGroupMap = new Map<string, THREE.Group>();
  for (const p of planets) {
    const pos   = planetPositions.get(p.name)!;
    const group = createPlanet(scene, p);
    group.position.copy(pos);
    planetGroupMap.set(p.name, group);
    createEquatorLine(scene, p.sceneRadius, pos);
  }

  // ── 위성 시스템 (행성 전환 시 교체) ──────────────────────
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
    const hit = raycaster.intersectObject(
      planetGroupMap.get(activePlanet.name)!.userData.hitTarget, false,
    )[0];
    if (!hit) return;
    manualTargetLocal = hit.point.clone().sub(activePlanetPos)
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

    const localSatPos = ORBITS.map((orbit, i) => {
      const local = satPosition(ORBIT_R, orbit, t);
      satMeshes[i].position.copy(local.clone().add(activePlanetPos));
      satMeshes[i].rotation.x += dt * 1.4;
      satMeshes[i].rotation.y += dt * 1.9;
      return local;
    });

    const localTruePos    = getTargetPosition(t);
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
      errGeo.setFromPoints([
        localTruePos.clone().add(activePlanetPos),
        est.clone().add(activePlanetPos),
      ]);
      errLine.visible = est.distanceTo(localTruePos) > 0.5;
    } else {
      estMesh.visible = false;
      errLine.visible = false;
    }

    for (const [name, group] of planetGroupMap) {
      group.rotation.y = planets.find(p => p.name === name)!.angularSpeed * t;
    }

    const sd = sunDirection(t);
    sunGroup.position.set(sd.x, sd.y, sd.z).multiplyScalar(SUN_DISTANCE);
    sunLight.position.set(sd.x, sd.y, sd.z).multiplyScalar(SUN_DISTANCE);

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
      manualTargetLocal = geoToLocal(lat, lon, sceneRadius, lonOffset);
    },
    switchPlanet(newPlanet: PlanetConfig) {
      if (newPlanet.name === activePlanet.name) return;

      removeObjects(scene, [...orbitLines, ...satMeshes, ...rangeSpheres, ...signalLines]);
      orbitLines = []; satMeshes = []; rangeSpheres = []; signalLines = [];
      trueMesh.visible = false;
      estMesh.visible  = false;
      errLine.visible  = false;

      const prevPlanetPos = activePlanetPos.clone();
      activePlanet    = newPlanet;
      activePlanetPos = (planetPositions.get(newPlanet.name) ?? new THREE.Vector3()).clone();
      ({ sceneRadius, radiusKm, angularSpeed, lonOffset, constellation } = activePlanet);
      KM_PER_UNIT = radiusKm / sceneRadius;
      ORBIT_R     = Math.round(constellation.orbitRadiusKm / radiusKm * sceneRadius);
      manualTargetLocal = null;

      const delta = activePlanetPos.clone().sub(prevPlanetPos);
      camera.position.add(delta);
      controls.target.copy(activePlanetPos);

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
