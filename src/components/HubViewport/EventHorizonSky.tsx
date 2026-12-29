import React, { useEffect, useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { CELESTIAL_SPRITES } from '../../data/celestialAssets';

interface Props {
  width: number;
  height: number;
  drawW: number;
  drawH: number;
  offsetX: number;
  offsetY: number;
  active: boolean;
  reducedMotion: boolean;
}

interface StarSeed {
  id: number;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  size: number;
  color: string;
  baseOpacity: number;
  twinkleMs: number;
  twinkleDelay: number;
}

// Keep stars in upper/lower deep-space zones and outer flanks so the station stays crisp & clear
function isOpenSky(nx: number, ny: number): boolean {
  if (ny < 0.31 || ny > 0.70) return true;
  if (nx < 0.14 || nx > 0.88) return true;
  return false;
}

const STAR_SEEDS: StarSeed[] = (() => {
  const out: StarSeed[] = [];
  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
  let attempts = 0;
  while (out.length < 44 && attempts < 260) {
    attempts++;
    const x = rand();
    const y = rand();
    if (!isOpenSky(x, y)) continue;
    const tier = out.length % 3;
    out.push({
      id: out.length,
      x,
      y,
      size: tier === 0 ? 1.5 : tier === 1 ? 2.2 : 3.0,
      color: tier === 0 ? '#DCEBFF' : tier === 1 ? '#FFE4B0' : '#9CE8FF',
      baseOpacity: tier === 0 ? 0.52 : tier === 1 ? 0.68 : 0.78,
      twinkleMs: 1800 + Math.floor(rand() * 2400),
      twinkleDelay: Math.floor(rand() * 2200),
    });
  }
  return out;
})();

function TwinklingStar({
  star,
  width,
  height,
  active,
}: {
  star: StarSeed;
  width: number;
  height: number;
  active: boolean;
}) {
  const op = useSharedValue(star.baseOpacity * 0.65);

  useEffect(() => {
    if (!active) {
      op.value = star.baseOpacity * 0.5;
      return;
    }
    op.value = withDelay(
      star.twinkleDelay,
      withRepeat(
        withSequence(
          withTiming(star.baseOpacity, {
            duration: star.twinkleMs,
            easing: Easing.inOut(Easing.sin),
          }),
          withTiming(star.baseOpacity * 0.18, {
            duration: star.twinkleMs,
            easing: Easing.inOut(Easing.sin),
          })
        ),
        -1,
        false
      )
    );
  }, [active, op, star.baseOpacity, star.twinkleDelay, star.twinkleMs]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: op.value,
  }));

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: star.x * width,
          top: star.y * height,
          width: star.size,
          height: star.size,
          borderRadius: star.size / 2,
          backgroundColor: star.color,
        },
        animStyle,
      ]}
    />
  );
}

function ShootingStar({
  topPct,
  angleDeg,
  durationMs,
  delayMs,
  width,
  height,
  active,
  tint,
}: {
  topPct: number;
  angleDeg: number;
  durationMs: number;
  delayMs: number;
  width: number;
  height: number;
  active: boolean;
  tint: string;
}) {
  const prog = useSharedValue(0);

  useEffect(() => {
    if (!active) {
      prog.value = 0;
      return;
    }
    prog.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) }),
          withTiming(1, { duration: durationMs }),
          withTiming(0, { duration: 0 })
        ),
        -1,
        false
      )
    );
  }, [active, delayMs, durationMs, prog]);

  const style = useAnimatedStyle(() => {
    const p = prog.value;
    const vis = p > 0 && p < 0.99 ? Math.sin(p * Math.PI) * 0.9 : 0;
    return {
      opacity: vis,
      transform: [
        { translateX: -120 + p * (width + 240) },
        { translateY: p * (height * 0.14) },
        { rotate: `${angleDeg}deg` },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          top: topPct * height,
          left: 0,
          width: 110,
          height: 2,
        },
        style,
      ]}
    >
      <LinearGradient
        colors={['rgba(255,255,255,0)', tint, '#FFFFFF']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
}

function DriftingGalaxy({
  source,
  size,
  baseLeft,
  baseTop,
  driftX,
  driftY,
  spinMs,
  driftMs,
  reverse,
  opacity,
  tiltDeg,
  active,
}: {
  source: number;
  size: number;
  baseLeft: number;
  baseTop: number;
  driftX: number;
  driftY: number;
  spinMs: number;
  driftMs: number;
  reverse?: boolean;
  opacity: number;
  tiltDeg: number;
  active: boolean;
}) {
  const spin = useSharedValue(0);
  const drift = useSharedValue(0);

  useEffect(() => {
    if (!active) {
      spin.value = 0;
      drift.value = 0;
      return;
    }
    spin.value = withRepeat(
      withTiming(1, { duration: spinMs, easing: Easing.linear }),
      -1,
      false
    );
    drift.value = withRepeat(
      withTiming(1, { duration: driftMs, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [active, spin, drift, spinMs, driftMs]);

  const animStyle = useAnimatedStyle(() => {
    const angle = (reverse ? -1 : 1) * spin.value * 360;
    return {
      opacity: opacity * (0.85 + drift.value * 0.15),
      transform: [
        { translateX: (drift.value - 0.5) * driftX },
        { translateY: (drift.value - 0.5) * driftY },
        { rotate: `${tiltDeg}deg` },
        { scaleY: 0.62 },
        { rotate: `${angle}deg` },
      ],
    };
  });

  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: baseLeft - size / 2,
          top: baseTop - size / 2,
          width: size,
          height: size,
        },
        animStyle,
      ]}
    >
      <Image source={source} style={styles.galaxyImg} resizeMode="contain" />
    </Animated.View>
  );
}

/**
 * UI-thread GPU-animated moving sky layer for Sector 2: Event Horizon.
 * Features drifting parallax starfield, nebula mist drift, subtle accretion-disk
 * photon rotation aligned to Gargantua, and occasional shooting-star streaks.
 */
export function EventHorizonSky({
  width,
  height,
  drawW,
  drawH,
  offsetX,
  offsetY,
  active,
  reducedMotion,
}: Props) {
  const shouldAnimate = active && !reducedMotion;

  const driftSlow = useSharedValue(0);
  const driftFast = useSharedValue(0);
  const nebulaDrift = useSharedValue(0);
  const diskSpin = useSharedValue(0);

  useEffect(() => {
    if (!shouldAnimate) {
      driftSlow.value = 0;
      driftFast.value = 0;
      nebulaDrift.value = 0;
      diskSpin.value = 0;
      return;
    }
    driftSlow.value = withRepeat(
      withTiming(1, { duration: 48000, easing: Easing.linear }),
      -1,
      false
    );
    driftFast.value = withRepeat(
      withTiming(1, { duration: 28000, easing: Easing.linear }),
      -1,
      false
    );
    nebulaDrift.value = withRepeat(
      withTiming(1, { duration: 16000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    diskSpin.value = withRepeat(
      withTiming(1, { duration: 24000, easing: Easing.linear }),
      -1,
      false
    );
  }, [shouldAnimate, driftSlow, driftFast, nebulaDrift, diskSpin]);

  const slowLayerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -driftSlow.value * width }],
  }));

  const fastLayerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -driftFast.value * width }],
  }));

  const nebulaUpperStyle = useAnimatedStyle(() => ({
    opacity: 0.16 + nebulaDrift.value * 0.1,
    transform: [
      { translateX: (nebulaDrift.value - 0.5) * 34 },
      { translateY: (nebulaDrift.value - 0.5) * 18 },
      { scale: 1 + nebulaDrift.value * 0.08 },
    ],
  }));

  const nebulaLowerStyle = useAnimatedStyle(() => ({
    opacity: 0.18 + (1 - nebulaDrift.value) * 0.1,
    transform: [
      { translateX: (0.5 - nebulaDrift.value) * 28 },
      { translateY: (nebulaDrift.value - 0.5) * 14 },
      { scale: 1.04 - nebulaDrift.value * 0.06 },
    ],
  }));

  // Aligned to the Gargantua black hole shadow center (~0.195, 0.39) in hub_s2 artwork
  const bhCenter = useMemo(
    () => ({
      x: offsetX + 0.195 * drawW,
      y: offsetY + 0.39 * drawH,
      r: Math.max(92, drawW * 0.24),
    }),
    [offsetX, offsetY, drawW, drawH]
  );

  const diskOrbitStyle = useAnimatedStyle(() => ({
    transform: [
      { rotate: '-18deg' },
      { scaleY: 0.28 },
      { rotate: `${diskSpin.value * 360}deg` },
    ],
  }));

  const slowStars = useMemo(() => STAR_SEEDS.filter((_, i) => i % 2 === 0), []);
  const fastStars = useMemo(() => STAR_SEEDS.filter((_, i) => i % 2 === 1), []);

  if (!shouldAnimate) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Subtle drifting violet & cyan nebula mist clouds in open upper/lower sky */}
      <Animated.View
        style={[
          styles.nebulaUpper,
          { left: width * 0.32, top: -height * 0.04, width: width * 0.85, height: height * 0.38 },
          nebulaUpperStyle,
        ]}
      >
        <LinearGradient
          colors={['rgba(0, 0, 0, 0)', 'rgba(124, 68, 220, 0.34)', 'rgba(64, 180, 245, 0.18)', 'rgba(0, 0, 0, 0)']}
          start={{ x: 0.0, y: 0.15 }}
          end={{ x: 1.0, y: 0.85 }}
          style={styles.nebulaGrad}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.nebulaLower,
          { left: -width * 0.18, bottom: height * 0.02, width: width * 0.9, height: height * 0.34 },
          nebulaLowerStyle,
        ]}
      >
        <LinearGradient
          colors={['rgba(0, 0, 0, 0)', 'rgba(130, 74, 210, 0.28)', 'rgba(245, 184, 75, 0.14)', 'rgba(0, 0, 0, 0)']}
          start={{ x: 0.0, y: 0.15 }}
          end={{ x: 1.0, y: 0.85 }}
          style={styles.nebulaGrad}
        />
      </Animated.View>

      {/* Slowly rotating & drifting distant spiral galaxies and nebula in open space */}
      <DriftingGalaxy
        source={CELESTIAL_SPRITES.spiral_galaxy}
        size={128}
        baseLeft={width * 0.78}
        baseTop={height * 0.21}
        driftX={38}
        driftY={18}
        spinMs={52000}
        driftMs={19000}
        opacity={0.58}
        tiltDeg={-18}
        active={shouldAnimate}
      />
      <DriftingGalaxy
        source={CELESTIAL_SPRITES.spiral_galaxy}
        size={88}
        baseLeft={width * 0.18}
        baseTop={height * 0.74}
        driftX={30}
        driftY={-16}
        spinMs={68000}
        driftMs={24000}
        reverse
        opacity={0.48}
        tiltDeg={22}
        active={shouldAnimate}
      />
      <DriftingGalaxy
        source={CELESTIAL_SPRITES.planetary_nebula}
        size={64}
        baseLeft={width * 0.14}
        baseTop={height * 0.17}
        driftX={-24}
        driftY={14}
        spinMs={80000}
        driftMs={21000}
        opacity={0.34}
        tiltDeg={10}
        active={shouldAnimate}
      />

      {/* Seamless parallax drifting star layer 1 (slow deep stars) */}
      <Animated.View style={[StyleSheet.absoluteFill, { width: width * 2 }, slowLayerStyle]}>
        <View style={[styles.tile, { width, height, left: 0 }]}>
          {slowStars.map((st) => (
            <TwinklingStar key={`s1a_${st.id}`} star={st} width={width} height={height} active={shouldAnimate} />
          ))}
        </View>
        <View style={[styles.tile, { width, height, left: width }]}>
          {slowStars.map((st) => (
            <TwinklingStar key={`s1b_${st.id}`} star={st} width={width} height={height} active={shouldAnimate} />
          ))}
        </View>
      </Animated.View>

      {/* Seamless parallax drifting star layer 2 (faster mid stars) */}
      <Animated.View style={[StyleSheet.absoluteFill, { width: width * 2 }, fastLayerStyle]}>
        <View style={[styles.tile, { width, height, left: 0 }]}>
          {fastStars.map((st) => (
            <TwinklingStar key={`s2a_${st.id}`} star={st} width={width} height={height} active={shouldAnimate} />
          ))}
        </View>
        <View style={[styles.tile, { width, height, left: width }]}>
          {fastStars.map((st) => (
            <TwinklingStar key={`s2b_${st.id}`} star={st} width={width} height={height} active={shouldAnimate} />
          ))}
        </View>
      </Animated.View>

      {/* Subtle orbiting amber photon particles circling Gargantua's accretion plane */}
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: bhCenter.x - bhCenter.r,
            top: bhCenter.y - bhCenter.r,
            width: bhCenter.r * 2,
            height: bhCenter.r * 2,
            borderRadius: bhCenter.r,
            borderWidth: 1.5,
            borderColor: 'rgba(255, 204, 112, 0.22)',
          },
          diskOrbitStyle,
        ]}
      >
        <View style={[styles.diskGlint, { top: -3, left: bhCenter.r - 4 }]} />
        <View style={[styles.diskGlintSmall, { bottom: -2, left: bhCenter.r * 0.55 }]} />
        <View style={[styles.diskGlintSmall, { top: bhCenter.r * 0.28, right: 2 }]} />
      </Animated.View>

      {/* Occasional quiet shooting stars across upper sky */}
      <ShootingStar
        topPct={0.14}
        angleDeg={19}
        durationMs={9000}
        delayMs={1800}
        width={width}
        height={height}
        active={shouldAnimate}
        tint="rgba(124, 224, 255, 0.85)"
      />
      <ShootingStar
        topPct={0.24}
        angleDeg={15}
        durationMs={14000}
        delayMs={7200}
        width={width}
        height={height}
        active={shouldAnimate}
        tint="rgba(245, 198, 96, 0.85)"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    position: 'absolute',
    top: 0,
  },
  nebulaUpper: {
    position: 'absolute',
    borderRadius: 999,
    overflow: 'hidden',
  },
  nebulaLower: {
    position: 'absolute',
    borderRadius: 999,
    overflow: 'hidden',
  },
  nebulaGrad: {
    flex: 1,
    borderRadius: 999,
  },
  diskGlint: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255, 228, 156, 0.85)',
    shadowColor: '#F5B84B',
    shadowOpacity: 0.9,
    shadowRadius: 8,
  },
  diskGlintSmall: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: 'rgba(255, 204, 112, 0.72)',
  },
  galaxyImg: {
    width: '100%',
    height: '100%',
  },
});
