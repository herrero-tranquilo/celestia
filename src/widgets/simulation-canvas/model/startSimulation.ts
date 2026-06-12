import * as THREE from 'three';
import { trilaterate3D } from '@/features/trilateration';
import { geoToLocal } from './geoToLocal.js';
import type { PlanetConfig } from '@/entities/planet';
import {
  Y_AXIS,
  computeInitialSimTime,
  simTimeFromDate,
  worldToGeo,
  getVisibleSatellites,
  computePseudoranges,
  formatUTC,
} from './navigation.js';
import type { FrameData } from './types.js';
import { addLights, createStarField, createSun } from './sceneObjects.js';
import { satPosition, naturalSatPosition } from './satSystem.js';
import { planetOrbitPos, antiSunCameraPos } from './planetOrbit.js';
import { farDotOpacity } from './farDot.js';
import { pointerToNDC } from './pointer.js';
import { createRenderContext } from './renderContext.js';
import { buildPlanetSatScene, setSatSceneActive } from './planetSatScene.js';
import type { PlanetSatScene } from './planetSatScene.js';

export type { GeoCoords, VisibleSat, FrameData, SimCallbacks, SimHandle } from './types.js';

// ─── 메인 진입점 ─────────────────────────────────────────────
export async function startSimulation(
  canvas: HTMLCanvasElement,
  planets: PlanetConfig[],
  initialActivePlanet: PlanetConfig,
  { getNoise, getTimeScale, getAutoTarget, onFrameData, onTargetSet }: import('./types.js').SimCallbacks,
): Promise<import('./types.js').SimHandle> {
  const t0 = computeInitialSimTime();

  const allOrbits = await Promise.all(
    planets.map(async p =>
      p.artificialSatellites
        ? (await p.artificialSatellites.fetchOrbits?.()) ?? p.artificialSatellites.makeSyntheticOrbits()
        : [],
    ),
  );

  // ── 렌더러 / 씬 / 카메라 ──────────────────────────────────
  const { camera, controls, render, dispose: disposeRenderContext } = createRenderContext(canvas);

  const scene = new THREE.Scene();
  const clock = new THREE.Clock();
  let t       = t0;

  const initialPos = planetOrbitPos(initialActivePlanet, t);
  camera.position.copy(antiSunCameraPos(initialPos));
  controls.target.copy(initialPos);

  // ── 정적 씬 오브젝트 ──────────────────────────────────────
  addLights(scene);
  createStarField(scene);
  createSun(scene);

  // ── 행성별 씬 구성 ────────────────────────────────────────
  const planetSatScenes: PlanetSatScene[] = planets.map((p, i) =>
    buildPlanetSatScene(scene, p, allOrbits[i], planetOrbitPos(p, t)),
  );

  let activeSatScene = planetSatScenes.find(s => s.config.name === initialActivePlanet.name)!;
  let manualTargetLocal: THREE.Vector3 | null = null;

  // 초기 활성 행성 외 오브젝트 숨기기
  for (const pss of planetSatScenes) {
    if (pss !== activeSatScene) setSatSceneActive(pss, false);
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
    const pointer   = pointerToNDC(event.clientX, event.clientY, canvas.getBoundingClientRect());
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

    // 활성 행성의 공전 이동량만큼 카메라도 평행이동 (maxDistance 제한 위반 방지)
    const prevActivePlanetPos = activeSatScene.offset.clone();

    // 모든 행성 공전·자전 + 위성 위치 업데이트
    for (const pss of planetSatScenes) {
      pss.offset.copy(planetOrbitPos(pss.config, t));
      pss.tiltGroup.position.copy(pss.offset);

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

      // 원거리 행성은 화면 크기 고정 점으로 표시 (가까우면 페이드아웃)
      const opacity = farDotOpacity(camera.position.distanceTo(pss.offset), pss.config.sceneRadius);
      pss.farDot.material.opacity = opacity;
      pss.farDot.dot.visible      = opacity > 0;
    }

    // 활성 행성의 GPS 시뮬레이션
    const art = activeSatScene.artificial;
    let satFrame: Omit<FrameData, 'utcStr' | 'timeScale'> = {
      visibleSats: [], distancesKm: [], satCount: 0, satHex: [],
      trueGeo: null, estGeo: null, errorKm: null,
    };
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

      satFrame = {
        visibleSats:  visibleSats.map(s => ({ index: s.index, elevationDeg: s.elevation * 180 / Math.PI })),
        distancesKm:  distances.map(d => d * art.kmPerUnit),
        satCount:     art.orbits.length,
        satHex:       art.hex,
        trueGeo:      worldToGeo(localTruePos, t, activeSatScene.config),
        estGeo:       estValid ? worldToGeo(est, t, activeSatScene.config) : null,
        errorKm:      estValid ? est.distanceTo(localTruePos) * art.kmPerUnit : null,
      };
    }

    // HUD 업데이트 (100ms 스로틀) — 인공위성 없는 행성에서도 시각 표시를 위해 항상 전송
    const now = performance.now();
    if (now - lastHUDTime >= 100) {
      lastHUDTime = now;
      onFrameData({ ...satFrame, utcStr: formatUTC(t), timeScale: getTimeScale() });
    }

    // 지구 이동량만큼 카메라 평행이동 → 상대 위치 유지, 회전 자유도 보존
    camera.position.add(activeSatScene.offset).sub(prevActivePlanetPos);

    controls.target.copy(activeSatScene.offset);
    controls.update();
    render(scene);
  }

  animate();

  // ── SimHandle ─────────────────────────────────────────────
  return {
    dispose() {
      cancelAnimationFrame(animId);
      canvas.removeEventListener('dblclick', handleDblClick);
      disposeRenderContext();
    },
    setGeoTarget(lat: number, lon: number) {
      const { sceneRadius, lonOffset } = activeSatScene.config;
      manualTargetLocal = geoToLocal(lat, lon, sceneRadius, lonOffset);
    },
    setSimDate(date: Date) {
      t = simTimeFromDate(date);
    },
    switchPlanet(newPlanet: PlanetConfig) {
      const newSatScene = planetSatScenes.find(s => s.config.name === newPlanet.name);
      if (!newSatScene || newSatScene === activeSatScene) return;

      setSatSceneActive(activeSatScene, false);
      activeSatScene    = newSatScene;
      manualTargetLocal = null;
      setSatSceneActive(activeSatScene, true);

      const o = activeSatScene.offset;
      camera.position.copy(antiSunCameraPos(o));
      controls.target.copy(o);
    },
  };
}
