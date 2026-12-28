import sector01Json from '../../assets/data/sectors/sector_01_solar_galaxy.json';
import { BoosterId } from '../types/game';

export interface SectorModuleConfig {
  id: string;
  label: string;
  description: string;
  star_cost: number;
  anchor_xy: [number, number];
  mask_polygon: Array<[number, number]>;
  blueprint_sprite: string | null;
  restored_sprite: string | null;
}

export interface SectorCompletionReward {
  coins: number;
  ion_thruster: number;
  warp_lens: number;
}

export interface SectorConfig {
  sector_id: string;
  sector_name: string;
  sector_number: number;
  total_stars_required: number;
  completion_reward: SectorCompletionReward;
  modules: SectorModuleConfig[];
}

export const HUB_ASSETS = {
  baseWireframe: require('../../assets/hub/hub_base_wireframe.jpg'),
  fullRestored: require('../../assets/hub/hub_full_restored.jpg'),
} as const;

export const SECTOR_01_SOLAR_GALAXY: SectorConfig = sector01Json as SectorConfig;

/** Maps JSON reward keys to existing in-game BoosterId identifiers. */
export function rewardBoostersMap(reward: SectorCompletionReward): Partial<Record<BoosterId, number>> {
  return {
    ion_hammer: reward.ion_thruster,
    warp_shuffle: reward.warp_lens,
  };
}

export function getNextUnbuiltModule(
  sector: SectorConfig,
  builtModuleIds: string[]
): SectorModuleConfig | null {
  const builtSet = new Set(builtModuleIds);
  return sector.modules.find((m) => !builtSet.has(m.id)) ?? null;
}

export function getRestorationProgress(
  sector: SectorConfig,
  builtModuleIds: string[]
): { spentStars: number; totalStars: number; percent: number; builtCount: number; complete: boolean } {
  const builtSet = new Set(builtModuleIds);
  let spentStars = 0;
  let builtCount = 0;
  for (const m of sector.modules) {
    if (builtSet.has(m.id)) {
      spentStars += m.star_cost;
      builtCount += 1;
    }
  }
  const totalStars = sector.total_stars_required;
  const percent = totalStars > 0 ? Math.min(100, Math.round((spentStars / totalStars) * 100)) : 0;
  return {
    spentStars,
    totalStars,
    percent,
    builtCount,
    complete: builtCount >= sector.modules.length,
  };
}
