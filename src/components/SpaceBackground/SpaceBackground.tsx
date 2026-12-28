import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { DEEP_SPACE_BG } from '../../data/celestialAssets';

interface Props {
  colors?: [string, string, string];
  variant?: 'default' | 'home' | 'map' | 'game';
  children?: React.ReactNode;
}

export function SpaceBackground({ variant = 'default', children }: Props) {
  return (
    <View style={styles.root}>
      {/* Clean photographic deep-space starfield & subtle Hubble nebula */}
      <Image source={DEEP_SPACE_BG} style={StyleSheet.absoluteFill} resizeMode="cover" />

      {/* Subtle dark atmospheric vignette so sprites pop with crisp contrast */}
      <LinearGradient
        colors={
          variant === 'game'
            ? ['rgba(6, 9, 18, 0.56)', 'rgba(6, 9, 18, 0.28)', 'rgba(6, 9, 18, 0.68)']
            : ['rgba(6, 9, 18, 0.48)', 'rgba(6, 9, 18, 0.24)', 'rgba(6, 9, 18, 0.62)']
        }
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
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
