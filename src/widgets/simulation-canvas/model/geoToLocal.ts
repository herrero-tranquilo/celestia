import * as THREE from 'three';

const EARTH_R   = 100;
const LON_OFFSET = 92.44;

export function geoToLocal(lat: number, lon: number): THREE.Vector3 {
  const latRad  = lat * Math.PI / 180;
  const lonRad  = (lon - LON_OFFSET) * Math.PI / 180;
  return new THREE.Vector3(
    EARTH_R * Math.cos(latRad) * Math.cos(lonRad),
    EARTH_R * Math.sin(latRad),
    EARTH_R * Math.cos(latRad) * Math.sin(lonRad),
  );
}
