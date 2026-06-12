import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import type { SatelliteOrbit } from '@/entities/satellite';
import type { NaturalSatelliteConfig } from '@/entities/planet';

export function makeSatColors(count: number): number[] {
  return Array.from({ length: count }, (_, i) =>
    new THREE.Color().setHSL(i / count, 0.9, 0.6).getHex(),
  );
}

export function satColorsToHex(colors: number[]): string[] {
  return colors.map(c => `#${c.toString(16).padStart(6, '0')}`);
}

function orbitPoint(orbitR: number, inc: number, raan: number, u: number): THREE.Vector3 {
  const [ci, si] = [Math.cos(inc), Math.sin(inc)];
  const [cr, sr] = [Math.cos(raan), Math.sin(raan)];
  const [cu, su] = [Math.cos(u), Math.sin(u)];
  return new THREE.Vector3(
    orbitR * (cr * cu - sr * su * ci),
    orbitR * su * si,
    orbitR * (sr * cu + cr * su * ci),
  );
}

export function satPosition(orbitR: number, orbit: SatelliteOrbit, t: number): THREE.Vector3 {
  return orbitPoint(orbitR, orbit.inc, orbit.raan, orbit.phase + orbit.speed * t);
}

export function naturalSatPosition(config: NaturalSatelliteConfig, t: number): THREE.Vector3 {
  return orbitPoint(config.sceneOrbitR, config.inclination, config.raan, config.phase + config.angularSpeed * t);
}

export function createNaturalSatMeshes(
  parent: THREE.Object3D,
  configs: NaturalSatelliteConfig[],
): THREE.Mesh[] {
  return configs.map(config => {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(config.sceneRadius, 24, 24),
      new THREE.MeshPhongMaterial({ color: config.color, shininess: 5 }),
    );
    parent.add(mesh);

    const div = document.createElement('div');
    div.textContent = config.name;
    div.className = 'planet-label';
    const label = new CSS2DObject(div);
    label.position.set(0, config.sceneRadius * 1.6, 0);
    mesh.add(label);

    return mesh;
  });
}

export function createOrbitLines(
  parent: THREE.Object3D,
  orbitR: number,
  orbits: SatelliteOrbit[],
  colors: number[],
  offset: THREE.Vector3,
): THREE.Line[] {
  return orbits.map((orbit, i) => {
    const pts = [];
    for (let u = 0; u <= 2 * Math.PI + 0.01; u += 0.03)
      pts.push(orbitPoint(orbitR, orbit.inc, orbit.raan, u).add(offset));
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: colors[i], transparent: true, opacity: 0.18 }),
    );
    parent.add(line);
    return line;
  });
}

export function createSatelliteMeshes(
  parent: THREE.Object3D,
  orbits: SatelliteOrbit[],
  colors: number[],
): THREE.Mesh[] {
  return orbits.map((_, i) => {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(4.5, 0),
      new THREE.MeshPhongMaterial({
        color: colors[i], emissive: colors[i], emissiveIntensity: 0.7, shininess: 80,
      }),
    );
    parent.add(m);
    return m;
  });
}

export function createRangeSpheres(
  parent: THREE.Object3D,
  orbits: SatelliteOrbit[],
  colors: number[],
): THREE.Mesh[] {
  return orbits.map((_, i) => {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(1, 32, 32),
      new THREE.MeshBasicMaterial({
        color: colors[i], transparent: true, opacity: 0.033,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    parent.add(m);
    return m;
  });
}

export function createSignalLines(
  parent: THREE.Object3D,
  orbits: SatelliteOrbit[],
  colors: number[],
): THREE.Line[] {
  return orbits.map((_, i) => {
    const geo  = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
      color: colors[i], transparent: true, opacity: 0.4,
    }));
    parent.add(line);
    return line;
  });
}

export function createReceiverMeshes(parent: THREE.Object3D): { trueMesh: THREE.Mesh; estMesh: THREE.Mesh } {
  const trueMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 16, 16),
    new THREE.MeshPhongMaterial({ color: 0x00ff88, emissive: 0x00cc55, emissiveIntensity: 1.0 }),
  );
  const estMesh = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 16, 16),
    new THREE.MeshPhongMaterial({ color: 0xff3333, emissive: 0xcc1111, emissiveIntensity: 1.0 }),
  );
  parent.add(trueMesh);
  parent.add(estMesh);
  return { trueMesh, estMesh };
}

export function createErrorLine(parent: THREE.Object3D): { errGeo: THREE.BufferGeometry; errLine: THREE.Line } {
  const errGeo  = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const errLine = new THREE.Line(errGeo, new THREE.LineBasicMaterial({
    color: 0xffee00, transparent: true, opacity: 0.85,
  }));
  parent.add(errLine);
  return { errGeo, errLine };
}

export function removeObjects(parent: THREE.Object3D, objects: (THREE.Mesh | THREE.Line)[]): void {
  for (const obj of objects) {
    parent.remove(obj);
    obj.geometry.dispose();
  }
}
