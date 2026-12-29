import React, { useEffect } from 'react';
import { Image, StyleSheet, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { DEEP_SPACE_BG } from '../../data/celestialAssets';
import { SPACEFLIGHT_CONFIG, SpaceflightMode } from '../../config/spaceflightConfig';
import { DimRect, Starfield3D } from '../Spaceflight/Starfield3D';

interface Props {
  colors?: [string, string, string];
  variant?: 'default' | 'home' | 'map' | 'game';
  mode?: SpaceflightMode;
  speedMultiplier?: number;
  surgeActive?: boolean;
  dimRect?: DimRect | null;
  active?: boolean;
  reducedMotion?: boolean;
  tintPrimary?: string;
  tintSecondary?: string;
  children?: React.ReactNode;
}

export function SpaceBackground({
  variant = 'default',
  mode = 'outward',
  speedMultiplier = 1,
  surgeActive = false,
  dimRect,
  active = true,
  reducedMotion = false,
  tintPrimary = '#9CE8FF',
  tintSecondary = '#FFE0A3',
  children,
}: Props) {
  const { width: W, height: H } = useWindowDimensions();
  const drift = useSharedValue(0);

  useEffect(() => {
    if (!active || reducedMotion) {
      drift.value = 0;
      return;
    }
    drift.value = withRepeat(
      withTiming(1, { duration: 18000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [active, reducedMotion, drift]);

  const bgStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: (drift.value - 0.5) * 18 },
      { translateY: (drift.value - 0.5) * 12 },
      { scale: 1.08 + drift.value * 0.04 },
    ],
  }));

  // Default Match-3 central board dimming rectangle so stars stay bright in gutters
  // and soft (~0.18 alpha) behind the 8x8 tiles.
  const effectiveDimRect: DimRect | null =
    dimRect !== undefined
      ? dimRect
      : variant === 'game'
      ? {
          x: 6,
          y: Math.max(120, H * 0.24),
          width: W - 12,
          height: Math.min(W - 12, H * 0.54),
        }
      : null;

  return (
    <View style={styles.root}>
      {/* Layer 1: Gently drifting deep-space starfield & nebula backdrop */}
      <Animated.View style={[StyleSheet.absoluteFill, bgStyle]} pointerEvents="none">
        <Image source={DEEP_SPACE_BG} style={StyleSheet.absoluteFill} resizeMode="cover" />
      </Animated.View>

      {/* Dark atmospheric contrast vignette */}
      <LinearGradient
        colors={
          variant === 'game'
            ? ['rgba(6, 9, 18, 0.44)', 'rgba(6, 9, 18, 0.26)', 'rgba(6, 9, 18, 0.54)']
            : ['rgba(6, 9, 18, 0.36)', 'rgba(6, 9, 18, 0.20)', 'rgba(6, 9, 18, 0.48)']
        }
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />

      {/* Subtle shimmer behind 8x8 grid during cascade/power-up speed surge */}
      {surgeActive && !reducedMotion && (
        <LinearGradient
          colors={[
            `${tintPrimary}33`,
            `${tintSecondary}26`,
            'rgba(0, 0, 0, 0.0)',
          ]}
          start={{ x: 0.15, y: 0.1 }}
          end={{ x: 0.85, y: 0.9 }}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />
      )}

      {/* Layer 2: Real 3D Z-depth racing starfield ABOVE the opaque backdrop */}
      <Starfield3D
        width={W}
        height={H}
        mode={mode}
        starCount={variant === 'game' ? SPACEFLIGHT_CONFIG.STAR_COUNT : 128}
        speedMultiplier={variant === 'game' ? speedMultiplier * 0.85 : speedMultiplier}
        tintPrimary={tintPrimary}
        tintSecondary={tintSecondary}
        accentEmber={tintSecondary}
        emberCount={
          mode === 'orbital_inward'
            ? 18
            : mode === 'vortex_pull_warp'
            ? 20
            : mode === 'upward_ember_surge'
            ? 22
            : 0
        }
        showForegroundDebris={variant !== 'game'}
        dimRect={effectiveDimRect}
        active={active}
        reducedMotion={reducedMotion}
      />

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: '#070A14',
  },
});
