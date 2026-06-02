import * as THREE from 'three';

export function geoToLocal(
  lat: number,
  lon: number,
  sceneRadius: number,
  lonOffset: number,
): THREE.Vector3 {
  const latRad = lat * Math.PI / 180;
  const lonRad = (lon - lonOffset) * Math.PI / 180;
  return new THREE.Vector3(
    sceneRadius * Math.cos(latRad) * Math.cos(lonRad),
    sceneRadius * Math.sin(latRad),
    sceneRadius * Math.cos(latRad) * Math.sin(lonRad),
  );
}
