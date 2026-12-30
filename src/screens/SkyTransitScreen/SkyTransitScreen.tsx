import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppState,
  AppStateStatus,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  BlurMask,
  Canvas,
  Circle,
  ColorMatrix,
  DashPathEffect,
  Group,
  Image as SkiaImage,
  LinearGradient,
  Mask,
  Oval,
  Path,
  RadialGradient,
  Rect,
  Skia,
  useImage,
  vec,
} from '@shopify/react-native-skia';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';
import { RootStackParamList } from '../../types/game';
import {
  getTransitById,
  getTransitSprites,
  OPTIONAL_FULL_PLANET_SPRITES,
  TransitSpawn,
} from '../../data/transits';
import { getHubAssetsForSector, getSectorById, getSectorMotion } from '../../data/sectors';
import { buildContainTransform, buildModulePaths } from '../../components/HubViewport/hubGeometry';
import { useProgress } from '../../hooks/useProgress';
import { audioService } from '../../services/audioService';
import { SpaceIcon } from '../../components/ui/SpaceIcon';
import { COLORS, RADII } from '../../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'SkyTransit'>;

interface StarItem {
  angle: number;
  rad: number;
  z: number;
  prevZ: number;
  speedMul: number;
  tint: 0 | 1 | 2;
}

interface BgDotStar {
  x: number;
  y: number;
  r: number;
  alpha: number;
  phase: number;
  tint: string;
}

interface SpawnRuntime extends TransitSpawn {
  id: number;
  collected: boolean;
  hit: boolean;
}

interface Spark {
  angle: number;
  speed: number;
  size: number;
}

interface BurstEffect {
  id: number;
  x: number;
  y: number;
  t0: number;
  duration: number;
  color: string;
  maxRadius: number;
  isShockwave: boolean;
}

interface FloatText {
  id: number;
  x: number;
  y: number;
  text: string;
  color: string;
  t0: number;
  duration: number;
}

interface WispState {
  active: boolean;
  cooldown: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  alpha: number;
  flip: boolean;
}

interface DiskDustWisp {
  angle: number;
  orbitMul: number;
  omega: number;
  lenPx: number;
  thickness: number;
  alpha: number;
  warm: boolean;
}

interface RibbonPoint {
  x: number;
  y: number;
  z: number;
}

interface RcsPuff {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  t0: number;
  duration: number;
}

const STAR_COUNT = 160;
const BG_DOT_COUNT = 95;
const DISK_TILT_RAD = (-9.34 * Math.PI) / 180;
const DISK_ASPECT = 0.3;
const DISK_DUST_COUNT = 22;
const RIBBON_MAX_PTS = 22;

const SPARK_BURST: Spark[] = Array.from({ length: 16 }, (_, i) => ({
  angle: (Math.PI * 2 * i) / 16 + (i % 3) * 0.14,
  speed: 75 + (i % 4) * 34,
  size: 2.6 + (i % 3) * 1.4,
}));

const WINGTIP_LEFT: [number, number] = [0.04, 0.68];
const WINGTIP_RIGHT: [number, number] = [0.97, 0.4];

const LENS_ARCS = [
  { rMul: 1.92, startDeg: -138, sweepDeg: 78, col: '#DCE6F5', op: 0.12, w: 3.4 },
  { rMul: 2.08, startDeg: -98, sweepDeg: 58, col: '#C9B296', op: 0.09, w: 4.8 },
  { rMul: 1.88, startDeg: 42, sweepDeg: 76, col: '#D4DCE8', op: 0.11, w: 3.2 },
  { rMul: 2.18, startDeg: 78, sweepDeg: 54, col: '#B99268', op: 0.08, w: 4.4 },
  { rMul: 1.66, startDeg: -52, sweepDeg: 44, col: '#E8C99B', op: 0.1, w: 2.6 },
];

function makeRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function initStars(): StarItem[] {
  const rng = makeRng(4207);
  const out: StarItem[] = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    const z = 0.14 + rng() * 1.65;
    out.push({
      angle: rng() * Math.PI * 2,
      rad: 0.12 + Math.pow(rng(), 0.7) * 1.2,
      z,
      prevZ: z + 0.06,
      speedMul: 0.75 + rng() * 0.65,
      tint: (i % 3) as 0 | 1 | 2,
    });
  }
  return out;
}

function initBgDots(): BgDotStar[] {
  const rng = makeRng(2029);
  const colors = ['#FFFFFF', '#CFEAFF', '#FFE4B8'];
  return Array.from({ length: BG_DOT_COUNT }, (_, i) => ({
    x: rng(),
    y: rng(),
    r: 0.7 + rng() * 1.4,
    alpha: 0.25 + rng() * 0.55,
    phase: rng() * Math.PI * 2,
    tint: colors[i % 3],
  }));
}

function initDiskDust(): DiskDustWisp[] {
  const rng = makeRng(6183);
  const out: DiskDustWisp[] = [];
  for (let i = 0; i < DISK_DUST_COUNT; i++) {
    const orbitMul = 1.25 + rng() * 1.65;
    const omega = 0.48 / Math.pow(orbitMul, 1.35);
    out.push({
      angle: rng() * Math.PI * 2,
      orbitMul,
      omega,
      lenPx: 10 + rng() * 16,
      thickness: 1.1 + rng() * 1.2,
      alpha: 0.12 + rng() * 0.28,
      warm: i % 3 !== 0,
    });
  }
  return out;
}

const SIDE_NOZZLE_TOP: [number, number] = [0.06, 0.47];
const SIDE_NOZZLE_BOT: [number, number] = [0.06, 0.58];
// Measured exact anchors on symmetric dead-vertical transit_scout_craft_rear_vertical.png
const VERT_NOZZLE_LEFT: [number, number] = [0.443, 0.840];
const VERT_NOZZLE_RIGHT: [number, number] = [0.558, 0.846];
const VERT_RCS_LEFT: [number, number] = [0.398, 0.275];
const VERT_RCS_RIGHT: [number, number] = [0.602, 0.275];
const VERT_WINGTIP_LEFT: [number, number] = [0.048, 0.630];
const VERT_WINGTIP_RIGHT: [number, number] = [0.950, 0.630];

interface RpoPoint {
  x: number;
  y: number;
  z: number;
}
// Control points for WP1 -> WP4 orbital loop (dead-center docking hatch at [0.516, 0.476])
const RPO_ORBIT_CTRL: RpoPoint[] = [
  { x: 0.24, y: 0.88, z: 0.65 }, // lead-in tangent
  { x: 0.26, y: 0.78, z: 0.50 }, // WP1: Entry lower-left foreground
  { x: 0.20, y: 0.48, z: 0.0 }, // z=0 crossing in EMPTY SPACE left of wingtip
  { x: 0.50, y: 0.22, z: -1.0 }, // WP2: Far-side peak BEHIND upper truss tower
  { x: 0.80, y: 0.46, z: 0.0 }, // z=0 crossing in EMPTY SPACE right of wingtip
  { x: 0.76, y: 0.68, z: 0.90 }, // WP3: Foreground right-to-bottom curve
  { x: 0.64, y: 0.77, z: 0.78 }, // Smooth bottom sweep fillet
  { x: 0.55, y: 0.79, z: 0.68 }, // Curves smoothly upward
  { x: 0.516, y: 0.72, z: 0.60 }, // WP4: Vertical corridor aligned to docking hatch!
  { x: 0.516, y: 0.56, z: 0.38 }, // Straight-up lead-out tangent
];

function catmullRom1D(p0: number, p1: number, p2: number, p3: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
  );
}

// Precomputed 280-sample PORTRAIT-ASPECT-WEIGHTED arc-length table (9:20 ratio ≈ 0.45)
// Prevents horizontal top-curve leap/stall by matching real on-screen pixel distance!
const RPO_LUT_SAMPLES = 280;
const RPO_LUT: Array<{ x: number; y: number; z: number; s: number }> = (() => {
  const segCount = RPO_ORBIT_CTRL.length - 3;
  const raw: Array<{ x: number; y: number; z: number; s: number }> = [];
  let acc = 0;
  for (let i = 0; i <= RPO_LUT_SAMPLES; i++) {
    const f = (i / RPO_LUT_SAMPLES) * segCount;
    const seg = Math.min(segCount - 1, Math.floor(f));
    const u = f - seg;
    const p0 = RPO_ORBIT_CTRL[seg];
    const p1 = RPO_ORBIT_CTRL[seg + 1];
    const p2 = RPO_ORBIT_CTRL[seg + 2];
    const p3 = RPO_ORBIT_CTRL[seg + 3];
    const x = catmullRom1D(p0.x, p1.x, p2.x, p3.x, u);
    const y = catmullRom1D(p0.y, p1.y, p2.y, p3.y, u);
    const z = catmullRom1D(p0.z, p1.z, p2.z, p3.z, u);
    if (i > 0) {
      const prev = raw[i - 1];
      // Weight dx by portrait width/height ratio so screen pixel speed stays uniform!
      acc += Math.hypot((x - prev.x) * 0.45, y - prev.y);
    }
    raw.push({ x, y, z, s: acc });
  }
  const total = Math.max(0.0001, acc);
  return raw.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z, s: pt.s / total }));
})();

function sampleRpoArc(s01: number): RpoPoint {
  const target = Math.max(0, Math.min(1, s01));
  if (target <= 0) return RPO_LUT[0];
  if (target >= 1) return RPO_LUT[RPO_LUT.length - 1];
  let lo = 0;
  let hi = RPO_LUT.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (RPO_LUT[mid].s < target) lo = mid;
    else hi = mid;
  }
  const a = RPO_LUT[lo];
  const b = RPO_LUT[hi];
  const frac = (target - a.s) / Math.max(0.00001, b.s - a.s);
  return {
    x: a.x + (b.x - a.x) * frac,
    y: a.y + (b.y - a.y) * frac,
    z: a.z + (b.z - a.z) * frac,
  };
}

function hexToTintMatrix(hex?: string): number[] | null {
  if (!hex || !hex.startsWith('#') || hex.length !== 7) return null;
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) return null;
  return [
    r, 0, 0, 0, 0,
    0, g, 0, 0, 0,
    0, 0, b, 0, 0,
    0, 0, 0, 1, 0,
  ];
}

// Pre-pooled lightweight rising ember specks for S5->S6 "thermal_updraft" (no spirals/vertical bars)
const EMBER_POOL = Array.from({ length: 26 }, (_, i) => ({
  x: ((i * 37.3) % 100) / 100,
  y0: ((i * 19.7) % 100) / 100,
  speed: 0.22 + (i % 5) * 0.07,
  r: 1.6 + (i % 3) * 1.1,
  swayAmp: 8 + (i % 4) * 5,
  phase: i * 1.37,
  color: i % 3 === 0 ? '#FFD08A' : i % 3 === 1 ? '#FF9A3C' : '#FF5722',
}));

const DOCK_HATCH_BY_SECTOR: Record<string, [number, number]> = {
  neutron_drift: [0.516, 0.476],
  cryo_ring: [0.55, 0.53],
  quantum_rift: [0.56, 0.55],
  magma_forge: [0.52, 0.56],
};

function sampleRpoSpline(t: number, dockX = 0.516, dockY = 0.476): RpoPoint {
  if (t <= 14.0) return { x: 0.26, y: 0.78, z: 0.50 };
  if (t <= 17.6) {
    // Smooth eased arc-length progression WP1 -> WP4 shifted slightly to align final vertical hatch
    const rawU = (t - 14.0) / 3.6;
    const sEased = rawU * 0.85 + easeInOutCubic(rawU) * 0.15;
    const pt = sampleRpoArc(sEased);
    const blendDock = Math.max(0, (rawU - 0.65) / 0.35);
    return {
      x: pt.x + (dockX - 0.516) * blendDock,
      y: pt.y,
      z: pt.z,
    };
  }
  if (t <= 18.8) {
    // Dead-straight vertical 12:00 braking approach into exact destination docking hatch
    const u = 1 - Math.pow(1 - (t - 17.6) / 1.2, 2.35);
    return {
      x: dockX,
      y: 0.72 + (dockY - 0.72) * u,
      z: 0.60 + (0.20 - 0.60) * u,
    };
  }
  return { x: dockX, y: dockY, z: 0.20 };
}

function lerpAngleRad(a: number, b: number, f: number): number {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * f;
}

function easeInOutCubic(x: number): number {
  const p = Math.max(0, Math.min(1, x));
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

const BG_DOTS = initBgDots();

/**
 * Generalized, data-driven Sky Transit voyage engine (zero Game Over).
 * Drives S1->S2 (Gravity Bend), S2->S3 (Magnetic Shear + 2.5D Orbital Lap & Core Dock),
 * and future sector voyages purely from JSON config + sprite sets.
 */
export function SkyTransitScreen({ navigation, route }: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const [layoutSize, setLayoutSize] = useState<{ w: number; h: number }>({ w: winW, h: winH });
  const W = layoutSize.w;
  const H = layoutSize.h;
  const insets = useSafeAreaInsets();
  const transit = useMemo(() => getTransitById(route.params.transitId), [route.params.transitId]);
  const sprites = useMemo(() => getTransitSprites(transit.transit_id), [transit.transit_id]);
  const isReplay = Boolean(route.params.isReplay);
  const { progress, completeTransit } = useProgress();
  const reducedMotion = Boolean(progress.settings.reducedMotion);

  const isMagneticShear = transit.phase3_mode === 'magnetic_shear';
  const isIceDrift = transit.phase3_mode === 'ice_ring_drift';
  const isRiftShear = transit.phase3_mode === 'rift_shear';
  const isThermalUpdraft = transit.phase3_mode === 'thermal_updraft';
  const isGravityBend = !transit.phase3_mode || transit.phase3_mode === 'gravity_bend';
  const hasOpticalLensing = isGravityBend || isRiftShear;
  const isCoolAnomaly = isMagneticShear || isIceDrift;
  const speedProfile: [number, number, number] = isThermalUpdraft
    ? [0.28, 0.74, 0.94]
    : isRiftShear
    ? [0.25, 0.68, 0.86]
    : isIceDrift
    ? [0.22, 0.62, 0.78]
    : isMagneticShear
    ? [0.18, 0.58, 0.72]
    : [0.35, 0.35, 0.39];
  const wispTintMatrix = useMemo(() => hexToTintMatrix(transit.wisp_tint), [transit.wisp_tint]);
  const hazardTintMatrix = useMemo(() => hexToTintMatrix(transit.hazard_tint), [transit.hazard_tint]);
  const [dockNormX, dockNormY] = DOCK_HATCH_BY_SECTOR[transit.to_sector_id] ?? [0.516, 0.476];
  const destAnchorNorm: [number, number] = transit.arrival_anchor_xy ?? [0.275, 0.353];
  const orbitLap = transit.orbit_lap?.enabled ? transit.orbit_lap : null;
  const streakColors = transit.streak_tint ?? ['#FFFFFF', '#8CEEFF', '#FFFFFF'];
  const hazardSparks = transit.hazard_spark_tint ?? ['#FFD07A', '#FFFFFF'];
  const arrivalGlowColor = transit.arrival_glow_color ?? '#F5B84B';
  const phase3Label = transit.phase3_badge ?? transit.gravity_badge ?? 'GRAVITY WELL';
  const orbLabel = transit.orb_booster_label ?? '+1 ION THRUSTER';
  const skipAfterS = transit.skippable_after_s ?? 0.5;
  const coinValue = transit.spawns.find((s) => s.type === 'coin')?.value ?? 10;

  const fromAssets = getHubAssetsForSector(transit.from_sector_id);
  const toAssets = getHubAssetsForSector(transit.to_sector_id);
  const fromFullSprite = OPTIONAL_FULL_PLANET_SPRITES[transit.from_sector_id];
  const toFullSprite = OPTIONAL_FULL_PLANET_SPRITES[transit.to_sector_id];
  const usingFromFull = Boolean(fromFullSprite);
  const usingToFull = Boolean(toFullSprite);
  const toSector = useMemo(() => getSectorById(transit.to_sector_id), [transit.to_sector_id]);
  const toMotion = useMemo(() => getSectorMotion(toSector), [toSector]);
  const toBuiltIds = progress.builtModuleIdsBySector[transit.to_sector_id] ?? [];
  const toBuiltSet = useMemo(() => new Set(toBuiltIds), [toBuiltIds]);
  const stTransform = useMemo(() => buildContainTransform(W, H), [W, H]);
  const toModulePaths = useMemo(
    () =>
      buildModulePaths(
        toSector.modules,
        stTransform.drawW,
        stTransform.drawH,
        stTransform.offsetX,
        stTransform.offsetY
      ),
    [toSector.modules, stTransform]
  );

  // Skia preloaded images (skip GPU decode when Reduced Motion uses calm Image crossfade)
  const fromHubBgImg = useImage(reducedMotion ? null : (fromAssets.layer2Bg ?? null));
  const fromFullImg = useImage(reducedMotion ? null : (fromFullSprite ?? null));
  const fromStationImg = useImage(reducedMotion ? null : (fromAssets.layer3Restored ?? null));
  const toHubBgImg = useImage(reducedMotion ? null : (toAssets.layer2Bg ?? null));
  const toFullImg = useImage(reducedMotion ? null : (toFullSprite ?? null));
  const toStationWireImg = useImage(reducedMotion ? null : (toAssets.layer3Wireframe ?? null));
  const toStationImg = useImage(reducedMotion ? null : (toAssets.layer3Restored ?? null));
  const fromBgImg = fromFullImg ?? fromHubBgImg;
  const toBgImg = toFullImg ?? toHubBgImg;

  const craftImg = useImage(reducedMotion ? null : sprites.scout_craft_rear_vertical);
  const scoutSideImg = useImage(reducedMotion ? null : sprites.scout_craft_side);
  const ringImg = useImage(reducedMotion ? null : sprites.boost_ring);
  const beaconImg = useImage(reducedMotion ? null : sprites.arrival_beacon);
  const coinImg = useImage(reducedMotion ? null : sprites.coin);
  const orbImg = useImage(reducedMotion ? null : sprites.booster_orb);
  const asteroidImg = useImage(reducedMotion ? null : sprites.asteroid_shard);
  const wispImg = useImage(reducedMotion ? null : sprites.cloud_wisp);

  const bhRestNormX = toMotion.gravity_center_xy[0];
  const bhRestNormY = toMotion.gravity_center_xy[1];
  const bhLocalNormX = usingToFull ? 0.5 : bhRestNormX;
  const bhLocalNormY = usingToFull ? 0.5 : bhRestNormY;

  // Mutable simulation refs
  const elapsedRef = useRef(0);
  const appActiveRef = useRef(AppState.currentState !== 'background');
  const finishedRef = useRef(false);
  const preCommittedRef = useRef(false);
  const mountedRef = useRef(true);
  const steerTargetXRef = useRef(0);
  const craftXRef = useRef(0);
  const craftVelRef = useRef(0);
  const throttleTargetRef = useRef(0); // -0.18 (brake) .. +0.26 (surge forward)
  const throttleRef = useRef(0);
  const boostChargeRef = useRef(0.35); // 0..1 manual PULSE boost meter
  const rcsHoldRef = useRef(false);
  const rcsHeldTimeRef = useRef(0);
  const rcsHoldPuffCdRef = useRef(0);
  const rpoAngleRef = useRef<number | null>(null);
  const rpoEntryRef = useRef<{ x: number; y: number; rotDeg: number } | null>(null);
  const camLookTargetXRef = useRef(0);
  const camLookTargetYRef = useRef(0);
  const camLookXRef = useRef(0);
  const camLookYRef = useRef(0);
  const boostTimerRef = useRef(0);
  const boostPunchRef = useRef(0);
  const bumpTimerRef = useRef(0);
  const bumpPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const coinsRef = useRef(0);
  const coinPopTimerRef = useRef(0);
  const gotOrbRef = useRef(false);
  const speedRef = useRef(0.14);
  const starsRef = useRef<StarItem[]>(initStars());
  const diskDustRef = useRef<DiskDustWisp[]>(initDiskDust());
  const dragDismissedAtRef = useRef<number | null>(null);
  const ribbonRef = useRef<RibbonPoint[]>([]);
  const rcsPuffsRef = useRef<RcsPuff[]>([]);
  const rcsFiredRef = useRef<number>(0);
  const dockLatchPlayedRef = useRef(false);
  const rngRef = useRef(makeRng(7123));
  const fxIdRef = useRef(1);
  const burstsRef = useRef<BurstEffect[]>([]);
  const floatTextsRef = useRef<FloatText[]>([]);
  const spawnsRef = useRef<SpawnRuntime[]>(
    transit.spawns.map((s, id) =>
      isReplay && s.type === 'booster_orb'
        ? { ...s, type: 'coin', value: coinValue, id, collected: false, hit: false }
        : { ...s, id, collected: false, hit: false }
    )
  );
  const wispsRef = useRef<WispState[]>([
    { active: false, cooldown: 0.9, x: 0, y: 0, vx: 0, vy: 0, scale: 1, alpha: 0.28, flip: false },
    { active: false, cooldown: 1.8, x: 0, y: 0, vx: 0, vy: 0, scale: 0.92, alpha: 0.24, flip: true },
    { active: false, cooldown: 2.6, x: 0, y: 0, vx: 0, vy: 0, scale: 1.2, alpha: 0.22, flip: false },
    { active: false, cooldown: 3.3, x: 0, y: 0, vx: 0, vy: 0, scale: 1.05, alpha: 0.2, flip: true },
  ]);
  const playedIgniteRef = useRef(false);
  const playedPhase3Ref = useRef(false);
  const playedArriveRef = useRef(false);

  const [, setFrame] = useState(0);
  const [reducedFade, setReducedFade] = useState(0);

  const pushBurst = useCallback(
    (x: number, y: number, color: string, maxRadius: number, isShockwave: boolean, duration = 0.45) => {
      burstsRef.current.push({
        id: fxIdRef.current++,
        x,
        y,
        t0: elapsedRef.current,
        duration,
        color,
        maxRadius,
        isShockwave,
      });
    },
    []
  );

  const pushFloat = useCallback(
    (x: number, y: number, text: string, color: string, duration = 0.85) => {
      floatTextsRef.current.push({
        id: fxIdRef.current++,
        x,
        y,
        text,
        color,
        t0: elapsedRef.current,
        duration,
      });
    },
    []
  );

  const addCoins = useCallback(
    (amount: number): { gained: number; hitCap: boolean } => {
      if (!isReplay) {
        coinsRef.current += amount;
        return { gained: amount, hitCap: false };
      }
      const cap = transit.replay_coin_cap;
      const before = coinsRef.current;
      const next = Math.min(cap, before + amount);
      coinsRef.current = next;
      return { gained: next - before, hitCap: next >= cap };
    },
    [isReplay, transit.replay_coin_cap]
  );

  const disposePools = useCallback(() => {
    ribbonRef.current = [];
    rcsPuffsRef.current = [];
    burstsRef.current = [];
    floatTextsRef.current = [];
  }, []);

  const finalize = useCallback(
    (skipped: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      disposePools();
      if (!preCommittedRef.current) {
        preCommittedRef.current = true;
        const { awardedCoins, grantedOrb } = completeTransit(
          transit.transit_id,
          transit.to_sector_id,
          coinsRef.current,
          gotOrbRef.current,
          transit.orb_booster_id,
          transit.replay_coin_cap,
          transit.fallback_coins,
          skipped
        );
        if (grantedOrb) audioService.play('win', 0.55);
        else if (awardedCoins > 0) audioService.play('star', 0.55);
      }
      if (navigation.canGoBack()) {
        navigation.goBack();
      } else {
        navigation.replace('Home');
      }
    },
    [completeTransit, disposePools, navigation, transit]
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
      appActiveRef.current = s !== 'background';
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      disposePools();
    };
  }, [disposePools]);

  // Helper: evaluate single C2-smooth NASA RPO Catmull-Rom spline with attitude, depth lighting & telemetry
  const evalOrbit = useCallback(
    (t: number) => {
      if (!orbitLap) return null;
      const dockTime = 18.8;
      const tc = Math.max(14.0, Math.min(dockTime, t));
      const p = sampleRpoSpline(tc, dockNormX, dockNormY);
      const dtEps = 0.04;
      const pNext = sampleRpoSpline(Math.min(dockTime, tc + dtEps), dockNormX, dockNormY);
      const pPrev = sampleRpoSpline(Math.max(14.0, tc - dtEps), dockNormX, dockNormY);
      const vx = ((pNext.x - pPrev.x) * W) / (2 * dtEps);
      const vy = ((pNext.y - pPrev.y) * H) / (2 * dtEps);

      const xRaw = p.x * W;
      const yRaw = p.y * H;
      const cx = dockNormX * W;
      const cy = dockNormY * H;
      const z = p.z;

      // Smooth ~0.65s Hermite entry bridge from live Sky Transit exit pose -> arc-length spline (zero teleport!)
      const entryDur = 0.65;
      const entryE = t < 14.0 + entryDur ? easeInOutCubic((t - 14.0) / entryDur) : 1;
      const entryStart = rpoEntryRef.current ?? { x: 0.5 * W, y: 0.72 * H, rotDeg: 0 };
      const x = entryE < 1 ? entryStart.x + (xRaw - entryStart.x) * entryE : xRaw;
      const y = entryE < 1 ? entryStart.y + (yRaw - entryStart.y) * entryE : yRaw;

      // ALWAYS use transit_scout_craft_rear_vertical.png (ZERO flip, ZERO scale pinch, ZERO sprite snap!)
      // Continuous 360° unwrapped velocity-tangent rotation: target = atan2(vy, vx) + PI/2
      const dockingProgress = Math.max(0, Math.min(1, (t - 17.6) / 1.2));
      const isDocked = t >= dockTime;
      const targetAngleRad = t >= 17.6 ? 0 : Math.atan2(vy, vx) + Math.PI * 0.5;
      if (t <= 14.04 || rpoAngleRef.current === null) {
        rpoAngleRef.current = (entryStart.rotDeg * Math.PI) / 180;
      } else {
        rpoAngleRef.current = lerpAngleRad(rpoAngleRef.current, targetAngleRad, 0.22);
      }
      const vertRotDeg = isDocked ? 0 : (rpoAngleRef.current * 180) / Math.PI;

      // Depth scale (0.50x behind tower, 1.04x foreground sweep, 0.26x docked at core)
      const depth01 = (z + 1) * 0.5;
      const orbitScale = 0.5 + (1.04 - 0.5) * depth01;
      const dockScale = orbitLap.dock_scale ?? 0.24;
      const baseScale =
        dockingProgress > 0
          ? orbitScale * (1 - easeInOutCubic(dockingProgress)) + dockScale * easeInOutCubic(dockingProgress)
          : orbitScale;
      const scale = entryE < 1 ? 1.0 * (1 - entryE) + baseScale * entryE : baseScale;
      const brightness = dockingProgress > 0.2 ? 1 : 0.72 + (1 - 0.72) * depth01;
      const isBack = z < 0 && entryE >= 0.85; // keep foreground during entry bridge!

      // Taper twin cyan plumes smoothly over ~0.4s at RPO entry, keeping faint cruise shimmer until brake
      const plumePower =
        t < 14.4
          ? 1 - ((t - 14.0) / 0.4) * 0.6
          : t < 17.4
          ? Math.max(0.18, 0.4 * (1 - (t - 14.4) / 3.0))
          : Math.max(0, 0.18 * (1 - (t - 17.4) / 0.5));

      // Keep craft 100% opaque ALL the way to RNG 0m / 0.0 m/s; soft fade only AFTER latch lock!
      const craftAlpha = t < 19.35 ? 1 : Math.max(0, 1 - (t - 19.35) / 0.16);

      // NASA-style tabular RPO telemetry (RNG 120m -> 0m, Closing Vel 12.0 -> 0.0 m/s)
      const totalFrac = Math.max(0, Math.min(1, (t - 14.0) / (dockTime - 14.0)));
      const rangeM = Math.max(0, Math.round(120 * Math.pow(1 - totalFrac, 1.35)));
      const closingMs = Math.max(0, 12.0 * Math.pow(1 - totalFrac, 1.65));

      return {
        x,
        y,
        z,
        vx,
        vy,
        cx,
        cy,
        scale,
        craftAlpha,
        brightness,
        isBack,
        sideAlpha: 0, // always pure dead-vertical craft — zero flip/squash/double-ship ghost!
        sideFlipScaleY: 1,
        sideRotDeg: 0,
        rearBankDeg: vertRotDeg,
        plumePower,
        dockingProgress,
        isDocked,
        rangeM,
        closingMs,
      };
    },
    [orbitLap, W, H, dockNormX, dockNormY]
  );

  // Reduced Motion: calm ~0.5s cross-fade directly into destination Hub (grants fallback coins!)
  useEffect(() => {
    if (!reducedMotion) return;
    const start = Date.now();
    let raf = 0;
    const step = () => {
      if (!mountedRef.current || finishedRef.current) return;
      const p = Math.min(1, (Date.now() - start) / 520);
      setReducedFade(p);
      if (p < 1) {
        raf = requestAnimationFrame(step);
      } else {
        finalize(true);
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion, finalize]);

  // Main simulation loop
  useEffect(() => {
    if (reducedMotion) return;
    let rafId = 0;
    let lastMs = Date.now();
    let accum = 0;
    const rng = rngRef.current;

    const tick = () => {
      if (!mountedRef.current || finishedRef.current) return;
      const now = Date.now();
      const rawDt = Math.min(0.055, Math.max(0.008, (now - lastMs) / 1000));
      lastMs = now;

      if (appActiveRef.current) {
        elapsedRef.current += rawDt;
        const t = elapsedRef.current;
        const [, undockEnd] = transit.phases.ignite_undock;
        const [, cruiseEnd] = transit.phases.sky_cruise;
        const [gravStart, gravEnd] = transit.phases.gravity_bend;
        const [arriveStart, arriveEnd] = transit.phases.arrive_s2;

        // Approaching destination landmark center
        const appTNow = t < 3.0 ? 0 : Math.min(1, (t - 3.0) / Math.max(0.5, arriveStart - 3.0));
        const appEaseNow = Math.min(1, Math.pow(Math.min(1, appTNow / 0.88), 1.25));
        const appScaleNow = usingToFull
          ? isMagneticShear
            ? 0.22 + appEaseNow * 0.78
            : 0.26 + appEaseNow * 1.02
          : 0.42 + appEaseNow * 0.58;
        const toDxNow = usingToFull ? 0 : -W * (1 - appScaleNow) * 0.5 - 6;
        const toDyNow = usingToFull ? -H * 0.14 : (1 - appEaseNow) * H * 0.08;
        const landmarkX = W * 0.5 + toDxNow + (W * bhLocalNormX - W * 0.5) * appScaleNow;
        const landmarkY = H * 0.5 + toDyNow + (H * bhLocalNormY - H * 0.5) * appScaleNow;

        // One-shot phase cues
        if (t >= 1.0 && !playedIgniteRef.current) {
          playedIgniteRef.current = true;
          boostPunchRef.current = 0.65;
          pushBurst(W * 0.55, H * 0.74, streakColors[1], 110, true, 0.48);
          audioService.play('rocket', 0.68);
          audioService.hapticLight();
        }
        if (t >= gravStart && !playedPhase3Ref.current) {
          playedPhase3Ref.current = true;
          audioService.play(isMagneticShear ? 'booster' : 'blackhole', 0.48);
          audioService.hapticMedium();
        }
        if (t >= arriveStart && !playedArriveRef.current) {
          playedArriveRef.current = true;
          rpoEntryRef.current = {
            x: W * (0.5 + craftXRef.current),
            y: H * 0.72 - throttleRef.current * 48,
            rotDeg: Math.max(-14, Math.min(14, craftVelRef.current * 36)),
          };
          if (!orbitLap) {
            pushBurst(landmarkX, landmarkY, arrivalGlowColor, W * 0.44, true, 0.85);
          }
          audioService.play('star', 0.6);
          audioService.hapticSuccess();
        }

        // Timers
        boostTimerRef.current = Math.max(0, boostTimerRef.current - rawDt);
        boostPunchRef.current = Math.max(0, boostPunchRef.current - rawDt * 2.1);
        bumpTimerRef.current = Math.max(0, bumpTimerRef.current - rawDt);
        coinPopTimerRef.current = Math.max(0, coinPopTimerRef.current - rawDt * 4.5);

        // Live speed_c curve + player vertical throttle (push UP to surge, pull DOWN to brake!)
        const [vCruiseStart, vCruiseEnd, vAnomalyEnd] = speedProfile;
        let targetSpeed = 0.08;
        if (t < 1.0) targetSpeed = 0.04;
        else if (t < undockEnd) targetSpeed = 0.1 + ((t - 1.0) / 1.0) * Math.max(0.08, vCruiseStart - 0.1);
        else if (t < cruiseEnd) {
          const p = (t - undockEnd) / Math.max(0.1, cruiseEnd - undockEnd);
          targetSpeed = vCruiseStart + p * (vCruiseEnd - vCruiseStart);
        } else if (t < gravEnd) {
          const p = (t - gravStart) / Math.max(0.1, gravEnd - gravStart);
          targetSpeed = vCruiseEnd + p * (vAnomalyEnd - vCruiseEnd);
        } else {
          const p = Math.min(1, (t - arriveStart) / Math.max(0.1, arriveEnd - arriveStart));
          targetSpeed = vAnomalyEnd * (1 - p) + (orbitLap ? 0.0 : 0.02) * p;
        }
        // Smooth player throttle (active Phases 2-3 only)
        if (t >= undockEnd && t < arriveStart) {
          throttleRef.current += (throttleTargetRef.current - throttleRef.current) * Math.min(1, rawDt * 6.5);
          targetSpeed = Math.max(0.08, targetSpeed + throttleRef.current);
          // Slow trickle boost charge so players can always trigger manual PULSE
          boostChargeRef.current = Math.min(1, boostChargeRef.current + rawDt * 0.065);
        } else {
          throttleTargetRef.current = 0;
          throttleRef.current *= Math.max(0, 1 - rawDt * 4.5);
        }
        if (boostTimerRef.current > 0) targetSpeed += 0.16;
        if (bumpTimerRef.current > 0) targetSpeed *= 0.6;
        speedRef.current += (targetSpeed - speedRef.current) * Math.min(1, rawDt * 7.2);

        // Smooth free-camera inspection damping during Phase 4 RPO fly-around
        if (orbitLap && t >= arriveStart && t < 18.8) {
          camLookXRef.current += (camLookTargetXRef.current - camLookXRef.current) * Math.min(1, rawDt * 8.0);
          camLookYRef.current += (camLookTargetYRef.current - camLookYRef.current) * Math.min(1, rawDt * 8.0);
        } else {
          camLookTargetXRef.current = 0;
          camLookTargetYRef.current = 0;
          camLookXRef.current *= Math.max(0, 1 - rawDt * 6.0);
          camLookYRef.current *= Math.max(0, 1 - rawDt * 6.0);
        }

        // Craft steering (gentle anomaly drift per route!)
        let desiredX = steerTargetXRef.current;
        if (t >= gravStart && t < arriveStart) {
          const amp = transit.lateral_drift ?? (isMagneticShear ? 0.09 : 0.06);
          const freq = isIceDrift ? 1.15 : isRiftShear ? 1.65 : isThermalUpdraft ? 1.3 : 1.4;
          const drift = isGravityBend ? -0.06 : amp * Math.sin((t - gravStart) * freq);
          desiredX += (drift - desiredX) * 0.26 * rawDt * 3;
          steerTargetXRef.current += (drift - steerTargetXRef.current) * rawDt * 0.24;
        } else if (t >= arriveStart) {
          desiredX = 0;
          steerTargetXRef.current = 0;
        }
        const prevX = craftXRef.current;
        craftXRef.current += (desiredX - craftXRef.current) * Math.min(1, rawDt * 8.8);
        craftVelRef.current = (craftXRef.current - prevX) / rawDt;

        // 3D starfield advance
        const starSpeed = 0.34 + speedRef.current * 2.5 + (boostTimerRef.current > 0 ? 1.0 : 0);
        const stars = starsRef.current;
        for (let i = 0; i < stars.length; i++) {
          const st = stars[i];
          st.prevZ = st.z + starSpeed * st.speedMul * rawDt * (boostTimerRef.current > 0 ? 4.6 : 3.5);
          st.z -= starSpeed * st.speedMul * rawDt;
          if (st.z <= 0.055) {
            st.angle = rng() * Math.PI * 2;
            st.rad = 0.12 + Math.pow(rng(), 0.7) * 1.2;
            st.z = 1.45 + rng() * 0.65;
            st.prevZ = st.z + 0.06;
          }
        }

        // Advance tilted Keplerian disk dust when arriving at black hole (S1->S2)
        if (!isMagneticShear && t >= 3.0) {
          const dust = diskDustRef.current;
          for (let i = 0; i < dust.length; i++) {
            dust[i].angle += dust[i].omega * rawDt;
          }
        }

        // Advance foreground plasma/cloud wisps
        if (t >= 1.0 && t < arriveStart + 0.4) {
          const jetRad = ((transit.jet_axis_deg ?? 0) * Math.PI) / 180;
          for (const wi of wispsRef.current) {
            if (!wi.active) {
              wi.cooldown -= rawDt;
              if (wi.cooldown <= 0) {
                const fromLeft = rng() < 0.5;
                const upper = rng() < 0.45;
                wi.active = true;
                wi.x = fromLeft ? -W * 0.48 : W * 1.08;
                wi.y = upper ? H * (0.1 + rng() * 0.2) : H * (0.64 + rng() * 0.24);
                const spd = 260 + rng() * 170;
                if (isMagneticShear && t >= gravStart) {
                  wi.vx = (fromLeft ? 1 : -1) * spd * Math.cos(jetRad);
                  wi.vy = spd * Math.sin(jetRad) * 0.45;
                } else {
                  wi.vx = (fromLeft ? 1 : -1) * spd;
                  wi.vy = (rng() - 0.5) * 44;
                }
                wi.scale = 0.75 + rng() * 0.5;
                wi.alpha = isMagneticShear ? 0.24 + rng() * 0.16 : 0.2 + rng() * 0.14;
                wi.flip = fromLeft;
              }
            } else {
              wi.x += wi.vx * rawDt;
              wi.y += wi.vy * rawDt;
              if (wi.x < -W * 0.75 || wi.x > W * 1.45 || wi.y > H * 1.25) {
                wi.active = false;
                wi.cooldown = 1.2 + rng() * 1.0;
              }
            }
          }
        }

        // Phase 4 NASA RPO slipstream ribbon + 4 cold-gas RCS brake puffs (17.4-18.6s) + soft-capture latch!
        if (orbitLap && t >= arriveStart) {
          const orb = evalOrbit(t);
          if (orb) {
            if (!orb.isDocked) {
              ribbonRef.current.push({ x: orb.x, y: orb.y, z: orb.z });
              if (ribbonRef.current.length > RIBBON_MAX_PTS) {
                ribbonRef.current.shift();
              }
            }
            // Interactive HOLD RCS braking: extra puffs + gentle closing trim!
            rcsHoldPuffCdRef.current = Math.max(0, rcsHoldPuffCdRef.current - rawDt);
            if (rcsHoldRef.current && t >= 16.5 && t < 18.8) {
              rcsHeldTimeRef.current += rawDt;
              if (rcsHoldPuffCdRef.current <= 0) {
                rcsHoldPuffCdRef.current = 0.16;
                const spd = Math.max(1, Math.hypot(orb.vx, orb.vy));
                const oppX = -orb.vx / spd;
                const oppY = -orb.vy / spd;
                const side = rcsPuffsRef.current.length % 2 === 0 ? -1 : 1;
                rcsPuffsRef.current.push({
                  id: fxIdRef.current++,
                  x: orb.x + side * 8,
                  y: orb.y - 5,
                  vx: -oppX * 30 + side * 16,
                  vy: -oppY * 30 - 18,
                  t0: t,
                  duration: 0.42,
                });
              }
            }
            const rcsTimes = [17.75, 18.02, 18.30, 18.55];
            if (!rcsHoldRef.current && rcsFiredRef.current < rcsTimes.length && t >= rcsTimes[rcsFiredRef.current]) {
              // Spawn crisp cold-gas brake puffs from forward RCS quads [0.398, 0.275] & [0.602, 0.275]
              const side = rcsFiredRef.current % 2 === 0 ? -1 : 1;
              const qNorm = side < 0 ? VERT_RCS_LEFT : VERT_RCS_RIGHT;
              const qx = orb.x + (-craftSize * 0.5 + qNorm[0] * craftSize) * orb.scale;
              const qy = orb.y + (-craftSize * 0.5 + qNorm[1] * craftSize) * orb.scale;
              rcsPuffsRef.current.push({
                id: fxIdRef.current++,
                x: qx,
                y: qy,
                vx: side * 26,
                vy: -56,
                t0: t,
                duration: 0.46,
              });
              rcsFiredRef.current += 1;
            }
            if (orb.isDocked && !dockLatchPlayedRef.current) {
              dockLatchPlayedRef.current = true;
              if (rcsHeldTimeRef.current >= 0.4) {
                const { gained } = addCoins(15);
                coinPopTimerRef.current = 1;
                pushFloat(
                  orb.cx,
                  orb.cy - 46,
                  gained > 0 ? `PRECISION DOCK +${gained}` : 'PRECISION DOCK!',
                  '#9CEEFF',
                  1.1
                );
              }
              audioService.play('weld', 0.42);
              audioService.hapticLight();
            }
            // Pre-commit transition early (~1.0s before pop) so destination Hub decodes cleanly underneath!
            if (t >= 18.60 && !preCommittedRef.current && !finishedRef.current) {
              preCommittedRef.current = true;
              const { awardedCoins, grantedOrb } = completeTransit(
                transit.transit_id,
                transit.to_sector_id,
                coinsRef.current,
                gotOrbRef.current,
                transit.orb_booster_id,
                transit.replay_coin_cap,
                transit.fallback_coins,
                false
              );
              if (grantedOrb) audioService.play('win', 0.45);
              else if (awardedCoins > 0) audioService.play('star', 0.45);
            }
          }
        }

        burstsRef.current = burstsRef.current.filter((b) => t - b.t0 < b.duration);
        floatTextsRef.current = floatTextsRef.current.filter((ft) => t - ft.t0 < ft.duration);
        rcsPuffsRef.current = rcsPuffsRef.current.filter((p) => t - p.t0 < p.duration);

        // Spawn collisions during playable phases
        const craftPxX = W * (0.5 + craftXRef.current);
        const craftPxY = H * 0.72;
        for (const sp of spawnsRef.current) {
          if (sp.collected || sp.hit) continue;
          const dtHit = sp.t_hit - t;
          if (dtHit <= 0.24 && dtHit >= -0.18) {
            const z = Math.max(0.45, 1.0 + dtHit * 1.15);
            const proj = 1 / z;
            const spPxX = W * (0.5 + sp.lane * proj);
            const spPxY = H * (0.36 + (0.72 - 0.36) * proj + (sp.y + 0.04) * proj * 0.5);
            const distNorm = Math.abs(spPxX - craftPxX) / W;

            if (sp.type === 'arrival_beacon' && dtHit <= 0.12) {
              sp.collected = true;
              const { gained } = addCoins(sp.value);
              coinPopTimerRef.current = 1;
              pushBurst(landmarkX, landmarkY, arrivalGlowColor, W * 0.4, true, 0.75);
              pushFloat(
                landmarkX,
                Math.max(H * 0.42, landmarkY + 52),
                gained > 0 ? `WARP GATE +${gained}` : 'WARP GATE • MAX',
                '#FFF3B8',
                1.0
              );
              audioService.play('star', 0.7);
              audioService.hapticMedium();
            } else if (sp.type === 'boost_ring' && distNorm < 0.25) {
              sp.collected = true;
              boostTimerRef.current = 1.7;
              boostPunchRef.current = 1.0;
              boostChargeRef.current = Math.min(1, boostChargeRef.current + 0.45);
              const { gained } = addCoins(sp.value);
              coinPopTimerRef.current = 1;
              pushBurst(craftPxX, craftPxY - 24, streakColors[1], W * 0.5, true, 0.62);
              pushFloat(
                craftPxX,
                craftPxY - 118,
                gained > 0 ? `BOOST! +${gained}` : 'BOOST! MAX',
                '#8CEEFF',
                0.95
              );
              audioService.play('booster', 0.8);
              audioService.hapticMedium();
            } else if (sp.type === 'coin' && distNorm < 0.2) {
              sp.collected = true;
              boostChargeRef.current = Math.min(1, boostChargeRef.current + 0.2);
              const { gained } = addCoins(sp.value);
              coinPopTimerRef.current = 1;
              pushBurst(spPxX, spPxY, '#FFD86B', 44, false, 0.34);
              pushFloat(spPxX, spPxY - 22, gained > 0 ? `+${gained}` : 'MAX', '#FFE49C', 0.7);
              audioService.play('star', 0.42);
              audioService.hapticLight();
            } else if (sp.type === 'booster_orb' && distNorm < 0.22) {
              sp.collected = true;
              gotOrbRef.current = true;
              pushBurst(spPxX, spPxY, '#7CF5FF', 96, true, 0.56);
              pushFloat(spPxX, spPxY - 38, isReplay ? 'ION ORB' : `${orbLabel}!`, '#A6F8FF', 1.05);
              audioService.play('win', 0.6);
              audioService.hapticSuccess();
            } else if (sp.type === 'asteroid_shard' && distNorm < 0.14 && dtHit <= 0.08) {
              sp.hit = true;
              bumpTimerRef.current = 0.55;
              bumpPosRef.current = { x: craftPxX, y: craftPxY - 14 };
              pushBurst(craftPxX, craftPxY - 14, hazardSparks[0], 62, false, 0.42);
              pushFloat(craftPxX, craftPxY - 108, 'GRAZE!', hazardSparks[1], 0.75);
              audioService.play('asteroid', 0.58);
              audioService.hapticMedium();
            }
          }
        }

        if (t >= transit.duration_s) {
          finalize(false);
          return;
        }
      }

      accum += rawDt;
      if (accum >= 0.025) {
        accum = 0;
        setFrame((f) => (f + 1) & 0xffff);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    reducedMotion,
    transit,
    completeTransit,
    W,
    H,
    finalize,
    isReplay,
    pushBurst,
    pushFloat,
    addCoins,
    bhLocalNormX,
    bhLocalNormY,
    usingToFull,
    isMagneticShear,
    isIceDrift,
    isRiftShear,
    isThermalUpdraft,
    isGravityBend,
    speedProfile,
    orbitLap,
    evalOrbit,
    streakColors,
    hazardSparks,
    arrivalGlowColor,
    orbLabel,
  ]);

  // Strict [0.18, 0.82] wing-safe steering bounds
  const craftSize = Math.min(W * 0.6, 256);
  const wingHalfNorm = (craftSize * 0.45) / Math.max(1, W);
  const jsonHalfBound = transit.steering_bounds_x
    ? Math.min(0.5 - transit.steering_bounds_x[0], transit.steering_bounds_x[1] - 0.5)
    : 0.32;
  const maxSteerNorm = Math.max(0.14, Math.min(jsonHalfBound, 0.5 - wingHalfNorm - 0.02));

  const panBaseRef = useRef(0);
  const panBaseYRef = useRef(0);
  const camLookBaseXRef = useRef(0);
  const camLookBaseYRef = useRef(0);
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          panBaseRef.current = steerTargetXRef.current;
          panBaseYRef.current = throttleTargetRef.current;
          camLookBaseXRef.current = camLookTargetXRef.current;
          camLookBaseYRef.current = camLookTargetYRef.current;
        },
        onPanResponderMove: (_, gs) => {
          const curT = elapsedRef.current;
          if (dragDismissedAtRef.current === null && (Math.abs(gs.dx) > 6 || Math.abs(gs.dy) > 6)) {
            dragDismissedAtRef.current = curT;
          }
          // Phase 4 RPO: free camera inspection pan/look around Sector 3 station!
          if (orbitLap && curT >= transit.phases.arrive_s2[0] && curT < 18.8) {
            camLookTargetXRef.current = Math.max(-46, Math.min(46, camLookBaseXRef.current + gs.dx * 0.35));
            camLookTargetYRef.current = Math.max(-32, Math.min(32, camLookBaseYRef.current + gs.dy * 0.28));
            return;
          }
          if (curT >= transit.phases.arrive_s2[0]) return;
          // Phases 2-3: X = steering, Y (up = positive surge, down = brake) = throttle!
          const nextX = panBaseRef.current + gs.dx / Math.max(220, W * 0.78);
          steerTargetXRef.current = Math.max(-maxSteerNorm, Math.min(maxSteerNorm, nextX));
          const nextThrottle = panBaseYRef.current - gs.dy / Math.max(260, H * 0.65);
          throttleTargetRef.current = Math.max(-0.18, Math.min(0.26, nextThrottle));
        },
        onPanResponderRelease: () => {
          // Gently recenter inspection camera and relax throttle back to cruise
          camLookTargetXRef.current = 0;
          camLookTargetYRef.current = 0;
          throttleTargetRef.current *= 0.25;
        },
      }),
    [W, H, maxSteerNorm, orbitLap, transit.phases.arrive_s2]
  );

  // Manual PULSE boost trigger (when boost meter reaches 100%)
  const handleManualBoost = useCallback(() => {
    if (boostChargeRef.current < 1 || elapsedRef.current >= transit.phases.arrive_s2[0]) return;
    boostChargeRef.current = 0;
    boostTimerRef.current = 1.85;
    boostPunchRef.current = 1.15;
    const cx = W * (0.5 + craftXRef.current);
    const cy = H * 0.72 - throttleRef.current * 48;
    pushBurst(cx, cy - 22, '#7CEEFF', W * 0.56, true, 0.65);
    pushFloat(cx, cy - 116, 'MANUAL PULSE!', '#9CF6FF', 0.9);
    audioService.play('booster', 0.85);
    audioService.hapticMedium();
  }, [W, H, transit.phases.arrive_s2, pushBurst, pushFloat]);

  // Current render snapshot
  const t = elapsedRef.current;
  const progressFrac = Math.min(1, t / transit.duration_s);
  const [gravStart, gravEnd] = transit.phases.gravity_bend;
  const [arriveStart, arriveEnd] = transit.phases.arrive_s2;
  const isUndockingBridge = t < 1.0 && !reducedMotion;
  const isPhase3 = t >= gravStart && t < arriveStart;
  const isArrivingPhase = t >= arriveStart;
  const isOrbitLapActive = Boolean(orbitLap && isArrivingPhase);
  const isBoosting = boostTimerRef.current > 0;
  const speed = speedRef.current;

  const displayedCoins = isReplay ? Math.min(transit.replay_coin_cap, coinsRef.current) : coinsRef.current;
  const atReplayCap = isReplay && coinsRef.current >= transit.replay_coin_cap;

  const craftEnterT = Math.max(0, Math.min(1, (t - 0.85) / 0.8));
  const craftEnterEase = 1 - Math.pow(1 - craftEnterT, 3);
  const craftScale = 0.56 + craftEnterEase * 0.44;
  const craftEnterAlpha = craftEnterT;

  const bankDeg = Math.max(-14, Math.min(14, craftVelRef.current * 36));
  const bumpDecay = bumpTimerRef.current > 0 ? bumpTimerRef.current / 0.55 : 0;
  const bumpShakeX = bumpDecay > 0 ? Math.sin(t * 105) * 9 * bumpDecay : 0;
  const bumpShakeY = bumpDecay > 0 ? Math.cos(t * 92) * 5 * bumpDecay : 0;
  const engineVibX =
    !isUndockingBridge && !isArrivingPhase
      ? Math.sin(t * 71) * (0.4 + speed * 2.0 + (isBoosting ? 1.4 : 0))
      : 0;
  const engineVibY =
    !isUndockingBridge && !isArrivingPhase
      ? Math.cos(t * 63) * (0.4 + speed * 1.6 + (isBoosting ? 1.1 : 0))
      : 0;
  const camPanX = isUndockingBridge || isArrivingPhase ? 0 : -craftXRef.current * 30;
  const fovZoom =
    isUndockingBridge || isOrbitLapActive
      ? 1
      : 1 + Math.max(0, speed - 0.12) * 0.08 + boostPunchRef.current * 0.04;

  // Departure uncropped full-sphere body receding smoothly
  const recT = Math.min(1, Math.max(0, (t - 0.9) / 8.8));
  const recScale = isUndockingBridge ? 1.0 + t * 0.16 : 1.0 - recT * (usingFromFull ? 0.62 : 0.44);
  const recX = isUndockingBridge || usingFromFull ? 0 : -W * (1 - recScale) * 0.5 - 6;
  const recY = isUndockingBridge ? 0 : recT * H * 0.34;
  const recAlpha = isUndockingBridge ? 1 : Math.max(0, 1 - Math.pow(recT, 1.45));

  // Dynamic next-level badge from actual player progress in destination sector
  const destRange = toSector.level_range ?? [1, 20];
  const destNextLv = Math.max(destRange[0], Math.min(destRange[1], progress.unlockedLevel));
  const dynamicTargetLabel = `${toSector.sector_name.toUpperCase()} • LV. ${destNextLv}`;

  // Dynamic NASA RPO camera pull-back (13.5-14.2: 1.00x -> 0.68x) & post-dock zoom back (18.8-19.6: 0.68x -> 1.00x)
  const rpoPullOut = orbitLap
    ? t < 13.5
      ? 0
      : t < 14.2
      ? easeInOutCubic((t - 13.5) / 0.7)
      : t < 18.8
      ? 1
      : Math.max(0, 1 - easeInOutCubic((t - 18.8) / 0.8))
    : 0;
  const stationCamScale = 1 - rpoPullOut * 0.32; // 1.00x -> 0.68x -> 1.00x
  const bgParallaxScale = 1 + rpoPullOut * 0.08; // 1.00x -> 1.08x -> 1.00x (never < 1.0x so borders stay hidden)

  // Approaching destination landmark (black hole in S1->S2, pulsar in S2->S3)
  const appT = t < 3.0 ? 0 : Math.min(1, (t - 3.0) / Math.max(0.5, arriveStart - 3.0));
  const appEase = Math.min(1, Math.pow(Math.min(1, appT / 0.88), 1.25));
  const appScale = usingToFull
    ? isMagneticShear
      ? 0.22 + appEase * 0.78
      : 0.26 + appEase * 1.02
    : 0.42 + appEase * 0.58;
  const appAlpha = t < 3.0 ? 0 : Math.min(1, appT * 1.55);

  // Align centered full landmark smoothly onto Hub Layer 2 arrival_anchor_xy
  // BEFORE cross-dissolving so every route shows ONE continuous celestial body!
  const bgCoverScale = Math.max(W / 1125, H / 2000);
  const bgRawAnchorX = (W - 1125 * bgCoverScale) * 0.5 + destAnchorNorm[0] * 1125 * bgCoverScale;
  const bgRawAnchorY = (H - 2000 * bgCoverScale) * 0.5 + destAnchorNorm[1] * 2000 * bgCoverScale;
  const destAnchorX = W * 0.5 + (bgRawAnchorX - W * 0.5) * bgParallaxScale;
  const destAnchorY = H * 0.48 + (bgRawAnchorY - H * 0.48) * bgParallaxScale;
  const alignFrac = isOrbitLapActive || (orbitLap && t >= 13.0)
    ? easeInOutCubic((t - 13.0) / 1.0)
    : 0;

  const appFullBleedAlpha = isOrbitLapActive
    ? t < arriveStart - 0.05
      ? 0
      : Math.min(1, (t - (arriveStart - 0.05)) / 0.42)
    : appT < 0.78
    ? 0
    : Math.min(1, (appT - 0.78) / 0.22);
  const appBodyOpacity = appAlpha * (1 - appFullBleedAlpha);

  const bhLocalX = W * bhLocalNormX;
  const bhLocalY = H * bhLocalNormY;
  const baseToTransX = usingToFull ? 0 : -W * (1 - appScale) * 0.5 - 6;
  const baseToTransY = usingToFull ? -H * 0.14 : (1 - appEase) * H * 0.08;
  const toImgTranslateX = orbitLap && usingToFull
    ? baseToTransX * (1 - alignFrac) + (destAnchorX - W * 0.5) * alignFrac
    : baseToTransX;
  const toImgTranslateY = orbitLap && usingToFull
    ? baseToTransY * (1 - alignFrac) + (destAnchorY - H * 0.5) * alignFrac
    : baseToTransY;
  const landmarkX = W * 0.5 + toImgTranslateX + (bhLocalX - W * 0.5) * appScale;
  const landmarkY = H * 0.5 + toImgTranslateY + (bhLocalY - H * 0.5) * appScale;

  // Soft arrival bloom peaking <= 0.28 (~250ms in / ~250ms out — ZERO white flash!)
  const arrivalBloomDt = t - arriveStart;
  const arrivalBloom =
    arrivalBloomDt >= 0 && arrivalBloomDt <= 0.5
      ? Math.sin((arrivalBloomDt / 0.5) * Math.PI) * 0.28
      : 0;

  // Subtle damped harmonic micro-recoil on soft-capture dock (~18.8s, ±2 px!)
  const dockRecoilDt = orbitLap && t >= 18.8 ? t - 18.8 : -1;
  const stationRecoilY =
    dockRecoilDt >= 0 && dockRecoilDt < 0.75
      ? Math.sin(dockRecoilDt * 42) * Math.exp(-dockRecoilDt * 7.5) * 2.2
      : 0;

  const s2StationAlpha = isArrivingPhase
    ? Math.min(1, (t - arriveStart) / Math.max(0.1, (arriveEnd - arriveStart) * (orbitLap ? 0.12 : 0.72)))
    : 0;

  // Optical lensing (S1->S2 black hole & S4->S5 quantum wormhole rim)
  const bhShadowR = usingToFull ? W * appScale * (isRiftShear ? 0.14 : 0.105) : W * appScale * 0.135;
  const lensAmt =
    !hasOpticalLensing || appAlpha < 0.05
      ? 0
      : isPhase3
      ? Math.min(1, 0.45 + ((t - gravStart) / Math.max(0.2, gravEnd - gravStart)) * 0.55)
      : isArrivingPhase
      ? Math.max(0.25, 1 - (t - arriveStart) / Math.max(0.2, arriveEnd - arriveStart))
      : Math.min(0.45, appEase * 0.45);

  const deflectStar = (sx: number, sy: number): { x: number; y: number; visible: boolean } => {
    if (lensAmt <= 0.02 || bhShadowR < 6) return { x: sx, y: sy, visible: true };
    const dx = sx - landmarkX;
    const dy = sy - landmarkY;
    const d = Math.hypot(dx, dy);
    if (d < bhShadowR * 1.04) return { x: sx, y: sy, visible: false };
    const outerR = bhShadowR * 2.8;
    if (d >= outerR) return { x: sx, y: sy, visible: true };
    const norm = Math.max(0, 1 - (d - bhShadowR * 1.04) / (outerR - bhShadowR * 1.04));
    const push = norm * norm * bhShadowR * 0.42 * lensAmt;
    return { x: sx + (dx / d) * push, y: sy + (dy / d) * push, visible: true };
  };

  // Subtle magnetic shear streak tilt during S2->S3 Phase 3 along jet_axis_deg
  const shearAmt =
    isMagneticShear && isPhase3
      ? Math.sin(Math.min(1, (t - gravStart) / 0.8) * Math.PI * 0.5) * 0.18
      : 0;
  const jetRadShear = ((transit.jet_axis_deg ?? 68) * Math.PI) / 180;

  const starPaths = useMemo(() => {
    const whiteTail: string[] = [];
    const whiteTip: string[] = [];
    const cyanTail: string[] = [];
    const cyanTip: string[] = [];
    const violetTail: string[] = [];
    const violetTip: string[] = [];

    const cx = W * 0.5 + camPanX * 0.4;
    const cy = H * 0.38;
    const proj = Math.max(W, H) * (isBoosting ? 0.72 : 0.62);

    for (let i = 0; i < starsRef.current.length; i++) {
      const st = starsRef.current[i];
      const z1 = Math.max(0.055, st.z);
      const z0 = Math.max(z1 + 0.03, st.prevZ);
      const r1 = (st.rad / z1) * proj;
      const r0 = Math.max(r1 - 68, (st.rad / z0) * proj); // cap max streak length & stay strictly radial!
      const rMid = (r0 + r1) * 0.5;
      const cosA = Math.cos(st.angle);
      const sinA = Math.sin(st.angle);
      const p1 = deflectStar(cx + cosA * r1, cy + sinA * r1);
      const pm = deflectStar(cx + cosA * rMid, cy + sinA * rMid);
      const p0 = deflectStar(cx + cosA * r0, cy + sinA * r0);
      if (!p1.visible || !pm.visible) continue;
      if (p1.x < -60 || p1.x > W + 60 || p1.y < -60 || p1.y > H + 60) continue;
      // Softly drop steep boost streaks near outer bottom-left / bottom-right corners so edges stay clean
      if (isBoosting && p1.y > H * 0.74 && (p1.x < W * 0.16 || p1.x > W * 0.84)) continue;
      const tail = `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} L ${pm.x.toFixed(1)} ${pm.y.toFixed(1)}`;
      const tip = `M ${pm.x.toFixed(1)} ${pm.y.toFixed(1)} L ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
      if (st.tint === 1 || isBoosting) {
        cyanTail.push(tail);
        cyanTip.push(tip);
      } else if (isMagneticShear && st.tint === 2) {
        violetTail.push(tail);
        violetTip.push(tip);
      } else {
        whiteTail.push(tail);
        whiteTip.push(tip);
      }
    }

    const mk = (arr: string[]) => (arr.length ? Skia.Path.MakeFromSVGString(arr.join(' ')) : null);
    return {
      whiteTail: mk(whiteTail),
      whiteTip: mk(whiteTip),
      cyanTail: mk(cyanTail),
      cyanTip: mk(cyanTip),
      violetTail: mk(violetTail),
      violetTip: mk(violetTip),
    };
  }, [t, W, H, camPanX, landmarkX, landmarkY, bhShadowR, lensAmt, isBoosting, isMagneticShear, shearAmt, jetRadShear]);

  const { rearDustWisps, frontDustWisps } = useMemo(() => {
    const rear: Array<{ id: number; x0: number; y0: number; x1: number; y1: number; w: number; op: number; col: string }> = [];
    const front: Array<{ id: number; x0: number; y0: number; x1: number; y1: number; w: number; op: number; col: string }> = [];
    if (!isGravityBend || lensAmt <= 0.04 || bhShadowR < 10) return { rearDustWisps: rear, frontDustWisps: front };

    const cosT = Math.cos(DISK_TILT_RAD);
    const sinT = Math.sin(DISK_TILT_RAD);
    for (let i = 0; i < diskDustRef.current.length; i++) {
      const wi = diskDustRef.current[i];
      const rx = bhShadowR * wi.orbitMul * 1.45;
      const ry = rx * DISK_ASPECT;
      const a = wi.angle;
      const lx = Math.cos(a) * rx;
      const ly = Math.sin(a) * ry;
      const tx = -Math.sin(a) * rx;
      const ty = Math.cos(a) * ry;
      const tLen = Math.max(0.001, Math.hypot(tx, ty));
      const wx = lx * cosT - ly * sinT;
      const wy = lx * sinT + ly * cosT;
      const dx = (tx / tLen) * cosT - (ty / tLen) * sinT;
      const dy = (tx / tLen) * sinT + (ty / tLen) * cosT;
      const half = wi.lenPx * (0.55 + 0.45 * appScale) * 0.5;
      const px = landmarkX + wx;
      const py = landmarkY + wy;
      const entry = {
        id: i,
        x0: px - dx * half,
        y0: py - dy * half,
        x1: px + dx * half,
        y1: py + dy * half,
        w: wi.thickness,
        op: wi.alpha * lensAmt,
        col: wi.warm ? '#E8B878' : '#C29360',
      };
      if (Math.sin(a) < 0) {
        if (Math.hypot(wx, wy) < bhShadowR * 1.06) continue;
        rear.push(entry);
      } else {
        front.push(entry);
      }
    }
    return { rearDustWisps: rear, frontDustWisps: front };
  }, [t, landmarkX, landmarkY, bhShadowR, appScale, lensAmt, isGravityBend]);

  const einsteinArcPaths = useMemo(() => {
    if (!hasOpticalLensing || lensAmt <= 0.04 || bhShadowR < 10) return [];
    return LENS_ARCS.map((arc, idx) => {
      const r = bhShadowR * arc.rMul;
      const a0 = ((arc.startDeg + Math.sin(t * 0.14 + idx) * 2.5) * Math.PI) / 180;
      const a1 = a0 + (arc.sweepDeg * Math.PI) / 180;
      const x0 = landmarkX + Math.cos(a0) * r;
      const y0 = landmarkY + Math.sin(a0) * r * 1.06;
      const x1 = landmarkX + Math.cos(a1) * r;
      const y1 = landmarkY + Math.sin(a1) * r * 1.06;
      const path = Skia.Path.MakeFromSVGString(
        `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r.toFixed(1)} ${(r * 1.06).toFixed(1)} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`
      );
      return path ? { path, col: arc.col, op: arc.op * lensAmt, w: arc.w, key: idx } : null;
    }).filter(Boolean) as Array<{ path: ReturnType<typeof Skia.Path.Make>; col: string; op: number; w: number; key: number }>;
  }, [t, landmarkX, landmarkY, bhShadowR, lensAmt, hasOpticalLensing]);

  const visibleSpawns = spawnsRef.current
    .map((sp) => ({ sp, dt: sp.t_hit - t }))
    .filter(({ sp, dt }) => !sp.collected && !sp.hit && dt > -0.18 && dt < 2.8)
    .sort((a, b) => b.dt - a.dt);

  const hoverBobY = Math.sin(t * 3.4) * 5.0;
  const craftCx = W * (0.5 + craftXRef.current) + bumpShakeX + engineVibX;
  const craftCy =
    H * 0.72 + hoverBobY - throttleRef.current * 48 + (isBoosting ? -11 : 0) + bumpShakeY + engineVibY;

  const thrustRad = ((transit.nozzles.angle_deg ?? 40) * Math.PI) / 180;
  const vecAngle = thrustRad - craftVelRef.current * 0.3;
  const dirX = Math.cos(vecAngle);
  const dirY = Math.sin(vecAngle);
  const perpX = -dirY;
  const perpY = dirX;

  const leftNzX = -craftSize / 2 + transit.nozzles.left_xy[0] * craftSize;
  const leftNzY = -craftSize / 2 + transit.nozzles.left_xy[1] * craftSize;
  const rightNzX = -craftSize / 2 + transit.nozzles.right_xy[0] * craftSize;
  const rightNzY = -craftSize / 2 + transit.nozzles.right_xy[1] * craftSize;

  const plumeLen = Math.min(185, 36 + speed * 145 + (isBoosting ? 34 : 0));
  const plumeWidth = Math.min(17.5, 9 + speed * 8.5 + (isBoosting ? 2.5 : 0));
  const plumeFlicker = 0.86 + 0.14 * Math.sin(t * 48) + 0.06 * Math.cos(t * 89);

  const canSkip = t >= skipAfterS;
  const hudEntryOpacity = Math.max(0, Math.min(1, (t - 0.25) / 0.3));
  const undockBadgeOpacity =
    t < 0.12 ? 0 : t < 0.32 ? (t - 0.12) / 0.2 : t > 1.55 ? Math.max(0, 1 - (t - 1.55) / 0.35) : 1;

  // Evaluate Phase 4 orbital lap snapshot
  const orbitState = isOrbitLapActive ? evalOrbit(t) : null;

  // Build smooth connected slipstream ribbon paths split into back (z < 0) & front (z >= 0) runs
  const ribbonPaths = useMemo(() => {
    type RibbonRun = {
      path: ReturnType<typeof Skia.Path.MakeFromSVGString>;
      x0: number;
      y0: number;
      x1: number;
      y1: number;
      width: number;
      tailOp: number;
      headOp: number;
      key: string;
    };
    const back: RibbonRun[] = [];
    const front: RibbonRun[] = [];
    const pts = ribbonRef.current;
    if (!isOrbitLapActive || pts.length < 2) return { back, front };

    const buildRun = (runPts: Array<{ x: number; y: number; z: number }>, startIdx: number, endIdx: number, isBack: boolean) => {
      if (runPts.length < 2) return;
      let d = `M ${runPts[0].x.toFixed(1)} ${runPts[0].y.toFixed(1)}`;
      for (let i = 1; i < runPts.length - 1; i++) {
        const mx = (runPts[i].x + runPts[i + 1].x) * 0.5;
        const my = (runPts[i].y + runPts[i + 1].y) * 0.5;
        d += ` Q ${runPts[i].x.toFixed(1)} ${runPts[i].y.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`;
      }
      const last = runPts[runPts.length - 1];
      d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
      const path = Skia.Path.MakeFromSVGString(d);
      if (!path) return;
      const tailAge = startIdx / (pts.length - 1);
      const headAge = endIdx / (pts.length - 1);
      const peakScale = isBack ? 0.34 : 0.48;
      const run: RibbonRun = {
        path,
        x0: runPts[0].x,
        y0: runPts[0].y,
        x1: last.x,
        y1: last.y,
        width: (isBack ? 5 : 6.5) + headAge * (isBack ? 3.5 : 4.5),
        tailOp: Math.max(0, tailAge * tailAge * peakScale),
        headOp: Math.max(0.04, headAge * peakScale),
        key: `${isBack ? 'b' : 'f'}_${startIdx}_${endIdx}`,
      };
      if (isBack) back.push(run);
      else front.push(run);
    };

    let curBack = pts[0].z < 0;
    let runStart = 0;
    let runPts = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const nextBack = pts[i].z < 0;
      if (nextBack === curBack) {
        runPts.push(pts[i]);
      } else {
        // Repeat boundary sample across z=0 so back/front join cleanly
        runPts.push(pts[i]);
        buildRun(runPts, runStart, i, curBack);
        curBack = nextBack;
        runStart = i;
        runPts = [pts[i]];
      }
    }
    buildRun(runPts, runStart, pts.length - 1, curBack);

    return { back, front };
  }, [t, isOrbitLapActive]);

  const topFadeBottom = insets.top + 78;
  const renderStarHudMask = () => (
    <Rect x={0} y={0} width={W} height={H}>
      <LinearGradient
        start={vec(0, 0)}
        end={vec(0, topFadeBottom)}
        colors={['#3A3A3A', '#FFFFFF']}
        positions={[0, 1]}
      />
    </Rect>
  );

  const makeFlamePath = (nx: number, ny: number, len: number, width: number) => {
    const tipX = nx + dirX * len;
    const tipY = ny + dirY * len;
    const midX = nx + dirX * len * 0.4;
    const midY = ny + dirY * len * 0.4;
    const b1x = nx + perpX * width;
    const b1y = ny + perpY * width;
    const b2x = nx - perpX * width;
    const b2y = ny - perpY * width;
    const c1x = midX + perpX * width * 0.72;
    const c1y = midY + perpY * width * 0.72;
    const c2x = midX - perpX * width * 0.72;
    const c2y = midY - perpY * width * 0.72;
    return Skia.Path.MakeFromSVGString(
      `M ${b1x.toFixed(1)} ${b1y.toFixed(1)} Q ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${tipX.toFixed(1)} ${tipY.toFixed(1)} Q ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${b2x.toFixed(1)} ${b2y.toFixed(1)} Z`
    )!;
  };

  // Reusable Scout Craft renderer supporting smooth rear <-> side cross-fade + pulsar-cyan far-side rim tint!
  const renderScoutCraft = (
    cx: number,
    cy: number,
    rotDeg: number,
    scale: number,
    opacity: number,
    plumeMul: number,
    brightness: number,
    sideAlpha = 0,
    sideFlipScaleY = 1,
    sideRotDeg = 0
  ) => {
    if (!craftImg || opacity <= 0.01) return null;
    const curPlumeLen = plumeLen * plumeFlicker * plumeMul;
    const coolRimMatrix =
      brightness < 0.99
        ? [
            brightness * 0.88, 0, 0, 0, 0,
            0, brightness * 0.98, 0, 0, 0.02,
            0, 0, Math.min(1, brightness * 1.16), 0, 0.06,
            0, 0, 0, 1, 0,
          ]
        : null;
    const rearAlpha = Math.max(0, 1 - sideAlpha);
    // Symmetric dead-vertical nozzles pointing straight down (+Y local axis!)
    const vLeftX = -craftSize / 2 + VERT_NOZZLE_LEFT[0] * craftSize;
    const vLeftY = -craftSize / 2 + VERT_NOZZLE_LEFT[1] * craftSize;
    const vRightX = -craftSize / 2 + VERT_NOZZLE_RIGHT[0] * craftSize;
    const vRightY = -craftSize / 2 + VERT_NOZZLE_RIGHT[1] * craftSize;
    const makeVertFlame = (nx: number, ny: number, len: number, width: number) =>
      Skia.Path.MakeFromSVGString(
        `M ${(nx - width).toFixed(1)} ${ny.toFixed(1)} Q ${(nx - width * 0.72).toFixed(1)} ${(ny + len * 0.42).toFixed(1)} ${nx.toFixed(1)} ${(ny + len).toFixed(1)} Q ${(nx + width * 0.72).toFixed(1)} ${(ny + len * 0.42).toFixed(1)} ${(nx + width).toFixed(1)} ${ny.toFixed(1)} Z`
      )!;
    return (
      <Group opacity={opacity}>
        {/* Dead-vertical symmetric rear-chase view (nose 12:00, nozzles 6:00) */}
        {rearAlpha > 0.02 && (
          <Group
            opacity={rearAlpha}
            transform={[
              { translateX: cx },
              { translateY: cy },
              { rotate: (rotDeg * Math.PI) / 180 },
              { scale },
            ]}
          >
            {plumeMul > 0.1 &&
              [VERT_WINGTIP_LEFT, VERT_WINGTIP_RIGHT].map(([wx, wy], wi) => {
                const sx = -craftSize / 2 + wx * craftSize;
                const sy = -craftSize / 2 + wy * craftSize;
                const trailLen = (30 + speed * 120) * plumeMul;
                return (
                  <Path
                    key={`wt_${wi}`}
                    path={Skia.Path.MakeFromSVGString(
                      `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${sx.toFixed(1)} ${(sy + trailLen).toFixed(1)}`
                    )!}
                    style="stroke"
                    strokeCap="round"
                    strokeWidth={isBoosting ? 2.6 : 1.7}
                    blendMode="plus"
                    opacity={(isBoosting ? 0.48 : 0.22) * plumeMul}
                  >
                    <LinearGradient
                      start={vec(sx, sy)}
                      end={vec(sx, sy + trailLen)}
                      colors={['#9CF2FF', 'rgba(124,224,255,0)']}
                    />
                  </Path>
                );
              })}

            <SkiaImage
              image={craftImg}
              x={-craftSize / 2}
              y={-craftSize / 2}
              width={craftSize}
              height={craftSize}
              fit="contain"
            >
              {coolRimMatrix && <ColorMatrix matrix={coolRimMatrix} />}
            </SkiaImage>

            {plumeMul > 0.04 &&
              [
                { x: vLeftX, y: vLeftY },
                { x: vRightX, y: vRightY },
              ].map((nz, idx) => {
                const l = Math.min(155, curPlumeLen * (idx === 1 ? 0.96 : 1));
                const pw = Math.min(14.5, plumeWidth * 0.85 * Math.max(0.4, plumeMul));
                const outerPath = makeVertFlame(nz.x, nz.y, l, pw);
                const corePath = makeVertFlame(nz.x, nz.y, l * 0.62, pw * 0.48);
                return (
                  <Group key={`nz_${idx}`} opacity={plumeMul}>
                    <Circle
                      cx={nz.x}
                      cy={nz.y + 8}
                      r={Math.max(10, 18 + speed * 22) * plumeFlicker * plumeMul}
                      color="#38D8FF"
                      blendMode="plus"
                      opacity={0.44 * plumeFlicker}
                    >
                      <BlurMask blur={16} style="normal" />
                    </Circle>
                    <Path path={outerPath} blendMode="plus" opacity={0.86 * plumeFlicker}>
                      <LinearGradient
                        start={vec(nz.x, nz.y)}
                        end={vec(nz.x, nz.y + l)}
                        colors={['#8CEEFF', '#2BB4FF', 'rgba(16,80,220,0)']}
                        positions={[0, 0.42, 1]}
                      />
                    </Path>
                    <Path path={corePath} blendMode="plus" opacity={0.84}>
                      <BlurMask blur={4} style="normal" />
                      <LinearGradient
                        start={vec(nz.x, nz.y)}
                        end={vec(nz.x, nz.y + l * 0.62)}
                        colors={['#FFFFFF', '#C8FAFF', 'rgba(124,230,255,0)']}
                        positions={[0, 0.45, 1]}
                      />
                    </Path>
                    <Circle
                      cx={nz.x}
                      cy={nz.y}
                      r={(6 + speed * 6) * plumeFlicker * Math.max(0.4, plumeMul)}
                      color="#FFFFFF"
                      blendMode="plus"
                      opacity={0.92}
                    />
                    {[0, 1, 2].map((sp) => {
                      const cyc = (t * (3.2 + speed * 5.0) + sp * 0.33 + idx * 0.17) % 1;
                      const dist = cyc * (l + 26);
                      const jit = Math.sin(cyc * 14 + sp * 2) * (2.0 + cyc * 3.0);
                      return (
                        <Circle
                          key={`spk_${idx}_${sp}`}
                          cx={nz.x + jit}
                          cy={nz.y + dist}
                          r={Math.max(1.1, 2.8 - cyc * 1.9)}
                          color={sp % 2 === 0 ? '#FFFFFF' : '#70E8FF'}
                          blendMode="plus"
                          opacity={(1 - cyc) * 0.88}
                        />
                      );
                    })}
                  </Group>
                );
              })}
          </Group>
        )}

        {/* Side-profile view rotated UNCLAMPED along exact velocity tangent atan2(vy, vx)! */}
        {sideAlpha > 0.02 && scoutSideImg && (
          <Group
            opacity={sideAlpha}
            transform={[
              { translateX: cx },
              { translateY: cy },
              { rotate: (sideRotDeg * Math.PI) / 180 },
              { scaleX: scale },
              { scaleY: scale * sideFlipScaleY },
            ]}
          >
            <SkiaImage
              image={scoutSideImg}
              x={-craftSize / 2}
              y={-craftSize / 2}
              width={craftSize}
              height={craftSize}
              fit="contain"
            >
              {coolRimMatrix && <ColorMatrix matrix={coolRimMatrix} />}
            </SkiaImage>
            {plumeMul > 0.04 &&
              [SIDE_NOZZLE_TOP, SIDE_NOZZLE_BOT].map(([nx, ny], idx) => {
                const px = -craftSize / 2 + nx * craftSize;
                const py = -craftSize / 2 + ny * craftSize;
                const sl = Math.min(82, 24 + curPlumeLen * 0.4) * plumeFlicker;
                const sw = 6.2;
                const sideFlamePath = Skia.Path.MakeFromSVGString(
                  `M ${px.toFixed(1)} ${(py - sw).toFixed(1)} Q ${(px - sl * 0.42).toFixed(1)} ${(py - sw * 0.72).toFixed(1)} ${(px - sl).toFixed(1)} ${py.toFixed(1)} Q ${(px - sl * 0.42).toFixed(1)} ${(py + sw * 0.72).toFixed(1)} ${px.toFixed(1)} ${(py + sw).toFixed(1)} Z`
                )!;
                return (
                  <Group key={`snz_${idx}`} opacity={plumeMul}>
                    <Path path={sideFlamePath} blendMode="plus" opacity={0.78 * plumeFlicker}>
                      <BlurMask blur={4} style="normal" />
                      <LinearGradient
                        start={vec(px, py)}
                        end={vec(px - sl, py)}
                        colors={['#FFFFFF', '#64E4FF', 'rgba(32,120,255,0)']}
                        positions={[0, 0.36, 1]}
                      />
                    </Path>
                    <Circle cx={px - 2} cy={py} r={5.2 * plumeFlicker} color="#FFFFFF" blendMode="plus" opacity={0.86}>
                      <BlurMask blur={3} style="normal" />
                    </Circle>
                  </Group>
                );
              })}
          </Group>
        )}
      </Group>
    );
  };

  if (reducedMotion) {
    return (
      <View style={[styles.root, { backgroundColor: '#050814' }]}>
        {toAssets.layer2Bg ? (
          <Image
            source={toAssets.layer2Bg}
            style={[StyleSheet.absoluteFill, { width: W, height: H, opacity: reducedFade }]}
            resizeMode="cover"
          />
        ) : null}
        {toAssets.layer3Wireframe ? (
          <Image
            source={toAssets.layer3Wireframe}
            style={[StyleSheet.absoluteFill, { width: W, height: H, opacity: reducedFade }]}
            resizeMode="contain"
          />
        ) : null}
        <SafeAreaView style={styles.centerBadgeWrap} edges={['top', 'bottom']}>
          <Text style={styles.arrivalBadgeText}>{dynamicTargetLabel}</Text>
          <Text style={styles.reducedHintText}>REDUCED MOTION ON • QUICK ARRIVAL</Text>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <View
      style={styles.root}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0 && (Math.abs(width - W) > 1 || Math.abs(height - H) > 1)) {
          setLayoutSize({ w: width, h: height });
        }
      }}
    >
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        {/* 1. Full-bleed continuous deep-space backdrop + ambient nebula */}
        <Rect x={0} y={0} width={W} height={H}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(W, H)}
            colors={['#030612', '#081228', '#0A0D1E', '#050814']}
            positions={[0, 0.35, 0.72, 1]}
          />
        </Rect>
        <Circle cx={W * 0.24} cy={H * 0.28} r={W * 0.78} opacity={0.28}>
          <RadialGradient
            c={vec(W * 0.24, H * 0.28)}
            r={W * 0.78}
            colors={[isMagneticShear ? '#14386E' : isPhase3 ? '#5E3814' : '#163D6E', 'rgba(8,14,32,0)']}
          />
        </Circle>
        <Circle cx={W * 0.8} cy={H * 0.7} r={W * 0.7} opacity={0.24}>
          <RadialGradient
            c={vec(W * 0.8, H * 0.7)}
            r={W * 0.7}
            colors={[isMagneticShear ? '#2C1C64' : '#2C1E58', 'rgba(6,10,24,0)']}
          />
        </Circle>
        <Group>
          {BG_DOTS.map((d, i) => {
            const dx = d.x * W;
            const dy = d.y * H;
            if (!isMagneticShear && appAlpha > 0.05 && Math.hypot(dx - landmarkX, dy - landmarkY) < bhShadowR * 1.04) {
              return null;
            }
            return (
              <Circle
                key={`bgd_${i}`}
                cx={dx}
                cy={dy}
                r={d.r}
                color={d.tint}
                opacity={d.alpha * (0.65 + 0.35 * Math.sin(t * 1.8 + d.phase))}
              />
            );
          })}
        </Group>

        {/* Camera dynamic FOV zoom, steering counter-pan & RPO free-look inspection pan */}
        <Group
          transform={[
            { translateX: W / 2 + camPanX + camLookXRef.current + bumpShakeX * 0.5 },
            { translateY: H * 0.42 + camLookYRef.current + bumpShakeY * 0.5 },
            { scale: fovZoom },
            { translateX: -W / 2 },
            { translateY: -H * 0.42 },
          ]}
        >
          {/* 2. Departure undock bridge -> uncropped receding full-sphere departure body */}
          {isUndockingBridge && fromHubBgImg && (
            <Group
              transform={[
                { translateX: W / 2 },
                { translateY: H / 2 },
                { scale: 1.0 + t * 0.16 },
                { translateX: -W / 2 },
                { translateY: -H / 2 },
              ]}
            >
              <SkiaImage image={fromHubBgImg} x={0} y={0} width={W} height={H} fit="cover" />
              {fromStationImg && (
                <SkiaImage
                  image={fromStationImg}
                  x={stTransform.offsetX}
                  y={stTransform.offsetY}
                  width={stTransform.drawW}
                  height={stTransform.drawH}
                  fit="contain"
                />
              )}
            </Group>
          )}
          {!isUndockingBridge && fromBgImg && recAlpha > 0.01 && (
            <Group
              opacity={recAlpha}
              transform={[
                { translateX: W / 2 + recX },
                { translateY: H / 2 + recY },
                { scale: recScale },
                { translateX: -W / 2 },
                { translateY: -H / 2 },
              ]}
            >
              <SkiaImage
                image={fromBgImg}
                x={0}
                y={0}
                width={W}
                height={H}
                fit={usingFromFull ? 'contain' : 'cover'}
              />
            </Group>
          )}

          {/* 3a. Optical Einstein lensing shimmer & rear Keplerian dust (S1->S2 black hole only) */}
          {!isMagneticShear && lensAmt > 0.04 && bhShadowR > 10 && (
            <Group>
              <Circle cx={landmarkX} cy={landmarkY} r={bhShadowR * 2.35} blendMode="plus" opacity={0.14 * lensAmt}>
                <RadialGradient
                  c={vec(landmarkX, landmarkY)}
                  r={bhShadowR * 2.35}
                  colors={[
                    'rgba(0,0,0,0)',
                    'rgba(0,0,0,0)',
                    'rgba(205,165,118,0.55)',
                    'rgba(212,224,244,0.65)',
                    'rgba(0,0,0,0)',
                  ]}
                  positions={[0, 0.42, 0.64, 0.82, 1]}
                />
                <BlurMask blur={14} style="normal" />
              </Circle>
              {einsteinArcPaths.map((arc) => (
                <Path
                  key={`ea_${arc.key}`}
                  path={arc.path}
                  style="stroke"
                  strokeCap="round"
                  strokeWidth={arc.w}
                  color={arc.col}
                  blendMode="plus"
                  opacity={arc.op}
                >
                  <BlurMask blur={5} style="normal" />
                </Path>
              ))}
              {rearDustWisps.map((dw) => (
                <Path
                  key={`dr_${dw.id}`}
                  path={Skia.Path.MakeFromSVGString(
                    `M ${dw.x0.toFixed(1)} ${dw.y0.toFixed(1)} L ${dw.x1.toFixed(1)} ${dw.y1.toFixed(1)}`
                  )!}
                  style="stroke"
                  strokeCap="round"
                  strokeWidth={dw.w}
                  blendMode="plus"
                  opacity={dw.op}
                >
                  <LinearGradient
                    start={vec(dw.x0, dw.y0)}
                    end={vec(dw.x1, dw.y1)}
                    colors={['rgba(232,184,120,0)', dw.col, 'rgba(232,184,120,0)']}
                    positions={[0, 0.5, 1]}
                  />
                </Path>
              ))}
            </Group>
          )}

          {/* 3b. Approaching destination uncropped landmark -> destination Hub Layer 2 backdrop */}
          {toBgImg && appBodyOpacity > 0.01 && (
            <Group
              opacity={appBodyOpacity}
              transform={[
                { translateX: W / 2 + toImgTranslateX },
                { translateY: H / 2 + toImgTranslateY },
                { scale: appScale },
                { translateX: -W / 2 },
                { translateY: -H / 2 },
              ]}
            >
              <SkiaImage
                image={toBgImg}
                x={0}
                y={0}
                width={W}
                height={H}
                fit={usingToFull ? 'contain' : 'cover'}
              />
            </Group>
          )}
          {toHubBgImg && appFullBleedAlpha > 0.01 && (
            <Group
              opacity={appFullBleedAlpha}
              transform={[
                { translateX: W / 2 },
                { translateY: H * 0.48 },
                { scale: bgParallaxScale },
                { translateX: -W / 2 },
                { translateY: -H * 0.48 },
              ]}
            >
              <SkiaImage image={toHubBgImg} x={0} y={0} width={W} height={H} fit="cover" />
            </Group>
          )}

          {/* 3c. Front Keplerian disk dust wisps (S1->S2 only) */}
          {!isMagneticShear && frontDustWisps.length > 0 && appFullBleedAlpha < 0.85 && (
            <Group opacity={1 - appFullBleedAlpha * 0.7}>
              {frontDustWisps.map((dw) => (
                <Path
                  key={`df_${dw.id}`}
                  path={Skia.Path.MakeFromSVGString(
                    `M ${dw.x0.toFixed(1)} ${dw.y0.toFixed(1)} L ${dw.x1.toFixed(1)} ${dw.y1.toFixed(1)}`
                  )!}
                  style="stroke"
                  strokeCap="round"
                  strokeWidth={dw.w}
                  blendMode="plus"
                  opacity={dw.op}
                >
                  <LinearGradient
                    start={vec(dw.x0, dw.y0)}
                    end={vec(dw.x1, dw.y1)}
                    colors={['rgba(232,184,120,0)', dw.col, 'rgba(232,184,120,0)']}
                    positions={[0, 0.5, 1]}
                  />
                </Path>
              ))}
            </Group>
          )}

          {/* 4. Tapered radial 3D starfield (attenuated under top bar, ZERO vertical edge bars) */}
          {!isUndockingBridge && (
            <Mask mode="luminance" mask={renderStarHudMask()}>
              <Group opacity={isOrbitLapActive ? 0.55 : 1}>
                {starPaths.whiteTail && (
                  <Path
                    path={starPaths.whiteTail}
                    style="stroke"
                    strokeCap="round"
                    strokeWidth={1.1}
                    color={streakColors[0]}
                    blendMode="plus"
                    opacity={0.28}
                  />
                )}
                {starPaths.whiteTip && (
                  <Path
                    path={starPaths.whiteTip}
                    style="stroke"
                    strokeCap="round"
                    strokeWidth={isBoosting ? 2.1 : 1.7}
                    color={streakColors[0]}
                    blendMode="plus"
                    opacity={0.82}
                  />
                )}
                {starPaths.cyanTail && (
                  <Path
                    path={starPaths.cyanTail}
                    style="stroke"
                    strokeCap="round"
                    strokeWidth={isBoosting ? 2.6 : 1.8}
                    color={streakColors[1]}
                    blendMode="plus"
                    opacity={0.24}
                  />
                )}
                {starPaths.cyanTip && (
                  <Group>
                    <Path
                      path={starPaths.cyanTip}
                      style="stroke"
                      strokeCap="round"
                      strokeWidth={isBoosting ? 5.4 : 3.8}
                      color={streakColors[1]}
                      blendMode="plus"
                      opacity={isBoosting ? 0.34 : 0.2}
                    />
                    <Path
                      path={starPaths.cyanTip}
                      style="stroke"
                      strokeCap="round"
                      strokeWidth={isBoosting ? 2.4 : 1.9}
                      color="#DCF9FF"
                      blendMode="plus"
                      opacity={0.92}
                    />
                  </Group>
                )}
                {starPaths.violetTail && (
                  <Path
                    path={starPaths.violetTail}
                    style="stroke"
                    strokeCap="round"
                    strokeWidth={1.7}
                    color={streakColors[2]}
                    blendMode="plus"
                    opacity={0.22}
                  />
                )}
                {starPaths.violetTip && (
                  <Path
                    path={starPaths.violetTip}
                    style="stroke"
                    strokeCap="round"
                    strokeWidth={2.0}
                    color={streakColors[2]}
                    blendMode="plus"
                    opacity={0.68}
                  />
                )}
              </Group>
            </Mask>
          )}

          {/* 5. Playable track entities */}
          {!isUndockingBridge &&
            !isOrbitLapActive &&
            visibleSpawns.map(({ sp, dt }) => {
              const z = Math.max(0.45, 1.0 + dt * 1.15);
              const proj = 1 / z;
              const isBeacon = sp.type === 'arrival_beacon';
              const px = isBeacon ? landmarkX : W * (0.5 + sp.lane * proj);
              const py = isBeacon
                ? landmarkY
                : H * (0.36 + (0.72 - 0.36) * proj + (sp.y + 0.04) * proj * 0.5);
              const sizeBase = isBeacon
                ? Math.min(W * 0.72, 290)
                : sp.type === 'boost_ring'
                ? Math.min(W * 0.5, 200)
                : sp.type === 'booster_orb'
                ? 74
                : sp.type === 'asteroid_shard'
                ? 82
                : 52;
              const sz = isBeacon
                ? Math.min(sizeBase, sizeBase * (0.48 + 0.52 * appScale))
                : sizeBase * proj;
              const img = isBeacon
                ? beaconImg
                : sp.type === 'boost_ring'
                ? ringImg
                : sp.type === 'booster_orb'
                ? orbImg
                : sp.type === 'asteroid_shard'
                ? asteroidImg
                : coinImg;
              if (!img) return null;
              const spinDeg =
                sp.type === 'asteroid_shard'
                  ? (t * 72 + sp.id * 47) % 360
                  : isBeacon
                  ? (t * 16) % 360
                  : 0;
              const op = Math.min(1, Math.max(0, (2.8 - dt) / 0.55));
              const pulse = 0.85 + 0.15 * Math.sin(t * 7 + sp.id);
              const haloColor =
                sp.type === 'boost_ring'
                  ? '#5EE8FF'
                  : sp.type === 'booster_orb'
                  ? '#7AF5FF'
                  : isBeacon
                  ? arrivalGlowColor
                  : sp.type === 'coin'
                  ? '#FFD466'
                  : null;

              return (
                <Group
                  key={`sp_${sp.id}`}
                  opacity={op}
                  transform={[
                    { translateX: px },
                    { translateY: py },
                    { rotate: (spinDeg * Math.PI) / 180 },
                  ]}
                >
                  {haloColor && (
                    <Circle
                      cx={0}
                      cy={0}
                      r={sz * (sp.type === 'coin' ? 0.68 : 0.6)}
                      color={haloColor}
                      blendMode="plus"
                      opacity={(sp.type === 'coin' ? 0.28 : 0.22) * pulse}
                    >
                      <BlurMask blur={sp.type === 'coin' ? 12 : 20} style="normal" />
                    </Circle>
                  )}
                  <SkiaImage image={img} x={-sz / 2} y={-sz / 2} width={sz} height={sz} fit="contain">
                    {sp.type === 'asteroid_shard' && hazardTintMatrix && <ColorMatrix matrix={hazardTintMatrix} />}
                  </SkiaImage>
                </Group>
              );
            })}

          {/* 5a. ORBIT LAP BACK LAYER (z < 0 — strictly BELOW 0.68x station, subtle Keep-Out Sphere!) */}
          {isOrbitLapActive && (
            <Group>
              {orbitState && !orbitState.isDocked && (
                <Oval
                  x={W * 0.09}
                  y={H * 0.25}
                  width={W * 0.82}
                  height={H * 0.46}
                  style="stroke"
                  strokeWidth={1.3}
                  color="#F2C561"
                  opacity={0.16 * (1 - orbitState.dockingProgress * 0.7)}
                >
                  <DashPathEffect intervals={[7, 8]} />
                </Oval>
              )}
              {ribbonPaths.back.map((run) =>
                run.path ? (
                  <Path
                    key={run.key}
                    path={run.path}
                    style="stroke"
                    strokeCap="round"
                    strokeJoin="round"
                    strokeWidth={run.width}
                    blendMode="plus"
                  >
                    <BlurMask blur={3} style="normal" />
                    <LinearGradient
                      start={vec(run.x0, run.y0)}
                      end={vec(run.x1, run.y1)}
                      colors={[
                        `rgba(124,229,255,${run.tailOp.toFixed(3)})`,
                        `rgba(124,229,255,${run.headOp.toFixed(3)})`,
                      ]}
                    />
                  </Path>
                ) : null
              )}
              {orbitState &&
                orbitState.isBack &&
                renderScoutCraft(
                  orbitState.x,
                  orbitState.y,
                  orbitState.rearBankDeg,
                  orbitState.scale,
                  orbitState.craftAlpha,
                  orbitState.plumePower,
                  orbitState.brightness,
                  orbitState.sideAlpha,
                  orbitState.sideFlipScaleY,
                  orbitState.sideRotDeg
                )}
            </Group>
          )}

          {/* 5b. Destination Layer 3 Station (dynamic 1.00x -> 0.68x -> 1.00x pull-back + soft-capture recoil!) */}
          {isArrivingPhase && s2StationAlpha > 0.01 && (
            <Group
              opacity={s2StationAlpha}
              transform={[
                { translateX: W * 0.5 },
                { translateY: H * 0.48 + stationRecoilY },
                { scale: stationCamScale },
                { translateX: -W * 0.5 },
                { translateY: -H * 0.48 },
              ]}
            >
              {toStationWireImg && (
                <SkiaImage
                  image={toStationWireImg}
                  x={stTransform.offsetX}
                  y={stTransform.offsetY}
                  width={stTransform.drawW}
                  height={stTransform.drawH}
                  fit="contain"
                />
              )}
              {toStationImg &&
                (orbitLap
                  ? toSector.modules.map((m) => {
                      if (!toBuiltSet.has(m.id)) return null;
                      const clipPath = toModulePaths[m.id];
                      if (!clipPath) return null;
                      return (
                        <Group key={`dest_${m.id}`} clip={clipPath}>
                          <SkiaImage
                            image={toStationImg}
                            x={stTransform.offsetX}
                            y={stTransform.offsetY}
                            width={stTransform.drawW}
                            height={stTransform.drawH}
                            fit="contain"
                          />
                        </Group>
                      );
                    })
                  : (
                    <SkiaImage
                      image={toStationImg}
                      x={stTransform.offsetX}
                      y={stTransform.offsetY}
                      width={stTransform.drawW}
                      height={stTransform.drawH}
                      fit="contain"
                    />
                  ))}
            </Group>
          )}

          {/* 5c. ORBIT LAP FRONT LAYER (z >= 0 — sweeps ABOVE station arms + cold-gas RCS & magnetic lock!) */}
          {isOrbitLapActive && (
            <Group>
              {ribbonPaths.front.map((run) =>
                run.path ? (
                  <Path
                    key={run.key}
                    path={run.path}
                    style="stroke"
                    strokeCap="round"
                    strokeJoin="round"
                    strokeWidth={run.width}
                    blendMode="plus"
                  >
                    <BlurMask blur={3.5} style="normal" />
                    <LinearGradient
                      start={vec(run.x0, run.y0)}
                      end={vec(run.x1, run.y1)}
                      colors={[
                        `rgba(156,238,255,${run.tailOp.toFixed(3)})`,
                        `rgba(156,238,255,${run.headOp.toFixed(3)})`,
                      ]}
                    />
                  </Path>
                ) : null
              )}
              {orbitState &&
                !orbitState.isBack &&
                orbitState.dockingProgress > 0.05 && (
                  <Circle
                    cx={orbitState.x}
                    cy={orbitState.y}
                    r={Math.max(16, 46 * orbitState.scale)}
                    color="#7CE8FF"
                    blendMode="plus"
                    opacity={0.28 * orbitState.craftAlpha}
                  >
                    <BlurMask blur={14} style="normal" />
                  </Circle>
                )}
              {orbitState &&
                !orbitState.isBack &&
                renderScoutCraft(
                  orbitState.x,
                  orbitState.y,
                  orbitState.rearBankDeg,
                  orbitState.scale,
                  orbitState.craftAlpha,
                  orbitState.plumePower,
                  orbitState.brightness,
                  orbitState.sideAlpha,
                  orbitState.sideFlipScaleY,
                  orbitState.sideRotDeg
                )}
              {rcsPuffsRef.current.map((pf) => {
                const p = Math.min(1, (t - pf.t0) / pf.duration);
                return (
                  <Circle
                    key={`rcs_${pf.id}`}
                    cx={pf.x + pf.vx * p}
                    cy={pf.y + pf.vy * p}
                    r={8 + p * 22}
                    color="#E8FAFF"
                    blendMode="plus"
                    opacity={(1 - p) * 0.85}
                  >
                    <BlurMask blur={8} style="normal" />
                  </Circle>
                );
              })}
              {orbitState && orbitState.isDocked && dockRecoilDt >= 0 && (
                <Group>
                  <Circle
                    cx={orbitState.cx}
                    cy={orbitState.cy}
                    r={18 + Math.min(1, dockRecoilDt / 0.5) * 46}
                    style="stroke"
                    strokeWidth={Math.max(1.2, 4 * (1 - Math.min(1, dockRecoilDt / 0.5)))}
                    color="#7CE5FF"
                    blendMode="plus"
                    opacity={Math.max(0, 1 - dockRecoilDt / 0.5)}
                  />
                  <Circle
                    cx={orbitState.cx}
                    cy={orbitState.cy}
                    r={4}
                    color="#FFFFFF"
                    blendMode="plus"
                  />
                </Group>
              )}
              {orbitState && !orbitState.isDocked && orbitState.dockingProgress > 0.35 && (
                <Circle
                  cx={orbitState.cx}
                  cy={orbitState.cy}
                  r={30 - orbitState.dockingProgress * 12}
                  style="stroke"
                  strokeWidth={1.6}
                  color="#7CE5FF"
                  opacity={Math.min(0.85, (orbitState.dockingProgress - 0.35) * 1.4)}
                />
              )}
            </Group>
          )}
        </Group>

        {/* 6. Playable-phase Scout Craft (Phases 1–3) */}
        {!isOrbitLapActive &&
          renderScoutCraft(
            craftCx,
            craftCy,
            bankDeg,
            craftScale,
            craftEnterAlpha * (isArrivingPhase ? Math.max(0, 1 - s2StationAlpha * 0.88) : 1),
            1,
            1
          )}

        {/* Pickup shockwaves & sparkle bursts */}
        {burstsRef.current.map((b) => {
          const p = Math.min(1, (t - b.t0) / b.duration);
          const easeOut = 1 - Math.pow(1 - p, 3);
          const r = 12 + b.maxRadius * easeOut;
          return (
            <Group key={`burst_${b.id}`}>
              {b.isShockwave ? (
                <Circle
                  cx={b.x}
                  cy={b.y}
                  r={r}
                  style="stroke"
                  strokeWidth={Math.max(1.2, 8 * (1 - p))}
                  color={b.color}
                  blendMode="plus"
                  opacity={(1 - p) * 0.72}
                >
                  <BlurMask blur={5} style="normal" />
                </Circle>
              ) : (
                SPARK_BURST.slice(0, 10).map((sp, i) => {
                  const d = sp.speed * 0.65 * easeOut;
                  return (
                    <Circle
                      key={`bs_${i}`}
                      cx={b.x + Math.cos(sp.angle) * d}
                      cy={b.y + Math.sin(sp.angle) * d}
                      r={Math.max(1.2, sp.size * (1 - p * 0.6))}
                      color={i % 2 === 0 ? '#FFFFFF' : b.color}
                      blendMode="plus"
                      opacity={1 - p}
                    />
                  );
                })
              )}
            </Group>
          );
        })}

        {/* Hazard graze spark burst (cool ice-blue for Cryo Shard, warm amber for Asteroid) */}
        {bumpTimerRef.current > 0 && (
          <Group>
            {SPARK_BURST.map((sp, i) => {
              const p = 1 - bumpTimerRef.current / 0.55;
              const d = sp.speed * p;
              return (
                <Circle
                  key={`b_${i}`}
                  cx={bumpPosRef.current.x + Math.cos(sp.angle) * d}
                  cy={bumpPosRef.current.y + Math.sin(sp.angle) * d}
                  r={Math.max(1.2, sp.size * (1 - p * 0.6))}
                  color={i % 2 === 0 ? hazardSparks[0] : hazardSparks[1]}
                  blendMode="plus"
                  opacity={1 - p}
                />
              );
            })}
          </Group>
        )}

        {/* 7. Foreground cloud / plasma wisps (tilted along jet axis in Magnetic Shear!) */}
        {wispImg &&
          wispsRef.current.map((wi, idx) =>
            wi.active ? (
              <Group
                key={`wi_${idx}`}
                opacity={wi.alpha}
                transform={[
                  { translateX: wi.x },
                  { translateY: wi.y },
                  { rotate: isMagneticShear ? ((transit.jet_axis_deg ?? 68) * Math.PI) / 180 : 0 },
                  { scaleX: wi.flip ? -wi.scale : wi.scale },
                  { scaleY: wi.scale },
                ]}
              >
                <SkiaImage image={wispImg} x={-165} y={-92} width={330} height={184} fit="contain">
                  {wispTintMatrix && <ColorMatrix matrix={wispTintMatrix} />}
                </SkiaImage>
              </Group>
            ) : null
          )}

        {/* Thermal updraft rising amber-gold ember motes (S5->S6 Phase 3) */}
        {isThermalUpdraft && isPhase3 && (
          <Group opacity={Math.min(1, (t - gravStart) / 0.5) * 0.85}>
            {EMBER_POOL.map((em, i) => {
              const prog = (em.y0 + (t - gravStart) * em.speed) % 1;
              const ey = H * (1.05 - prog * 1.15);
              const ex = em.x * W + Math.sin(t * 2.2 + em.phase) * em.swayAmp;
              const op = Math.sin(prog * Math.PI) * 0.85;
              return (
                <Circle
                  key={`emb_${i}`}
                  cx={ex}
                  cy={ey}
                  r={em.r}
                  color={em.color}
                  blendMode="plus"
                  opacity={op}
                />
              );
            })}
          </Group>
        )}

        {/* Subtle full-screen radial boost tunnel glow (zero vertical edge bands!) */}
        {isBoosting && (
          <Rect x={0} y={0} width={W} height={H} opacity={Math.min(0.18, boostTimerRef.current * 0.14)}>
            <RadialGradient
              c={vec(W * 0.5, H * 0.44)}
              r={Math.hypot(W * 0.5, H * 0.56)}
              colors={['rgba(62,228,255,0)', 'rgba(62,228,255,0)', '#3EE4FF']}
              positions={[0, 0.66, 1]}
            />
          </Rect>
        )}

        {/* Soft arrival bloom peaking <= 0.28 (zero full-screen white flash!) */}
        {arrivalBloom > 0.005 && (
          <Rect x={0} y={0} width={W} height={H} color={arrivalGlowColor} opacity={arrivalBloom} />
        )}
      </Canvas>

      {/* Undock cover ABOVE Canvas while Skia decodes BOTH S2 images (zero blank gap, zero corner dish!) */}
      {isUndockingBridge && !(fromHubBgImg && fromStationImg) && fromAssets.layer2Bg && (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: '#050814' }]} pointerEvents="none">
          <Image source={fromAssets.layer2Bg} style={{ width: W, height: H }} resizeMode="cover" />
          {fromAssets.layer3Restored && (
            <Image
              source={fromAssets.layer3Restored}
              style={{
                position: 'absolute',
                left: stTransform.offsetX,
                top: stTransform.offsetY,
                width: stTransform.drawW,
                height: stTransform.drawH,
              }}
              resizeMode="contain"
            />
          )}
        </View>
      )}

      {/* Floating pickup score/feedback texts */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        {floatTextsRef.current.map((ft) => {
          const p = Math.min(1, (t - ft.t0) / ft.duration);
          return (
            <Text
              key={`ft_${ft.id}`}
              style={[
                styles.floatText,
                {
                  left: Math.max(12, Math.min(W - 140, ft.x - 60)),
                  top: ft.y - p * 48,
                  color: ft.color,
                  opacity: p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8),
                  transform: [{ scale: 0.85 + Math.sin(Math.min(1, p * 2.5) * Math.PI * 0.5) * 0.28 }],
                },
              ]}
            >
              {ft.text}
            </Text>
          );
        })}
      </View>

      {/* Full-screen unobstructed one-thumb drag steering layer */}
      <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers} />

      {/* Minimal smoked-glass HUD strictly inside safe areas */}
      <SafeAreaView style={styles.hudSafe} edges={['top', 'bottom']} pointerEvents="box-none">
        <View style={[styles.topRow, { opacity: hudEntryOpacity }]} pointerEvents="box-none">
          <View style={[styles.routeCard, isBoosting && styles.routeCardBoost]} pointerEvents="none">
            <View style={styles.routeMeta}>
              <Text style={styles.routeLabel}>
                {isOrbitLapActive && orbitState
                  ? orbitState.isDocked
                    ? 'RPO • LOCKED'
                    : `RPO • RNG ${orbitState.rangeM}m`
                  : transit.route_label}
              </Text>
              <Text style={[styles.speedLabel, isBoosting && { color: '#FFFFFF', transform: [{ scale: 1.08 }] }]}>
                {isOrbitLapActive && orbitState
                  ? `${orbitState.closingMs.toFixed(1)} m/s`
                  : speed <= 0.99
                  ? `${speed.toFixed(2)}c`
                  : `WARP ${speed.toFixed(2)}`}
              </Text>
            </View>
            <View style={styles.routeTrack}>
              <View style={[styles.routeFill, { width: `${Math.round(progressFrac * 100)}%` }]} />
              <View
                style={[
                  styles.routeChevron,
                  { left: `${Math.max(0, Math.min(96, progressFrac * 100))}%` },
                ]}
              />
            </View>
          </View>

          <View
            pointerEvents="none"
            style={[
              styles.coinChip,
              coinPopTimerRef.current > 0 && {
                transform: [{ scale: 1 + coinPopTimerRef.current * 0.14 }],
                borderColor: '#FFE49C',
              },
            ]}
          >
            <SpaceIcon name="coin" size={14} />
            <Text style={styles.coinChipText}>+{displayedCoins}</Text>
            {atReplayCap && (
              <View style={styles.maxPill}>
                <Text style={styles.maxPillText}>MAX</Text>
              </View>
            )}
          </View>

          <Pressable
            disabled={!canSkip}
            onPress={() => finalize(true)}
            hitSlop={8}
            style={({ pressed }) => [
              styles.skipBtn,
              !canSkip && { opacity: 0.4 },
              pressed && canSkip && { opacity: 0.72, transform: [{ scale: 0.96 }] },
            ]}
          >
            <Text style={styles.skipText}>SKIP</Text>
          </Pressable>
        </View>

        {t < 1.92 && (
          <View pointerEvents="none" style={[styles.phasePill, { opacity: undockBadgeOpacity }]}>
            <Text style={styles.phasePillText}>{transit.undock_badge}</Text>
          </View>
        )}

        {isPhase3 && t < arriveStart - 0.3 && (
          <Animated.View
            pointerEvents="none"
            entering={ZoomIn.duration(180)}
            exiting={FadeOut.duration(180)}
            style={[
              styles.phasePill,
              isCoolAnomaly ? styles.shearPill : isRiftShear ? styles.riftPill : styles.gravPill,
            ]}
          >
            <Text
              style={[
                styles.phasePillText,
                { color: isCoolAnomaly ? '#CCF6FF' : isRiftShear ? '#D6C8FF' : '#FFE49C' },
              ]}
            >
              {phase3Label}
            </Text>
          </Animated.View>
        )}

        {t >= arriveStart + 0.05 && (
          <Animated.View
            pointerEvents="none"
            entering={ZoomIn.duration(220)}
            style={[
              styles.phasePill,
              isCoolAnomaly ? styles.shearPill : isRiftShear ? styles.riftPill : styles.arrivePill,
            ]}
          >
            <Text
              style={[
                styles.phasePillText,
                {
                  color: isCoolAnomaly ? '#DCF9FF' : isRiftShear ? '#DDD2FF' : '#FFE49C',
                  fontSize: 13,
                },
              ]}
            >
              {orbitState?.isDocked && transit.dock_badge
                ? transit.dock_badge
                : dynamicTargetLabel}
            </Text>
          </Animated.View>
        )}

        {gotOrbRef.current && !isReplay && t < arriveStart && (
          <Animated.View pointerEvents="none" entering={ZoomIn.duration(180)} style={styles.orbToast}>
            <Image source={sprites.booster_orb} style={{ width: 20, height: 20 }} resizeMode="contain" />
            <Text style={styles.orbToastText}>{orbLabel}</Text>
          </Animated.View>
        )}

        {/* Bottom interactive flight controls (manual PULSE in cruise, HOLD RCS brake in final dock!) */}
        {!isUndockingBridge && !isArrivingPhase && (
          <View style={styles.bottomControlsRow} pointerEvents="box-none">
            <View style={styles.throttleChip} pointerEvents="none">
              <Text style={styles.throttleLabel}>
                {throttleRef.current > 0.04
                  ? 'SURGE'
                  : throttleRef.current < -0.04
                  ? 'BRAKE'
                  : 'CRUISE'}
              </Text>
              <View style={styles.throttleTrack}>
                <View
                  style={[
                    styles.throttleBar,
                    {
                      height: `${Math.round(Math.max(10, Math.min(100, ((throttleRef.current + 0.18) / 0.44) * 100)))}%`,
                    },
                  ]}
                />
              </View>
            </View>

            <Pressable
              onPress={handleManualBoost}
              disabled={boostChargeRef.current < 1}
              hitSlop={10}
              style={({ pressed }) => [
                styles.pulseBtn,
                boostChargeRef.current >= 1 && [
                  styles.pulseBtnReady,
                  { shadowOpacity: 0.45 + 0.45 * Math.sin(t * 7.5) },
                ],
                pressed && boostChargeRef.current >= 1 && { transform: [{ scale: 0.94 }] },
              ]}
            >
              <Text
                style={[
                  styles.pulseBtnText,
                  boostChargeRef.current >= 1 && { color: '#FFFFFF' },
                ]}
              >
                {boostChargeRef.current >= 1
                  ? 'PULSE!'
                  : `PULSE ${Math.round(boostChargeRef.current * 100)}%`}
              </Text>
            </Pressable>
          </View>
        )}

        {isOrbitLapActive && t >= 16.5 && t < 18.8 && (
          <View style={styles.bottomControlsRow} pointerEvents="box-none">
            <Pressable
              onPressIn={() => {
                rcsHoldRef.current = true;
                audioService.hapticLight();
              }}
              onPressOut={() => {
                rcsHoldRef.current = false;
              }}
              hitSlop={12}
              style={({ pressed }) => [
                styles.rcsBtn,
                pressed && styles.rcsBtnActive,
              ]}
            >
              <Text style={[styles.rcsBtnText, rcsHoldRef.current && { color: '#FFFFFF' }]}>
                {rcsHoldRef.current ? 'BRAKING...' : 'HOLD TO BRAKE'}
              </Text>
            </Pressable>
          </View>
        )}

        {t >= 1.6 &&
          t < 5.6 &&
          (dragDismissedAtRef.current === null || t - dragDismissedAtRef.current < 0.2) && (
            <View
              pointerEvents="none"
              style={[
                styles.hintWrap,
                {
                  opacity:
                    dragDismissedAtRef.current !== null
                      ? Math.max(0, 1 - (t - dragDismissedAtRef.current) / 0.2)
                      : t < 1.85
                      ? (t - 1.6) / 0.25
                      : t > 5.2
                      ? Math.max(0, 1 - (t - 5.2) / 0.4)
                      : 1,
                },
              ]}
            >
              <Text style={styles.hintText}>DRAG TO STEER • UP/DOWN THROTTLE</Text>
            </View>
          )}

      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#050814',
    overflow: 'hidden',
  },
  hudSafe: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  routeCard: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.md,
    backgroundColor: 'rgba(10, 16, 28, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(124, 224, 255, 0.34)',
    gap: 5,
  },
  routeCardBoost: {
    borderColor: '#7CEEFF',
    backgroundColor: 'rgba(12, 34, 52, 0.9)',
  },
  routeMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  routeLabel: {
    color: '#DCEEFF',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  speedLabel: {
    color: '#7CE0FF',
    fontSize: 11.5,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  routeTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.14)',
    position: 'relative',
  },
  routeFill: {
    height: '100%',
    borderRadius: 2,
    backgroundColor: '#7CE0FF',
  },
  routeChevron: {
    position: 'absolute',
    top: -3,
    width: 10,
    height: 10,
    marginLeft: -5,
    borderRadius: 5,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#7CE0FF',
  },
  coinChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(14, 18, 28, 0.9)',
    borderWidth: 1,
    borderColor: 'rgba(242, 197, 97, 0.45)',
  },
  coinChipText: {
    color: '#FFE49C',
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  maxPill: {
    marginLeft: 2,
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(242, 197, 97, 0.24)',
    borderWidth: 0.8,
    borderColor: '#F2C561',
  },
  maxPillText: {
    color: '#FFE49C',
    fontSize: 8.5,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  skipBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(10, 14, 24, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.46)',
  },
  skipText: {
    color: '#DCE8F8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.0,
  },
  phasePill: {
    alignSelf: 'center',
    marginTop: 18,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(10, 18, 32, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(124, 224, 255, 0.62)',
  },
  gravPill: {
    backgroundColor: 'rgba(38, 24, 12, 0.92)',
    borderColor: '#F2C561',
  },
  shearPill: {
    backgroundColor: 'rgba(10, 26, 44, 0.92)',
    borderColor: '#7CE5FF',
  },
  riftPill: {
    backgroundColor: 'rgba(20, 14, 42, 0.92)',
    borderColor: '#9E8CFF',
  },
  arrivePill: {
    backgroundColor: 'rgba(26, 20, 14, 0.94)',
    borderColor: '#F5C968',
  },
  phasePillText: {
    color: '#E0FAFF',
    fontSize: 11.5,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  orbToast: {
    alignSelf: 'center',
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(12, 34, 48, 0.9)',
    borderWidth: 1,
    borderColor: '#7CE0FF',
  },
  orbToastText: {
    color: '#CCF6FF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  floatText: {
    position: 'absolute',
    width: 120,
    textAlign: 'center',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.8,
    textShadowColor: 'rgba(0, 0, 0, 0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  hintWrap: {
    position: 'absolute',
    bottom: 68,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(8, 14, 26, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(124, 224, 255, 0.4)',
  },
  bottomControlsRow: {
    marginTop: 'auto',
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingBottom: 6,
  },
  throttleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(10, 16, 28, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.34)',
  },
  throttleLabel: {
    color: '#B8CBE2',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.0,
    minWidth: 42,
  },
  throttleTrack: {
    width: 5,
    height: 24,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.14)',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  throttleBar: {
    width: '100%',
    borderRadius: 3,
    backgroundColor: '#7CE0FF',
  },
  pulseBtn: {
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(12, 20, 34, 0.84)',
    borderWidth: 1,
    borderColor: 'rgba(148, 174, 206, 0.34)',
  },
  pulseBtnReady: {
    backgroundColor: 'rgba(16, 56, 86, 0.94)',
    borderColor: '#7CEEFF',
    shadowColor: '#58E4FF',
    shadowOffset: { width: 0, height: 0 },
    shadowRadius: 12,
    elevation: 6,
  },
  pulseBtnText: {
    color: '#9FB6D2',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.0,
    fontVariant: ['tabular-nums'],
  },
  rcsBtn: {
    marginLeft: 'auto',
    marginRight: 'auto',
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(12, 24, 42, 0.9)',
    borderWidth: 1.2,
    borderColor: '#7CE5FF',
  },
  rcsBtnActive: {
    backgroundColor: 'rgba(28, 78, 114, 0.96)',
    borderColor: '#FFFFFF',
    transform: [{ scale: 0.96 }],
  },
  rcsBtnText: {
    color: '#CCF6FF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  hintText: {
    color: COLORS.textSecondary,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  centerBadgeWrap: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  arrivalBadgeText: {
    color: '#FFE49C',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1.6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(14, 18, 28, 0.88)',
    borderWidth: 1,
    borderColor: '#F2C561',
  },
  reducedHintText: {
    color: '#9AB0CC',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 10,
    letterSpacing: 0.8,
  },
});
