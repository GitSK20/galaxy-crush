import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  Image as SkiaImage,
  Path,
  Skia,
  useImage,
} from '@shopify/react-native-skia';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import {
  computeSectorApproachScale,
  getHubAssetsForSector,
  getSectorMotion,
  SectorConfig,
  SectorModuleConfig,
} from '../../data/sectors';
import { SECTOR_THRUSTERS, SPACEFLIGHT_CONFIG } from '../../config/spaceflightConfig';
import { useSpaceflightMotion } from '../../hooks/useSpaceflightMotion';
import { useHubPan } from '../../hooks/useHubPan';
import { Starfield3D } from '../Spaceflight/Starfield3D';
import { ThrusterExhaust } from '../Spaceflight/ThrusterExhaust';
import { audioService } from '../../services/audioService';
import { COLORS, RADII } from '../../theme';

const IMG_W = 1125;
const IMG_H = 2000;
const IMG_ASPECT = IMG_W / IMG_H;

interface Props {
  sector: SectorConfig;
  builtModuleIds: string[];
  nextModule: SectorModuleConfig | null;
  availableStars: number;
  unlockedLevel: number;
  buildingModuleId: string | null;
  buildProgress: number;
  reducedMotion: boolean;
  active: boolean;
  arrivalKey?: number;
  onBuildPress: (mod: SectorModuleConfig) => void;
}

interface Spark {
  angle: number;
  speed: number;
  size: number;
  gold: boolean;
}

const SPARK_POOL: Spark[] = Array.from({ length: 18 }, (_, i) => ({
  angle: (Math.PI * 2 * i) / 18 + (i % 3) * 0.14,
  speed: 44 + (i % 4) * 26,
  size: 2.2 + (i % 3) * 1.4,
  gold: i % 2 === 0,
}));

function buildContainTransform(viewW: number, viewH: number) {
  const viewAspect = viewW / Math.max(1, viewH);
  let drawW = viewW;
  let drawH = viewH;
  if (viewAspect > IMG_ASPECT) {
    drawH = viewH;
    drawW = viewH * IMG_ASPECT;
  } else {
    drawW = viewW;
    drawH = viewW / IMG_ASPECT;
  }
  return { drawW, drawH, offsetX: (viewW - drawW) / 2, offsetY: (viewH - drawH) / 2 };
}

function pointInPoly(px: number, py: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Split 4-layer 3D spaceflight viewport for Sector 2: Event Horizon.
 * Z-ORDER (bottom -> top):
 * 1. Opaque black hole & accretion disk backdrop (overscan 1.14x × approach scale)
 *    with continuous slow swirl/shimmer + rotating accretion glow
 * 2. 145-star 3D Z-depth racing orbital starfield + visible warm amber embers curving
 *    inward toward Gargantua (ABOVE backdrop so nothing blocks it!)
 * 3. Transparent titanium station (wireframe + masked restored + Containment Ring glow
 *    + flickering blue thruster burn fighting the gravity well) with continuous
 *    figure-8 orbital drift (±13px) + banking/roll (±2.1° / 7s) independent of gyro
 * 4. Sparse fast foreground streaks & micrometeorite dust wisps crossing edges
 * All HUD panels, buttons, and build chips stay completely locked steady.
 */
export function EventHorizonParallax({
  sector,
  builtModuleIds,
  nextModule,
  availableStars,
  unlockedLevel,
  buildingModuleId,
  buildProgress,
  reducedMotion,
  active,
  arrivalKey = 0,
  onBuildPress,
}: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const motion = getSectorMotion(sector);
  const assets = getHubAssetsForSector(sector.sector_id);
  const thrusters = SECTOR_THRUSTERS.event_horizon;

  const layer2Img = useImage(assets.layer2Bg ?? assets.fullRestored);
  const stationWireImg = useImage(assets.layer3Wireframe ?? assets.baseWireframe);
  const stationRestImg = useImage(assets.layer3Restored ?? assets.fullRestored);

  const { drawW, drawH, offsetX, offsetY } = useMemo(() => buildContainTransform(W, H), [W, H]);
  const approachScale = useMemo(
    () => computeSectorApproachScale(sector, unlockedLevel),
    [sector, unlockedLevel]
  );

  const { tiltX, tiltY, running } = useSpaceflightMotion(motion, active, reducedMotion);

  const [tooltipMod, setTooltipMod] = useState<SectorModuleConfig | null>(null);
  const [ringPulse, setRingPulse] = useState(0.5);
  const [arrivalProg, setArrivalProg] = useState(1);
  const [crossFadeOp, setCrossFadeOp] = useState(1);
  const tooltipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastArrivalKey = useRef(arrivalKey);

  // Continuous gyroscope-independent orbital drift & banking/roll (UI thread)
  const driftPhase = useSharedValue(0);
  const bankPhase = useSharedValue(0);
  const diskSpin = useSharedValue(0);
  const chipPulse = useSharedValue(0);

  useEffect(() => {
    if (!running) {
      driftPhase.value = 0;
      bankPhase.value = 0;
      diskSpin.value = 0;
      chipPulse.value = 0;
      return;
    }
    driftPhase.value = withRepeat(
      withTiming(1, { duration: 11000, easing: Easing.linear }),
      -1,
      false
    );
    bankPhase.value = withRepeat(
      withTiming(1, { duration: SPACEFLIGHT_CONFIG.STATION_BANK_PERIOD_SEC * 1000, easing: Easing.linear }),
      -1,
      false
    );
    diskSpin.value = withRepeat(
      withTiming(1, { duration: 22000, easing: Easing.linear }),
      -1,
      false
    );
    chipPulse.value = withRepeat(
      withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [running, driftPhase, bankPhase, diskSpin, chipPulse]);

  // Containment Ring glow pulse ticker
  useEffect(() => {
    if (!running) return;
    let rafId = 0;
    let last = 0;
    const startMs = Date.now();
    const tick = (now: number) => {
      if (now - last >= 60) {
        last = now;
        const t = (Date.now() - startMs) / 1000;
        setRingPulse(0.5 + 0.5 * Math.sin(t * 2.2));
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running]);

  // Curved lensing arc warp arrival (~0.62s) + low bass thump + single haptic tick
  useEffect(() => {
    if (arrivalKey === lastArrivalKey.current) return;
    lastArrivalKey.current = arrivalKey;

    if (reducedMotion) {
      setCrossFadeOp(0);
      const start = Date.now();
      let raf = 0;
      const step = () => {
        const p = Math.min(1, (Date.now() - start) / 400);
        setCrossFadeOp(p);
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      return () => cancelAnimationFrame(raf);
    }

    audioService.play('blackhole', 0.42);
    audioService.hapticLight();
    setArrivalProg(0);
    const start = Date.now();
    let raf = 0;
    const step = () => {
      const p = Math.min(1, (Date.now() - start) / 620);
      setArrivalProg(p);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [arrivalKey, reducedMotion]);

  useEffect(() => {
    return () => {
      if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
    };
  }, []);

  const bgShift = SPACEFLIGHT_CONFIG.BACKDROP_PARALLAX_PX;
  const stShift = SPACEFLIGHT_CONFIG.STATION_PARALLAX_PX;
  const fgShift = SPACEFLIGHT_CONFIG.FOREGROUND_PARALLAX_PX;
  const stDrift = SPACEFLIGHT_CONFIG.STATION_DRIFT_PX;
  const bankDeg = SPACEFLIGHT_CONFIG.STATION_BANK_DEG;

  const handleTapCheck = (locationX: number, locationY: number, curPanX: number, curPanY: number) => {
    const nx = (locationX - curPanX - offsetX) / drawW;
    const ny = (locationY - curPanY - offsetY) / drawH;
    const hit = sector.modules.find((m) => builtSet.has(m.id) && pointInPoly(nx, ny, m.mask_polygon));
    if (hit) {
      setTooltipMod(hit);
      if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
      tooltipTimer.current = setTimeout(() => setTooltipMod(null), 2600);
    } else {
      setTooltipMod(null);
    }
  };

  // Gentle pan/scroll bounds without cropping the full black hole or station
  const maxPanX = 64;
  const maxPanY = 64;
  const { panX, panY, panHandlers } = useHubPan(maxPanX, maxPanY, sector.sector_id, handleTapCheck);

  const l2Style = useAnimatedStyle(() => {
    const a = driftPhase.value * Math.PI * 2;
    return {
      transform: [
        { translateX: tiltX.value * (bgShift * 0.45) + Math.sin(a) * 4 + panX.value * 0.55 },
        { translateY: tiltY.value * (bgShift * 0.45) + Math.cos(a) * 3 + panY.value * 0.55 },
        { scale: 1 },
      ],
    };
  });

  // Subtle rotating accretion-disk energy sheen aligned over Gargantua
  const [gravCx, gravCy] = useMemo(
    () => [offsetX + motion.gravity_center_xy[0] * drawW, offsetY + motion.gravity_center_xy[1] * drawH],
    [motion.gravity_center_xy, offsetX, offsetY, drawW, drawH]
  );

  const accretionRingStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: '-18deg' },
      { scaleY: 0.28 },
      { rotate: `${diskSpin.value * 360}deg` },
    ],
  }));

  // Station ALWAYS flies gently in a figure-8 orbital drift + subtle ±2.1° banking/roll
  // PLUS noticeable gyro parallax layered on top (~35px)
  const l3Style = useAnimatedStyle(() => {
    const a = driftPhase.value * Math.PI * 2;
    const b = bankPhase.value * Math.PI * 2;
    const figX = Math.sin(a) * (stDrift * 0.5);
    const figY = Math.sin(a * 2) * (stDrift * 0.3);
    const roll = Math.sin(b) * (bankDeg * 0.6);
    return {
      transform: [
        { translateX: tiltX.value * (stShift * 0.4) + figX + panX.value },
        { translateY: tiltY.value * (stShift * 0.4) + figY + panY.value },
        { rotate: `${roll}deg` },
        { scale: 1 },
      ],
    };
  });

  // Foreground fast fly-by layer (~70px tilt response + 1.35x pan parallax)
  const l4Style = useAnimatedStyle(() => ({
    transform: [
      { translateX: tiltX.value * fgShift * 0.35 + panX.value * 0.35 },
      { translateY: tiltY.value * fgShift * 0.35 + panY.value * 0.35 },
    ],
  }));

  const chipPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + chipPulse.value * 0.05 }],
  }));

  const mapPt = (nx: number, ny: number): [number, number] => [
    offsetX + nx * drawW,
    offsetY + ny * drawH,
  ];

  const modulePaths = useMemo(() => {
    const out: Record<string, ReturnType<typeof Skia.Path.MakeFromSVGString>> = {};
    for (const m of sector.modules) {
      const cmds = m.mask_polygon.map(([nx, ny], idx) => {
        const sx = (offsetX + nx * drawW).toFixed(2);
        const sy = (offsetY + ny * drawH).toFixed(2);
        return `${idx === 0 ? 'M' : 'L'} ${sx} ${sy}`;
      });
      cmds.push('Z');
      out[m.id] = Skia.Path.MakeFromSVGString(cmds.join(' '));
    }
    return out;
  }, [sector.modules, drawW, drawH, offsetX, offsetY]);

  const builtSet = useMemo(() => new Set(builtModuleIds), [builtModuleIds]);
  const buildingMod = buildingModuleId
    ? sector.modules.find((m) => m.id === buildingModuleId) ?? null
    : null;
  const containmentBuilt = builtSet.has('containment_ring');

  const affordable = nextModule ? availableStars >= nextModule.star_cost : false;

  const chipPos = useMemo(() => {
    if (!nextModule) return null;
    const [ax, ay] = mapPt(nextModule.anchor_xy[0], nextModule.anchor_xy[1]);
    return {
      left: Math.max(18, Math.min(W - 196, ax - 88)),
      top: Math.max(120, Math.min(H - 220, ay + 24)),
    };
  }, [nextModule, W, H, drawW, drawH, offsetX, offsetY]);

  const handleViewportTap = (evt: { nativeEvent: { locationX: number; locationY: number } }) => {
    const { locationX, locationY } = evt.nativeEvent;
    const nx = (locationX - offsetX) / drawW;
    const ny = (locationY - offsetY) / drawH;
    const hit = sector.modules.find((m) => builtSet.has(m.id) && pointInPoly(nx, ny, m.mask_polygon));
    if (hit) {
      setTooltipMod(hit);
      if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
      tooltipTimer.current = setTimeout(() => setTooltipMod(null), 2600);
    } else {
      setTooltipMod(null);
    }
  };

  const showingArrival = arrivalProg < 0.99 && !reducedMotion;
  const ringR = Math.max(96, drawW * 0.25);

  return (
    <View style={[StyleSheet.absoluteFill, { opacity: crossFadeOp, backgroundColor: '#04020B' }]}>
      {/* Z1 (BOTTOM): Opaque Black Hole & Accretion Disk backdrop with overscan + continuous swirl */}
      <Animated.View style={[StyleSheet.absoluteFill, l2Style]} pointerEvents="none">
        <Canvas style={{ width: W, height: H }}>
          {layer2Img && (
            <SkiaImage
              image={layer2Img}
              x={offsetX}
              y={offsetY}
              width={drawW}
              height={drawH}
              fit="contain"
            />
          )}
        </Canvas>
        {/* Subtle rotating amber accretion glint circling Gargantua's plane */}
        {!reducedMotion && (
          <Animated.View
            style={[
              {
                position: 'absolute',
                left: gravCx - ringR,
                top: gravCy - ringR,
                width: ringR * 2,
                height: ringR * 2,
                borderRadius: ringR,
                borderWidth: 2,
                borderColor: 'rgba(255, 206, 114, 0.34)',
              },
              accretionRingStyle,
            ]}
          >
            <View style={[styles.diskGlint, { top: -4, left: ringR - 5 }]} />
            <View style={[styles.diskGlint, { bottom: -4, left: ringR * 0.55, opacity: 0.7 }]} />
          </Animated.View>
        )}
      </Animated.View>

      {/* Z2 (MIDDLE — ABOVE opaque backdrop, BELOW transparent station!):
          Real 145-star 3D Z-depth racing orbital starfield + visible warm amber embers */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Starfield3D
          width={W}
          height={H}
          mode="orbital_inward"
          starCount={SPACEFLIGHT_CONFIG.STAR_COUNT}
          speedMultiplier={1.08}
          vanishX={motion.gravity_center_xy[0]}
          vanishY={motion.gravity_center_xy[1]}
          tintPrimary="#9CE8FF"
          tintSecondary="#FFD47A"
          accentEmber="#F5B84B"
          emberCount={26}
          showForegroundDebris={false}
          active={active}
          reducedMotion={reducedMotion}
        />
      </View>

      {/* Z3: Transparent Titanium Station (wireframe + masked restored + thruster exhaust + banking/drift) */}
      <Animated.View style={[StyleSheet.absoluteFill, l3Style]} pointerEvents="none">
        <Canvas style={{ width: W, height: H }}>
          {stationWireImg && (
            <SkiaImage
              image={stationWireImg}
              x={offsetX}
              y={offsetY}
              width={drawW}
              height={drawH}
              fit="contain"
            />
          )}

          {stationRestImg &&
            sector.modules.map((m) => {
              const isBuilt = builtSet.has(m.id);
              const isBuilding = buildingModuleId === m.id;
              if (!isBuilt && !isBuilding) return null;
              const op = isBuilding ? Math.min(1, buildProgress * 1.15) : 1;
              const clipPath = modulePaths[m.id];
              if (!clipPath) return null;
              const [ax, ay] = mapPt(m.anchor_xy[0], m.anchor_xy[1]);

              return (
                <Group key={`s2_mod_${m.id}`} clip={clipPath} opacity={op}>
                  <SkiaImage
                    image={stationRestImg}
                    x={offsetX}
                    y={offsetY}
                    width={drawW}
                    height={drawH}
                    fit="contain"
                  />
                  {isBuilding && (
                    <Circle
                      cx={ax}
                      cy={ay}
                      r={Math.max(40, drawW * 0.28)}
                      color="#FFF3C4"
                      opacity={Math.max(0, (1 - buildProgress) * 0.72)}
                    >
                      <BlurMask blur={28} style="normal" />
                    </Circle>
                  )}
                </Group>
              );
            })}

          {/* Active flickering blue thruster exhaust burn fighting Gargantua's gravity well */}
          <ThrusterExhaust
            thrusters={thrusters}
            drawW={drawW}
            drawH={drawH}
            offsetX={offsetX}
            offsetY={offsetY}
            active={active}
            reducedMotion={reducedMotion}
          />

          {/* Soft breathing cyan-gold shimmer strictly over built Containment Ring segments */}
          {running && containmentBuilt && (
            <Group opacity={0.28 + ringPulse * 0.30}>
              <Circle
                cx={offsetX + 0.49 * drawW}
                cy={offsetY + 0.635 * drawH}
                r={drawW * 0.11}
                style="stroke"
                strokeWidth={3.6}
                color={motion.accent_glow}
              >
                <BlurMask blur={6} style="normal" />
              </Circle>
              <Circle
                cx={offsetX + 0.49 * drawW}
                cy={offsetY + 0.635 * drawH}
                r={drawW * 0.095}
                style="stroke"
                strokeWidth={1.8}
                color={motion.ember_color}
              />
            </Group>
          )}

          {/* Pooled weld spark burst locked to moving station anchor */}
          {buildingMod && !reducedMotion && (
            <Group>
              {SPARK_POOL.map((sp, i) => {
                const [ax, ay] = mapPt(buildingMod.anchor_xy[0], buildingMod.anchor_xy[1]);
                const p = buildProgress;
                const eased = 1 - Math.pow(1 - p, 2);
                const dist = sp.speed * eased * (1 + (i % 2) * 0.25);
                const sx = ax + Math.cos(sp.angle) * dist;
                const sy = ay + Math.sin(sp.angle) * dist + p * p * 18;
                const alpha = Math.max(0, 1 - p * 1.15);
                return (
                  <Circle
                    key={`s2_spk_${i}`}
                    cx={sx}
                    cy={sy}
                    r={Math.max(0.8, sp.size * (1 - p * 0.55))}
                    color={sp.gold ? '#FFE07A' : '#FFFFFF'}
                    opacity={alpha}
                  />
                );
              })}
            </Group>
          )}
        </Canvas>
      </Animated.View>

      {/* Z4 (FOREGROUND — ABOVE station corners, BELOW locked HUD):
          Sparse fast-whipping 3D stars + edge-crossing micrometeorite dust wisps */}
      <Animated.View style={[StyleSheet.absoluteFill, l4Style]} pointerEvents="none">
        <Starfield3D
          width={W}
          height={H}
          mode="orbital_inward"
          starCount={SPACEFLIGHT_CONFIG.FG_STAR_COUNT}
          speedMultiplier={1.75}
          vanishX={motion.gravity_center_xy[0]}
          vanishY={motion.gravity_center_xy[1]}
          tintPrimary="#BCEFFF"
          tintSecondary="#FFE0A3"
          accentEmber="#F5B84B"
          showForegroundDebris
          active={active}
          reducedMotion={reducedMotion}
        />

        {/* Warp arrival curved lensing arcs (~0.62s) */}
        {showingArrival && (
          <Canvas style={StyleSheet.absoluteFill}>
            {[0, 1, 2].map((i) => {
              const p = arrivalProg;
              const eased = 1 - Math.pow(1 - p, 3);
              const rad = drawW * (0.5 - eased * 0.25 + i * 0.08);
              const fade = Math.max(0, (1 - p) * 0.65);
              return (
                <Circle
                  key={`warp_${i}`}
                  cx={gravCx}
                  cy={gravCy}
                  r={rad}
                  style="stroke"
                  strokeWidth={Math.max(1.2, (4.5 - i) * (1 - p))}
                  color={i % 2 === 0 ? motion.ember_color : motion.accent_glow}
                  opacity={fade}
                >
                  <BlurMask blur={4} style="solid" />
                </Circle>
              );
            })}
          </Canvas>
        )}
      </Animated.View>

      {/* Interactive pan/scroll + tap-to-inspect layer (double-tap re-centers) */}
      <View style={StyleSheet.absoluteFill} {...panHandlers} />

      {buildingMod && (
        <Animated.View
          entering={ZoomIn.duration(180)}
          pointerEvents="none"
          style={[
            styles.stageCallout,
            {
              left: Math.max(
                24,
                Math.min(W - 140, mapPt(buildingMod.anchor_xy[0], buildingMod.anchor_xy[1])[0] - 58)
              ),
              top: Math.max(
                120,
                mapPt(buildingMod.anchor_xy[0], buildingMod.anchor_xy[1])[1] - 44 - buildProgress * 28
              ),
            },
          ]}
        >
          <Text style={styles.stageCalloutText}>+1 STAGE</Text>
        </Animated.View>
      )}

      {nextModule && !buildingModuleId && chipPos && (
        <Animated.View
          style={[
            styles.chipAnchor,
            chipPos,
            affordable && running ? chipPulseStyle : undefined,
          ]}
        >
          <Pressable
            onPress={() => onBuildPress(nextModule)}
            style={({ pressed }) => [
              styles.chip,
              affordable ? styles.chipAffordable : styles.chipLocked,
              pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] },
            ]}
          >
            <Text style={[styles.chipText, !affordable && styles.chipTextLocked]} numberOfLines={1}>
              {affordable
                ? `BUILD ${nextModule.label} • ${nextModule.star_cost} ★`
                : `${nextModule.label} • ${nextModule.star_cost} ★`}
            </Text>
            {!affordable && (
              <Text style={styles.chipHint}>
                Need {nextModule.star_cost - availableStars} more ★
              </Text>
            )}
          </Pressable>
        </Animated.View>
      )}

      {tooltipMod && (
        <Animated.View entering={ZoomIn.duration(150)} pointerEvents="none" style={styles.tooltip}>
          <Text style={styles.tooltipTitle}>{tooltipMod.label}</Text>
          <Text style={styles.tooltipSub}>{tooltipMod.description}</Text>
          <Text style={styles.tooltipBadge}>RESTORED</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  diskGlint: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FFEBB8',
    shadowColor: '#F5B84B',
    shadowOpacity: 0.95,
    shadowRadius: 10,
  },
  chipAnchor: {
    position: 'absolute',
    zIndex: 10,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1.2,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 12,
    elevation: 10,
  },
  chipAffordable: {
    backgroundColor: 'rgba(42, 32, 16, 0.92)',
    borderColor: '#F2C15A',
    shadowColor: '#F2C15A',
    shadowOpacity: 0.55,
  },
  chipLocked: {
    backgroundColor: 'rgba(16, 22, 34, 0.88)',
    borderColor: 'rgba(148, 174, 206, 0.4)',
  },
  chipText: {
    color: '#FFE394',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  chipTextLocked: {
    color: COLORS.textSecondary,
  },
  chipHint: {
    color: '#9AB0CC',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 1,
  },
  stageCallout: {
    position: 'absolute',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(24, 20, 12, 0.88)',
    borderWidth: 1,
    borderColor: '#FFE08A',
    zIndex: 12,
  },
  stageCalloutText: {
    color: '#FFE08A',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1.4,
  },
  tooltip: {
    position: 'absolute',
    alignSelf: 'center',
    top: '22%',
    maxWidth: 260,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: RADII.md,
    backgroundColor: 'rgba(12, 18, 30, 0.94)',
    borderWidth: 1,
    borderColor: 'rgba(110, 212, 245, 0.55)',
    alignItems: 'center',
    gap: 3,
    zIndex: 15,
  },
  tooltipTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
  },
  tooltipSub: {
    color: COLORS.textSecondary,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 15,
  },
  tooltipBadge: {
    color: COLORS.emerald,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.4,
    marginTop: 2,
  },
});
