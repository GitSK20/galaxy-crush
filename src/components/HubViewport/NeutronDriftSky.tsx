import React, { useEffect, useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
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
  pulsarCenterXY?: [number, number];
  jetAngleDeg?: number;
  beamPulseHz?: number;
  active: boolean;
  reducedMotion: boolean;
}

/**
 * Sector 3 (Neutron Drift) celestial landmark motion accent:
 * - Pulsing magnetar halo & shimmering relativistic plasma jet
 * - Slowly rotating distant spiral galaxy & planetary nebula
 * (Main 3D Z-depth racing stars and debris are handled by shared <Starfield3D />.)
 */
export function NeutronDriftSky({
  width,
  height,
  drawW,
  drawH,
  offsetX,
  offsetY,
  pulsarCenterXY = [0.30, 0.31],
  jetAngleDeg = 68,
  beamPulseHz = 1.25,
  active,
  reducedMotion,
}: Props) {
  const shouldAnimate = active && !reducedMotion;
  const pulse = useSharedValue(0);
  const jetShimmer = useSharedValue(0);
  const galSpin = useSharedValue(0);

  useEffect(() => {
    if (!shouldAnimate) {
      pulse.value = 0;
      jetShimmer.value = 0;
      galSpin.value = 0;
      return;
    }
    const pulseMs = Math.max(400, Math.round(1000 / Math.max(0.25, beamPulseHz)));
    pulse.value = withRepeat(withTiming(1, { duration: pulseMs, easing: Easing.inOut(Easing.sin) }), -1, true);
    jetShimmer.value = withRepeat(withTiming(1, { duration: Math.round(pulseMs * 1.4), easing: Easing.inOut(Easing.sin) }), -1, true);
    galSpin.value = withRepeat(withTiming(1, { duration: 48000, easing: Easing.linear }), -1, false);
  }, [shouldAnimate, beamPulseHz, pulse, jetShimmer, galSpin]);

  const magPos = useMemo(
    () => ({
      x: offsetX + pulsarCenterXY[0] * drawW,
      y: offsetY + pulsarCenterXY[1] * drawH,
      r: Math.max(58, drawW * 0.14),
    }),
    [offsetX, offsetY, drawW, drawH, pulsarCenterXY]
  );

  const haloStyle = useAnimatedStyle(() => ({
    opacity: 0.28 + pulse.value * 0.30,
    transform: [{ scale: 0.92 + pulse.value * 0.20 }],
  }));

  const jetStyle = useAnimatedStyle(() => ({
    opacity: 0.18 + jetShimmer.value * 0.28,
    transform: [{ rotate: `${-jetAngleDeg}deg` }, { scaleY: 0.85 + jetShimmer.value * 0.45 }],
  }));

  const galStyle = useAnimatedStyle(() => ({
    opacity: 0.46,
    transform: [{ rotate: '-16deg' }, { scaleY: 0.62 }, { rotate: `${galSpin.value * 360}deg` }],
  }));

  if (!shouldAnimate) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Subtle drifting cyan/sapphire distant spiral galaxy */}
      <Animated.View
        style={[
          { position: 'absolute', left: width * 0.82 - 56, top: height * 0.18 - 56, width: 112, height: 112 },
          galStyle,
        ]}
      >
        <Image source={CELESTIAL_SPRITES.spiral_galaxy} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
      </Animated.View>

      {/* Pulsing magnetar halo & relativistic jet shimmer */}
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: magPos.x - magPos.r,
            top: magPos.y - magPos.r,
            width: magPos.r * 2,
            height: magPos.r * 2,
            borderRadius: magPos.r,
            borderWidth: 2,
            borderColor: 'rgba(124, 224, 255, 0.65)',
          },
          haloStyle,
        ]}
      />
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: magPos.x - width * 0.65,
            top: magPos.y - 7,
            width: width * 1.3,
            height: 14,
          },
          jetStyle,
        ]}
      >
        <LinearGradient
          colors={[
            'rgba(124,224,255,0)',
            'rgba(124,224,255,0.68)',
            'rgba(255,255,255,0.94)',
            'rgba(124,224,255,0.68)',
            'rgba(124,224,255,0)',
          ]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}
