import transitS1ToS2Json from '../../assets/data/transits/transit_s1_to_s2.json';
import transitS2ToS3Json from '../../assets/data/transits/transit_s2_to_s3.json';
import transitS3ToS4Json from '../../assets/data/transits/transit_s3_to_s4.json';
import transitS4ToS5Json from '../../assets/data/transits/transit_s4_to_s5.json';
import transitS5ToS6Json from '../../assets/data/transits/transit_s5_to_s6.json';
import { BoosterId } from '../types/game';

export type TransitSpawnType =
  | 'boost_ring'
  | 'coin'
  | 'booster_orb'
  | 'asteroid_shard'
  | 'arrival_beacon';

export interface TransitSpawn {
  type: TransitSpawnType;
  t_hit: number; // seconds along voyage when entity passes craft plane
  lane: number; // normalized horizontal offset (-0.42..+0.42)
  y: number; // normalized vertical offset relative to vanishing point
  value: number;
}

export interface OrbitLapConfig {
  enabled: boolean;
  center_xy: [number, number];
  radius_xy: [number, number];
  tilt_deg: number;
  theta_start_deg: number;
  theta_dock_start_deg: number;
  theta_end_deg: number;
  back_scale: number;
  front_scale: number;
  dock_scale: number;
  back_brightness: number;
}

export interface TransitConfig {
  transit_id: string;
  from_sector_id: string;
  to_sector_id: string;
  route_label: string;
  undock_badge: string;
  gravity_badge?: string;
  phase3_badge?: string;
  phase3_mode?: 'gravity_bend' | 'magnetic_shear' | 'ice_ring_drift' | 'rift_shear' | 'thermal_updraft';
  target_label: string;
  dock_badge?: string;
  duration_s: number;
  skippable_after_s?: number;
  fallback_coins: number;
  replay_coin_cap: number;
  orb_booster_id: BoosterId;
  orb_booster_label?: string;
  steering_bounds_x?: [number, number];
  jet_axis_deg?: number;
  lateral_drift?: number;
  arrival_anchor_xy?: [number, number];
  hazard_tint?: string;
  wisp_tint?: string;
  hazard_spark_tint?: [string, string];
  streak_tint?: [string, string, string];
  arrival_glow_color?: string;
  nozzles: {
    left_xy: [number, number];
    right_xy: [number, number];
    angle_deg: number;
  };
  phases: {
    ignite_undock: [number, number];
    sky_cruise: [number, number];
    gravity_bend: [number, number];
    arrive_s2: [number, number];
  };
  orbit_lap?: OrbitLapConfig;
  spawns: TransitSpawn[];
}

export interface TransitSpriteSet {
  scout_craft: number;
  scout_craft_side: number;
  scout_craft_rear_vertical: number;
  boost_ring: number;
  arrival_beacon: number;
  coin: number;
  booster_orb: number;
  asteroid_shard: number;
  cloud_wisp: number;
}

const SCOUT_CRAFT_SIDE = require('../../assets/transit/transit_scout_craft_side.png');
const SCOUT_CRAFT_REAR_VERTICAL = require('../../assets/transit/transit_scout_craft_rear_vertical.png');

export const TRANSIT_SPRITES: TransitSpriteSet = {
  scout_craft: require('../../assets/transit/transit_scout_craft_rear.png'),
  scout_craft_side: SCOUT_CRAFT_SIDE,
  scout_craft_rear_vertical: SCOUT_CRAFT_REAR_VERTICAL,
  boost_ring: require('../../assets/transit/sky_boost_ring.png'),
  arrival_beacon: require('../../assets/transit/sky_arrival_beacon.png'),
  coin: require('../../assets/transit/sky_coin.png'),
  booster_orb: require('../../assets/transit/sky_booster_orb.png'),
  asteroid_shard: require('../../assets/transit/sky_asteroid_shard.png'),
  cloud_wisp: require('../../assets/transit/sky_cloud_wisp.png'),
};

const S3_TRANSIT_SPRITES: TransitSpriteSet = {
  scout_craft: TRANSIT_SPRITES.scout_craft,
  scout_craft_side: SCOUT_CRAFT_SIDE,
  scout_craft_rear_vertical: SCOUT_CRAFT_REAR_VERTICAL,
  boost_ring: require('../../assets/transit/s3/sky_magnetic_gate_s3.png'),
  arrival_beacon: require('../../assets/transit/s3/sky_arrival_beacon_s3.png'),
  coin: TRANSIT_SPRITES.coin,
  booster_orb: TRANSIT_SPRITES.booster_orb,
  asteroid_shard: require('../../assets/transit/s3/sky_cryo_shard.png'),
  cloud_wisp: require('../../assets/transit/s3/sky_plasma_wisp_s3.png'),
};

const S4_TRANSIT_SPRITES: TransitSpriteSet = {
  scout_craft: TRANSIT_SPRITES.scout_craft,
  scout_craft_side: SCOUT_CRAFT_SIDE,
  scout_craft_rear_vertical: SCOUT_CRAFT_REAR_VERTICAL,
  boost_ring: require('../../assets/transit/s4/sky_cryo_gate_s4.png'),
  arrival_beacon: require('../../assets/transit/s4/sky_arrival_beacon_s4.png'),
  coin: TRANSIT_SPRITES.coin,
  booster_orb: TRANSIT_SPRITES.booster_orb,
  asteroid_shard: S3_TRANSIT_SPRITES.asteroid_shard,
  cloud_wisp: TRANSIT_SPRITES.cloud_wisp,
};

const S5_TRANSIT_SPRITES: TransitSpriteSet = {
  scout_craft: TRANSIT_SPRITES.scout_craft,
  scout_craft_side: SCOUT_CRAFT_SIDE,
  scout_craft_rear_vertical: SCOUT_CRAFT_REAR_VERTICAL,
  boost_ring: require('../../assets/transit/s5/sky_quantum_gate_s5.png'),
  arrival_beacon: require('../../assets/transit/s5/sky_arrival_beacon_s5.png'),
  coin: TRANSIT_SPRITES.coin,
  booster_orb: TRANSIT_SPRITES.booster_orb,
  asteroid_shard: TRANSIT_SPRITES.asteroid_shard,
  cloud_wisp: S3_TRANSIT_SPRITES.cloud_wisp,
};

const S6_TRANSIT_SPRITES: TransitSpriteSet = {
  scout_craft: TRANSIT_SPRITES.scout_craft,
  scout_craft_side: SCOUT_CRAFT_SIDE,
  scout_craft_rear_vertical: SCOUT_CRAFT_REAR_VERTICAL,
  boost_ring: require('../../assets/transit/s6/sky_magma_gate_s6.png'),
  arrival_beacon: require('../../assets/transit/s6/sky_arrival_beacon_s6.png'),
  coin: TRANSIT_SPRITES.coin,
  booster_orb: TRANSIT_SPRITES.booster_orb,
  asteroid_shard: TRANSIT_SPRITES.asteroid_shard,
  cloud_wisp: TRANSIT_SPRITES.cloud_wisp,
};

export function getTransitSprites(transitId: string): TransitSpriteSet {
  if (transitId === 's2_to_s3') return S3_TRANSIT_SPRITES;
  if (transitId === 's3_to_s4') return S4_TRANSIT_SPRITES;
  if (transitId === 's4_to_s5') return S5_TRANSIT_SPRITES;
  if (transitId === 's5_to_s6') return S6_TRANSIT_SPRITES;
  return TRANSIT_SPRITES;
}

/**
 * Full-sphere transit sprites (with generous outer padding) used for
 * uncropped departure/arrival bodies in Sky Transit.
 * Note: cryo_ring falls back cleanly to hub_s4_layer2_cryo_bg.jpg until
 * a dedicated full-sphere transit_s4_cryo_ring_full.png is provided.
 */
export const OPTIONAL_FULL_PLANET_SPRITES: Record<string, number | undefined> = {
  solar_galaxy: require('../../assets/transit/transit_s1_planet_full.png'),
  event_horizon: require('../../assets/transit/transit_s2_blackhole_full.png'),
  neutron_drift: require('../../assets/transit/s3/transit_s3_pulsar_full.png'),
  quantum_rift: require('../../assets/transit/s5/transit_s5_quantum_rift_full.png'),
  magma_forge: require('../../assets/transit/s6/transit_s6_magma_forge_full.png'),
};

export const TRANSIT_S1_TO_S2: TransitConfig = transitS1ToS2Json as unknown as TransitConfig;
export const TRANSIT_S2_TO_S3: TransitConfig = transitS2ToS3Json as unknown as TransitConfig;
export const TRANSIT_S3_TO_S4: TransitConfig = transitS3ToS4Json as unknown as TransitConfig;
export const TRANSIT_S4_TO_S5: TransitConfig = transitS4ToS5Json as unknown as TransitConfig;
export const TRANSIT_S5_TO_S6: TransitConfig = transitS5ToS6Json as unknown as TransitConfig;

export const ALL_TRANSITS: TransitConfig[] = [
  TRANSIT_S1_TO_S2,
  TRANSIT_S2_TO_S3,
  TRANSIT_S3_TO_S4,
  TRANSIT_S4_TO_S5,
  TRANSIT_S5_TO_S6,
];

export function getTransitById(id: string): TransitConfig {
  return ALL_TRANSITS.find((t) => t.transit_id === id) ?? TRANSIT_S1_TO_S2;
}

export function getTransitFromSector(fromSectorId: string): TransitConfig | null {
  return ALL_TRANSITS.find((t) => t.from_sector_id === fromSectorId) ?? null;
}
