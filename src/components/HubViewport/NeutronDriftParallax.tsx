import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import {
  BlurMask,
  Canvas,
  Circle,
  Group,
  Image as SkiaImage,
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
import { SPACEFLIGHT_CONFIG } from '../../config/spaceflightConfig';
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

const SPARK_POOL = Array.from({ length: 18 }, (_, i) => ({
  angle: (Math.PI * 2 * i) / 18 + (i % 3) * 0.14,
  speed: 44 + (i % 4) * 26,
  size: 2.2 + (i % 3) * 1.4,
  gold: i % 2 === 0,
}));

// Flickering blue station-keeping exhaust strictly beneath bottom Stabilizer Pod
const S3_THRUSTERS = [
  { nx: 0.495, ny: 0.805, angleDeg: 90, color: '#58D8FF', size: 1.15 },
];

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
 * Split 4-layer 3D spaceflight viewport for Sector 3: Neutron Drift (Levels 41–60).
 * Strict bottom-to-top render order:
 *   a. Layer 2: Pulsar & nebula backdrop (~1.12x overscan × approach scale 1.00–1.16x)
 *      with ~1.25 Hz glow pulse on the diagonal 68° relativistic jet
 *   b. Moving 3D Z-depth starfield (140 pooled stars along 68° diagonal jet stream,
 *      ABOVE opaque Layer 2 so stars are unmistakably visible)
 *   c. Layer 3: Station stack (transparent wireframe + masked restored arms +
 *      ±14px figure-8 orbital drift + ±2.0° slow roll + breathing cyan glow strictly
 *      on built Left/Right Coil Wings + flickering blue exhaust under Stabilizer Pod)
 *   d. Layer 4: Foreground diagonal plasma wisps & micrometeorite streaks
 */
export function NeutronDriftParallax({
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
  const jetAngleDeg = motion.jet_angle_deg ?? 68;
  const beamPulseHz = motion.beam_pulse_hz ?? 1.25;
  const [_, bgShift, stShift, fgShift] = motion.tilt_shifts_px;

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
  const [coilPulse, setCoilPulse] = useState(0.5);
  const [arrivalProg, setArrivalProg] = useState(1);
  const [crossFadeOp, setCrossFadeOp] = useState(1);
  const tooltipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastArrivalKey = useRef(arrivalKey);

  const driftPhase = useSharedValue(0);
  const bankPhase = useSharedValue(0);
  const jetPulse = useSharedValue(0);
  const chipPulse = useSharedValue(0);

  useEffect(() => {
    if (!running) {
      driftPhase.value = 0;
      bankPhase.value = 0;
      jetPulse.value = 0;
      chipPulse.value = 0;
      return;
    }
    const pulseMs = Math.max(400, Math.round(1000 / Math.max(0.25, beamPulseHz)));
    driftPhase.value = withRepeat(withTiming(1, { duration: 11000, easing: Easing.linear }), -1, false);
    bankPhase.value = withRepeat(
      withTiming(1, { duration: SPACEFLIGHT_CONFIG.STATION_BANK_PERIOD_SEC * 1000, easing: Easing.linear }),
      -1,
      false
    );
    jetPulse.value = withRepeat(withTiming(1, { duration: pulseMs, easing: Easing.inOut(Easing.sin) }), -1, true);
    chipPulse.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [running, beamPulseHz, driftPhase, bankPhase, jetPulse, chipPulse]);

  useEffect(() => {
    if (!running) return;
    let rafId = 0;
    let last = 0;
    const startMs = Date.now();
    const tick = (now: number) => {
      if (now - last >= 60) {
        last = now;
        const t = (Date.now() - startMs) / 1000;
        setCoilPulse(0.5 + 0.5 * Math.sin(t * 2.4));
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [running]);

  // Warp arrival: diagonal 68° jet streak deceleration + crisp cyan flash + single haptic tick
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

    audioService.play('rocket', 0.45);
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

  const builtSet = useMemo(() => new Set(builtModuleIds), [builtModuleIds]);
  const buildingMod = buildingModuleId
    ? sector.modules.find((m) => m.id === buildingModuleId) ?? null
    : null;
  const leftCoilBuilt = builtSet.has('left_coil_wing');
  const rightCoilBuilt = builtSet.has('right_coil_wing');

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

  const { panX, panY, panHandlers } = useHubPan(64, 64, sector.sector_id, handleTapCheck);

  const l2Style = useAnimatedStyle(() => {
    const a = driftPhase.value * Math.PI * 2;
    return {
      transform: [
        { translateX: tiltX.value * (bgShift * 0.5) + Math.sin(a) * 5 + panX.value * 0.55 },
        { translateY: tiltY.value * (bgShift * 0.5) + Math.cos(a) * 3 + panY.value * 0.55 },
        { scale: Math.max(1.0, motion.layer2_overscan * 0.96) * Math.min(1.08, approachScale) },
      ],
    };
  });

  const jetGlowStyle = useAnimatedStyle(() => ({
    opacity: reducedMotion ? 0.14 : 0.18 + jetPulse.value * 0.30,
    transform: [{ rotate: `${-jetAngleDeg}deg` }, { scaleY: 0.85 + jetPulse.value * 0.35 }],
  }));

  const l3Style = useAnimatedStyle(() => {
    const a = driftPhase.value * Math.PI * 2;
    const b = bankPhase.value * Math.PI * 2;
    const figX = Math.sin(a) * (SPACEFLIGHT_CONFIG.STATION_DRIFT_PX * 0.72);
    const figY = Math.sin(a * 2) * (SPACEFLIGHT_CONFIG.STATION_DRIFT_PX * 0.42);
    const roll = Math.sin(b) * 2.0;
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

  const affordable = nextModule ? availableStars >= nextModule.star_cost : false;
  const chipPos = useMemo(() => {
    if (!nextModule) return null;
    const [ax, ay] = mapPt(nextModule.anchor_xy[0], nextModule.anchor_xy[1]);
    return {
      left: Math.max(18, Math.min(W - 196, ax - 88)),
      top: Math.max(120, Math.min(H - 220, ay + 24)),
    };
  }, [nextModule, W, H, drawW, drawH, offsetX, offsetY]);

  // Exact bright pulsar core in hub_s3_layer2_pulsar_bg.png
  const [pulsarX, pulsarY] = mapPt(0.258, 0.326);
  const showingArrival = arrivalProg < 0.99 && !reducedMotion;

  return (
    <View style={[StyleSheet.absoluteFill, { opacity: crossFadeOp, backgroundColor: '#03060E' }]}>
      {/* a. LAYER 2: Pulsar & nebula backdrop + 1.25 Hz diagonal jet pulse */}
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
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: pulsarX - W * 0.65,
              top: pulsarY - 9,
              width: W * 1.3,
              height: 18,
            },
            jetGlowStyle,
          ]}
        >
          <LinearGradient
            colors={[
              'rgba(124,224,255,0)',
              'rgba(124,224,255,0.65)',
              'rgba(255,255,255,0.92)',
              'rgba(124,224,255,0.65)',
              'rgba(124,224,255,0)',
            ]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </Animated.View>

      {/* b. Moving 3D Z-depth starfield (140 stars along 68° diagonal jet stream, ABOVE Layer 2) */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Starfield3D
          width={W}
          height={H}
          mode="diagonal_jet_stream"
          jetAngleDeg={jetAngleDeg}
          starCount={motion.star_count ?? 140}
          speedMultiplier={1.12}
          vanishX={0.258}
          vanishY={0.326}
          tintPrimary="#7CE0FF"
          tintSecondary="#D2B8FF"
          showForegroundDebris={false}
          active={active}
          reducedMotion={reducedMotion}
        />
      </View>

      {/* c. LAYER 3: Transparent 6-arm station stack + masked restored arms + coil pulse + stabilizer exhaust */}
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
                <Group key={`s3_mod_${m.id}`} clip={clipPath} opacity={op}>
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
                      color="#E2F7FF"
                      opacity={Math.max(0, (1 - buildProgress) * 0.72)}
                    >
                      <BlurMask blur={28} style="normal" />
                    </Circle>
                  )}
                </Group>
              );
            })}

          {/* Breathing cyan pulse strictly on built Left / Right Coil Wings */}
          {running && leftCoilBuilt && (
            <Circle
              cx={offsetX + 0.18 * drawW}
              cy={offsetY + 0.52 * drawH}
              r={drawW * 0.085}
              color="#7CE0FF"
              opacity={0.18 + coilPulse * 0.22}
            >
              <BlurMask blur={18} style="normal" />
            </Circle>
          )}
          {running && rightCoilBuilt && (
            <Circle
              cx={offsetX + 0.80 * drawW}
              cy={offsetY + 0.49 * drawH}
              r={drawW * 0.085}
              color="#7CE0FF"
              opacity={0.18 + coilPulse * 0.22}
            >
              <BlurMask blur={18} style="normal" />
            </Circle>
          )}

          {/* Flickering blue station-keeping exhaust strictly beneath bottom Stabilizer Pod */}
          <ThrusterExhaust
            thrusters={S3_THRUSTERS}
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
                    key={`s3_spk_${i}`}
                    cx={ax + Math.cos(sp.angle) * dist}
                    cy={ay + Math.sin(sp.angle) * dist + p * p * 18}
                    r={Math.max(0.8, sp.size * (1 - p * 0.55))}
                    color={sp.gold ? '#7CE0FF' : '#FFFFFF'}
                    opacity={Math.max(0, 1 - p * 1.15)}
                  />
                );
              })}
            </Group>
          )}
        </Canvas>
      </Animated.View>

      {/* d. LAYER 4: Fast foreground diagonal plasma wisps & micrometeorite streaks */}
      <Animated.View style={[StyleSheet.absoluteFill, l4Style]} pointerEvents="none">
        <Starfield3D
          width={W}
          height={H}
          mode="diagonal_jet_stream"
          jetAngleDeg={jetAngleDeg}
          starCount={SPACEFLIGHT_CONFIG.FG_STAR_COUNT}
          speedMultiplier={1.85}
          vanishX={0.258}
          vanishY={0.326}
          tintPrimary="#B0F0FF"
          tintSecondary="#D8C2FF"
          accentEmber="#7CE0FF"
          showForegroundDebris
          active={active}
          reducedMotion={reducedMotion}
        />

        {/* Crisp cyan warp arrival flash (~0.62s) */}
        {showingArrival && (
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: '#7CE0FF', opacity: Math.max(0, (1 - arrivalProg) * 0.34) },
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
        <Animated.View style={[styles.chipAnchor, chipPos, affordable && running ? chipPulseStyle : undefined]}>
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
              <Text style={styles.chipHint}>Need {nextModule.star_cost - availableStars} more ★</Text>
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
  chipAffordable: {
    backgroundColor: 'rgba(16, 36, 48, 0.92)',
    borderColor: '#7CE0FF',
    shadowColor: '#7CE0FF',
    shadowOpacity: 0.55,
  },
  chipLocked: {
    backgroundColor: 'rgba(16, 22, 34, 0.88)',
    borderColor: 'rgba(148, 174, 206, 0.4)',
  },
  chipText: { color: '#CCF6FF', fontSize: 12, fontWeight: '800', letterSpacing: 0.8 },
  chipTextLocked: { color: COLORS.textSecondary },
  chipHint: { color: '#9AB0CC', fontSize: 10, fontWeight: '600', marginTop: 1 },
  stageCallout: {
    position: 'absolute',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(14, 28, 42, 0.90)',
    borderWidth: 1,
    borderColor: '#7CE0FF',
    zIndex: 12,
  },
  stageCalloutText: { color: '#CCF6FF', fontSize: 14, fontWeight: '900', letterSpacing: 1.4 },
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
    borderColor: 'rgba(124, 224, 255, 0.55)',
    alignItems: 'center',
    gap: 3,
    zIndex: 15,
  },
  tooltipTitle: { color: '#FFFFFF', fontSize: 13, fontWeight: '800', letterSpacing: 1 },
  tooltipSub: { color: COLORS.textSecondary, fontSize: 11, textAlign: 'center', lineHeight: 15 },
  tooltipBadge: { color: COLORS.cyan, fontSize: 10, fontWeight: '800', letterSpacing: 1.4, marginTop: 2 },
});
