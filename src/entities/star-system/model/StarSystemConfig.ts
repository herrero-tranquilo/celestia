import type { StarConfig } from './StarConfig.js';
import type { PlanetConfig } from '@/entities/planet';

export interface StarSystemConfig {
  name: string;
  star: StarConfig;
  planets: PlanetConfig[];
}
