import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AppState, AppStateStatus, StyleSheet } from 'react-native';
import { Canvas, Circle, Group, Path, Skia } from '@shopify/react-native-skia';
import { SPACEFLIGHT_CONFIG, SpaceflightMode } from '../../config/spaceflightConfig';

export interface DimRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Props {
  width: number;
  height: number;
  mode?: SpaceflightMode;
  jetAngleDeg?: number;
  starCount?: number;
  speedMultiplier?: number;
  vanishX?: number; // normalized 0..1
  vanishY?: number; // normalized 0..1
  tintPrimary?: string;
  tintSecondary?: string;
  accentEmber?: string;
  emberCount?: number;
  debrisIntervalS?: [number, number];
  showForegroundDebris?: boolean;
  attenuateHudBands?: boolean;
  dimRect?: DimRect | null; // dims streaks strictly inside 8x8 Match-3 board rect
  active: boolean;
  reducedMotion: boolean;
}

interface Star3D {
  x: number;
  y: number;
  z: number;
  prevZ: number;
  tier: 0 | 1 | 2; // 0 far, 1 mid, 2 bright close
  hue: 0 | 1 | 2; // 0 white, 1 primary tint, 2 secondary tint
  speedMul: number;
}

interface DebrisWisp {
  x: number;
  y: number;
  vx: number;
  vy: number;
  len: number;
  thickness: number;
  alpha: number;
  active: boolean;
  cooldown: number;
  color: string;
}

interface Ember3D {
  angle: number;
  phase: number;
  speed: number;
  size: number;
  swirl: number;
  alpha: number;
}

function makeRng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createStarPool(count: number, seed: number, radial = false): Star3D[] {
  const rand = makeRng(seed);
  const out: Star3D[] = [];
  for (let i = 0; i < count; i++) {
    const z = 0.16 + rand() * 1.5;
    let x: number;
    let y: number;
    if (radial) {
      // Uniform 360° angular distribution so forward-cruise streaks fan radially from the core
      const angle = rand() * Math.PI * 2;
      const rad = 0.14 + Math.pow(rand(), 0.72) * 1.12;
      x = Math.cos(angle) * rad;
      y = Math.sin(angle) * rad;
    } else {
      x = (rand() - 0.5) * 2.1;
      y = (rand() - 0.5) * 2.6;
    }
    out.push({
      x,
      y,
      z,
      prevZ: z + 0.04,
      tier: (i % 3) as 0 | 1 | 2,
      hue: (i % 3) as 0 | 1 | 2,
      speedMul: 0.78 + rand() * 0.55,
    });
  }
  return out;
}

function createEmberPool(count: number, seed: number): Ember3D[] {
  const rand = makeRng(seed);
  const out: Ember3D[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      angle: (Math.PI * 2 * i) / Math.max(1, count) + rand() * 0.3,
      phase: rand(),
      speed: 0.12 + rand() * 0.12,
      size: 2.2 + (i % 3) * 1.25,
      swirl: 1.8 + rand() * 1.4,
      alpha: 0.34 + rand() * 0.36,
    });
  }
  return out;
}

function inDimRect(x: number, y: number, rect: DimRect | null | undefined): boolean {
  if (!rect) return false;
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

/**
 * High-visibility 3D Z-depth perspective starfield rendered with batched Skia paths.
 * Produces unmistakable continuous spaceflight within 1 second (no gyroscope required):
 * - Projects (x, y, z) -> (cx + x / z, cy + y / z) with radial speed streaks (2px -> 28px)
 * - Supports outward hyperspace flight (Sectors 1 & 3, Match-3) and curved orbital inward flight (Sector 2)
 * - Optional fast foreground dust wisps / micrometeorites crossing screen edges every 2–4s
 * - Optional Match-3 dimRect keeps streaks bright in gutters and subtle (0.18 alpha) behind tiles
 */
export function Starfield3D({
  width,
  height,
  mode = 'outward',
  jetAngleDeg = 68,
  starCount = SPACEFLIGHT_CONFIG.STAR_COUNT,
  speedMultiplier = 1,
  vanishX = 0.5,
  vanishY = 0.5,
  tintPrimary = '#AEE8FF',
  tintSecondary = '#FFE0A3',
  accentEmber = '#F5B84B',
  emberCount = 0,
  debrisIntervalS,
  showForegroundDebris = true,
  attenuateHudBands = false,
  dimRect = null,
  active,
  reducedMotion,
}: Props) {
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [tick, setTick] = useState(0);

  const starsRef = useRef<Star3D[] | null>(null);
  const embersRef = useRef<Ember3D[] | null>(null);
  const debrisRef = useRef<DebrisWisp[] | null>(null);
  const clockRef = useRef(0);
  const rngRef = useRef(makeRng(9421));

  if (!starsRef.current || starsRef.current.length !== starCount) {
    starsRef.current = createStarPool(starCount, mode === 'orbital_inward' ? 5173 : 3319, mode === 'outward');
  }
  if (!embersRef.current || embersRef.current.length !== emberCount) {
    embersRef.current = emberCount > 0 ? createEmberPool(emberCount, 8117) : [];
  }
  if (!debrisRef.current) {
    debrisRef.current = [
      { x: 0, y: 0, vx: 0, vy: 0, len: 64, thickness: 1.8, alpha: 0.48, active: false, cooldown: 0.9, color: '#DCEBFF' },
      { x: 0, y: 0, vx: 0, vy: 0, len: 88, thickness: 2.3, alpha: 0.36, active: false, cooldown: 2.4, color: accentEmber },
    ];
  } else {
    debrisRef.current[1].color = accentEmber;
  }

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s: AppStateStatus) => {
      setAppActive(s === 'active');
    });
    return () => sub.remove();
  }, []);

  const running = active && appActive && !reducedMotion;

  useEffect(() => {
    if (!running || width <= 0 || height <= 0) return;

    let rafId = 0;
    let lastMs = Date.now();
    let frameAccum = 0;
    const baseSpeed = SPACEFLIGHT_CONFIG.STAR_SPEED * speedMultiplier;
    const streakMul = SPACEFLIGHT_CONFIG.STREAK_LENGTH;
    const rng = rngRef.current;

    const spawnDebris = (d: DebrisWisp) => {
      const fromLeft = rng() < 0.5;
      const onUpper = rng() < 0.55;
      d.x = fromLeft ? -110 : width + 110;
      d.y = onUpper ? height * (0.08 + rng() * 0.28) : height * (0.64 + rng() * 0.26);
      const speed = 340 + rng() * 260;
      d.vx = fromLeft ? speed : -speed;
      d.vy = (rng() - 0.35) * 95;
      d.len = 46 + rng() * 68;
      d.thickness = 1.4 + rng() * 1.4;
      d.alpha = 0.26 + rng() * 0.28;
      d.active = true;
    };

    const step = () => {
      const now = Date.now();
      const dt = Math.min(0.06, Math.max(0.008, (now - lastMs) / 1000));
      lastMs = now;
      clockRef.current += dt;

      const stars = starsRef.current!;
      for (let i = 0; i < stars.length; i++) {
        const st = stars[i];
        st.prevZ = st.z + baseSpeed * st.speedMul * dt * streakMul * 2.1;
        st.z -= baseSpeed * st.speedMul * dt;

        // Sector-specific ambient motion curve
        if (mode === 'orbital_inward') {
          st.x -= 0.14 * dt * (1.2 - Math.min(1, st.z * 0.5));
          st.y += 0.04 * dt * Math.sin(clockRef.current * 0.5 + i);
        } else if (mode === 'diagonal_jet_stream') {
          // Relativistic diagonal stream along jetAngleDeg (e.g. 68°)
          const jetRad = (jetAngleDeg * Math.PI) / 180;
          const jetSpeed = 0.28 * st.speedMul * dt;
          st.x += Math.cos(jetRad) * jetSpeed;
          st.y += Math.sin(jetRad) * jetSpeed;
        } else if (mode === 'orbital_ice_drift') {
          // Gentle icy ring tangential drift sweeping slowly around the ringed ice world
          st.x += 0.11 * st.speedMul * dt;
          st.y -= 0.03 * dt * Math.cos(clockRef.current * 0.45 + i * 0.7);
        } else if (mode === 'vortex_pull_warp') {
          // Inward vortex pull spiraling toward the quantum rift focus point
          const angle = Math.atan2(st.y, st.x);
          const pull = 0.26 * st.speedMul * dt;
          const swirl = 0.42 * st.speedMul * dt;
          st.x += (-Math.cos(angle) * pull - Math.sin(angle) * swirl);
          st.y += (-Math.sin(angle) * pull + Math.cos(angle) * swirl);
          st.z += baseSpeed * st.speedMul * dt * 0.35;
        } else if (mode === 'upward_ember_surge') {
          // Buoyant molten embers surging upward & slightly right from the magma world
          st.y -= 0.48 * st.speedMul * dt;
          st.x += (0.08 + 0.06 * Math.sin(clockRef.current * 1.4 + i)) * dt;
          st.z += baseSpeed * st.speedMul * dt * 0.55;
        }

        const halfW = width * 0.56;
        const projScale = Math.max(width, height) * 0.55;
        const sx = width * vanishX + (st.x / Math.max(0.05, st.z)) * projScale;
        const sy = height * vanishY + (st.y / Math.max(0.05, st.z)) * projScale;

        if (st.z <= 0.055 || sx < -halfW || sx > width + halfW || sy < -height * 0.45 || sy > height * 1.45) {
          if (mode === 'outward') {
            const angle = rng() * Math.PI * 2;
            const rad = 0.14 + Math.pow(rng(), 0.75) * 1.05;
            st.x = Math.cos(angle) * rad;
            st.y = Math.sin(angle) * rad;
          } else {
            st.x = (rng() - 0.5) * (mode === 'orbital_inward' ? 2.5 : 2.1);
            st.y = (rng() - 0.5) * 2.5;
          }
          st.z = 1.35 + rng() * 0.65;
          st.prevZ = st.z + 0.03;
        }
      }

      if (showForegroundDebris && debrisRef.current) {
        for (const d of debrisRef.current) {
          if (!d.active) {
            d.cooldown -= dt;
            if (d.cooldown <= 0) spawnDebris(d);
          } else {
            d.x += d.vx * dt;
            d.y += d.vy * dt;
            if (d.x < -160 || d.x > width + 160 || d.y < -120 || d.y > height + 120) {
              d.active = false;
              if (debrisIntervalS) {
                const [minS, maxS] = debrisIntervalS;
                d.cooldown = minS + rng() * Math.max(0.2, maxS - minS);
              } else {
                d.cooldown = SPACEFLIGHT_CONFIG.FOREGROUND_DEBRIS_RATE * (0.65 + rng() * 0.8);
              }
            }
          }
        }
      }

      // Throttle React canvas commit to ~30Hz for silky 60fps UI-thread feel on mid-range Android
      frameAccum += dt;
      if (frameAccum >= 0.032) {
        frameAccum = 0;
        setTick((t) => (t + 1) & 0xffff);
      }
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [running, width, height, mode, jetAngleDeg, speedMultiplier, vanishX, vanishY, showForegroundDebris, debrisIntervalS]);

  // Build batched SVG path strings for ultra-fast Skia draw calls
  const batch = useMemo(() => {
    const farWhite: string[] = [];
    const midPrimary: string[] = [];
    const nearWhite: string[] = [];
    const nearGold: string[] = [];
    const dimmed: string[] = [];
    const debrisCmds: Array<{ path: ReturnType<typeof Skia.Path.MakeFromSVGString>; alpha: number; width: number; color: string }> = [];

    const cx = width * vanishX;
    const cy = height * vanishY;
    const projScale = Math.max(width, height) * 0.55;
    const stars = starsRef.current ?? [];

    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      const z1 = Math.max(0.055, st.z);
      const z0 = Math.max(z1 + 0.015, st.prevZ);
      const x1 = cx + (st.x / z1) * projScale;
      const y1 = cy + (st.y / z1) * projScale;
      let x0 = cx + (st.x / z0) * projScale;
      let y0 = cy + (st.y / z0) * projScale;

      // Clamp streak length between short 2px dots (far) and crisp 28px speed streaks (near)
      const dx = x1 - x0;
      const dy = y1 - y0;
      const len = Math.hypot(dx, dy);
      const minLen = st.z > 1.1 ? 2.0 : 3.2;
      const maxLen = mode === 'upward_ember_surge' ? 18.0 : 28.0;
      if (len < minLen) {
        const ang =
          mode === 'diagonal_jet_stream'
            ? (jetAngleDeg * Math.PI) / 180
            : mode === 'upward_ember_surge'
            ? -Math.PI / 2 + 0.16
            : Math.atan2(y1 - cy, x1 - cx);
        x0 = x1 - Math.cos(ang) * minLen;
        y0 = y1 - Math.sin(ang) * minLen;
      } else if (len > maxLen) {
        const ratio = maxLen / len;
        x0 = x1 - dx * ratio;
        y0 = y1 - dy * ratio;
      }

      if (x1 < -30 || x1 > width + 30 || y1 < -30 || y1 > height + 30) continue;

      const seg = `M ${x0.toFixed(1)} ${y0.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)}`;
      const inHudBand = attenuateHudBands && (y1 < height * 0.15 || y1 > height * 0.80);
      if (inDimRect(x1, y1, dimRect) || inHudBand) {
        dimmed.push(seg);
      } else if (st.z > 1.0) {
        farWhite.push(seg);
      } else if (st.z > 0.55) {
        if (st.hue === 1) midPrimary.push(seg);
        else farWhite.push(seg);
      } else {
        if (st.hue === 2) nearGold.push(seg);
        else nearWhite.push(seg);
      }
    }

    if (showForegroundDebris && debrisRef.current) {
      for (const d of debrisRef.current) {
        if (!d.active) continue;
        const mag = Math.hypot(d.vx, d.vy) || 1;
        const tx = d.x - (d.vx / mag) * d.len;
        const ty = d.y - (d.vy / mag) * d.len;
        debrisCmds.push({
          path: Skia.Path.MakeFromSVGString(`M ${tx.toFixed(1)} ${ty.toFixed(1)} L ${d.x.toFixed(1)} ${d.y.toFixed(1)}`),
          alpha: d.alpha,
          width: d.thickness,
          color: d.color,
        });
      }
    }

    return {
      farWhite: farWhite.length ? Skia.Path.MakeFromSVGString(farWhite.join(' ')) : null,
      midPrimary: midPrimary.length ? Skia.Path.MakeFromSVGString(midPrimary.join(' ')) : null,
      nearWhite: nearWhite.length ? Skia.Path.MakeFromSVGString(nearWhite.join(' ')) : null,
      nearGold: nearGold.length ? Skia.Path.MakeFromSVGString(nearGold.join(' ')) : null,
      dimmed: dimmed.length ? Skia.Path.MakeFromSVGString(dimmed.join(' ')) : null,
      debrisCmds,
    };
  }, [tick, width, height, mode, jetAngleDeg, vanishX, vanishY, dimRect, showForegroundDebris, attenuateHudBands]);

  if (width <= 0 || height <= 0) return null;

  const embers = embersRef.current ?? [];
  const maxR = Math.hypot(width, height) * 0.72;
  const minR = Math.max(30, width * 0.08);
  const cx = width * vanishX;
  const cy = height * vanishY;

  return (
    <Canvas style={[StyleSheet.absoluteFill, { width, height }]} pointerEvents="none">
      {/* Subtle bright distant stars */}
      {batch.farWhite && (
        <Path
          path={batch.farWhite}
          style="stroke"
          strokeCap="round"
          strokeWidth={1.3}
          color="#E4F2FF"
          blendMode={mode === 'outward' ? 'plus' : 'srcOver'}
          opacity={SPACEFLIGHT_CONFIG.STAR_ALPHA_MIN + 0.14}
        />
      )}

      {/* Mid-distance tinted streaks */}
      {batch.midPrimary && (
        <Path
          path={batch.midPrimary}
          style="stroke"
          strokeCap="round"
          strokeWidth={1.75}
          color={tintPrimary}
          blendMode={mode === 'outward' ? 'plus' : 'srcOver'}
          opacity={0.72}
        />
      )}

      {/* Close racing streaks (bright & crisp) */}
      {batch.nearWhite && (
        <Path
          path={batch.nearWhite}
          style="stroke"
          strokeCap="round"
          strokeWidth={2.2}
          color="#FFFFFF"
          blendMode={mode === 'outward' ? 'plus' : 'srcOver'}
          opacity={SPACEFLIGHT_CONFIG.STAR_ALPHA_MAX}
        />
      )}
      {batch.nearGold && (
        <Path
          path={batch.nearGold}
          style="stroke"
          strokeCap="round"
          strokeWidth={2.0}
          color={tintSecondary}
          blendMode={mode === 'outward' ? 'plus' : 'srcOver'}
          opacity={0.82}
        />
      )}

      {/* Dimmed streaks inside Match-3 8x8 tile rectangle so tiles stay razor-sharp */}
      {batch.dimmed && (
        <Path
          path={batch.dimmed}
          style="stroke"
          strokeCap="round"
          strokeWidth={1.2}
          color="#D8EEFF"
          opacity={SPACEFLIGHT_CONFIG.STAR_ALPHA_BOARD_DIM}
        />
      )}

      {/* Sector-specific ambient embers / ionized wisps / rising molten ash */}
      {!reducedMotion && embers.length > 0 && (
        <Group>
          {embers.map((e, idx) => {
            const cycle = (e.phase + clockRef.current * e.speed) % 1;
            const fade = Math.sin(cycle * Math.PI);
            if (mode === 'upward_ember_surge') {
              // Molten amber-orange ash embers rising continuously upward across the frame
              const ex = width * ((e.phase * 1.7 + idx * 0.137) % 1) + Math.sin(clockRef.current * 1.4 + idx) * 22;
              const ey = height * (1.06 - cycle * 1.14);
              const color = idx % 3 === 0 ? '#FFD08A' : idx % 3 === 1 ? '#FF9A3C' : '#FF5722';
              return (
                <Circle
                  key={`em_${idx}`}
                  cx={ex}
                  cy={ey}
                  r={e.size * (0.7 + (1 - cycle) * 0.45)}
                  color={color}
                  opacity={e.alpha * fade * 1.05}
                />
              );
            }
            // Inward-spiraling wisps (Event Horizon amber / Quantum Rift blue-gold)
            const rNorm = 1 - Math.pow(cycle, 0.85);
            const r = minR + rNorm * (maxR - minR);
            const a = e.angle + cycle * e.swirl * (mode === 'vortex_pull_warp' ? 1.35 : 1.0);
            const wispColor =
              mode === 'vortex_pull_warp'
                ? idx % 2 === 0
                  ? tintPrimary
                  : tintSecondary
                : idx % 3 === 0
                ? '#FFE8B0'
                : accentEmber;
            return (
              <Circle
                key={`em_${idx}`}
                cx={cx + Math.cos(a) * r}
                cy={cy + Math.sin(a) * r}
                r={e.size * (0.65 + rNorm * 0.45)}
                color={wispColor}
                opacity={e.alpha * fade}
              />
            );
          })}
        </Group>
      )}

      {/* Fast foreground dust wisps / micrometeorite streaks crossing edges every 2–4s */}
      {!reducedMotion &&
        batch.debrisCmds.map((d, idx) =>
          d.path ? (
            <Path
              key={`db_${idx}`}
              path={d.path}
              style="stroke"
              strokeCap="round"
              strokeWidth={d.width}
              color={d.color}
              opacity={d.alpha}
            />
          ) : null
        )}
    </Canvas>
  );
}
