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
  Group,
  Image as SkiaImage,
  LinearGradient,
  Mask,
  Path,
  RadialGradient,
  Rect,
  Skia,
  useImage,
  vec,
} from '@shopify/react-native-skia';
import Animated, { FadeOut, ZoomIn } from 'react-native-reanimated';
import { RootStackParamList } from '../../types/game';
import { getTransitById, OPTIONAL_FULL_PLANET_SPRITES, TRANSIT_SPRITES, TransitSpawn } from '../../data/transits';
import { getHubAssetsForSector, getSectorById, getSectorMotion } from '../../data/sectors';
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
  orbitR: number;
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

const STAR_COUNT = 160;
const BG_DOT_COUNT = 95;
const SPARK_BURST: Spark[] = Array.from({ length: 16 }, (_, i) => ({
  angle: (Math.PI * 2 * i) / 16 + (i % 3) * 0.14,
  speed: 75 + (i % 4) * 34,
  size: 2.6 + (i % 3) * 1.4,
}));

const WINGTIP_LEFT: [number, number] = [0.04, 0.68];
const WINGTIP_RIGHT: [number, number] = [0.97, 0.40];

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
      orbitR: 0.16 + rng() * 0.92,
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

const BG_DOTS = initBgDots();

/**
 * Data-driven playable 16-second "Sky Transit" voyage screen (zero Game Over).
 * Moves the player seamlessly from one restored sector to the next via JSON config.
 */
export function SkyTransitScreen({ navigation, route }: Props) {
  const { width: winW, height: winH } = useWindowDimensions();
  const [layoutSize, setLayoutSize] = useState<{ w: number; h: number }>({ w: winW, h: winH });
  const W = layoutSize.w;
  const H = layoutSize.h;
  const insets = useSafeAreaInsets();
  const transit = useMemo(() => getTransitById(route.params.transitId), [route.params.transitId]);
  const isReplay = Boolean(route.params.isReplay);
  const { progress, completeTransit } = useProgress();
  const reducedMotion = Boolean(progress.settings.reducedMotion);

  const fromAssets = getHubAssetsForSector(transit.from_sector_id);
  const toAssets = getHubAssetsForSector(transit.to_sector_id);
  const fromFullSprite = OPTIONAL_FULL_PLANET_SPRITES[transit.from_sector_id];
  const toFullSprite = OPTIONAL_FULL_PLANET_SPRITES[transit.to_sector_id];
  const usingFromFull = Boolean(fromFullSprite);
  const usingToFull = Boolean(toFullSprite);
  const toSector = useMemo(() => getSectorById(transit.to_sector_id), [transit.to_sector_id]);
  const toMotion = useMemo(() => getSectorMotion(toSector), [toSector]);
  // Target black-hole anchor inside Sector 2's resting full-bleed cover image ([0.21, 0.37])
  const bhRestNormX = toMotion.gravity_center_xy[0];
  const bhRestNormY = toMotion.gravity_center_xy[1];

  // Skia preloaded images (uses full-sphere transit sprites + Hub plates for seamless undock/dock!)
  const fromHubBgImg = useImage(reducedMotion ? null : (fromAssets.layer2Bg ?? null));
  const fromFullImg = useImage(reducedMotion ? null : (fromFullSprite ?? null));
  const fromStationImg = useImage(reducedMotion ? null : (fromAssets.layer3Restored ?? null));
  const toHubBgImg = useImage(reducedMotion ? null : (toAssets.layer2Bg ?? null));
  const toFullImg = useImage(reducedMotion ? null : (toFullSprite ?? null));
  const toStationImg = useImage(reducedMotion ? null : (toAssets.layer3Restored ?? null));
  const fromBgImg = fromFullImg ?? fromHubBgImg;
  const toBgImg = toFullImg ?? toHubBgImg;
  // Local black-hole anchor: centered [0.5, 0.5] on full-sphere sprite, [0.21, 0.37] on Hub plate
  const bhLocalNormX = usingToFull ? 0.5 : bhRestNormX;
  const bhLocalNormY = usingToFull ? 0.5 : bhRestNormY;
  const craftImg = useImage(reducedMotion ? null : TRANSIT_SPRITES.scout_craft);
  const ringImg = useImage(reducedMotion ? null : TRANSIT_SPRITES.boost_ring);
  const beaconImg = useImage(reducedMotion ? null : TRANSIT_SPRITES.arrival_beacon);
  const coinImg = useImage(reducedMotion ? null : TRANSIT_SPRITES.coin);
  const orbImg = useImage(reducedMotion ? null : TRANSIT_SPRITES.booster_orb);
  const asteroidImg = useImage(reducedMotion ? null : TRANSIT_SPRITES.asteroid_shard);
  const wispImg = useImage(reducedMotion ? null : TRANSIT_SPRITES.cloud_wisp);

  // Mutable simulation refs (zero React churn inside physics tick!)
  const elapsedRef = useRef(0);
  const appActiveRef = useRef(AppState.currentState !== 'background');
  const finishedRef = useRef(false);
  const mountedRef = useRef(true);
  const steerTargetXRef = useRef(0);
  const craftXRef = useRef(0);
  const craftVelRef = useRef(0);
  const boostTimerRef = useRef(0);
  const boostPunchRef = useRef(0);
  const bumpTimerRef = useRef(0);
  const bumpPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const coinsRef = useRef(0);
  const coinPopTimerRef = useRef(0);
  const gotOrbRef = useRef(false);
  const speedRef = useRef(0.14);
  const starsRef = useRef<StarItem[]>(initStars());
  const dragDismissedAtRef = useRef<number | null>(null);
  const rngRef = useRef(makeRng(7123));
  const fxIdRef = useRef(1);
  const burstsRef = useRef<BurstEffect[]>([]);
  const floatTextsRef = useRef<FloatText[]>([]);
  // Suppress booster_orb on replays by converting it to a coin inside the replay_coin_cap!
  const spawnsRef = useRef<SpawnRuntime[]>(
    transit.spawns.map((s, id) =>
      isReplay && s.type === 'booster_orb'
        ? { ...s, type: 'coin', value: 15, id, collected: false, hit: false }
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
  const playedGravityRef = useRef(false);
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

  // Respect replay_coin_cap live during flight so HUD always matches banked total!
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

  const finalize = useCallback(
    (skipped: boolean) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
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
      requestAnimationFrame(() => {
        if (navigation.canGoBack()) {
          navigation.goBack();
        } else {
          navigation.replace('Home');
        }
      });
    },
    [completeTransit, navigation, transit]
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
    };
  }, []);

  // Reduced Motion: calm ~0.5s cross-fade directly to Sector 2 (still awards fallback coins!)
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

  // Main 16-second voyage simulation loop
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

        // Compute live black-hole screen position matching Layer 3 transform
        const appTNow = t < 3.0 ? 0 : Math.min(1, (t - 3.0) / 11.4);
        const appEaseNow = Math.min(1, Math.pow(Math.min(1, appTNow / 0.86), 1.25));
        const appScaleNow = usingToFull ? 0.24 + appEaseNow * 0.78 : 0.42 + appEaseNow * 0.58;
        const toDxNow = usingToFull ? 0 : -W * (1 - appScaleNow) * 0.5 - 6;
        const toDyNow = usingToFull
          ? -H * 0.14
          : (1 - appEaseNow) * H * 0.08;
        const bhCurX = W * 0.5 + toDxNow + (W * bhLocalNormX - W * 0.5) * appScaleNow;
        const bhCurY = H * 0.5 + toDyNow + (H * bhLocalNormY - H * 0.5) * appScaleNow;

        // One-shot phase cues
        if (t >= 1.0 && !playedIgniteRef.current) {
          playedIgniteRef.current = true;
          boostPunchRef.current = 0.65;
          pushBurst(W * 0.55, H * 0.74, '#7CEEFF', 110, true, 0.48);
          audioService.play('rocket', 0.68);
          audioService.hapticLight();
        }
        if (t >= gravStart && !playedGravityRef.current) {
          playedGravityRef.current = true;
          audioService.play('blackhole', 0.5);
          audioService.hapticMedium();
        }
        if (t >= arriveStart && !playedArriveRef.current) {
          playedArriveRef.current = true;
          pushBurst(bhCurX, bhCurY, '#F5C468', W * 0.48, true, 0.85);
          audioService.play('star', 0.65);
          audioService.hapticSuccess();
        }

        // Timers
        boostTimerRef.current = Math.max(0, boostTimerRef.current - rawDt);
        boostPunchRef.current = Math.max(0, boostPunchRef.current - rawDt * 2.1);
        bumpTimerRef.current = Math.max(0, bumpTimerRef.current - rawDt);
        coinPopTimerRef.current = Math.max(0, coinPopTimerRef.current - rawDt * 4.5);

        // Compute live speed_c curve across the 4 phases
        let targetSpeed = 0.08;
        if (t < 1.0) targetSpeed = 0.04;
        else if (t < undockEnd) targetSpeed = 0.1 + ((t - 1.0) / 1.0) * 0.25;
        else if (t < cruiseEnd) targetSpeed = 0.35;
        else if (t < gravEnd) targetSpeed = 0.39;
        else {
          const p = Math.min(1, (t - arriveStart) / Math.max(0.1, arriveEnd - arriveStart));
          targetSpeed = 0.39 * (1 - p) + 0.02 * p;
        }
        if (boostTimerRef.current > 0) targetSpeed += 0.14;
        if (bumpTimerRef.current > 0) targetSpeed *= 0.6;
        speedRef.current += (targetSpeed - speedRef.current) * Math.min(1, rawDt * 7.2);

        // Craft steering (gentle inward gravity pull in Phase 3, smooth autopilot in Phase 4)
        let desiredX = steerTargetXRef.current;
        if (t >= gravStart && t < arriveStart) {
          desiredX += (-0.06 - desiredX) * 0.26 * rawDt * 3;
          steerTargetXRef.current += (-0.06 - steerTargetXRef.current) * rawDt * 0.28;
        } else if (t >= arriveStart) {
          desiredX = 0;
          steerTargetXRef.current = 0;
        }
        const prevX = craftXRef.current;
        craftXRef.current += (desiredX - craftXRef.current) * Math.min(1, rawDt * 8.8);
        craftVelRef.current = (craftXRef.current - prevX) / rawDt;

        // Advance 3D Z-depth starfield
        const starSpeed = 0.34 + speedRef.current * 2.8 + (boostTimerRef.current > 0 ? 1.1 : 0);
        const stars = starsRef.current;
        const inGravity = t >= gravStart && t < arriveEnd;
        for (let i = 0; i < stars.length; i++) {
          const st = stars[i];
          st.prevZ = st.z + starSpeed * st.speedMul * rawDt * (boostTimerRef.current > 0 ? 4.8 : 3.7);
          st.z -= starSpeed * st.speedMul * rawDt;
          if (inGravity) {
            st.angle += rawDt * (1.25 + 1.5 * (1 - Math.min(1, st.z)));
            st.orbitR = Math.max(0.08, st.orbitR - rawDt * 0.13);
          }
          if (st.z <= 0.055) {
            st.angle = rng() * Math.PI * 2;
            st.rad = 0.12 + Math.pow(rng(), 0.7) * 1.2;
            st.z = 1.45 + rng() * 0.65;
            st.prevZ = st.z + 0.06;
            st.orbitR = 0.22 + rng() * 0.85;
          }
        }

        // Advance foreground cloud wisps
        if (t >= 1.0 && t < arriveStart + 0.8) {
          for (const wi of wispsRef.current) {
            if (!wi.active) {
              wi.cooldown -= rawDt;
              if (wi.cooldown <= 0) {
                const fromLeft = rng() < 0.5;
                const upper = rng() < 0.45;
                wi.active = true;
                wi.x = fromLeft ? -W * 0.48 : W * 1.08;
                wi.y = upper ? H * (0.1 + rng() * 0.2) : H * (0.64 + rng() * 0.24);
                wi.vx = (fromLeft ? 1 : -1) * (260 + rng() * 170);
                wi.vy = (rng() - 0.5) * 44;
                wi.scale = 0.75 + rng() * 0.5;
                wi.alpha = 0.2 + rng() * 0.14;
                wi.flip = fromLeft;
              }
            } else {
              wi.x += wi.vx * rawDt;
              wi.y += wi.vy * rawDt;
              if (wi.x < -W * 0.75 || wi.x > W * 1.45) {
                wi.active = false;
                wi.cooldown = 1.2 + rng() * 1.0;
              }
            }
          }
        }

        burstsRef.current = burstsRef.current.filter((b) => t - b.t0 < b.duration);
        floatTextsRef.current = floatTextsRef.current.filter((ft) => t - ft.t0 < ft.duration);

        // Collision checks at exact projected screen coordinates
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
              pushBurst(bhCurX, bhCurY, '#FFD27D', W * (0.42 + 0.1 * appScaleNow), true, 0.75);
              pushFloat(
                bhCurX,
                Math.max(120, bhCurY - 24),
                gained > 0 ? `WARP GATE +${gained}` : 'WARP GATE • MAX',
                '#FFE49C',
                1.0
              );
              audioService.play('star', 0.7);
              audioService.hapticMedium();
            } else if (sp.type === 'boost_ring' && distNorm < 0.25) {
              sp.collected = true;
              boostTimerRef.current = 1.7;
              boostPunchRef.current = 1.0;
              const { gained } = addCoins(sp.value);
              coinPopTimerRef.current = 1;
              pushBurst(craftPxX, craftPxY - 24, '#7CEEFF', W * 0.55, true, 0.62);
              pushFloat(
                craftPxX,
                craftPxY - 68,
                gained > 0 ? `BOOST! +${gained}` : 'BOOST! MAX',
                '#8CEEFF',
                0.95
              );
              audioService.play('booster', 0.8);
              audioService.hapticMedium();
            } else if (sp.type === 'coin' && distNorm < 0.2) {
              sp.collected = true;
              const { gained } = addCoins(sp.value);
              coinPopTimerRef.current = 1;
              pushBurst(spPxX, spPxY, '#FFD86B', 44, false, 0.34);
              pushFloat(
                spPxX,
                spPxY - 22,
                gained > 0 ? `+${gained}` : 'MAX',
                '#FFE49C',
                0.7
              );
              audioService.play('star', 0.42);
              audioService.hapticLight();
            } else if (sp.type === 'booster_orb' && distNorm < 0.22) {
              sp.collected = true;
              gotOrbRef.current = true;
              pushBurst(spPxX, spPxY, '#7CF5FF', 96, true, 0.56);
              pushFloat(
                spPxX,
                spPxY - 38,
                isReplay ? 'ION ORB' : '+1 ION THRUSTER!',
                '#A6F8FF',
                1.05
              );
              audioService.play('win', 0.6);
              audioService.hapticSuccess();
            } else if (sp.type === 'asteroid_shard' && distNorm < 0.14 && dtHit <= 0.08) {
              sp.hit = true;
              bumpTimerRef.current = 0.55;
              bumpPosRef.current = { x: craftPxX, y: craftPxY - 14 };
              pushBurst(craftPxX, craftPxY - 14, '#FFA45B', 62, false, 0.42);
              pushFloat(craftPxX, craftPxY - 62, 'GRAZE!', '#FFB87A', 0.75);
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
  }, [reducedMotion, transit, W, H, finalize, isReplay, pushBurst, pushFloat, addCoins, bhLocalNormX, bhLocalNormY, usingToFull]);

  // Tighter steering bounds so BOTH solar wings stay inside viewport on hard left/right drags!
  const craftSize = Math.min(W * 0.6, 256);
  const wingHalfNorm = (craftSize * 0.45) / Math.max(1, W);
  const maxSteerNorm = Math.max(0.14, Math.min(0.24, 0.5 - wingHalfNorm - 0.02));

  // Smooth one-thumb horizontal drag steering across the entire screen
  const panBaseRef = useRef(0);
  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          panBaseRef.current = steerTargetXRef.current;
        },
        onPanResponderMove: (_, gs) => {
          if (elapsedRef.current >= transit.phases.arrive_s2[0]) return;
          if (dragDismissedAtRef.current === null && Math.abs(gs.dx) > 6) {
            dragDismissedAtRef.current = elapsedRef.current;
          }
          const next = panBaseRef.current + gs.dx / Math.max(220, W * 0.78);
          steerTargetXRef.current = Math.max(-maxSteerNorm, Math.min(maxSteerNorm, next));
        },
      }),
    [W, maxSteerNorm, transit.phases.arrive_s2]
  );

  // Current render snapshot
  const t = elapsedRef.current;
  const progressFrac = Math.min(1, t / transit.duration_s);
  const [gravStart, gravEnd] = transit.phases.gravity_bend;
  const [arriveStart, arriveEnd] = transit.phases.arrive_s2;
  const isUndockingBridge = t < 1.0 && !reducedMotion;
  const isGravityPhase = t >= gravStart && t < arriveStart;
  const isArrivingPhase = t >= arriveStart;
  const isBoosting = boostTimerRef.current > 0;
  const speed = speedRef.current;

  // Replay coin cap live HUD status
  const displayedCoins = isReplay ? Math.min(transit.replay_coin_cap, coinsRef.current) : coinsRef.current;
  const atReplayCap = isReplay && coinsRef.current >= transit.replay_coin_cap;

  // Smooth Scout Craft entry over t = 0.85..1.65 (no abrupt pop!)
  const craftEnterT = Math.max(0, Math.min(1, (t - 0.85) / 0.8));
  const craftEnterEase = 1 - Math.pow(1 - craftEnterT, 3);
  const craftScale = 0.56 + craftEnterEase * 0.44;
  const craftEnterAlpha = craftEnterT;

  // Dynamic chase-camera feel with exact ±18° banking!
  const bankDeg = Math.max(-18, Math.min(18, craftVelRef.current * 26));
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
  const fovZoom = isUndockingBridge ? 1 : 1 + Math.max(0, speed - 0.12) * 0.1 + boostPunchRef.current * 0.045;

  // Layer 2: Receding S1 Saturn backdrop (full-sphere sprite recedes centered smoothly with zero crop!)
  const recT = Math.min(1, Math.max(0, (t - 0.9) / 8.8));
  const recScale = isUndockingBridge ? 1.0 + t * 0.16 : 1.0 - recT * (usingFromFull ? 0.62 : 0.44);
  const recX = isUndockingBridge || usingFromFull ? 0 : -W * (1 - recScale) * 0.5 - 6;
  const recY = isUndockingBridge ? 0 : recT * H * 0.34;
  const recAlpha = isUndockingBridge ? 1 : Math.max(0, 1 - Math.pow(recT, 1.45));
  const recUseMask = !isUndockingBridge && !usingFromFull;

  // Layer 3: Approaching S2 Black Hole backdrop
  // Full-sphere Gargantua grows cleanly centered at horizon [0.50, 0.36] before cross-fading into S2 Hub!
  const appT = t < 3.0 ? 0 : Math.min(1, (t - 3.0) / 11.4);
  const appEase = Math.min(1, Math.pow(Math.min(1, appT / 0.86), 1.25));
  const appScale = usingToFull ? 0.24 + appEase * 0.78 : 0.42 + appEase * 0.58;
  const appAlpha = t < 3.0 ? 0 : Math.min(1, appT * 1.55);
  const appFullBleedAlpha = appT < 0.78 ? 0 : Math.min(1, (appT - 0.78) / 0.22);

  // Exact live black-hole screen position for BOTH approaching sprite & Arrival Beacon!
  const bhLocalX = W * bhLocalNormX;
  const bhLocalY = H * bhLocalNormY;
  const toImgTranslateX = usingToFull ? 0 : -W * (1 - appScale) * 0.5 - 6;
  const toImgTranslateY = usingToFull
    ? -H * 0.14
    : (1 - appEase) * H * 0.08;
  const bhScreenX = W * 0.5 + toImgTranslateX + (bhLocalX - W * 0.5) * appScale;
  const bhScreenY = H * 0.5 + toImgTranslateY + (bhLocalY - H * 0.5) * appScale;

  // Soft warm-amber arrival bloom peaking <= 0.28 (~250ms in / ~250ms out — ZERO white flash!)
  const arrivalBloomDt = t - arriveStart;
  const arrivalAmberBloom =
    arrivalBloomDt >= 0 && arrivalBloomDt <= 0.5
      ? Math.sin((arrivalBloomDt / 0.5) * Math.PI) * 0.28
      : 0;

  // Phase 4 arrival cross-reveal of restored Sector 2 station
  const s2StationAlpha = isArrivingPhase
    ? Math.min(1, (t - arriveStart) / Math.max(0.1, (arriveEnd - arriveStart) * 0.72))
    : 0;

  // Warp-speed 3D starfield (tapered fading tails, curving around live bhScreenX/bhScreenY in Phase 3!)
  const bendAmt = isGravityPhase
    ? Math.min(1, (t - gravStart) / 0.95)
    : isArrivingPhase
    ? Math.max(0, 1 - (t - arriveStart) / 1.4)
    : 0;

  const starPaths = useMemo(() => {
    const whiteTail: string[] = [];
    const whiteTip: string[] = [];
    const cyanTail: string[] = [];
    const cyanTip: string[] = [];
    const amberTail: string[] = [];
    const amberTip: string[] = [];

    const horizonX = W * 0.5 + camPanX * 0.4;
    const horizonY = H * 0.38;
    const cx = horizonX + (bhScreenX - horizonX) * bendAmt;
    const cy = horizonY + (bhScreenY - horizonY) * bendAmt;
    const proj = Math.max(W, H) * (isBoosting ? 0.72 : 0.62);

    for (let i = 0; i < starsRef.current.length; i++) {
      const st = starsRef.current[i];
      if (bendAmt > 0.16) {
        const rPx = st.orbitR * W * 0.88;
        const arcSpan = (0.2 + 0.36 * bendAmt) * (0.7 + st.speedMul * 0.45);
        const a0 = st.angle - arcSpan;
        const aMid = st.angle - arcSpan * 0.5;
        const a1 = st.angle;
        const x0 = cx + Math.cos(a0) * rPx;
        const y0 = cy + Math.sin(a0) * rPx * 0.88;
        const xm = cx + Math.cos(aMid) * rPx * 0.96;
        const ym = cy + Math.sin(aMid) * rPx * 0.85;
        const x1 = cx + Math.cos(a1) * rPx * 0.92;
        const y1 = cy + Math.sin(a1) * rPx * 0.81;
        if (x1 < -60 || x1 > W + 60 || y1 < -60 || y1 > H + 60) continue;
        const tail = `M ${x0.toFixed(1)} ${y0.toFixed(1)} L ${xm.toFixed(1)} ${ym.toFixed(1)}`;
        const tip = `M ${xm.toFixed(1)} ${ym.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)}`;
        if (st.tint !== 2) {
          amberTail.push(tail);
          amberTip.push(tip);
        } else {
          whiteTail.push(tail);
          whiteTip.push(tip);
        }
      } else {
        const z1 = Math.max(0.055, st.z);
        const z0 = Math.max(z1 + 0.03, st.prevZ);
        const zMid = (z0 + z1) * 0.5;
        const sx1 = cx + (Math.cos(st.angle) * st.rad / z1) * proj;
        const sy1 = cy + (Math.sin(st.angle) * st.rad / z1) * proj;
        const sxm = cx + (Math.cos(st.angle) * st.rad / zMid) * proj;
        const sym = cy + (Math.sin(st.angle) * st.rad / zMid) * proj;
        const sx0 = cx + (Math.cos(st.angle) * st.rad / z0) * proj;
        const sy0 = cy + (Math.sin(st.angle) * st.rad / z0) * proj;
        if (sx1 < -60 || sx1 > W + 60 || sy1 < -60 || sy1 > H + 60) continue;
        const tail = `M ${sx0.toFixed(1)} ${sy0.toFixed(1)} L ${sxm.toFixed(1)} ${sym.toFixed(1)}`;
        const tip = `M ${sxm.toFixed(1)} ${sym.toFixed(1)} L ${sx1.toFixed(1)} ${sy1.toFixed(1)}`;
        if (st.tint === 1 || isBoosting) {
          cyanTail.push(tail);
          cyanTip.push(tip);
        } else {
          whiteTail.push(tail);
          whiteTip.push(tip);
        }
      }
    }

    const mk = (arr: string[]) => (arr.length ? Skia.Path.MakeFromSVGString(arr.join(' ')) : null);
    return {
      whiteTail: mk(whiteTail),
      whiteTip: mk(whiteTip),
      cyanTail: mk(cyanTail),
      cyanTip: mk(cyanTip),
      amberTail: mk(amberTail),
      amberTip: mk(amberTip),
    };
  }, [t, W, H, camPanX, bhScreenX, bhScreenY, bendAmt, isBoosting]);

  // Visible 3D depth-sorted track entities (far -> near)
  const visibleSpawns = spawnsRef.current
    .map((sp) => ({ sp, dt: sp.t_hit - t }))
    .filter(({ sp, dt }) => !sp.collected && !sp.hit && dt > -0.18 && dt < 2.8)
    .sort((a, b) => b.dt - a.dt);

  // Scout craft geometry + TRUE angled thrust vector seated INSIDE nozzle openings (40° down-right)
  const hoverBobY = Math.sin(t * 3.4) * 5.0;
  const craftCx = W * (0.5 + craftXRef.current) + bumpShakeX + engineVibX;
  const craftCy = H * 0.72 + hoverBobY + (isBoosting ? -11 : 0) + bumpShakeY + engineVibY;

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

  const plumeLen = 40 + speed * 195 + (isBoosting ? 72 : 0);
  const plumeWidth = 10 + speed * 13 + (isBoosting ? 6 : 0);
  const plumeFlicker = 0.86 + 0.14 * Math.sin(t * 48) + 0.06 * Math.cos(t * 89);

  const canSkip = t >= 0.5;
  const undockBadgeOpacity = t < 0.18 ? t / 0.18 : t > 1.35 ? Math.max(0, 1 - (t - 1.35) / 0.35) : 1;

  // Soft feather mask for Hub cropped plates (keeps left cropped limb clean off-edge, feathers right/top/bottom!)
  const renderPlanetMask = (isLeftPinned: boolean) => (
    <Group>
      <Rect x={0} y={0} width={W} height={H}>
        <LinearGradient
          start={vec(0, 0)}
          end={vec(W, 0)}
          colors={
            isLeftPinned
              ? ['#FFFFFF', '#FFFFFF', 'rgba(255,255,255,0.45)', '#000000']
              : ['#000000', '#FFFFFF', '#FFFFFF', '#000000']
          }
          positions={isLeftPinned ? [0, 0.52, 0.78, 0.98] : [0, 0.16, 0.84, 1]}
        />
      </Rect>
      <Rect x={0} y={0} width={W} height={H} blendMode="multiply">
        <LinearGradient
          start={vec(0, 0)}
          end={vec(0, H)}
          colors={['#000000', '#FFFFFF', '#FFFFFF', '#000000']}
          positions={[0, 0.18, 0.8, 1]}
        />
      </Rect>
    </Group>
  );

  // Subtle top HUD attenuation mask so stars gently dim behind the S1->S2 route bar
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
        {toAssets.layer3Restored ? (
          <Image
            source={toAssets.layer3Restored}
            style={[StyleSheet.absoluteFill, { width: W, height: H, opacity: reducedFade }]}
            resizeMode="contain"
          />
        ) : null}
        <SafeAreaView style={styles.centerBadgeWrap} edges={['top', 'bottom']}>
          <Text style={styles.arrivalBadgeText}>{transit.target_label}</Text>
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
      {/* Full edge-to-edge Sky Transit Skia Canvas */}
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        {/* 1. Full-bleed continuous deep-space backdrop + ambient nebula + background stars */}
        <Rect x={0} y={0} width={W} height={H}>
          <LinearGradient
            start={vec(0, 0)}
            end={vec(W, H)}
            colors={['#030612', '#081228', '#0A0D1E', '#050814']}
            positions={[0, 0.35, 0.72, 1]}
          />
        </Rect>
        <Circle
          cx={W * 0.24 + Math.sin(t * 0.4) * 24}
          cy={H * 0.28 + Math.cos(t * 0.3) * 16}
          r={W * 0.78}
          opacity={0.28}
        >
          <RadialGradient
            c={vec(W * 0.24 + Math.sin(t * 0.4) * 24, H * 0.28 + Math.cos(t * 0.3) * 16)}
            r={W * 0.78}
            colors={[isGravityPhase ? '#5E3814' : '#163D6E', 'rgba(8,14,32,0)']}
          />
        </Circle>
        <Circle
          cx={W * 0.8 - Math.sin(t * 0.35) * 20}
          cy={H * 0.7}
          r={W * 0.7}
          opacity={0.24}
        >
          <RadialGradient
            c={vec(W * 0.8 - Math.sin(t * 0.35) * 20, H * 0.7)}
            r={W * 0.7}
            colors={['#2C1E58', 'rgba(6,10,24,0)']}
          />
        </Circle>
        {/* Continuous ambient deep-space starfield covering 100% viewport */}
        <Group>
          {BG_DOTS.map((d, i) => (
            <Circle
              key={`bgd_${i}`}
              cx={d.x * W}
              cy={d.y * H}
              r={d.r}
              color={d.tint}
              opacity={d.alpha * (0.65 + 0.35 * Math.sin(t * 1.8 + d.phase))}
            />
          ))}
        </Group>

        {/* Camera dynamic FOV zoom & steering counter-pan */}
        <Group
          transform={[
            { translateX: W / 2 + camPanX + bumpShakeX * 0.5 },
            { translateY: H * 0.42 + bumpShakeY * 0.5 },
            { scale: fovZoom },
            { translateX: -W / 2 },
            { translateY: -H * 0.42 },
          ]}
        >
          {/* 2. Receding S1 Saturn backdrop (Hub plate during undock bridge, full-sphere Saturn after!) */}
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
                <SkiaImage image={fromStationImg} x={0} y={0} width={W} height={H} fit="contain" />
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
              {recUseMask ? (
                <Mask mode="luminance" mask={renderPlanetMask(true)}>
                  <SkiaImage image={fromBgImg} x={0} y={0} width={W} height={H} fit="cover" />
                </Mask>
              ) : (
                <SkiaImage
                  image={fromBgImg}
                  x={0}
                  y={0}
                  width={W}
                  height={H}
                  fit={usingFromFull ? 'contain' : 'cover'}
                />
              )}
            </Group>
          )}

          {/* 3. Approaching S2 Black Hole (full-sphere Gargantua centered cleanly -> fades into Hub plate!) */}
          {toBgImg && appAlpha > 0.01 && appFullBleedAlpha < 0.99 && (
            <Group
              opacity={appAlpha * (1 - appFullBleedAlpha)}
              transform={[
                { translateX: W / 2 + toImgTranslateX },
                { translateY: H / 2 + toImgTranslateY },
                { scale: appScale },
                { translateX: -W / 2 },
                { translateY: -H / 2 },
              ]}
            >
              {usingToFull ? (
                <SkiaImage image={toBgImg} x={0} y={0} width={W} height={H} fit="contain" />
              ) : (
                <Mask mode="luminance" mask={renderPlanetMask(true)}>
                  <SkiaImage image={toBgImg} x={0} y={0} width={W} height={H} fit="cover" />
                </Mask>
              )}
            </Group>
          )}
          {toHubBgImg && appFullBleedAlpha > 0.01 && (
            <SkiaImage
              image={toHubBgImg}
              x={0}
              y={0}
              width={W}
              height={H}
              fit="cover"
              opacity={appFullBleedAlpha}
            />
          )}

          {/* 4. Tapered 3D warp-speed starfield (soft tail -> bright tip, attenuated under top HUD!) */}
          {!isUndockingBridge && (
            <Mask mode="luminance" mask={renderStarHudMask()}>
              <Group>
                {starPaths.whiteTail && (
                  <Path
                    path={starPaths.whiteTail}
                    style="stroke"
                    strokeCap="round"
                    strokeWidth={1.1}
                    color="#FFFFFF"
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
                    color="#FFFFFF"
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
                    color="#48D4FF"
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
                      strokeWidth={isBoosting ? 5.8 : 4.0}
                      color="#48D4FF"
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
                {starPaths.amberTail && (
                  <Path
                    path={starPaths.amberTail}
                    style="stroke"
                    strokeCap="round"
                    strokeWidth={2.0}
                    color="#FFA940"
                    blendMode="plus"
                    opacity={0.22}
                  />
                )}
                {starPaths.amberTip && (
                  <Group>
                    <Path
                      path={starPaths.amberTip}
                      style="stroke"
                      strokeCap="round"
                      strokeWidth={6.0}
                      color="#FFA940"
                      blendMode="plus"
                      opacity={0.34}
                    />
                    <Path
                      path={starPaths.amberTip}
                      style="stroke"
                      strokeCap="round"
                      strokeWidth={2.5}
                      color="#FFF0C2"
                      blendMode="plus"
                      opacity={0.94}
                    />
                  </Group>
                )}
              </Group>
            </Mask>
          )}

          {/* 5. Depth-sorted 3D track entities (arrival_beacon locked squarely around live black hole!) */}
          {!isUndockingBridge &&
            visibleSpawns.map(({ sp, dt }) => {
              const z = Math.max(0.45, 1.0 + dt * 1.15);
              const proj = 1 / z;
              const isBeacon = sp.type === 'arrival_beacon';
              const px = isBeacon ? bhScreenX : W * (0.5 + sp.lane * proj);
              const py = isBeacon
                ? bhScreenY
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
                  ? (t * 18) % 360
                  : 0;
              const op = Math.min(1, Math.max(0, (2.8 - dt) / 0.55));
              const pulse = 0.85 + 0.15 * Math.sin(t * 7 + sp.id);
              const haloColor =
                sp.type === 'boost_ring'
                  ? '#5EE8FF'
                  : sp.type === 'booster_orb'
                  ? '#7AF5FF'
                  : isBeacon
                  ? '#FFC46B'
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
                  <SkiaImage image={img} x={-sz / 2} y={-sz / 2} width={sz} height={sz} fit="contain" />
                </Group>
              );
            })}

          {/* Phase 4 cross-reveal of restored Sector 2 station */}
          {toStationImg && s2StationAlpha > 0.01 && (
            <Group opacity={s2StationAlpha}>
              <SkiaImage image={toStationImg} x={0} y={0} width={W} height={H} fit="contain" />
            </Group>
          )}
        </Group>

        {/* 6. Player Transit Scout Craft (smooth fade/scale-in from ~0.85s) + angled twin plasma plumes */}
        {craftEnterAlpha > 0.01 && craftImg && (
          <Group
            opacity={
              craftEnterAlpha * (isArrivingPhase ? Math.max(0, 1 - s2StationAlpha * 0.88) : 1)
            }
            transform={[
              { translateX: craftCx },
              { translateY: craftCy },
              { rotate: (bankDeg * Math.PI) / 180 },
              { scale: craftScale },
            ]}
          >
            {/* Subtle wingtip ion vapor contrails streaming along true thrust axis */}
            {[WINGTIP_LEFT, WINGTIP_RIGHT].map(([wx, wy], wi) => {
              const sx = -craftSize / 2 + wx * craftSize;
              const sy = -craftSize / 2 + wy * craftSize;
              const trailLen = 36 + speed * 145 + (isBoosting ? 45 : 0);
              return (
                <Path
                  key={`wt_${wi}`}
                  path={Skia.Path.MakeFromSVGString(
                    `M ${sx.toFixed(1)} ${sy.toFixed(1)} L ${(sx + dirX * trailLen).toFixed(1)} ${(sy + dirY * trailLen).toFixed(1)}`
                  )!}
                  style="stroke"
                  strokeCap="round"
                  strokeWidth={isBoosting ? 3.0 : 1.8}
                  blendMode="plus"
                  opacity={isBoosting ? 0.5 : 0.24}
                >
                  <LinearGradient
                    start={vec(sx, sy)}
                    end={vec(sx + dirX * trailLen, sy + dirY * trailLen)}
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
            />

            {/* Twin layered additive plumes seated directly INSIDE both nozzle rims */}
            {[
              { x: leftNzX, y: leftNzY },
              { x: rightNzX, y: rightNzY },
            ].map((nz, idx) => {
              const curLen = plumeLen * plumeFlicker * (idx === 1 ? 0.94 : 1.0);
              const outerPath = makeFlamePath(nz.x, nz.y, curLen, plumeWidth);
              const corePath = makeFlamePath(nz.x, nz.y, curLen * 0.62, plumeWidth * 0.48);
              return (
                <Group key={`nz_${idx}`}>
                  <Circle
                    cx={nz.x + dirX * 10}
                    cy={nz.y + dirY * 10}
                    r={Math.max(18, 22 + speed * 28 + (isBoosting ? 12 : 0)) * plumeFlicker}
                    color="#38D8FF"
                    blendMode="plus"
                    opacity={0.5 * plumeFlicker}
                  >
                    <BlurMask blur={18} style="normal" />
                  </Circle>

                  <Path path={outerPath} blendMode="plus" opacity={0.86 * plumeFlicker}>
                    <LinearGradient
                      start={vec(nz.x, nz.y)}
                      end={vec(nz.x + dirX * curLen, nz.y + dirY * curLen)}
                      colors={['#8CEEFF', '#2BB4FF', 'rgba(16,80,220,0)']}
                      positions={[0, 0.42, 1]}
                    />
                  </Path>

                  <Path path={corePath} blendMode="plus" opacity={0.96}>
                    <LinearGradient
                      start={vec(nz.x, nz.y)}
                      end={vec(nz.x + dirX * curLen * 0.62, nz.y + dirY * curLen * 0.62)}
                      colors={['#FFFFFF', '#C8FAFF', 'rgba(124,230,255,0)']}
                      positions={[0, 0.45, 1]}
                    />
                  </Path>

                  <Circle
                    cx={nz.x}
                    cy={nz.y}
                    r={(8 + speed * 8.5 + (isBoosting ? 4 : 0)) * plumeFlicker}
                    color="#FFFFFF"
                    blendMode="plus"
                    opacity={0.95}
                  />

                  {[0, 1, 2, 3].map((sp) => {
                    const cyc = (t * (3.2 + speed * 5.2) + sp * 0.25 + idx * 0.17) % 1;
                    const dist = cyc * (curLen + 38);
                    const jit = Math.sin(cyc * 14 + sp * 2) * (2.5 + cyc * 4);
                    return (
                      <Circle
                        key={`spk_${idx}_${sp}`}
                        cx={nz.x + dirX * dist + perpX * jit}
                        cy={nz.y + dirY * dist + perpY * jit}
                        r={Math.max(1.2, 3.6 - cyc * 2.4)}
                        color={sp % 2 === 0 ? '#FFFFFF' : '#70E8FF'}
                        blendMode="plus"
                        opacity={(1 - cyc) * 0.92}
                      />
                    );
                  })}
                </Group>
              );
            })}
          </Group>
        )}

        {/* Pickup shockwaves & sparkle bursts! */}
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
                  strokeWidth={Math.max(1.5, 9 * (1 - p))}
                  color={b.color}
                  blendMode="plus"
                  opacity={(1 - p) * 0.9}
                />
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

        {/* Asteroid graze spark burst */}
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
                  color={i % 2 === 0 ? '#FFD07A' : '#FFFFFF'}
                  blendMode="plus"
                  opacity={1 - p}
                />
              );
            })}
          </Group>
        )}

        {/* 7. Fast foreground translucent cloud wisps */}
        {wispImg &&
          wispsRef.current.map((wi, idx) =>
            wi.active ? (
              <Group
                key={`wi_${idx}`}
                opacity={wi.alpha}
                transform={[
                  { translateX: wi.x },
                  { translateY: wi.y },
                  { scaleX: wi.flip ? -wi.scale : wi.scale },
                  { scaleY: wi.scale },
                ]}
              >
                <SkiaImage image={wispImg} x={-165} y={-92} width={330} height={184} fit="contain" />
              </Group>
            ) : null
          )}

        {/* Crisp boost edge tunnel glow */}
        {isBoosting && (
          <Group>
            <Rect x={0} y={0} width={W * 0.16} height={H} opacity={Math.min(0.45, boostTimerRef.current * 0.3)}>
              <LinearGradient
                start={vec(0, 0)}
                end={vec(W * 0.16, 0)}
                colors={['#3EE4FF', 'rgba(62,228,255,0)']}
              />
            </Rect>
            <Rect x={W * 0.84} y={0} width={W * 0.16} height={H} opacity={Math.min(0.45, boostTimerRef.current * 0.3)}>
              <LinearGradient
                start={vec(W, 0)}
                end={vec(W * 0.84, 0)}
                colors={['#3EE4FF', 'rgba(62,228,255,0)']}
              />
            </Rect>
          </Group>
        )}

        {/* Soft warm-amber arrival bloom peaking <= 0.28 (~250ms in/out — ZERO white flash!) */}
        {arrivalAmberBloom > 0.005 && (
          <Rect x={0} y={0} width={W} height={H} color="#F5B84B" opacity={arrivalAmberBloom} />
        )}
        {isArrivingPhase && (
          <Circle
            cx={bhScreenX}
            cy={bhScreenY}
            r={W * (0.28 + s2StationAlpha * 0.56)}
            style="stroke"
            strokeWidth={Math.max(2, 10 * (1 - s2StationAlpha))}
            color="#F5C468"
            blendMode="plus"
            opacity={Math.max(0, (1 - s2StationAlpha) * 0.55)}
          >
            <BlurMask blur={8} style="normal" />
          </Circle>
        )}
      </Canvas>

      {/* Floating popup score/feedback texts */}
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

      {/* 8. Minimal smoked-glass HUD strictly inside Android API 36 safe areas */}
      <SafeAreaView style={styles.hudSafe} edges={['top', 'bottom']} pointerEvents="box-none">
        <View style={styles.topRow} pointerEvents="box-none">
          <View style={[styles.routeCard, isBoosting && styles.routeCardBoost]} pointerEvents="none">
            <View style={styles.routeMeta}>
              <Text style={styles.routeLabel}>{transit.route_label}</Text>
              <Text style={[styles.speedLabel, isBoosting && { color: '#FFFFFF', transform: [{ scale: 1.08 }] }]}>
                {speed.toFixed(2)}c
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

        {/* Contextual phase telemetry badges */}
        {t < 1.7 && (
          <View pointerEvents="none" style={[styles.phasePill, { opacity: undockBadgeOpacity }]}>
            <Text style={styles.phasePillText}>{transit.undock_badge}</Text>
          </View>
        )}

        {isGravityPhase && (
          <Animated.View
            pointerEvents="none"
            entering={ZoomIn.duration(180)}
            exiting={FadeOut.duration(200)}
            style={[styles.phasePill, styles.gravPill]}
          >
            <Text style={[styles.phasePillText, { color: '#FFE49C' }]}>{transit.gravity_badge}</Text>
          </Animated.View>
        )}

        {isArrivingPhase && (
          <Animated.View
            pointerEvents="none"
            entering={ZoomIn.duration(220)}
            style={[styles.phasePill, styles.arrivePill]}
          >
            <Text style={[styles.phasePillText, { color: '#FFE49C', fontSize: 13 }]}>
              {transit.target_label}
            </Text>
          </Animated.View>
        )}

        {gotOrbRef.current && !isReplay && t < arriveStart && (
          <Animated.View pointerEvents="none" entering={ZoomIn.duration(180)} style={styles.orbToast}>
            <Image
              source={TRANSIT_SPRITES.booster_orb}
              style={{ width: 20, height: 20 }}
              resizeMode="contain"
            />
            <Text style={styles.orbToastText}>+1 ION THRUSTER</Text>
          </Animated.View>
        )}

        {/* Fading bottom drag hint (dismisses quickly ~0.2s on first horizontal drag!) */}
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
              <Text style={styles.hintText}>DRAG TO STEER</Text>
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
    marginTop: 'auto',
    alignSelf: 'center',
    marginBottom: 20,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(8, 14, 26, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(124, 224, 255, 0.4)',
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
