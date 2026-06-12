import * as THREE from 'three';

export interface RectLike {
  left:   number;
  top:    number;
  width:  number;
  height: number;
}

/** 클라이언트 좌표 → NDC(Normalized Device Coordinates, -1~1) 변환 */
export function pointerToNDC(clientX: number, clientY: number, rect: RectLike): THREE.Vector2 {
  return new THREE.Vector2(
    ((clientX - rect.left) / rect.width)  *  2 - 1,
    -((clientY - rect.top)  / rect.height) *  2 + 1,
  );
}
