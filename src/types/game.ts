// Central TypeScript definitions for Galaxy Crush

export type GameObjectId =
  | 'blue_planet'
  | 'red_planet'
  | 'golden_star'
  | 'purple_galaxy'
  | 'green_moon'
  | 'orange_solar'
  // Deep-space Pulsar Field astrophysics tiles
  | 'spiral_galaxy'
  | 'ringed_gas_giant'
  | 'black_hole'
  | 'planetary_nebula'
  | 'pulsar';

export type SpecialPower =
  | 'none'
  | 'rocket_h'
  | 'rocket_v'
  | 'supernova'
  | 'black_hole';

export type ObstacleType = 'none' | 'ice' | 'asteroid' | 'rogue_planet' | 'component';

export type HazardType = 'asteroid' | 'rogue_planet';

export type BoosterId = 'ion_hammer' | 'row_rocket' | 'warp_shuffle';

export type PhenomenonId = 'quasar_jet' | 'gravitational_lens' | 'coronal_mass_ejection';

export type ObjectiveType =
  | 'score'
  | 'collect_stars'
  | 'break_ice'
  | 'destroy_asteroids'
  | 'collect_components'
  | 'clear_object';

export interface LevelObjective {
  id: string;
  type: ObjectiveType;
  target: number;
  objectId?: GameObjectId;
  label: string;
}

export interface GridPos {
  row: number;
  col: number;
}

export interface Tile {
  id: string;
  objectId: GameObjectId;
  special: SpecialPower;
  isComponent?: boolean; // Spaceship part dropped to bottom or matched
}

export interface CellState {
  tile: Tile | null;
  iceLayers: number; // 0, 1, or 2
  asteroidHp: number; // 0, 1, or 2 (blocks tile inside until destroyed)
  hazardType?: HazardType; // 'asteroid' (default) or 'rogue_planet'
}

export type BoardGrid = CellState[][];

export interface LevelHazardConfig {
  type: HazardType;
  cells: Array<[number, number]>;
  hp?: number;
}

export interface LevelConfig {
  id: number;
  galaxyId: string;
  sector?: string;
  name: string;
  subtitle: string;
  moves: number;
  starThresholds: [number, number, number];
  coinReward: number;
  threeStarBonus: number;
  availableObjects: GameObjectId[];
  availablePhenomena?: PhenomenonId[];
  objectives: LevelObjective[];
  iceCells?: Array<[number, number, number]>; // [row, col, layers]
  asteroidCells?: Array<[number, number, number]>; // [row, col, hp]
  hazards?: LevelHazardConfig[];
  componentCount?: number;
}

export interface GalaxyConfig {
  id: string;
  name: string;
  tagline: string;
  implemented: boolean;
  levelRange: [number, number];
  accentColor: string;
  secondaryColor: string;
  bgGradient: [string, string, string];
  badgeIcon: string;
  planetColor: string;
}

export interface GameObjectConfig {
  id: GameObjectId;
  name: string;
  shortLabel: string;
  primaryColor: string;
  lightColor: string;
  darkColor: string;
  glowColor: string;
  accentColor: string;
  shape:
    | 'ringed_planet'
    | 'crater_planet'
    | 'star'
    | 'spiral_galaxy'
    | 'alien_moon'
    | 'solar_orb'
    | 'ringed_gas_giant'
    | 'black_hole_tile'
    | 'planetary_nebula'
    | 'pulsar';
}

export interface MatchGroup {
  objectId: GameObjectId;
  cells: GridPos[];
  maxHorizontal: number;
  maxVertical: number;
  hasIntersection: boolean;
  spawnSpecial: SpecialPower;
}

export interface TileFallMove {
  tileId: string;
  fromRow: number; // negative for newly spawned tiles entering from above
  fromCol: number;
  toRow: number;
  toCol: number;
  isNew: boolean;
}

export interface CascadeStepEvent {
  clearedCells: GridPos[];
  triggeredSpecials: Array<{ pos: GridPos; power: SpecialPower; objectId: GameObjectId }>;
  spawnedSpecials: Array<{ pos: GridPos; power: SpecialPower; objectId: GameObjectId }>;
  brokenIce: GridPos[];
  brokenAsteroids: GridPos[];
  collectedComponents: GridPos[];
  pointsEarned: number;
  comboCount: number;
  label?: string;
  boardBeforeClear?: BoardGrid;
  boardAfter?: BoardGrid;
  falls?: TileFallMove[];
}

export interface MoveResult {
  valid: boolean;
  isSpecialCombo: boolean;
  comboName?: string;
  nextBoard: BoardGrid;
  events: CascadeStepEvent[];
  totalPoints: number;
  clearedCounts: Record<GameObjectId, number>;
  iceBroken: number;
  asteroidsBroken: number;
  componentsCollected: number;
  shuffled: boolean;
}

export interface PlayerProgress {
  coins: number;
  lives: number;
  maxLives: number;
  lastLifeRegenAt: number; // epoch ms
  unlockedLevel: number;
  completedLevels: Record<number, { stars: number; bestScore: number }>;
  availableStars: number; // spendable star balance for hub restoration
  activeSectorId: string;
  builtModuleIds: string[]; // legacy Sector 1 mirror kept in sync
  builtModuleIdsBySector: Record<string, string[]>;
  sectorRewardClaimed: boolean; // legacy Sector 1 mirror kept in sync
  sectorRewardsClaimed: Record<string, boolean>;
  lastSupplyClaimBySector?: Record<string, number>; // epoch ms of last 4h supply drop claim per restored sector
  completedTransits?: Record<string, boolean>; // tracks first-time Sky Transit completions
  boosters: Record<BoosterId, number>;
  lastDailyRewardDate: string | null;
  dailyStreak: number;
  playerName: string;
  settings: {
    soundEnabled: boolean;
    musicEnabled: boolean;
    vibrationEnabled: boolean;
    reducedMotion: boolean;
  };
}

export type RootStackParamList = {
  Splash: undefined;
  Home: undefined;
  GalaxyMap: undefined;
  Game: { levelId: number };
  LevelComplete: {
    levelId: number;
    score: number;
    stars: number;
    deltaStars: number;
    coinsEarned: number;
    bonusCoins: number;
  };
  LevelFailed: {
    levelId: number;
    score: number;
    targetSummary: string;
  };
  SkyTransit: {
    transitId: string;
    isReplay?: boolean;
  };
  Settings: undefined;
};
