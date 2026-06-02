import * as THREE from 'three';
import type { SatelliteOrbit } from '@/entities/satellite';
import type { NaturalSatelliteConfig } from '@/entities/planet';

export function makeSatColors(count: number): number[] {
  return Array.from({ length: count }, (_, i) =>
    new THREE.Color().setHSL(i / count, 0.9, 0.6).getHex(),
  );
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
  scene: THREE.Scene,
  configs: NaturalSatelliteConfig[],
): THREE.Mesh[] {
  return configs.map(config => {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(config.sceneRadius, 24, 24),
      new THREE.MeshPhongMaterial({ color: config.color, shininess: 5 }),
    );
    scene.add(mesh);
    return mesh;
  });
}

export function createOrbitLines(
  scene: THREE.Scene,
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
    scene.add(line);
    return line;
  });
}

export function createSatelliteMeshes(
  scene: THREE.Scene,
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
    scene.add(m);
    return m;
  });
}

export function createRangeSpheres(
  scene: THREE.Scene,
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
    scene.add(m);
    return m;
  });
}

export function createSignalLines(
  scene: THREE.Scene,
  orbits: SatelliteOrbit[],
  colors: number[],
): THREE.Line[] {
  return orbits.map((_, i) => {
    const geo  = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({
      color: colors[i], transparent: true, opacity: 0.4,
    }));
    scene.add(line);
    return line;
  });
}

export function createReceiverMeshes(scene: THREE.Scene): { trueMesh: THREE.Mesh; estMesh: THREE.Mesh } {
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

export function createErrorLine(scene: THREE.Scene): { errGeo: THREE.BufferGeometry; errLine: THREE.Line } {
  const errGeo  = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const errLine = new THREE.Line(errGeo, new THREE.LineBasicMaterial({
    color: 0xffee00, transparent: true, opacity: 0.85,
  }));
  scene.add(errLine);
  return { errGeo, errLine };
}

export function removeObjects(scene: THREE.Scene, objects: (THREE.Mesh | THREE.Line)[]): void {
  for (const obj of objects) {
    scene.remove(obj);
    obj.geometry.dispose();
  }
}
