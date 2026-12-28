import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { BUTTON_LIPS, GRADIENTS, RADII } from '../../theme';

export type ButtonVariant = 'green' | 'gold' | 'purple' | 'cyan' | 'danger' | 'dark';

interface Props {
  label?: string;
  onPress: () => void;
  variant?: ButtonVariant;
  disabled?: boolean;
  height?: number;
  depth?: number;
  fontSize?: number;
  leftIcon?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  radius?: number;
  children?: React.ReactNode;
}

const VARIANT_CONFIG: Record<
  ButtonVariant,
  { colors: [string, string, string]; lip: string; rim: string; textColor: string; textShadow: string }
> = {
  green: {
    colors: GRADIENTS.playButton,
    lip: BUTTON_LIPS.green,
    rim: '#C8FFD6',
    textColor: '#FFFFFF',
    textShadow: 'rgba(6, 78, 34, 0.9)',
  },
  gold: {
    colors: GRADIENTS.goldButton,
    lip: BUTTON_LIPS.gold,
    rim: '#FFF7C2',
    textColor: '#4A2000',
    textShadow: 'rgba(255, 240, 170, 0.7)',
  },
  purple: {
    colors: GRADIENTS.purpleButton,
    lip: BUTTON_LIPS.purple,
    rim: '#EED6FF',
    textColor: '#FFFFFF',
    textShadow: 'rgba(42, 10, 110, 0.85)',
  },
  cyan: {
    colors: GRADIENTS.cyanPill,
    lip: BUTTON_LIPS.cyan,
    rim: '#D1F7FF',
    textColor: '#FFFFFF',
    textShadow: 'rgba(7, 45, 115, 0.85)',
  },
  danger: {
    colors: GRADIENTS.dangerButton,
    lip: BUTTON_LIPS.danger,
    rim: '#FFD1DC',
    textColor: '#FFFFFF',
    textShadow: 'rgba(98, 4, 28, 0.9)',
  },
  dark: {
    colors: ['#32408C', '#202A66', '#141B46'],
    lip: BUTTON_LIPS.dark,
    rim: 'rgba(140, 200, 255, 0.65)',
    textColor: '#FFFFFF',
    textShadow: 'rgba(5, 8, 25, 0.85)',
  },
};

export function GlossyButton({
  label,
  onPress,
  variant = 'green',
  disabled = false,
  height = 58,
  depth = 6,
  fontSize = 20,
  leftIcon,
  style,
  contentStyle,
  radius = RADII.pill,
  children,
}: Props) {
  const pressed = useSharedValue(0);
  const cfg = VARIANT_CONFIG[variant];

  const faceStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: pressed.value * (depth - 1) },
      { scale: 1 - pressed.value * 0.025 },
    ],
  }));

  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      onPressIn={() => {
        pressed.value = withSpring(1, { damping: 18, stiffness: 450 });
      }}
      onPressOut={() => {
        pressed.value = withSpring(0, { damping: 12, stiffness: 320 });
      }}
      style={[
        styles.outer,
        { height: height + depth, opacity: disabled ? 0.52 : 1 },
        style,
      ]}
    >
      {/* 3D Extruded Bottom Lip */}
      <View
        style={[
          styles.lip,
          {
            top: depth,
            height,
            borderRadius: radius,
            backgroundColor: cfg.lip,
          },
        ]}
      />

      {/* Pressable Glossy Face */}
      <Animated.View style={[styles.faceWrap, { height, borderRadius: radius }, faceStyle]}>
        <LinearGradient
          colors={cfg.colors}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={[
            styles.face,
            {
              height,
              borderRadius: radius,
              borderColor: cfg.rim,
            },
            contentStyle,
          ]}
        >
          {/* Crisp Glossy Top Reflection Band */}
          <View
            pointerEvents="none"
            style={[
              styles.gloss,
              { borderRadius: radius },
            ]}
          />
          {/* Subtle Specular Pill Highlight */}
          <View pointerEvents="none" style={styles.specularDot} />

          {children ? (
            children
          ) : (
            <View style={styles.row}>
              {leftIcon}
              {label ? (
                <Text
                  style={[
                    styles.label,
                    {
                      fontSize,
                      color: cfg.textColor,
                      textShadowColor: cfg.textShadow,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
              ) : null}
            </View>
          )}
        </LinearGradient>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'relative',
    justifyContent: 'flex-start',
  },
  lip: {
    position: 'absolute',
    left: 0,
    right: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 10,
  },
  faceWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  face: {
    width: '100%',
    borderWidth: 2.2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
    overflow: 'hidden',
  },
  gloss: {
    position: 'absolute',
    top: 2,
    left: 6,
    right: 6,
    height: '44%',
    backgroundColor: 'rgba(255, 255, 255, 0.28)',
  },
  specularDot: {
    position: 'absolute',
    top: 5,
    left: 16,
    width: 14,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.65)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: {
    fontWeight: '900',
    letterSpacing: 1.3,
    textShadowOffset: { width: 0, height: 2.5 },
    textShadowRadius: 3,
  },
});
