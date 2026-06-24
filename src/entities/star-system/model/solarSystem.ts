import { SUN_RADIUS_KM, SUN_SCENE_RADIUS } from '@/shared/config/constants.js';
import { MERCURY, VENUS, EARTH, MARS, JUPITER } from '@/entities/planet';
import type { StarConfig } from './StarConfig.js';
import type { StarSystemConfig } from './StarSystemConfig.js';

export const SUN: StarConfig = {
  name: 'Sun',
  radiusKm: SUN_RADIUS_KM,
  sceneRadius: SUN_SCENE_RADIUS,
  color: 0xfff1b8,
  modelUrl: `${import.meta.env.BASE_URL}sun_3d_model.glb`,
};

export const SOLAR_SYSTEM: StarSystemConfig = {
  name: 'Solar System',
  star: SUN,
  planets: [MERCURY, VENUS, EARTH, MARS, JUPITER], // 태양 거리 순
};
