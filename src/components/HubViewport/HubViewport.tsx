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
import { HUB_ASSETS, SectorConfig, SectorModuleConfig } from '../../data/sectors';
import { COLORS, RADII } from '../../theme';

const IMG_W = 1125;
const IMG_H = 2000;
const IMG_ASPECT = IMG_W / IMG_H; // 9:16 = 0.5625

interface Props {
  sector: SectorConfig;
  builtModuleIds: string[];
  nextModule: SectorModuleConfig | null;
  availableStars: number;
  buildingModuleId: string | null;
  buildProgress: number; // 0..1 during weld animation
  reducedMotion: boolean;
  active: boolean; // pause idle drift/glow when modal or game screen is active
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

function buildCoverTransform(viewW: number, viewH: number) {
  const viewAspect = viewW / Math.max(1, viewH);
  let drawW = viewW;
  let drawH = viewH;
  if (viewAspect > IMG_ASPECT) {
    // Wider than 9:16: fit width, crop top/bottom slightly
    drawW = viewW;
    drawH = viewW / IMG_ASPECT;
  } else {
    // Taller than 9:16: fit height, crop left/right slightly
    drawH = viewH;
    drawW = viewH * IMG_ASPECT;
  }
  const offsetX = (viewW - drawW) / 2;
  const offsetY = (viewH - drawH) / 2;
  return { drawW, drawH, offsetX, offsetY };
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

export function HubViewport({
  sector,
  builtModuleIds,
  nextModule,
  availableStars,
  buildingModuleId,
  buildProgress,
  reducedMotion,
  active,
  onBuildPress,
}: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const baseImg = useImage(HUB_ASSETS.baseWireframe);
  const fullImg = useImage(HUB_ASSETS.fullRestored);

  const { drawW, drawH, offsetX, offsetY } = useMemo(() => buildCoverTransform(W, H), [W, H]);

  const [tooltipMod, setTooltipMod] = useState<SectorModuleConfig | null>(null);
  const tooltipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Subtle ambient drift (±2px float) & pulse on affordable chip — paused when inactive/reducedMotion
  const floatVal = useSharedValue(0);
  const chipPulse = useSharedValue(0);

  useEffect(() => {
    if (!active || reducedMotion) {
      floatVal.value = 0;
      chipPulse.value = 0;
      return;
    }
    floatVal.value = withRepeat(
      withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    chipPulse.value = withRepeat(
      withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [active, reducedMotion, floatVal, chipPulse]);

  useEffect(() => {
    return () => {
      if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
    };
  }, []);

  const driftStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (floatVal.value - 0.5) * 4 }],
  }));

  const chipPulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + chipPulse.value * 0.05 }],
  }));

  const mapPt = (nx: number, ny: number): [number, number] => [
    offsetX + nx * drawW,
    offsetY + ny * drawH,
  ];

  // Build Skia polygon clip paths cleanly in screen coordinates (Skia v2 immutable paths)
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

  const affordable = nextModule ? availableStars >= nextModule.star_cost : false;

  // Map chip anchor safely inside horizontal screen bounds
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
    // Check if user tapped any already-built module
    const hit = sector.modules.find((m) => builtSet.has(m.id) && pointInPoly(nx, ny, m.mask_polygon));
    if (hit) {
      setTooltipMod(hit);
      if (tooltipTimer.current) clearTimeout(tooltipTimer.current);
      tooltipTimer.current = setTimeout(() => setTooltipMod(null), 2600);
    } else {
      setTooltipMod(null);
    }
  };

  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, driftStyle]}>
        <Canvas style={{ width: W, height: H }} pointerEvents="none">
          {/* Layer 1: Base 0% Wireframe Blueprint (edge-to-edge) */}
          {baseImg && (
            <SkiaImage
              image={baseImg}
              x={offsetX}
              y={offsetY}
              width={drawW}
              height={drawH}
              fit="cover"
            />
          )}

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
                    fit="cover"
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
                  color="rgba(110, 212, 245, 0.16)"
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
                    color={sp.gold ? '#FFE07A' : '#FFFFFF'}
                    opacity={alpha}
                  />
                );
              })}
            </Group>
          )}
        </Canvas>
      </Animated.View>

      {/* Transparent tap target for inspecting built modules */}
      <Pressable style={StyleSheet.absoluteFill} onPress={handleViewportTap} />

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
            onPress={() => onBuildPress(nextModule)}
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
