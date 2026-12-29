/**
 * Top-level tuning constants for Galaxy Crush's 3D spaceflight engine.
 * Adjust these values to dial speed, streak length, drift, and parallax depth up or down.
 */
export const SPACEFLIGHT_CONFIG = {
  /** Z-depth travel speed (units/sec). Higher = faster hyperspace star streaks. */
  STAR_SPEED: 0.44,

  /** Total pooled 3D stars per viewport (between 120–160 recommended for 60fps). */
  STAR_COUNT: 145,

  /** Extra foreground fast-passing 3D stars layered above the station corners. */
  FG_STAR_COUNT: 18,

  /** Trail stretch multiplier (previous -> current projection). Larger = longer speed streaks. */
  STREAK_LENGTH: 1.75,

  /** Alpha range in open Hub sky & Match-3 gutters (bright & unmistakable). */
  STAR_ALPHA_MIN: 0.45,
  STAR_ALPHA_MAX: 0.90,

  /** Dimmed alpha strictly inside the Match-3 8x8 tile grid so tiles stay crisp. */
  STAR_ALPHA_BOARD_DIM: 0.18,

  /** Average seconds between fast foreground dust wisps / micrometeorites crossing edges. */
  FOREGROUND_DEBRIS_RATE: 2.6,

  /** Continuous gyroscope-independent orbital / figure-8 station drift amplitude (px). */
  STATION_DRIFT_PX: 13,

  /** Continuous subtle banking/roll angle amplitude (degrees) on a ~7s sine wave. */
  STATION_BANK_DEG: 2.1,

  /** Banking/roll full sine cycle duration in seconds. */
  STATION_BANK_PERIOD_SEC: 7.0,

  /** Parallax max displacement (px) on top of continuous drift. */
  BACKDROP_PARALLAX_PX: 14,
  STATION_PARALLAX_PX: 35,
  FOREGROUND_PARALLAX_PX: 70,

  /** Overscan multipliers preventing dark borders from peeking during drift/tilt/banking. */
  BACKDROP_OVERSCAN: 1.14,
  STATION_OVERSCAN: 1.09,

  /** Damped lerp weight (lower = heavier spacecraft feel). */
  MOTION_DAMPING: 0.075,
} as const;

export type SpaceflightMode =
  | 'outward'
  | 'orbital_inward'
  | 'diagonal_jet_stream'
  | 'orbital_ice_drift'
  | 'vortex_pull_warp'
  | 'upward_ember_surge';

export interface ThrusterPoint {
  nx: number;
  ny: number;
  angleDeg: number; // exhaust jet direction in degrees (0 = right, 90 = down, 180 = left)
  color: string;
  size: number;
}

/** Normalized rear/stabilizer thruster exhaust positions per sector artwork. */
export const SECTOR_THRUSTERS: Record<string, ThrusterPoint[]> = {
  solar_galaxy: [
    { nx: 0.34, ny: 0.62, angleDeg: 148, color: '#6CE4FF', size: 1.0 },
    { nx: 0.56, ny: 0.64, angleDeg: 95, color: '#FFE08A', size: 0.85 },
  ],
  event_horizon: [
    // Active blue burn fighting Gargantua's gravity well
    { nx: 0.27, ny: 0.60, angleDeg: 152, color: '#58D8FF', size: 1.25 },
    { nx: 0.49, ny: 0.65, angleDeg: 90, color: '#7CE0FF', size: 0.95 },
    { nx: 0.93, ny: 0.59, angleDeg: 28, color: '#58D8FF', size: 0.72 },
  ],
  neutron_drift: [
    { nx: 0.26, ny: 0.64, angleDeg: 145, color: '#6CE4FF', size: 1.1 },
    { nx: 0.56, ny: 0.79, angleDeg: 102, color: '#7CE0FF', size: 0.95 },
  ],
  cryo_ring: [
    { nx: 0.56, ny: 0.68, angleDeg: 95, color: '#7AD8FF', size: 1.05 },
    { nx: 0.38, ny: 0.52, angleDeg: 150, color: '#DDF6FF', size: 0.75 },
  ],
  quantum_rift: [
    { nx: 0.31, ny: 0.48, angleDeg: 155, color: '#8BE9FF', size: 1.05 },
    { nx: 0.68, ny: 0.66, angleDeg: 45, color: '#FFD27D', size: 0.95 },
  ],
  magma_forge: [
    { nx: 0.53, ny: 0.73, angleDeg: 90, color: '#FF9A3C', size: 1.15 },
    { nx: 0.78, ny: 0.64, angleDeg: 40, color: '#FFD08A', size: 0.85 },
  ],
};
