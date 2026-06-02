import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { PlanetConfig } from '@/entities/planet';

const SUN_R  = 350;
const MOON_R = 14;

export const SUN_DISTANCE = 2300;

export function addLights(scene: THREE.Scene): THREE.DirectionalLight {
  scene.add(new THREE.AmbientLight(0x223344, 1.2));
  const sunLight = new THREE.DirectionalLight(0xffeedd, 4);
  scene.add(sunLight);
  return sunLight;
}

export function createStarField(scene: THREE.Scene): void {
  const arr = new Float32Array(5000 * 3);
  for (let i = 0; i < arr.length; i++) arr[i] = (Math.random() - 0.5) * 7000;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(arr, 3));
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 1.1 })));
}

export function createSun(scene: THREE.Scene, dir: { x: number; y: number; z: number }): THREE.Group {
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
    const z     = Math.random() * 2 - 1;
    const r     = Math.sqrt(1 - z * z) * SUN_R * 1.015;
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

export function createMoon(scene: THREE.Scene): THREE.Mesh {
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

export function createPlanet(scene: THREE.Scene, planet: PlanetConfig): THREE.Group {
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

export function createEquatorLine(
  scene: THREE.Scene,
  sceneRadius: number,
  position: THREE.Vector3,
): void {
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
