import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  Image as SkiaImage,
  Path,
  Rect,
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
import { COLORS, RADII } from '../../theme';
import { EventHorizonParallax } from './EventHorizonParallax';
import { NeutronDriftParallax } from './NeutronDriftParallax';
import { NeutronDriftSky } from './NeutronDriftSky';
import { SectorSplitParallax } from './SectorSplitParallax';
import { buildContainTransform, buildModulePaths, isPointInModule } from './hubGeometry';

interface Props {
  sector: SectorConfig;
  builtModuleIds: string[];
  nextModule: SectorModuleConfig | null;
  availableStars: number;
  unlockedLevel?: number;
  buildingModuleId: string | null;
  buildProgress: number; // 0..1 during weld animation
  reducedMotion: boolean;
  active: boolean; // pause idle drift/glow when modal or game screen is active
  arrivalKey?: number;
  onBuildPress: (mod: SectorModuleConfig) => void;
  onInsufficientStars?: (mod: SectorModuleConfig) => void;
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

/**
 * Lightweight dispatcher: mounts split-parallax viewports directly without
 * decoding unused legacy 1125x2000 JPEGs into GPU VRAM for Sectors 2–6.
 */
export function HubViewport(props: Props) {
  const { sector } = props;
  const hubPair = getHubAssetsForSector(sector.sector_id);
  const useSplitParallax = Boolean(
    hubPair.layer2Bg && hubPair.layer3Wireframe && hubPair.layer3Restored
  );

  if (useSplitParallax) {
    const unlockedLevel = props.unlockedLevel ?? 1;
    const arrivalKey = props.arrivalKey ?? 0;
    if (sector.sector_id === 'neutron_drift') {
      return <NeutronDriftParallax {...props} unlockedLevel={unlockedLevel} arrivalKey={arrivalKey} />;
    }
    if (sector.sector_id === 'event_horizon') {
      return <EventHorizonParallax {...props} unlockedLevel={unlockedLevel} arrivalKey={arrivalKey} />;
    }
    return <SectorSplitParallax {...props} unlockedLevel={unlockedLevel} arrivalKey={arrivalKey} />;
  }

  return <LegacyHubViewport {...props} />;
}

function LegacyHubViewport({
  sector,
  builtModuleIds,
  nextModule,
  availableStars,
  unlockedLevel = 1,
  buildingModuleId,
  buildProgress,
  reducedMotion,
  active,
  onBuildPress,
  onInsufficientStars,
}: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const hubPair = getHubAssetsForSector(sector.sector_id);
  const baseImg = useImage(hubPair.baseWireframe ?? null);
  const fullImg = useImage(hubPair.fullRestored ?? null);

  const { drawW, drawH, offsetX, offsetY } = useMemo(() => buildContainTransform(W, H), [W, H]);

  const [tooltipMod, setTooltipMod] = useState<SectorModuleConfig | null>(null);
  const tooltipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Continuous gyroscope-independent orbital drift + banking/roll + overscan clamping
  const motion = getSectorMotion(sector);
  const approachScale = useMemo(
    () => computeSectorApproachScale(sector, unlockedLevel),
    [sector, unlockedLevel]
  );
  // Guarantee zero left/right/top/bottom black seam at extreme drift + tilt + pan!
  const totalScale = Math.max(1.14, motion.layer2_overscan) * Math.min(1.15, approachScale);
  const safeMarginX = Math.max(0, (drawW * (totalScale - 1)) / 2 - 2);
  const safeMarginY = Math.max(0, (drawH * (totalScale - 1)) / 2 - 2);
  const { tiltX, tiltY, running } = useSpaceflightMotion(motion, active, reducedMotion);
  const driftPhase = useSharedValue(0);
  const bankPhase = useSharedValue(0);
  const chipPulse = useSharedValue(0);

  useEffect(() => {
    if (!running) {
      driftPhase.value = 0;
      bankPhase.value = 0;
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
    chipPulse.value = withRepeat(
      withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [running, driftPhase, bankPhase, chipPulse]);

  useEffect(() => {
    return () => {
      if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
    };
  }, []);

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

  // Clamp manual pan strictly within overscan margin so edges can never show black seams
  const maxPanX = Math.min(28, Math.round(safeMarginX * 0.55));
  const maxPanY = Math.min(28, Math.round(safeMarginY * 0.55));
  const { panX, panY, panHandlers } = useHubPan(maxPanX, maxPanY, sector.sector_id, handleTapCheck);

  const driftStyle = useAnimatedStyle(() => {
    const a = driftPhase.value * Math.PI * 2;
    const b = bankPhase.value * Math.PI * 2;
    const driftAmp = motion.station_drift_px ?? SPACEFLIGHT_CONFIG.STATION_DRIFT_PX;
    const rollAmp = motion.station_roll_deg ?? SPACEFLIGHT_CONFIG.STATION_BANK_DEG;
    const rawX = tiltX.value * (SPACEFLIGHT_CONFIG.BACKDROP_PARALLAX_PX * 0.45) + Math.sin(a) * (driftAmp * 0.48) + panX.value;
    const rawY = tiltY.value * (SPACEFLIGHT_CONFIG.BACKDROP_PARALLAX_PX * 0.45) + Math.sin(a * 2) * (driftAmp * 0.32) + panY.value;
    const tx = Math.max(-safeMarginX, Math.min(safeMarginX, rawX));
    const ty = Math.max(-safeMarginY, Math.min(safeMarginY, rawY));
    const roll = Math.sin(b) * (rollAmp * 0.55);
    return {
      transform: [
        { translateX: tx },
        { translateY: ty },
        { rotate: `${roll}deg` },
        { scale: totalScale },
      ],
    };
  });

  const chipPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + chipPulse.value * 0.05 }],
  }));

  const mapPt = (nx: number, ny: number): [number, number] => [
    offsetX + nx * drawW,
    offsetY + ny * drawH,
  ];

  // Build Skia polygon clip paths cleanly in screen coordinates (Skia v2 immutable paths)
  const modulePaths = useMemo(
    () => buildModulePaths(sector.modules, drawW, drawH, offsetX, offsetY),
    [sector.modules, drawW, drawH, offsetX, offsetY]
  );

  const builtSet = useMemo(() => new Set(builtModuleIds), [builtModuleIds]);
  const buildingMod = buildingModuleId
    ? sector.modules.find((m) => m.id === buildingModuleId) ?? null
    : null;

  const affordable = nextModule ? availableStars >= nextModule.star_cost : false;

  // Map chip anchor safely inside horizontal screen bounds (nudge Habitat chip off white core!)
  const chipPos = useMemo(() => {
    if (!nextModule) return null;
    const [ax, ay] = mapPt(nextModule.anchor_xy[0], nextModule.anchor_xy[1]);
    const isHabitat = nextModule.id === 'habitat_array';
    const nudgeX = isHabitat ? 16 : 0;
    const nudgeY = isHabitat ? 42 : 24;
    return {
      left: Math.max(18, Math.min(W - 196, ax - 88 + nudgeX)),
      top: Math.max(120, Math.min(H - 220, ay + nudgeY)),
    };
  }, [nextModule, W, H, drawW, drawH, offsetX, offsetY]);

  const starfieldMode =
    motion.radial_mode === 'diagonal_jet_stream'
      ? 'diagonal_jet_stream'
      : motion.radial_mode === 'orbital_ice_drift'
      ? 'orbital_ice_drift'
      : motion.radial_mode === 'vortex_pull_warp'
      ? 'vortex_pull_warp'
      : motion.radial_mode === 'upward_ember_surge'
      ? 'upward_ember_surge'
      : motion.radial_mode === 'inward_spiral'
      ? 'orbital_inward'
      : 'outward';

  const tintPrimary =
    motion.particle_tint?.[0] ??
    (sector.sector_id === 'neutron_drift' ? '#7CE0FF' : '#9CE8FF');
  const tintSecondary =
    motion.particle_tint?.[1] ??
    (sector.sector_id === 'neutron_drift' ? '#B5D8FF' : '#FFE0A3');
  const accentEmber = motion.particle_tint?.[2] ?? tintSecondary;
  const debrisIntervalS = sector.motion_profile?.foreground_debris_interval_s;

  const emberCount =
    motion.radial_mode === 'vortex_pull_warp'
      ? 20
      : motion.radial_mode === 'upward_ember_surge'
      ? 14
      : 0;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: '#04060F' }]}>
      <Animated.View style={[StyleSheet.absoluteFill, driftStyle]}>
        <Canvas style={{ width: W, height: H }} pointerEvents="none">
          {/* Layer 1: Base 0% Wireframe Blueprint (or dimmed concept backdrop for sectors 4-6) */}
          {baseImg && (
            <SkiaImage
              image={baseImg}
              x={offsetX}
              y={offsetY}
              width={drawW}
              height={drawH}
              fit="contain"
            />
          )}

          {/* For single-concept sectors (4-6), apply subtle blueprint wash so built modules pop cleanly */}
          {hubPair.isConceptOnly && (
            <Rect
              x={offsetX}
              y={offsetY}
              width={drawW}
              height={drawH}
              color="rgba(6, 14, 28, 0.46)"
            />
          )}

          {/* Faint schematic frames over unbuilt concept-only module zones */}
          {hubPair.isConceptOnly &&
            sector.modules.map((m) => {
              if (builtSet.has(m.id)) return null;
              const clipPath = modulePaths[m.id];
              if (!clipPath) return null;
              const isNext = nextModule?.id === m.id;
              return (
                <Path
                  key={`outline_${m.id}`}
                  path={clipPath}
                  style="stroke"
                  strokeWidth={isNext ? 1.8 : 1.0}
                  color={isNext ? tintPrimary : 'rgba(180, 212, 240, 0.34)'}
                  opacity={isNext ? 0.82 : 0.45}
                />
              );
            })}

          {/* Layer 2: Per-module masked restored hardware overlays */}
          {fullImg &&
            sector.modules.map((m) => {
              const isBuilt = builtSet.has(m.id);
              const isBuilding = buildingModuleId === m.id;
              if (!isBuilt && !isBuilding) return null;

              const op = isBuilding ? Math.min(1, buildProgress * 1.15) : 1;
              const clipPath = modulePaths[m.id];
              if (!clipPath) return null;
              const [ax, ay] = mapPt(m.anchor_xy[0], m.anchor_xy[1]);

              return (
                <Group key={`mod_${m.id}`} clip={clipPath} opacity={op}>
                  <SkiaImage
                    image={fullImg}
                    x={offsetX}
                    y={offsetY}
                    width={drawW}
                    height={drawH}
                    fit="contain"
                  />
                  {/* Brief warm white-amber welding flash during reveal */}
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

          {/* Active flickering thruster exhaust locked to station drift & banking */}
          <ThrusterExhaust
            thrusters={SECTOR_THRUSTERS[sector.sector_id] ?? SECTOR_THRUSTERS.solar_galaxy}
            drawW={drawW}
            drawH={drawH}
            offsetX={offsetX}
            offsetY={offsetY}
            active={active}
            reducedMotion={reducedMotion}
          />

          {/* Layer 3: Subtle breathing glow dot on already-built modules (no continuous emitters) */}
          {active &&
            sector.modules.map((m) => {
              if (!builtSet.has(m.id) || buildingModuleId === m.id) return null;
              const [ax, ay] = mapPt(m.anchor_xy[0], m.anchor_xy[1]);
              return (
                <Circle
                  key={`glow_${m.id}`}
                  cx={ax}
                  cy={ay}
                  r={18}
                  color={hubPair.isConceptOnly ? tintPrimary : 'rgba(110, 212, 245, 0.16)'}
                  opacity={hubPair.isConceptOnly ? 0.18 : 1}
                >
                  <BlurMask blur={14} style="normal" />
                </Circle>
              );
            })}

          {/* Layer 4: Brief pooled burst of welding sparks during build animation */}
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
                    key={`spk_${i}`}
                    cx={sx}
                    cy={sy}
                    r={Math.max(0.8, sp.size * (1 - p * 0.55))}
                    color={sp.gold ? accentEmber : '#FFFFFF'}
                    opacity={alpha}
                  />
                );
              })}
            </Group>
          )}
        </Canvas>
      </Animated.View>

      {/* Real 3D Z-depth racing starfield + crossing foreground debris ABOVE the opaque backdrop */}
      <Starfield3D
        width={W}
        height={H}
        mode={starfieldMode}
        jetAngleDeg={motion.jet_angle_deg ?? 68}
        starCount={motion.star_count ?? SPACEFLIGHT_CONFIG.STAR_COUNT}
        speedMultiplier={
          sector.sector_id === 'neutron_drift'
            ? 1.15
            : sector.sector_id === 'quantum_rift'
            ? 1.12
            : sector.sector_id === 'magma_forge'
            ? 1.05
            : 0.95
        }
        vanishX={motion.gravity_center_xy[0]}
        vanishY={motion.gravity_center_xy[1]}
        tintPrimary={tintPrimary}
        tintSecondary={tintSecondary}
        accentEmber={accentEmber}
        emberCount={emberCount}
        debrisIntervalS={debrisIntervalS}
        showForegroundDebris
        attenuateHudBands
        active={active}
        reducedMotion={reducedMotion}
      />

      {/* Sector 3 pulsing magnetar halo & jet shimmer */}
      {sector.sector_id === 'neutron_drift' && (
        <NeutronDriftSky
          width={W}
          height={H}
          drawW={drawW}
          drawH={drawH}
          offsetX={offsetX}
          offsetY={offsetY}
          pulsarCenterXY={motion.gravity_center_xy}
          jetAngleDeg={motion.jet_angle_deg ?? 68}
          beamPulseHz={motion.beam_pulse_hz ?? 1.25}
          active={active}
          reducedMotion={reducedMotion}
        />
      )}

      {/* Interactive pan/scroll + tap-to-inspect layer (double-tap re-centers) */}
      <View style={StyleSheet.absoluteFill} {...panHandlers} />

      {/* Floating "+1 STAGE" weld callout */}
      {buildingMod && (
        <Animated.View
          entering={ZoomIn.duration(180)}
          pointerEvents="none"
          style={[
            styles.stageCallout,
            {
              left: Math.max(24, Math.min(W - 140, mapPt(buildingMod.anchor_xy[0], buildingMod.anchor_xy[1])[0] - 58)),
              top: Math.max(120, mapPt(buildingMod.anchor_xy[0], buildingMod.anchor_xy[1])[1] - 44 - buildProgress * 28),
            },
          ]}
        >
          <Text style={styles.stageCalloutText}>+1 STAGE</Text>
        </Animated.View>
      )}

      {/* Floating Amber Action Chip pinned near next unbuilt module */}
      {nextModule && !buildingModuleId && chipPos && (
        <Animated.View
          style={[
            styles.chipAnchor,
            chipPos,
            affordable && active && !reducedMotion ? chipPulseStyle : undefined,
          ]}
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
              affordable ? styles.chipAffordable : styles.chipLocked,
              pressed && { opacity: 0.85, transform: [{ scale: 0.96 }] },
            ]}
          >
            <Text style={[styles.chipText, !affordable && styles.chipTextLocked]} numberOfLines={1}>
              {affordable
                ? `BUILD ${nextModule.label === 'POWER CORE' ? 'CORE' : nextModule.label} • ${nextModule.star_cost} ★`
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

      {/* Lightweight tooltip when tapping an already-built module */}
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
