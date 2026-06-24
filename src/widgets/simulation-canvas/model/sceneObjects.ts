import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { PlanetConfig } from '@/entities/planet';
import { SUN_SCENE_RADIUS, SUN_SCENE_DISTANCE } from '@/shared/config/constants.js';

export { SUN_SCENE_DISTANCE as SUN_DISTANCE };

export function addLights(scene: THREE.Scene): THREE.PointLight {
  scene.add(new THREE.AmbientLight(0x223344, 1.2));
  // 태양은 원점 → PointLight로 모든 방향 행성을 올바르게 조명
  const sunLight = new THREE.PointLight(0xffeedd, 4, 0, 0); // distance=0: 무한 도달, decay=0: 거리 감쇠 없음
  sunLight.position.set(0, 0, 0);
  scene.add(sunLight);
  return sunLight;
}

export function createStarField(scene: THREE.Scene): void {
  const arr = new Float32Array(5000 * 3);
  for (let i = 0; i < arr.length; i++) arr[i] = (Math.random() - 0.5) * 30_000_000;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.1 })));
}

export function createSun(scene: THREE.Scene): THREE.Group {
  const sunGroup = new THREE.Group();
  scene.add(sunGroup);

  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(SUN_SCENE_RADIUS, 32, 32),
    new THREE.MeshBasicMaterial({ color: 0xfff1b8 }),
  );
  sunGroup.add(sun);

  const speckles = new Float32Array(450 * 3);
  for (let i = 0; i < 450; i++) {
    const theta = Math.random() * 2 * Math.PI;
    const z     = Math.random() * 2 - 1;
    const r     = Math.sqrt(1 - z * z) * SUN_SCENE_RADIUS * 1.015;
    speckles[i * 3]     = r * Math.cos(theta);
    speckles[i * 3 + 1] = z * SUN_SCENE_RADIUS * 1.015;
    speckles[i * 3 + 2] = r * Math.sin(theta);
  }
  const speckleGeo = new THREE.BufferGeometry();
  speckleGeo.setAttribute('position', new THREE.BufferAttribute(speckles, 3));
  sunGroup.add(new THREE.Points(speckleGeo, new THREE.PointsMaterial({
    color: 0xffb347, size: 5, transparent: true, opacity: 0.55, depthWrite: false,
  })));

  new GLTFLoader().load(`${import.meta.env.BASE_URL}sun_3d_model.glb`, (gltf) => {
    const model = gltf.scene;
    const box   = new THREE.Box3().setFromObject(model);
    const size  = box.getSize(new THREE.Vector3()).length();
    if (size > 0) {
      model.position.sub(box.getCenter(new THREE.Vector3()));
      model.scale.setScalar((SUN_SCENE_RADIUS * 2) / size);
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

  const div = document.createElement('div');
  div.textContent = 'Sun';
  div.className = 'planet-label';
  const label = new CSS2DObject(div);
  label.position.set(0, SUN_SCENE_RADIUS * 1.15, 0);
  sunGroup.add(label);

  return sunGroup;
}

export interface PlanetGroups {
  tiltGroup: THREE.Group;  // 황도 기준 축 기울기 적용 (rotation.z = axialTilt)
  spinGroup: THREE.Group;  // 자전 (rotation.y = angularSpeed * t)
}

// 반환된 tiltGroup을 scene에 추가하고 position/rotation을 설정하는 것은 호출자 책임
export function createPlanet(planet: PlanetConfig): PlanetGroups {
  const { sceneRadius, modelUrl } = planet;

  const tiltGroup = new THREE.Group();
  const spinGroup = new THREE.Group();
  tiltGroup.add(spinGroup);

  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(sceneRadius, 64, 64),
    new THREE.MeshPhongMaterial({
      color: planet.color ?? 0x1155aa, emissive: 0x001022, specular: 0x336688, shininess: 20,
    }),
  );
  spinGroup.add(sphere);
  tiltGroup.userData.hitTarget = sphere;

  const grid = new THREE.Mesh(
    new THREE.SphereGeometry(sceneRadius + 0.4, 20, 16),
    new THREE.MeshBasicMaterial({ color: 0x224466, wireframe: true, transparent: true, opacity: 0.12 }),
  );
  spinGroup.add(grid);

  const atmosphere = new THREE.Mesh(
    new THREE.SphereGeometry(sceneRadius * 1.07, 32, 32),
    new THREE.MeshPhongMaterial({ color: 0x3366ff, transparent: true, opacity: 0.06, side: THREE.BackSide }),
  );
  spinGroup.add(atmosphere);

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
      spinGroup.add(model);
    }, undefined, (err) => console.warn('planet model 로드 실패', err));
  }

  return { tiltGroup, spinGroup };
}

// 적도선은 tiltGroup의 자식으로 추가 (tilt 적용, 자전 불필요)
export function createEquatorLine(parent: THREE.Object3D, sceneRadius: number): void {
  const pts = [];
  for (let u = 0; u <= 2 * Math.PI + 0.01; u += 0.02)
    pts.push(new THREE.Vector3(Math.cos(u), 0, Math.sin(u)));
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
  );
  line.scale.setScalar(sceneRadius * 1.01);
  parent.add(line);
}

export function createPlanetLabel(parent: THREE.Object3D, name: string, sceneRadius: number): CSS2DObject {
  const div = document.createElement('div');
  div.textContent = name;
  div.className = 'planet-label';
  const label = new CSS2DObject(div);
  label.position.set(0, sceneRadius * 1.45, 0);
  parent.add(label);
  return label;
}
