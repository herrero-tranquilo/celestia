import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';

export interface RenderContext {
  renderer:      THREE.WebGLRenderer;
  labelRenderer: CSS2DRenderer;
  camera:        THREE.PerspectiveCamera;
  controls:      OrbitControls;
  render:        (scene: THREE.Scene) => void;
  dispose:       () => void;
}

/** WebGL/CSS2D 렌더러, 카메라, OrbitControls, 리사이즈 처리를 한 번에 구성 */
export function createRenderContext(canvas: HTMLCanvasElement): RenderContext {
  const w0 = canvas.clientWidth  || 800;
  const h0 = canvas.clientHeight || 600;

  const renderer = new THREE.WebGLRenderer({ antialias: true, canvas, logarithmicDepthBuffer: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w0, h0, false);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.setSize(w0, h0);
  labelRenderer.domElement.style.cssText = 'position:absolute;inset:0;pointer-events:none';
  canvas.parentElement?.appendChild(labelRenderer.domElement);

  // far: 최대 지구-화성 거리 ~5.93M, 별 필드 ±15M까지 포함 (logarithmicDepthBuffer로 정밀도 확보)
  const camera = new THREE.PerspectiveCamera(55, w0 / h0, 1, 30_000_000);

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance   = 160;
  controls.maxDistance   = 3600;

  const resizeObserver = new ResizeObserver((entries) => {
    const { width, height } = entries[0].contentRect;
    if (width === 0 || height === 0) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    labelRenderer.setSize(width, height);
  });
  resizeObserver.observe(canvas);

  return {
    renderer, labelRenderer, camera, controls,
    render(scene: THREE.Scene) {
      renderer.render(scene, camera);
      labelRenderer.render(scene, camera);
    },
    dispose() {
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      labelRenderer.domElement.remove();
    },
  };
}
