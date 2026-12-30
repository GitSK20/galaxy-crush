import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  Image as SkiaImage,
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
import { buildContainTransform, buildModulePaths, isPointInModule } from './hubGeometry';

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
  onInsufficientStars?: (mod: SectorModuleConfig) => void;
}

const SPARK_POOL = Array.from({ length: 18 }, (_, i) => ({
  angle: (Math.PI * 2 * i) / 18 + (i % 3) * 0.14,
  speed: 44 + (i % 4) * 26,
  size: 2.2 + (i % 3) * 1.4,
  alt: i % 2 === 0,
}));

/**
 * Data-driven shared 4-layer parallax & 3D spaceflight viewport for split-asset sectors
 * (Sectors 4 Cryo Ring, 5 Quantum Rift, 6 Magma Forge, and future sectors).
 * Strict bottom-to-top render order:
 *   a. Layer 2: Overscanned celestial backdrop (~1.12x × approach scale 1.00–1.16x)
 *      with sector-specific ambient landmark glow/swirl pulse
 *   b. Moving 3D Z-depth starfield (140–150 pooled streaks, alpha 0.45–0.90)
 *   c. Layer 3: Transparent wireframe + masked restored station stack with continuous
 *      figure-8 drift (±12–14 px) + slow roll (±1.6–2.0°), NO gyro required, plus
 *      mode-specific station accent pulses & flickering thruster exhaust
 *   d. Layer 4: Sparse foreground streaks/debris wisps every 1.8–4.0s
 * Smoothed tilt parallax (~14 / ~35 / ~70 px) layers cleanly on top.
 * All HUD panels, chips, and buttons remain locked completely steady.
 */
export function SectorSplitParallax({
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
  onInsufficientStars,
}: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const motion = getSectorMotion(sector);
  const assets = getHubAssetsForSector(sector.sector_id);
  const [, bgShift, stShift, fgShift] = motion.tilt_shifts_px;

  const mode =
    motion.radial_mode === 'orbital_ice_drift'
      ? 'orbital_ice_drift'
      : motion.radial_mode === 'vortex_pull_warp'
      ? 'vortex_pull_warp'
      : motion.radial_mode === 'upward_ember_surge'
      ? 'upward_ember_surge'
      : motion.radial_mode === 'diagonal_jet_stream'
      ? 'diagonal_jet_stream'
      : motion.radial_mode === 'inward_spiral'
      ? 'orbital_inward'
      : 'outward';

  const tintPrimary = motion.particle_tint?.[0] ?? motion.ember_color ?? '#7CE0FF';
  const tintSecondary = motion.particle_tint?.[1] ?? motion.accent_glow ?? '#FFE0A3';
  const accentEmber = motion.particle_tint?.[2] ?? tintSecondary;
  const focusXY = motion.gravity_center_xy;
  const driftAmp = motion.station_drift_px ?? SPACEFLIGHT_CONFIG.STATION_DRIFT_PX;
  const rollAmp = motion.station_roll_deg ?? SPACEFLIGHT_CONFIG.STATION_BANK_DEG;
  const debrisIntervalS = sector.motion_profile?.foreground_debris_interval_s;

  const layer2Img = useImage(assets.layer2Bg ?? null);
  const stationWireImg = useImage(assets.layer3Wireframe ?? null);
  const stationRestImg = useImage(assets.layer3Restored ?? null);

  const { drawW, drawH, offsetX, offsetY } = useMemo(() => buildContainTransform(W, H), [W, H]);
  const approachScale = useMemo(
    () => computeSectorApproachScale(sector, unlockedLevel),
    [sector, unlockedLevel]
  );

  const { tiltX, tiltY, running } = useSpaceflightMotion(motion, active, reducedMotion);

  const [tooltipMod, setTooltipMod] = useState<SectorModuleConfig | null>(null);
  const [pulsePhase, setPulsePhase] = useState(0.5);
  const [arrivalProg, setArrivalProg] = useState(1);
  const [crossFadeOp, setCrossFadeOp] = useState(1);
  const tooltipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastArrivalKey = useRef(arrivalKey);

  // Continuous gyroscope-independent orbital drift + roll + landmark swirl
  const driftPhase = useSharedValue(0);
  const bankPhase = useSharedValue(0);
  const landmarkPhase = useSharedValue(0);
  const chipPulse = useSharedValue(0);

  useEffect(() => {
    if (!running) {
      driftPhase.value = 0;
      bankPhase.value = 0;
      landmarkPhase.value = 0;
      chipPulse.value = 0;
      return;
    }
    driftPhase.value = withRepeat(withTiming(1, { duration: 11000, easing: Easing.linear }), -1, false);
    bankPhase.value = withRepeat(
      withTiming(1, { duration: SPACEFLIGHT_CONFIG.STATION_BANK_PERIOD_SEC * 1000, easing: Easing.linear }),
      -1,
      false
    );
    landmarkPhase.value = withRepeat(
      withTiming(1, {
        duration: mode === 'vortex_pull_warp' ? 18000 : mode === 'upward_ember_surge' ? 3600 : 5200,
        easing: mode === 'vortex_pull_warp' ? Easing.linear : Easing.inOut(Easing.sin),
      }),
      -1,
      mode !== 'vortex_pull_warp'
    );
    chipPulse.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [running, mode, driftPhase, bankPhase, landmarkPhase, chipPulse]);

  // Subtle station glow pulse ticker (~16Hz lightweight tick)
  useEffect(() => {
    if (!running) return;
    let rafId = 0;
    let last = 0;
    const startMs = Date.now();
    const tick = (now: number) => {
      if (now - last >= 60) {
        last = now;
        const t = (Date.now() - startMs) / 1000;
        const freq = mode === 'upward_ember_surge' ? 2.6 : 2.1;
        setPulsePhase(0.5 + 0.5 * Math.sin(t * freq));
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running, mode]);

  // Warp arrival flash (~0.62s) + single haptic tick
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

    audioService.play(mode === 'vortex_pull_warp' ? 'blackhole' : 'rocket', 0.42);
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
  }, [arrivalKey, reducedMotion, mode]);

  useEffect(() => {
    return () => {
      if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
    };
  }, []);

  const builtSet = useMemo(() => new Set(builtModuleIds), [builtModuleIds]);
  const buildingMod = buildingModuleId
    ? sector.modules.find((m) => m.id === buildingModuleId) ?? null
    : null;

  const handleTapCheck = (locationX: number, locationY: number, curPanX: number, curPanY: number) => {
    const nx = (locationX - curPanX - offsetX) / drawW;
    const ny = (locationY - curPanY - offsetY) / drawH;
    const hit = sector.modules.find((m) => builtSet.has(m.id) && isPointInModule(nx, ny, m));
    if (hit) {
      setTooltipMod(hit);
      if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
      tooltipTimer.current = setTimeout(() => setTooltipMod(null), 2600);
    } else {
      setTooltipMod(null);
    }
  };

  const { panX, panY, panHandlers } = useHubPan(64, 64, sector.sector_id, handleTapCheck);

  const l2Scale = Math.max(1.06, motion.layer2_overscan * 0.98) * Math.min(1.10, approachScale);
  const l2MarginX = Math.max(0, (drawW * (l2Scale - 1)) / 2 - 2);
  const l2MarginY = Math.max(0, (drawH * (l2Scale - 1)) / 2 - 2);

  const l2Style = useAnimatedStyle(() => {
    const a = driftPhase.value * Math.PI * 2;
    const rawX = tiltX.value * (bgShift * 0.5) + Math.sin(a) * 5 + panX.value * 0.55;
    const rawY = tiltY.value * (bgShift * 0.5) + Math.cos(a) * 3 + panY.value * 0.55;
    return {
      transform: [
        { translateX: Math.max(-l2MarginX, Math.min(l2MarginX, rawX)) },
        { translateY: Math.max(-l2MarginY, Math.min(l2MarginY, rawY)) },
        { scale: l2Scale },
      ],
    };
  });

  const landmarkHaloStyle = useAnimatedStyle(() => {
    if (mode === 'vortex_pull_warp') {
      return {
        opacity: reducedMotion ? 0.14 : 0.20 + 0.14 * Math.sin(landmarkPhase.value * Math.PI * 4),
        transform: [{ rotate: `${landmarkPhase.value * 360}deg` }, { scale: 0.96 + 0.06 * Math.sin(landmarkPhase.value * Math.PI * 2) }],
      };
    }
    return {
      opacity: reducedMotion ? 0.10 : 0.14 + landmarkPhase.value * 0.24,
      transform: [{ scale: 0.95 + landmarkPhase.value * 0.12 }],
    };
  });

  const l3Style = useAnimatedStyle(() => {
    const a = driftPhase.value * Math.PI * 2;
    const b = bankPhase.value * Math.PI * 2;
    const figX = Math.sin(a) * driftAmp * 0.72;
    const figY = Math.sin(a * 2) * driftAmp * 0.42;
    const roll = Math.sin(b) * rollAmp;
    return {
      transform: [
        { translateX: tiltX.value * (stShift * 0.45) + figX + panX.value },
        { translateY: tiltY.value * (stShift * 0.45) + figY + panY.value },
        { rotate: `${roll}deg` },
        { scale: 1 },
      ],
    };
  });

  const l4Style = useAnimatedStyle(() => ({
    transform: [
      { translateX: tiltX.value * (fgShift * 0.35) + panX.value * 0.35 },
      { translateY: tiltY.value * (fgShift * 0.35) + panY.value * 0.35 },
    ],
  }));

  const chipPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + chipPulse.value * 0.05 }],
  }));

  const mapPt = (nx: number, ny: number): [number, number] => [
    offsetX + nx * drawW,
    offsetY + ny * drawH,
  ];

  const modulePaths = useMemo(
    () => buildModulePaths(sector.modules, drawW, drawH, offsetX, offsetY),
    [sector.modules, drawW, drawH, offsetX, offsetY]
  );

  const affordable = nextModule ? availableStars >= nextModule.star_cost : false;
  const chipPos = useMemo(() => {
    if (!nextModule) return null;
    const [ax, ay] = mapPt(nextModule.anchor_xy[0], nextModule.anchor_xy[1]);
    const isHabitat = nextModule.id === 'habitat_array';
    return {
      left: Math.max(18, Math.min(W - 196, ax - 88 + (isHabitat ? 16 : 0))),
      top: Math.max(120, Math.min(H - 220, ay + (isHabitat ? 42 : 24))),
    };
  }, [nextModule, W, H, drawW, drawH, offsetX, offsetY]);

  const [focusX, focusY] = mapPt(focusXY[0], focusXY[1]);
  const showingArrival = arrivalProg < 0.99 && !reducedMotion;

  const chipBorder =
    mode === 'upward_ember_surge'
      ? '#FF9A3C'
      : mode === 'vortex_pull_warp'
      ? '#FFD27D'
      : mode === 'outward'
      ? '#F2C15A'
      : '#7AD8FF';
  const chipBg =
    mode === 'upward_ember_surge'
      ? 'rgba(46, 22, 10, 0.92)'
      : mode === 'vortex_pull_warp'
      ? 'rgba(18, 28, 48, 0.92)'
      : mode === 'outward'
      ? 'rgba(42, 32, 16, 0.92)'
      : 'rgba(12, 32, 48, 0.92)';
  const chipTextColor =
    mode === 'upward_ember_surge' ? '#FFD9A8' : mode === 'outward' ? '#FFE394' : '#DDF6FF';

  return (
    <View style={[StyleSheet.absoluteFill, { opacity: crossFadeOp, backgroundColor: '#03060E' }]}>
      {/* a. LAYER 2: Overscanned celestial backdrop + ambient landmark shimmer/pulse */}
      <Animated.View style={[StyleSheet.absoluteFill, l2Style]} pointerEvents="none">
        {!layer2Img && assets.layer2Bg && (
          <Image
            source={assets.layer2Bg}
            style={{ position: 'absolute', left: offsetX, top: offsetY, width: drawW, height: drawH }}
            resizeMode="contain"
          />
        )}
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

        {/* Per-sector planetary/wormhole ambient glow pulse (skip halo ring on forward_cruise gas giant) */}
        {mode !== 'outward' && (
          <Animated.View
            style={[
              {
                position: 'absolute',
                left: focusX - drawW * 0.25,
                top: focusY - drawW * 0.25,
                width: drawW * 0.5,
                height: drawW * 0.5,
                borderRadius: drawW * 0.25,
                borderWidth: mode === 'vortex_pull_warp' ? 3 : 2,
                borderColor: mode === 'upward_ember_surge' ? 'rgba(255, 118, 44, 0.55)' : mode === 'vortex_pull_warp' ? 'rgba(139, 233, 255, 0.62)' : 'rgba(170, 232, 255, 0.42)',
                borderTopColor: mode === 'vortex_pull_warp' ? 'rgba(255, 210, 125, 0.78)' : undefined,
                backgroundColor:
                  mode === 'upward_ember_surge'
                    ? 'rgba(255, 96, 24, 0.14)'
                    : mode === 'vortex_pull_warp'
                    ? 'rgba(110, 210, 255, 0.08)'
                    : 'rgba(140, 220, 255, 0.06)',
              },
              landmarkHaloStyle,
            ]}
          />
        )}
      </Animated.View>

      {/* b. Moving 3D Z-depth starfield (140–150 pooled streaks, alpha 0.45–0.90) */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Starfield3D
          width={W}
          height={H}
          mode={mode}
          starCount={motion.star_count ?? 140}
          speedMultiplier={
            mode === 'vortex_pull_warp' ? 1.15 : mode === 'upward_ember_surge' ? 1.08 : 1.02
          }
          vanishX={focusXY[0]}
          vanishY={focusXY[1]}
          tintPrimary={tintPrimary}
          tintSecondary={tintSecondary}
          accentEmber={accentEmber}
          emberCount={mode === 'vortex_pull_warp' ? 20 : mode === 'upward_ember_surge' ? 22 : 0}
          showForegroundDebris={false}
          attenuateHudBands
          active={active}
          reducedMotion={reducedMotion}
        />
      </View>

      {/* c. LAYER 3: Transparent wireframe + masked restored station + accents + exhaust */}
      <Animated.View style={[StyleSheet.absoluteFill, l3Style]} pointerEvents="none">
        {!stationWireImg && assets.layer3Wireframe && (
          <Image
            source={assets.layer3Wireframe}
            style={{ position: 'absolute', left: offsetX, top: offsetY, width: drawW, height: drawH }}
            resizeMode="contain"
          />
        )}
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
                <Group key={`sp_mod_${m.id}`} clip={clipPath} opacity={op}>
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
                      color={mode === 'upward_ember_surge' ? '#FFE4B5' : '#E2F7FF'}
                      opacity={Math.max(0, (1 - buildProgress) * 0.72)}
                    >
                      <BlurMask blur={28} style="normal" />
                    </Circle>
                  )}
                </Group>
              );
            })}

          {/* Sector 4 Cryo Ring: subtle breathing pulse on twin ice-blue torus rings */}
          {running && sector.sector_id === 'cryo_ring' && (
            <>
              <Circle
                cx={offsetX + 0.455 * drawW}
                cy={offsetY + 0.562 * drawH}
                r={drawW * 0.08}
                color="#7AD8FF"
                opacity={0.14 + pulsePhase * 0.18}
              >
                <BlurMask blur={18} style="normal" />
              </Circle>
              <Circle
                cx={offsetX + 0.69 * drawW}
                cy={offsetY + 0.505 * drawH}
                r={drawW * 0.068}
                color="#DDF6FF"
                opacity={0.12 + pulsePhase * 0.18}
              >
                <BlurMask blur={16} style="normal" />
              </Circle>
            </>
          )}

          {/* Sector 5 Quantum Rift: breathing cyan core glow inside gold gyro ring */}
          {running && sector.sector_id === 'quantum_rift' && (
            <Circle
              cx={offsetX + 0.58 * drawW}
              cy={offsetY + 0.565 * drawH}
              r={drawW * 0.095}
              color="#8BE9FF"
              opacity={0.16 + pulsePhase * 0.24}
            >
              <BlurMask blur={20} style="normal" />
            </Circle>
          )}

          {/* Sector 6 Magma Forge: warm molten bounce glow under the forge lab & keel */}
          {running && sector.sector_id === 'magma_forge' && (
            <Circle
              cx={offsetX + 0.53 * drawW}
              cy={offsetY + 0.65 * drawH}
              r={drawW * 0.09}
              color="#FF7A2E"
              opacity={0.10 + pulsePhase * 0.16}
            >
              <BlurMask blur={22} style="normal" />
            </Circle>
          )}

          {/* Flickering station-keeping exhaust */}
          <ThrusterExhaust
            thrusters={SECTOR_THRUSTERS[sector.sector_id] ?? SECTOR_THRUSTERS.solar_galaxy}
            drawW={drawW}
            drawH={drawH}
            offsetX={offsetX}
            offsetY={offsetY}
            active={active}
            reducedMotion={reducedMotion}
          />

          {/* Pooled weld spark burst */}
          {buildingMod && !reducedMotion && (
            <Group>
              {SPARK_POOL.map((sp, i) => {
                const [ax, ay] = mapPt(buildingMod.anchor_xy[0], buildingMod.anchor_xy[1]);
                const p = buildProgress;
                const eased = 1 - Math.pow(1 - p, 2);
                const dist = sp.speed * eased * (1 + (i % 2) * 0.25);
                return (
                  <Circle
                    key={`sp_spk_${i}`}
                    cx={ax + Math.cos(sp.angle) * dist}
                    cy={ay + Math.sin(sp.angle) * dist + p * p * 18}
                    r={Math.max(0.8, sp.size * (1 - p * 0.55))}
                    color={sp.alt ? tintPrimary : '#FFFFFF'}
                    opacity={Math.max(0, 1 - p * 1.15)}
                  />
                );
              })}
            </Group>
          )}
        </Canvas>
      </Animated.View>

      {/* d. LAYER 4: Fast foreground streaks & drifting ice/ionized/ash wisps */}
      <Animated.View style={[StyleSheet.absoluteFill, l4Style]} pointerEvents="none">
        <Starfield3D
          width={W}
          height={H}
          mode={mode}
          starCount={SPACEFLIGHT_CONFIG.FG_STAR_COUNT}
          speedMultiplier={1.75}
          vanishX={focusXY[0]}
          vanishY={focusXY[1]}
          tintPrimary={tintPrimary}
          tintSecondary={tintSecondary}
          accentEmber={accentEmber}
          debrisIntervalS={debrisIntervalS}
          showForegroundDebris
          attenuateHudBands
          active={active}
          reducedMotion={reducedMotion}
        />

        {showingArrival && (
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: tintPrimary, opacity: Math.max(0, (1 - arrivalProg) * 0.30) },
            ]}
          />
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
              borderColor: chipBorder,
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
          <Text style={[styles.stageCalloutText, { color: chipTextColor }]}>+1 STAGE</Text>
        </Animated.View>
      )}

      {nextModule && !buildingModuleId && chipPos && (
        <Animated.View
          style={[styles.chipAnchor, chipPos, affordable && running ? chipPulseStyle : undefined]}
        >
          <Pressable
            onPress={() => {
              if (!affordable && onInsufficientStars) {
                onInsufficientStars(nextModule);
              } else {
                onBuildPress(nextModule);
              }
            }}
            style={({ pressed }) => [
              styles.chip,
              affordable
                ? { backgroundColor: chipBg, borderColor: chipBorder, shadowColor: chipBorder, shadowOpacity: 0.55 }
                : styles.chipLocked,
              pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] },
            ]}
          >
            <Text
              style={[styles.chipText, affordable ? { color: chipTextColor } : styles.chipTextLocked]}
              numberOfLines={1}
            >
              {affordable
                ? `BUILD ${nextModule.label} • ${nextModule.star_cost} ★`
                : `${nextModule.label} • ${nextModule.star_cost} ★`}
            </Text>
            {!affordable && (
              <Text style={styles.chipHint}>Need {nextModule.star_cost - availableStars} more ★</Text>
            )}
          </Pressable>
        </Animated.View>
      )}

      {tooltipMod && (
        <Animated.View
          entering={ZoomIn.duration(150)}
          pointerEvents="none"
          style={[styles.tooltip, { borderColor: chipBorder }]}
        >
          <Text style={styles.tooltipTitle}>{tooltipMod.label}</Text>
          <Text style={styles.tooltipSub}>{tooltipMod.description}</Text>
          <Text style={[styles.tooltipBadge, { color: chipBorder }]}>RESTORED</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  chipAnchor: { position: 'absolute', zIndex: 10 },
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
  chipLocked: {
    backgroundColor: 'rgba(16, 22, 34, 0.88)',
    borderColor: 'rgba(148, 174, 206, 0.4)',
  },
  chipText: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  chipTextLocked: { color: COLORS.textSecondary },
  chipHint: { color: '#9AB0CC', fontSize: 10, fontWeight: '600', marginTop: 1 },
  stageCallout: {
    position: 'absolute',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(14, 22, 36, 0.90)',
    borderWidth: 1,
    zIndex: 12,
  },
  stageCalloutText: { fontSize: 14, fontWeight: '900', letterSpacing: 1.4 },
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
    alignItems: 'center',
    gap: 3,
    zIndex: 15,
  },
  tooltipTitle: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', letterSpacing: 1 },
  tooltipSub: { color: COLORS.textSecondary, fontSize: 11, textAlign: 'center', lineHeight: 15 },
  tooltipBadge: { fontSize: 10, fontWeight: '800', letterSpacing: 1.4, marginTop: 2 },
});
