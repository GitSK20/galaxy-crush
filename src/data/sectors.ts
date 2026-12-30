import sector01Json from '../../assets/data/sectors/sector_01_solar_galaxy.json';
import sector02Json from '../../assets/data/sectors/sector_02_event_horizon.json';
import sector03Json from '../../assets/data/sectors/sector_03_neutron_drift.json';
import sector04Json from '../../assets/data/sectors/sector_04_cryo_ring.json';
import sector05Json from '../../assets/data/sectors/sector_05_quantum_rift.json';
import sector06Json from '../../assets/data/sectors/sector_06_magma_forge.json';
import { BoosterId } from '../types/game';

export type SectorRadialMode =
  | 'outward'
  | 'forward_cruise'
  | 'inward_spiral'
  | 'diagonal_jet_stream'
  | 'orbital_ice_drift'
  | 'vortex_pull_warp'
  | 'upward_ember_surge';

export interface SectorModuleConfig {
  id: string;
  label: string;
  description: string;
  star_cost: number;
  anchor_xy: [number, number];
  mask_rect?: [number, number, number, number];
  mask_rects?: Array<[number, number, number, number]>;
  mask_polygon: Array<[number, number]>;
  blueprint_sprite: string | null;
  restored_sprite: string | null;
}

export interface SectorCompletionReward {
  coins: number;
  ion_thruster: number;
  probe_beam?: number;
  warp_lens: number;
}

export interface SectorMotionProfile {
  radial_mode: SectorRadialMode;
  jet_angle_deg?: number;
  pulsar_center_xy?: [number, number];
  focus_xy?: [number, number];
  vanishing_point_xy?: [number, number];
  particle_tint?: [string, string, string];
  star_count?: number;
  star_alpha_hub?: [number, number];
  star_alpha_grid?: [number, number];
  foreground_debris_interval_s?: [number, number];
  station_drift_px?: number;
  station_roll_deg?: number;
  backdrop_parallax_px?: number;
  station_parallax_px?: number;
  foreground_parallax_px?: number;
  backdrop_overscan?: number;
  approach_scale_range?: [number, number];
  beam_pulse_hz?: number;
}

export interface SectorMotionConfig {
  radial_mode: SectorRadialMode;
  gravity_center_xy: [number, number];
  jet_angle_deg?: number;
  beam_pulse_hz?: number;
  star_count?: number;
  particle_tint?: [string, string, string];
  station_drift_px?: number;
  station_roll_deg?: number;
  tilt_shifts_px: [number, number, number, number]; // [L1 stars, L2 bg, L3 station, L4 embers]
  layer2_overscan: number;
  layer3_overscan: number;
  damping: number;
  approach_scale_min: number;
  approach_scale_max: number;
  ember_color: string;
  accent_glow: string;
  warp_arrival_mode: 'linear' | 'lensed_arc';
}

export const DEFAULT_SECTOR_MOTION: SectorMotionConfig = {
  radial_mode: 'outward',
  gravity_center_xy: [0.5, 0.5],
  tilt_shifts_px: [2, 6, 12, 22],
  layer2_overscan: 1.06,
  layer3_overscan: 1.03,
  damping: 0.08,
  approach_scale_min: 1.0,
  approach_scale_max: 1.1,
  ember_color: '#FFE4A3',
  accent_glow: '#7CE0FF',
  warp_arrival_mode: 'linear',
};

export interface SectorConfig {
  sector_id: string;
  sector_name: string;
  sector_number: number;
  total_stars_required: number;
  level_range?: [number, number];
  motion?: SectorMotionConfig;
  motion_profile?: SectorMotionProfile;
  completion_reward: SectorCompletionReward;
  modules: SectorModuleConfig[];
}

export interface HubAssetPair {
  baseWireframe?: number;
  fullRestored?: number;
  /** True when a single concept image is used until dedicated wireframe/split PNGs exist */
  isConceptOnly?: boolean;
  /** Optional split 4-layer parallax assets (Layer 2 backdrop + transparent Layer 3 station pair) */
  layer2Bg?: number;
  layer3Wireframe?: number;
  layer3Restored?: number;
}

export const HUB_ASSETS_BY_SECTOR: Record<string, HubAssetPair> = {
  solar_galaxy: {
    layer2Bg: require('../../assets/hub/sector_01/hub_s1_layer2_gas_giant_bg.jpg'),
    layer3Wireframe: require('../../assets/hub/sector_01/hub_s1_layer3_station_wireframe.png'),
    layer3Restored: require('../../assets/hub/sector_01/hub_s1_layer3_station_restored.png'),
  },
  event_horizon: {
    layer2Bg: require('../../assets/hub/hub_s2_layer2_blackhole_bg.jpg'),
    layer3Wireframe: require('../../assets/hub/hub_s2_layer3_station_wireframe.png'),
    layer3Restored: require('../../assets/hub/hub_s2_layer3_station_restored.png'),
  },
  neutron_drift: {
    layer2Bg: require('../../assets/hub/sector_03/hub_s3_layer2_pulsar_bg.jpg'),
    layer3Wireframe: require('../../assets/hub/sector_03/hub_s3_layer3_station_wireframe.png'),
    layer3Restored: require('../../assets/hub/sector_03/hub_s3_layer3_station_restored.png'),
  },
  cryo_ring: {
    layer2Bg: require('../../assets/hub/sector_04/hub_s4_layer2_cryo_bg.jpg'),
    layer3Wireframe: require('../../assets/hub/sector_04/hub_s4_layer3_station_wireframe.png'),
    layer3Restored: require('../../assets/hub/sector_04/hub_s4_layer3_station_restored.png'),
  },
  quantum_rift: {
    layer2Bg: require('../../assets/hub/sector_05/hub_s5_layer2_wormhole_bg.jpg'),
    layer3Wireframe: require('../../assets/hub/sector_05/hub_s5_layer3_station_wireframe.png'),
    layer3Restored: require('../../assets/hub/sector_05/hub_s5_layer3_station_restored.png'),
  },
  magma_forge: {
    layer2Bg: require('../../assets/hub/sector_06/hub_s6_layer2_volcano_bg.jpg'),
    layer3Wireframe: require('../../assets/hub/sector_06/hub_s6_layer3_station_wireframe.png'),
    layer3Restored: require('../../assets/hub/sector_06/hub_s6_layer3_station_restored.png'),
  },
};

export const HUB_ASSETS = HUB_ASSETS_BY_SECTOR.solar_galaxy;

export const SECTOR_01_SOLAR_GALAXY: SectorConfig = {
  ...(sector01Json as unknown as SectorConfig),
  level_range: [1, 20],
};

export const SECTOR_02_EVENT_HORIZON: SectorConfig = {
  ...(sector02Json as unknown as SectorConfig),
  level_range: [21, 40],
};

export const SECTOR_03_NEUTRON_DRIFT: SectorConfig = {
  ...(sector03Json as unknown as SectorConfig),
  level_range: [41, 60],
};

export const SECTOR_04_CRYO_RING: SectorConfig = {
  ...(sector04Json as unknown as SectorConfig),
  level_range: [61, 80],
};

export const SECTOR_05_QUANTUM_RIFT: SectorConfig = {
  ...(sector05Json as unknown as SectorConfig),
  level_range: [81, 100],
};

export const SECTOR_06_MAGMA_FORGE: SectorConfig = {
  ...(sector06Json as unknown as SectorConfig),
  level_range: [101, 120],
};

export const ALL_SECTORS: SectorConfig[] = [
  SECTOR_01_SOLAR_GALAXY,
  SECTOR_02_EVENT_HORIZON,
  SECTOR_03_NEUTRON_DRIFT,
  SECTOR_04_CRYO_RING,
  SECTOR_05_QUANTUM_RIFT,
  SECTOR_06_MAGMA_FORGE,
];

export function getSectorById(sectorId: string): SectorConfig {
  return ALL_SECTORS.find((s) => s.sector_id === sectorId) ?? SECTOR_01_SOLAR_GALAXY;
}

export function getNextSector(currentSectorId: string): SectorConfig | null {
  const idx = ALL_SECTORS.findIndex((s) => s.sector_id === currentSectorId);
  if (idx < 0 || idx >= ALL_SECTORS.length - 1) return null;
  return ALL_SECTORS[idx + 1];
}

export function getSectorMotion(sector: SectorConfig): SectorMotionConfig {
  if (sector.motion) return sector.motion;
  if (sector.motion_profile) {
    const mp = sector.motion_profile;
    const tint = mp.particle_tint;
    return {
      radial_mode: mp.radial_mode,
      gravity_center_xy: mp.vanishing_point_xy ?? mp.focus_xy ?? mp.pulsar_center_xy ?? [0.5, 0.5],
      jet_angle_deg: mp.jet_angle_deg,
      beam_pulse_hz: mp.beam_pulse_hz,
      star_count: mp.star_count,
      particle_tint: tint,
      station_drift_px: mp.station_drift_px,
      station_roll_deg: mp.station_roll_deg,
      tilt_shifts_px: [
        2,
        mp.backdrop_parallax_px ?? 14,
        mp.station_parallax_px ?? 35,
        mp.foreground_parallax_px ?? 70,
      ],
      layer2_overscan: mp.backdrop_overscan ?? 1.12,
      layer3_overscan: 1.04,
      damping: 0.075,
      approach_scale_min: mp.approach_scale_range?.[0] ?? 1.0,
      approach_scale_max: mp.approach_scale_range?.[1] ?? 1.16,
      ember_color: tint?.[0] ?? '#7CE0FF',
      accent_glow: tint?.[1] ?? '#F5B84B',
      warp_arrival_mode: mp.radial_mode === 'vortex_pull_warp' ? 'lensed_arc' : 'linear',
    };
  }
  return DEFAULT_SECTOR_MOTION;
}

/**
 * Computes Layer 2 approach scale smoothly from min (1.00x) at the first level
 * of the sector up to max (1.16x) at the finale level so progress pulls the
 * player closer to the celestial landmark.
 */
export function computeSectorApproachScale(sector: SectorConfig, unlockedLevel: number): number {
  const m = getSectorMotion(sector);
  const [startLvl, endLvl] = sector.level_range ?? [1, 20];
  const span = Math.max(1, endLvl - startLvl);
  const t = Math.max(0, Math.min(1, (unlockedLevel - startLvl) / span));
  return m.approach_scale_min + t * (m.approach_scale_max - m.approach_scale_min);
}

export function getHubAssetsForSector(sectorId: string): HubAssetPair {
  return HUB_ASSETS_BY_SECTOR[sectorId] ?? HUB_ASSETS_BY_SECTOR.solar_galaxy;
}

/** Maps JSON reward keys to existing in-game BoosterId identifiers. */
export function rewardBoostersMap(reward: SectorCompletionReward): Partial<Record<BoosterId, number>> {
  return {
    ion_hammer: reward.ion_thruster,
    row_rocket: reward.probe_beam ?? 0,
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

/** Timed supply drop interval for each 100%-restored station (4 hours). */
export const SUPPLY_DROP_INTERVAL_MS = 4 * 60 * 60 * 1000;

export interface SectorPerkConfig {
  label: string; // concise badge text e.g. "+10% SCORE"
  description: string;
  supplyCoins: number; // coins awarded every 4h once 100% restored
}

export const SECTOR_PERKS: Record<string, SectorPerkConfig> = {
  solar_galaxy: {
    label: '+10% SCORE',
    description: 'Restored Solar Observatory boosts score on every level.',
    supplyCoins: 75,
  },
  event_horizon: {
    label: '+15% COINS',
    description: 'Accretion harvesters grant bonus coins on every win.',
    supplyCoins: 100,
  },
  neutron_drift: {
    label: '12m LIFE REGEN',
    description: 'Pulsar coils speed up life regeneration (15m -> 12m).',
    supplyCoins: 125,
  },
  cryo_ring: {
    label: '+1 START MOVE',
    description: 'Cryo Ring reserves add +1 starting move to every level.',
    supplyCoins: 150,
  },
  quantum_rift: {
    label: '+1 MAX LIFE',
    description: 'Quantum gyro expands your max life capacity (5 -> 6).',
    supplyCoins: 175,
  },
  magma_forge: {
    label: '15% SHOP OFF',
    description: 'Forge bays lower booster coin costs by 15%.',
    supplyCoins: 200,
  },
};

export function getSectorPerk(sectorId: string): SectorPerkConfig {
  return (
    SECTOR_PERKS[sectorId] ?? {
      label: '+5% SCORE',
      description: 'Restored station bonus.',
      supplyCoins: 75,
    }
  );
}

export interface ActiveSectorBuffs {
  scoreMult: number;
  coinMult: number;
  lifeRegenMs: number;
  bonusMoves: number;
  maxLives: number;
  boosterDiscountMult: number;
  completedSectorIds: string[];
  activeLabels: string[];
}

/**
 * Computes cumulative passive buffs granted by all 100%-restored sectors.
 */
export function computeActiveSectorBuffs(
  builtModuleIdsBySector: Record<string, string[]>
): ActiveSectorBuffs {
  const completedIds: string[] = [];
  const activeLabels: string[] = [];
  for (const s of ALL_SECTORS) {
    const built = builtModuleIdsBySector[s.sector_id] ?? [];
    if (getRestorationProgress(s, built).complete) {
      completedIds.push(s.sector_id);
      const perk = SECTOR_PERKS[s.sector_id];
      if (perk) activeLabels.push(perk.label);
    }
  }
  const has = (id: string) => completedIds.includes(id);
  return {
    scoreMult: has('solar_galaxy') ? 1.1 : 1.0,
    coinMult: has('event_horizon') ? 1.15 : 1.0,
    lifeRegenMs: has('neutron_drift') ? 12 * 60 * 1000 : 15 * 60 * 1000,
    bonusMoves: has('cryo_ring') ? 1 : 0,
    maxLives: has('quantum_rift') ? 6 : 5,
    boosterDiscountMult: has('magma_forge') ? 0.85 : 1.0,
    completedSectorIds: completedIds,
    activeLabels,
  };
}

/**
 * Checks whether a sector's Warp Gate is unlocked:
 * - Sector 1 is always unlocked.
 * - Sector N (N >= 2) unlocks when Sector N-1 is 100% restored,
 *   OR if the player already has existing progress inside Sector N
 *   (protects existing saves/testers from being locked out).
 */
export function isSectorUnlocked(
  sector: SectorConfig,
  builtModuleIdsBySector: Record<string, string[]>,
  completedLevels: Record<number, { stars: number; bestScore: number }> = {}
): boolean {
  const idx = ALL_SECTORS.findIndex((s) => s.sector_id === sector.sector_id);
  if (idx <= 0) return true;
  const prev = ALL_SECTORS[idx - 1];
  const prevBuilt = builtModuleIdsBySector[prev.sector_id] ?? [];
  if (getRestorationProgress(prev, prevBuilt).complete) return true;

  // Grandfathered access if player already built modules or beat a level in this sector
  if ((builtModuleIdsBySector[sector.sector_id]?.length ?? 0) > 0) return true;
  const [start, end] = sector.level_range ?? [1, 20];
  for (let id = start; id <= end; id++) {
    if (completedLevels[id]?.stars > 0) return true;
  }
  return false;
}

export function getPreviousSector(sectorId: string): SectorConfig | null {
  const idx = ALL_SECTORS.findIndex((s) => s.sector_id === sectorId);
  if (idx <= 0) return null;
  return ALL_SECTORS[idx - 1];
}

export function getSectorByLevelId(levelId: number): SectorConfig {
  return (
    ALL_SECTORS.find((s) => {
      const [start, end] = s.level_range ?? [1, 20];
      return levelId >= start && levelId <= end;
    }) ?? SECTOR_01_SOLAR_GALAXY
  );
}
