import transitS1ToS2Json from '../../assets/data/transits/transit_s1_to_s2.json';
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

export interface TransitConfig {
  transit_id: string;
  from_sector_id: string;
  to_sector_id: string;
  route_label: string;
  undock_badge: string;
  gravity_badge: string;
  target_label: string;
  duration_s: number;
  fallback_coins: number;
  replay_coin_cap: number;
  orb_booster_id: BoosterId;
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
  spawns: TransitSpawn[];
}

export const TRANSIT_SPRITES = {
  scout_craft: require('../../assets/transit/transit_scout_craft_rear.png'),
  boost_ring: require('../../assets/transit/sky_boost_ring.png'),
  arrival_beacon: require('../../assets/transit/sky_arrival_beacon.png'),
  coin: require('../../assets/transit/sky_coin.png'),
  booster_orb: require('../../assets/transit/sky_booster_orb.png'),
  asteroid_shard: require('../../assets/transit/sky_asteroid_shard.png'),
  cloud_wisp: require('../../assets/transit/sky_cloud_wisp.png'),
} as const;

/**
 * Optional dedicated full-sphere transit sprites (with generous outer padding).
 * Drop assets/transit/transit_s1_planet_full.png or transit_s2_blackhole_full.png
 * in here when ready; otherwise SkyTransitScreen gracefully falls back to Hub plates.
 */
export const OPTIONAL_FULL_PLANET_SPRITES: Record<string, number | undefined> = {
  solar_galaxy: require('../../assets/transit/transit_s1_planet_full.png'),
  event_horizon: require('../../assets/transit/transit_s2_blackhole_full.png'),
};

export const TRANSIT_S1_TO_S2: TransitConfig = transitS1ToS2Json as unknown as TransitConfig;

export const ALL_TRANSITS: TransitConfig[] = [TRANSIT_S1_TO_S2];

export function getTransitById(id: string): TransitConfig {
  return ALL_TRANSITS.find((t) => t.transit_id === id) ?? TRANSIT_S1_TO_S2;
}

export function getTransitFromSector(fromSectorId: string): TransitConfig | null {
  return ALL_TRANSITS.find((t) => t.from_sector_id === fromSectorId) ?? null;
}
