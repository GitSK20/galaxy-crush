import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Circle, Group, LinearGradient, Oval, Path, RadialGradient, Skia, vec } from '@shopify/react-native-skia';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

export type SpaceIconName =
  | 'coin'
  | 'heart'
  | 'star'
  | 'lock'
  | 'check'
  | 'pause'
  | 'play'
  | 'back'
  | 'settings'
  | 'gift'
  | 'sound'
  | 'music'
  | 'vibration'
  | 'zap'
  | 'rocket'
  | 'shuffle'
  | 'trophy'
  | 'ice'
  | 'asteroid'
  | 'ufo'
  | 'map'
  | 'astronaut'
  | 'comet'
  | 'crown'
  | 'clipboard'
  | 'rogue_planet'
  | 'quasar_jet'
  | 'gravitational_lens'
  | 'cme';

interface Props {
  name: SpaceIconName;
  size?: number;
  dim?: boolean;
}

export function starPath(cx: number, cy: number, spikes: number, outerR: number, innerR: number) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  const parts: string[] = [`M ${cx.toFixed(2)} ${(cy - outerR).toFixed(2)}`];
  for (let i = 0; i < spikes; i++) {
    parts.push(`L ${(cx + Math.cos(rot) * outerR).toFixed(2)} ${(cy + Math.sin(rot) * outerR).toFixed(2)}`);
    rot += step;
    parts.push(`L ${(cx + Math.cos(rot) * innerR).toFixed(2)} ${(cy + Math.sin(rot) * innerR).toFixed(2)}`);
    rot += step;
  }
  parts.push('Z');
  return Skia.Path.MakeFromSVGString(parts.join(' '))!;
}

/** Draw a rich cartoon outer-space tile shape onto any Skia Canvas at (cx, cy) with radius r. */
export function renderPlanetShape(
  shape:
    | 'ringed_planet'
    | 'crater_planet'
    | 'star'
    | 'spiral_galaxy'
    | 'alien_moon'
    | 'solar_orb'
    | 'ringed_gas_giant'
    | 'black_hole_tile'
    | 'planetary_nebula'
    | 'pulsar',
  cx: number,
  cy: number,
  r: number,
  colors: { primaryColor: string; lightColor: string; darkColor: string; accentColor: string }
) {
  switch (shape) {
    case 'ringed_planet': {
      // Back ring arc + glossy sphere + front sweeping ring arc!
      const ringW = r * 1.38;
      const ringH = r * 0.42;
      const ringBack = Skia.Path.MakeFromSVGString(
        `M ${(cx - ringW).toFixed(2)} ${(cy + r * 0.08).toFixed(2)} A ${ringW.toFixed(2)} ${ringH.toFixed(2)} -16 0 1 ${(cx + ringW).toFixed(2)} ${(cy - r * 0.16).toFixed(2)}`
      )!;
      const ringFront = Skia.Path.MakeFromSVGString(
        `M ${(cx + ringW).toFixed(2)} ${(cy - r * 0.16).toFixed(2)} A ${ringW.toFixed(2)} ${ringH.toFixed(2)} -16 0 1 ${(cx - ringW).toFixed(2)} ${(cy + r * 0.08).toFixed(2)}`
      )!;
      const band = Skia.Path.MakeFromSVGString(
        `M ${(cx - r * 0.78).toFixed(2)} ${(cy - r * 0.1).toFixed(2)} Q ${cx.toFixed(2)} ${(cy + r * 0.25).toFixed(2)} ${(cx + r * 0.78).toFixed(2)} ${(cy - r * 0.04).toFixed(2)}`
      )!;
      return (
        <Group>
          {/* Soft ambient halo */}
          <Circle cx={cx} cy={cy} r={r * 1.08} color="rgba(43,210,245,0.22)" />
          {/* Back ring */}
          <Path path={ringBack} style="stroke" strokeWidth={r * 0.24} strokeCap="round" color="#D98A2B" />
          <Path path={ringBack} style="stroke" strokeWidth={r * 0.13} strokeCap="round" color="#FFE89C" />
          {/* Planet body */}
          <Circle cx={cx} cy={cy} r={r * 0.84}>
            <RadialGradient
              c={vec(cx - r * 0.3, cy - r * 0.34)}
              r={r * 1.35}
              colors={['#FFFFFF', colors.lightColor, colors.primaryColor, colors.darkColor, '#07356E']}
              positions={[0, 0.15, 0.48, 0.82, 1]}
            />
          </Circle>
          {/* Cloud stripe */}
          <Path path={band} style="stroke" strokeWidth={r * 0.15} strokeCap="round" color="rgba(255,255,255,0.26)" />
          {/* Crisp dark rim */}
          <Circle cx={cx} cy={cy} r={r * 0.84} style="stroke" strokeWidth={Math.max(1.2, r * 0.08)} color="rgba(6,38,88,0.65)" />
          {/* Front ring */}
          <Path path={ringFront} style="stroke" strokeWidth={r * 0.28} strokeCap="round" color="#B56514" />
          <Path path={ringFront} style="stroke" strokeWidth={r * 0.18} strokeCap="round" color="#FFD85C" />
          <Path path={ringFront} style="stroke" strokeWidth={r * 0.08} strokeCap="round" color="#FFF9D6" />
          {/* Specular gloss */}
          <Oval x={cx - r * 0.46} y={cy - r * 0.56} width={r * 0.42} height={r * 0.22} color="rgba(255,255,255,0.72)" />
          <Circle cx={cx - r * 0.16} cy={cy - r * 0.5} r={r * 0.07} color="rgba(255,255,255,0.85)" />
        </Group>
      );
    }

    case 'crater_planet':
      return (
        <Group>
          <Circle cx={cx} cy={cy} r={r * 1.1} color="rgba(255,75,110,0.22)" />
          <Circle cx={cx} cy={cy} r={r * 0.94}>
            <RadialGradient
              c={vec(cx - r * 0.34, cy - r * 0.38)}
              r={r * 1.48}
              colors={['#FFF0F3', colors.lightColor, colors.primaryColor, colors.darkColor, '#5C0720']}
              positions={[0, 0.14, 0.46, 0.82, 1]}
            />
          </Circle>
          {/* Faceted craters with inner rim highlight */}
          <Circle cx={cx + r * 0.28} cy={cy + r * 0.24} r={r * 0.25} color="rgba(120,8,38,0.42)" />
          <Circle cx={cx + r * 0.31} cy={cy + r * 0.28} r={r * 0.19} color="rgba(85,4,28,0.34)" />
          <Circle cx={cx - r * 0.32} cy={cy + r * 0.24} r={r * 0.16} color="rgba(120,8,38,0.36)" />
          <Circle cx={cx + r * 0.28} cy={cy - r * 0.34} r={r * 0.12} color="rgba(120,8,38,0.28)" />
          {/* Rim */}
          <Circle cx={cx} cy={cy} r={r * 0.94} style="stroke" strokeWidth={Math.max(1.2, r * 0.08)} color="rgba(96,6,30,0.6)" />
          {/* Glossy reflection */}
          <Oval x={cx - r * 0.52} y={cy - r * 0.62} width={r * 0.52} height={r * 0.28} color="rgba(255,255,255,0.66)" />
          <Circle cx={cx - r * 0.44} cy={cy - r * 0.2} r={r * 0.08} color="rgba(255,255,255,0.5)" />
        </Group>
      );

    case 'star': {
      const outer = starPath(cx, cy, 5, r * 1.12, r * 0.54);
      const inner = starPath(cx, cy, 5, r * 0.78, r * 0.36);
      return (
        <Group>
          {/* Warm golden halo */}
          <Circle cx={cx} cy={cy} r={r * 1.15} color="rgba(255,212,59,0.26)" />
          {/* Extruded shadow bevel */}
          <Path path={starPath(cx, cy + r * 0.1, 5, r * 1.12, r * 0.54)} color="#9C4700" />
          {/* Main golden body */}
          <Path path={outer}>
            <RadialGradient
              c={vec(cx - r * 0.18, cy - r * 0.24)}
              r={r * 1.3}
              colors={['#FFFFFF', '#FFF8C4', colors.primaryColor, colors.darkColor]}
              positions={[0, 0.22, 0.62, 1]}
            />
          </Path>
          {/* Inner glossy facet */}
          <Path path={inner}>
            <LinearGradient
              start={vec(cx, cy - r * 0.78)}
              end={vec(cx, cy + r * 0.7)}
              colors={['rgba(255,255,255,0.78)', 'rgba(255,215,60,0.08)']}
            />
          </Path>
          <Path path={outer} style="stroke" strokeWidth={Math.max(1.3, r * 0.09)} color="#FFF8CC" />
          {/* Sparkle glint */}
          <Circle cx={cx - r * 0.1} cy={cy - r * 0.38} r={r * 0.13} color="rgba(255,255,255,0.88)" />
        </Group>
      );
    }

    case 'spiral_galaxy': {
      const swirl1 = Skia.Path.MakeFromSVGString(
        `M ${(cx - r * 0.72).toFixed(2)} ${(cy + r * 0.12).toFixed(2)} Q ${(cx - r * 0.25).toFixed(2)} ${(cy - r * 0.75).toFixed(2)} ${(cx + r * 0.68).toFixed(2)} ${(cy - r * 0.18).toFixed(2)}`
      )!;
      const swirl2 = Skia.Path.MakeFromSVGString(
        `M ${(cx + r * 0.72).toFixed(2)} ${(cy - r * 0.12).toFixed(2)} Q ${(cx + r * 0.25).toFixed(2)} ${(cy + r * 0.75).toFixed(2)} ${(cx - r * 0.68).toFixed(2)} ${(cy + r * 0.18).toFixed(2)}`
      )!;
      return (
        <Group>
          <Circle cx={cx} cy={cy} r={r * 1.1} color="rgba(181,92,255,0.28)" />
          {/* Crystal glass orb shell */}
          <Circle cx={cx} cy={cy} r={r * 0.94}>
            <RadialGradient
              c={vec(cx, cy)}
              r={r * 1.05}
              colors={['#FFFFFF', '#FF99F1', colors.primaryColor, colors.darkColor, '#26085E']}
              positions={[0, 0.24, 0.56, 0.86, 1]}
            />
          </Circle>
          {/* Twin glowing nebula arms */}
          <Path path={swirl1} style="stroke" strokeWidth={r * 0.22} strokeCap="round" color="rgba(255,220,255,0.72)" />
          <Path path={swirl2} style="stroke" strokeWidth={r * 0.22} strokeCap="round" color="rgba(155,235,255,0.68)" />
          {/* Bright galactic core */}
          <Circle cx={cx} cy={cy} r={r * 0.28} color="#FFFFFF" />
          <Circle cx={cx} cy={cy} r={r * 0.14} color="#FFF4B0" />
          {/* Orbiting stars */}
          <Circle cx={cx - r * 0.44} cy={cy - r * 0.44} r={r * 0.09} color="#FFFFFF" />
          <Circle cx={cx + r * 0.48} cy={cy + r * 0.4} r={r * 0.08} color="#FFE89C" />
          <Circle cx={cx} cy={cy} r={r * 0.94} style="stroke" strokeWidth={Math.max(1.2, r * 0.08)} color="rgba(235,195,255,0.78)" />
          {/* Specular reflection */}
          <Oval x={cx - r * 0.48} y={cy - r * 0.64} width={r * 0.46} height={r * 0.2} color="rgba(255,255,255,0.58)" />
        </Group>
      );
    }

    case 'alien_moon':
      return (
        <Group>
          <Circle cx={cx} cy={cy} r={r * 1.08} color="rgba(54,238,157,0.22)" />
          {/* Cute little antennae */}
          <Path
            path={Skia.Path.MakeFromSVGString(
              `M ${(cx - r * 0.3).toFixed(2)} ${(cy - r * 0.72).toFixed(2)} L ${(cx - r * 0.48).toFixed(2)} ${(cy - r * 1.02).toFixed(2)} M ${(cx + r * 0.3).toFixed(2)} ${(cy - r * 0.72).toFixed(2)} L ${(cx + r * 0.48).toFixed(2)} ${(cy - r * 1.02).toFixed(2)}`
            )!}
            style="stroke"
            strokeWidth={Math.max(1.4, r * 0.12)}
            strokeCap="round"
            color="#058759"
          />
          <Circle cx={cx - r * 0.5} cy={cy - r * 1.04} r={r * 0.13} color="#A3FFCF" />
          <Circle cx={cx + r * 0.5} cy={cy - r * 1.04} r={r * 0.13} color="#A3FFCF" />
          {/* Plump glossy moon face */}
          <Circle cx={cx} cy={cy} r={r * 0.92}>
            <RadialGradient
              c={vec(cx - r * 0.3, cy - r * 0.36)}
              r={r * 1.42}
              colors={['#F0FFF7', colors.lightColor, colors.primaryColor, colors.darkColor, '#034730']}
              positions={[0, 0.16, 0.5, 0.85, 1]}
            />
          </Circle>
          {/* Rosy glowing cheeks */}
          <Oval x={cx - r * 0.62} y={cy + r * 0.08} width={r * 0.28} height={r * 0.15} color="rgba(255,140,190,0.42)" />
          <Oval x={cx + r * 0.34} y={cy + r * 0.08} width={r * 0.28} height={r * 0.15} color="rgba(255,140,190,0.42)" />
          {/* Cute big expressive eyes */}
          <Oval x={cx - r * 0.44} y={cy - r * 0.28} width={r * 0.34} height={r * 0.42} color="#053827" />
          <Oval x={cx + r * 0.1} y={cy - r * 0.28} width={r * 0.34} height={r * 0.42} color="#053827" />
          <Circle cx={cx - r * 0.23} cy={cy - r * 0.16} r={r * 0.1} color="#FFFFFF" />
          <Circle cx={cx + r * 0.31} cy={cy - r * 0.16} r={r * 0.1} color="#FFFFFF" />
          <Circle cx={cx - r * 0.32} cy={cy + r * 0.01} r={r * 0.05} color="#A7F3D0" />
          <Circle cx={cx + r * 0.22} cy={cy + r * 0.01} r={r * 0.05} color="#A7F3D0" />
          {/* Happy smile */}
          <Path
            path={Skia.Path.MakeFromSVGString(
              `M ${(cx - r * 0.22).toFixed(2)} ${(cy + r * 0.26).toFixed(2)} Q ${cx.toFixed(2)} ${(cy + r * 0.5).toFixed(2)} ${(cx + r * 0.22).toFixed(2)} ${(cy + r * 0.26).toFixed(2)}`
            )!}
            style="stroke"
            strokeWidth={Math.max(1.3, r * 0.11)}
            strokeCap="round"
            color="#053827"
          />
          <Circle cx={cx} cy={cy} r={r * 0.92} style="stroke" strokeWidth={Math.max(1.2, r * 0.08)} color="rgba(4,78,52,0.58)" />
        </Group>
      );

    case 'ringed_gas_giant': {
      const ringW = r * 1.42;
      const ringH = r * 0.44;
      const ringBack = Skia.Path.MakeFromSVGString(
        `M ${(cx - ringW).toFixed(2)} ${(cy - r * 0.14).toFixed(2)} A ${ringW.toFixed(2)} ${ringH.toFixed(2)} 14 0 1 ${(cx + ringW).toFixed(2)} ${(cy + r * 0.14).toFixed(2)}`
      )!;
      const ringFront = Skia.Path.MakeFromSVGString(
        `M ${(cx + ringW).toFixed(2)} ${(cy + r * 0.14).toFixed(2)} A ${ringW.toFixed(2)} ${ringH.toFixed(2)} 14 0 1 ${(cx - ringW).toFixed(2)} ${(cy - r * 0.14).toFixed(2)}`
      )!;
      const band1 = Skia.Path.MakeFromSVGString(
        `M ${(cx - r * 0.78).toFixed(2)} ${(cy - r * 0.24).toFixed(2)} Q ${cx.toFixed(2)} ${(cy - r * 0.02).toFixed(2)} ${(cx + r * 0.78).toFixed(2)} ${(cy - r * 0.2).toFixed(2)}`
      )!;
      const band2 = Skia.Path.MakeFromSVGString(
        `M ${(cx - r * 0.8).toFixed(2)} ${(cy + r * 0.16).toFixed(2)} Q ${cx.toFixed(2)} ${(cy + r * 0.34).toFixed(2)} ${(cx + r * 0.78).toFixed(2)} ${(cy + r * 0.12).toFixed(2)}`
      )!;
      return (
        <Group>
          <Circle cx={cx} cy={cy} r={r * 1.1} color="rgba(245, 158, 11, 0.22)" />
          <Path path={ringBack} style="stroke" strokeWidth={r * 0.26} strokeCap="round" color="rgba(14, 116, 144, 0.78)" />
          <Path path={ringBack} style="stroke" strokeWidth={r * 0.12} strokeCap="round" color="rgba(186, 230, 253, 0.86)" />
          <Circle cx={cx} cy={cy} r={r * 0.84}>
            <RadialGradient
              c={vec(cx - r * 0.3, cy - r * 0.34)}
              r={r * 1.4}
              colors={['#FFFBEB', colors.lightColor, colors.primaryColor, colors.darkColor, '#451A03']}
              positions={[0, 0.18, 0.52, 0.84, 1]}
            />
          </Circle>
          <Path path={band1} style="stroke" strokeWidth={r * 0.18} strokeCap="round" color="rgba(255, 244, 214, 0.38)" />
          <Path path={band2} style="stroke" strokeWidth={r * 0.16} strokeCap="round" color="rgba(120, 53, 15, 0.34)" />
          <Circle cx={cx} cy={cy} r={r * 0.84} style="stroke" strokeWidth={Math.max(1.2, r * 0.08)} color="rgba(120, 53, 15, 0.65)" />
          <Path path={ringFront} style="stroke" strokeWidth={r * 0.28} strokeCap="round" color="#0369A1" />
          <Path path={ringFront} style="stroke" strokeWidth={r * 0.16} strokeCap="round" color="#7DD3FC" />
          <Path path={ringFront} style="stroke" strokeWidth={r * 0.07} strokeCap="round" color="#E0F2FE" />
          <Oval x={cx - r * 0.44} y={cy - r * 0.54} width={r * 0.42} height={r * 0.2} color="rgba(255,255,255,0.68)" />
        </Group>
      );
    }

    case 'black_hole_tile':
      return (
        <Group>
          {/* Outer gravitational lensing glow */}
          <Circle cx={cx} cy={cy} r={r * 1.18} color="rgba(168, 85, 247, 0.34)" />
          {/* Tilted blazing accretion disk */}
          <Oval
            x={cx - r * 1.24}
            y={cy - r * 0.38}
            width={r * 2.48}
            height={r * 0.76}
            style="stroke"
            strokeWidth={r * 0.24}
            color="#9333EA"
          />
          <Oval
            x={cx - r * 1.14}
            y={cy - r * 0.28}
            width={r * 2.28}
            height={r * 0.56}
            style="stroke"
            strokeWidth={r * 0.16}
            color="#FF9E2C"
          />
          {/* Photon ring behind event horizon */}
          <Circle cx={cx} cy={cy} r={r * 0.76} style="stroke" strokeWidth={r * 0.16} color="#FDE68A" />
          {/* Pitch-black singularity core */}
          <Circle cx={cx} cy={cy} r={r * 0.66} color="#05020C" />
          {/* Bright foreground arc sweeping across horizon */}
          <Path
            path={Skia.Path.MakeFromSVGString(
              `M ${(cx - r * 1.08).toFixed(2)} ${cy.toFixed(2)} A ${(r * 1.08).toFixed(2)} ${(r * 0.3).toFixed(2)} 0 0 0 ${(cx + r * 1.08).toFixed(2)} ${cy.toFixed(2)}`
            )!}
            style="stroke"
            strokeWidth={r * 0.14}
            strokeCap="round"
            color="#FFF3B0"
          />
          <Circle cx={cx - r * 0.42} cy={cy - r * 0.5} r={r * 0.1} color="#FFFFFF" />
        </Group>
      );

    case 'planetary_nebula':
      return (
        <Group>
          {/* Outer ionized cyan-magenta nebula halo */}
          <Circle cx={cx} cy={cy} r={r * 1.14} color="rgba(34, 211, 238, 0.28)" />
          <Oval x={cx - r * 1.06} y={cy - r * 0.72} width={r * 1.48} height={r * 1.44} color="rgba(236, 72, 153, 0.76)" />
          <Oval x={cx - r * 0.42} y={cy - r * 0.72} width={r * 1.48} height={r * 1.44} color="rgba(34, 211, 238, 0.72)" />
          <Circle cx={cx} cy={cy} r={r * 0.76}>
            <RadialGradient
              c={vec(cx, cy)}
              r={r * 0.85}
              colors={['#FFFFFF', '#FDE7F3', '#EC4899', '#0891B2']}
              positions={[0, 0.2, 0.58, 1]}
            />
          </Circle>
          {/* Delicate glowing inner shell rings */}
          <Circle cx={cx} cy={cy} r={r * 0.88} style="stroke" strokeWidth={Math.max(1.2, r * 0.09)} color="rgba(255, 224, 252, 0.78)" />
          {/* Bright white-dwarf central star */}
          <Path path={starPath(cx, cy, 4, r * 0.52, r * 0.16)} color="#FFFFFF" />
          <Circle cx={cx} cy={cy} r={r * 0.16} color="#E0F2FE" />
        </Group>
      );

    case 'pulsar':
      return (
        <Group>
          {/* Electric neutron halo */}
          <Circle cx={cx} cy={cy} r={r * 1.12} color="rgba(56, 189, 248, 0.34)" />
          {/* Twin diagonal relativistic lighthouse jets */}
          <Path
            path={Skia.Path.MakeFromSVGString(
              `M ${(cx - r * 1.18).toFixed(2)} ${(cy - r * 1.04).toFixed(2)} L ${cx.toFixed(2)} ${cy.toFixed(2)} L ${(cx + r * 1.18).toFixed(2)} ${(cy + r * 1.04).toFixed(2)}`
            )!}
            style="stroke"
            strokeWidth={r * 0.36}
            strokeCap="round"
            color="rgba(56, 189, 248, 0.62)"
          />
          <Path
            path={Skia.Path.MakeFromSVGString(
              `M ${(cx - r * 1.18).toFixed(2)} ${(cy - r * 1.04).toFixed(2)} L ${cx.toFixed(2)} ${cy.toFixed(2)} L ${(cx + r * 1.18).toFixed(2)} ${(cy + r * 1.04).toFixed(2)}`
            )!}
            style="stroke"
            strokeWidth={r * 0.16}
            strokeCap="round"
            color="#FFFFFF"
          />
          {/* Magnetic dipole rings */}
          <Oval x={cx - r * 0.96} y={cy - r * 0.42} width={r * 1.92} height={r * 0.84} style="stroke" strokeWidth={r * 0.12} color="rgba(125, 211, 252, 0.72)" />
          {/* Super-dense glowing blue-white neutron star core */}
          <Circle cx={cx} cy={cy} r={r * 0.56}>
            <RadialGradient
              c={vec(cx - r * 0.1, cy - r * 0.1)}
              r={r * 0.66}
              colors={['#FFFFFF', '#BAE6FD', '#0284C7', '#1E3A8A']}
            />
          </Circle>
          <Path path={starPath(cx, cy, 4, r * 0.68, r * 0.18)} color="#FFFFFF" opacity={0.9} />
        </Group>
      );

    case 'solar_orb':
    default: {
      const corona = starPath(cx, cy, 8, r * 1.12, r * 0.8);
      return (
        <Group>
          {/* Radiant fiery aura */}
          <Circle cx={cx} cy={cy} r={r * 1.16} color="rgba(255,154,46,0.28)" />
          {/* Solar flame corona */}
          <Path path={corona}>
            <RadialGradient
              c={vec(cx, cy)}
              r={r * 1.15}
              colors={['#FFF59D', '#FFB703', '#EA580C']}
            />
          </Path>
          {/* Molten core sphere */}
          <Circle cx={cx} cy={cy} r={r * 0.84}>
            <RadialGradient
              c={vec(cx - r * 0.28, cy - r * 0.3)}
              r={r * 1.3}
              colors={['#FFFFFF', '#FFF5B8', colors.primaryColor, colors.darkColor, '#7C2004']}
              positions={[0, 0.2, 0.54, 0.86, 1]}
            />
          </Circle>
          <Circle cx={cx} cy={cy} r={r * 0.84} style="stroke" strokeWidth={Math.max(1.2, r * 0.08)} color="rgba(255,244,180,0.8)" />
          {/* Specular gloss */}
          <Oval x={cx - r * 0.44} y={cy - r * 0.54} width={r * 0.42} height={r * 0.2} color="rgba(255,255,255,0.75)" />
        </Group>
      );
    }
  }
}

export const SpaceIcon = React.memo(function SpaceIcon({ name, size = 24, dim = false }: Props) {
  const cx = size / 2;
  const cy = size / 2;
  const r = size * 0.42;

  const draw = () => {
    switch (name) {
      case 'coin':
        return (
          <Group>
            <Circle cx={cx} cy={cy + size * 0.05} r={r} color="#9E4F00" />
            <Circle cx={cx} cy={cy} r={r}>
              <RadialGradient c={vec(cx - r * 0.3, cy - r * 0.35)} r={r * 1.4} colors={['#FFF7C2', '#FFD84D', '#F59E0B', '#B45309']} />
            </Circle>
            <Circle cx={cx} cy={cy} r={r * 0.72} style="stroke" strokeWidth={Math.max(1.2, size * 0.06)} color="#C26A00" />
            <Path path={starPath(cx, cy, 4, r * 0.44, r * 0.18)} color="#FFF9D6" />
          </Group>
        );
      case 'heart': {
        const p = Skia.Path.MakeFromSVGString(
          `M ${cx} ${(cy + r * 0.92).toFixed(2)} C ${(cx - r * 1.35).toFixed(2)} ${(cy + r * 0.08).toFixed(2)} ${(cx - r * 1.25).toFixed(2)} ${(cy - r * 0.95).toFixed(2)} ${cx} ${(cy - r * 0.35).toFixed(2)} C ${(cx + r * 1.25).toFixed(2)} ${(cy - r * 0.95).toFixed(2)} ${(cx + r * 1.35).toFixed(2)} ${(cy + r * 0.08).toFixed(2)} ${cx} ${(cy + r * 0.92).toFixed(2)} Z`
        )!;
        return (
          <Group>
            <Path path={p}>
              <RadialGradient c={vec(cx - r * 0.3, cy - r * 0.3)} r={r * 1.5} colors={['#FFC2D1', '#FF4B6E', '#C81038']} />
            </Path>
            <Path path={p} style="stroke" strokeWidth={Math.max(1, size * 0.05)} color="#FFE0E8" />
            <Oval x={cx - r * 0.62} y={cy - r * 0.46} width={r * 0.42} height={r * 0.24} color="rgba(255,255,255,0.72)" />
          </Group>
        );
      }
      case 'star': {
        const outer = starPath(cx, cy, 5, r * 1.05, r * 0.48);
        if (dim) {
          return (
            <Group>
              <Path path={outer} color="rgba(34, 46, 98, 0.92)" />
              <Path path={outer} style="stroke" strokeWidth={Math.max(1.5, size * 0.08)} color="rgba(182, 212, 255, 0.68)" />
            </Group>
          );
        }
        return (
          <Group>
            <Path path={starPath(cx, cy + size * 0.05, 5, r * 1.05, r * 0.48)} color="#9C4700" />
            <Path path={outer}>
              <RadialGradient c={vec(cx - r * 0.2, cy - r * 0.28)} r={r * 1.35} colors={['#FFFFFF', '#FFF5AD', '#FFD43B', '#E07A00']} />
            </Path>
            <Path path={outer} style="stroke" strokeWidth={Math.max(1, size * 0.045)} color="#FFF9D6" />
          </Group>
        );
      }
      case 'lock':
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.42).toFixed(2)} ${(cy - r * 0.08).toFixed(2)} L ${(cx - r * 0.42).toFixed(2)} ${(cy - r * 0.46).toFixed(2)} A ${(r * 0.42).toFixed(2)} ${(r * 0.42).toFixed(2)} 0 0 1 ${(cx + r * 0.42).toFixed(2)} ${(cy - r * 0.46).toFixed(2)} L ${(cx + r * 0.42).toFixed(2)} ${(cy - r * 0.08).toFixed(2)}`
              )!}
              style="stroke"
              strokeWidth={Math.max(2, size * 0.12)}
              strokeCap="round"
              color="#CBD5E1"
            />
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.66).toFixed(2)} ${(cy - r * 0.12).toFixed(2)} h ${(r * 1.32).toFixed(2)} a 4 4 0 0 1 4 4 v ${(r * 0.88).toFixed(2)} a 4 4 0 0 1 -4 4 h ${(-r * 1.32).toFixed(2)} a 4 4 0 0 1 -4 -4 v ${(-r * 0.88).toFixed(2)} a 4 4 0 0 1 4 -4 z`
              )!}
            >
              <LinearGradient start={vec(cx, cy - r * 0.1)} end={vec(cx, cy + r)} colors={['#FFE885', '#F59E0B', '#B45309']} />
            </Path>
            <Circle cx={cx} cy={cy + r * 0.34} r={r * 0.16} color="#4A2000" />
          </Group>
        );
      case 'check':
        return (
          <Path
            path={Skia.Path.MakeFromSVGString(
              `M ${(cx - r * 0.65).toFixed(2)} ${(cy + r * 0.02).toFixed(2)} L ${(cx - r * 0.15).toFixed(2)} ${(cy + r * 0.52).toFixed(2)} L ${(cx + r * 0.72).toFixed(2)} ${(cy - r * 0.48).toFixed(2)}`
            )!}
            style="stroke"
            strokeWidth={Math.max(2.4, size * 0.16)}
            strokeCap="round"
            strokeJoin="round"
            color="#36F59C"
          />
        );
      case 'pause':
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.36).toFixed(2)} ${(cy - r * 0.58).toFixed(2)} V ${(cy + r * 0.58).toFixed(2)} M ${(cx + r * 0.36).toFixed(2)} ${(cy - r * 0.58).toFixed(2)} V ${(cy + r * 0.58).toFixed(2)}`
              )!}
              style="stroke"
              strokeWidth={Math.max(3, size * 0.18)}
              strokeCap="round"
              color="#FFFFFF"
            />
          </Group>
        );
      case 'play':
        return (
          <Path
            path={Skia.Path.MakeFromSVGString(
              `M ${(cx - r * 0.42).toFixed(2)} ${(cy - r * 0.64).toFixed(2)} L ${(cx + r * 0.68).toFixed(2)} ${cy.toFixed(2)} L ${(cx - r * 0.42).toFixed(2)} ${(cy + r * 0.64).toFixed(2)} Z`
            )!}
            color="#FFFFFF"
          />
        );
      case 'back':
        return (
          <Path
            path={Skia.Path.MakeFromSVGString(
              `M ${(cx + r * 0.32).toFixed(2)} ${(cy - r * 0.58).toFixed(2)} L ${(cx - r * 0.36).toFixed(2)} ${cy.toFixed(2)} L ${(cx + r * 0.32).toFixed(2)} ${(cy + r * 0.58).toFixed(2)}`
            )!}
            style="stroke"
            strokeWidth={Math.max(2.6, size * 0.15)}
            strokeCap="round"
            strokeJoin="round"
            color="#FFFFFF"
          />
        );
      case 'settings': {
        const gear = starPath(cx, cy, 8, r * 0.96, r * 0.68);
        return (
          <Group>
            <Path path={gear}>
              <LinearGradient start={vec(cx, cy - r)} end={vec(cx, cy + r)} colors={['#E2E8F0', '#94A3B8', '#475569']} />
            </Path>
            <Circle cx={cx} cy={cy} r={r * 0.42} color="#182258" />
            <Circle cx={cx} cy={cy} r={r * 0.42} style="stroke" strokeWidth={Math.max(1.2, size * 0.06)} color="#CBE3FF" />
          </Group>
        );
      }
      case 'gift':
        return (
          <Group>
            {/* Box body */}
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.78).toFixed(2)} ${(cy - r * 0.18).toFixed(2)} h ${(r * 1.56).toFixed(2)} v ${(r * 1.0).toFixed(2)} a 3 3 0 0 1 -3 3 h ${(-r * 1.56 + 6).toFixed(2)} a 3 3 0 0 1 -3 -3 z`
              )!}
            >
              <LinearGradient start={vec(cx, cy - r * 0.2)} end={vec(cx, cy + r)} colors={['#FF6EA9', '#E11D74', '#9D174D']} />
            </Path>
            {/* Lid */}
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.9).toFixed(2)} ${(cy - r * 0.48).toFixed(2)} h ${(r * 1.8).toFixed(2)} v ${(r * 0.36).toFixed(2)} h ${(-r * 1.8).toFixed(2)} z`
              )!}
            >
              <LinearGradient start={vec(cx, cy - r * 0.5)} end={vec(cx, cy)} colors={['#FF8DC0', '#F43F8E']} />
            </Path>
            {/* Gold vertical ribbon */}
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.18).toFixed(2)} ${(cy - r * 0.48).toFixed(2)} h ${(r * 0.36).toFixed(2)} v ${(r * 1.32).toFixed(2)} h ${(-r * 0.36).toFixed(2)} z`
              )!}
              color="#FFD84D"
            />
            {/* Bow */}
            <Circle cx={cx - r * 0.26} cy={cy - r * 0.68} r={r * 0.22} style="stroke" strokeWidth={Math.max(1.8, size * 0.08)} color="#FFD84D" />
            <Circle cx={cx + r * 0.26} cy={cy - r * 0.68} r={r * 0.22} style="stroke" strokeWidth={Math.max(1.8, size * 0.08)} color="#FFD84D" />
          </Group>
        );
      case 'sound':
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.78).toFixed(2)} ${(cy - r * 0.28).toFixed(2)} h ${(r * 0.42).toFixed(2)} l ${(r * 0.48).toFixed(2)} ${(-r * 0.46).toFixed(2)} v ${(r * 1.48).toFixed(2)} l ${(-r * 0.48).toFixed(2)} ${(-r * 0.46).toFixed(2)} h ${(-r * 0.42).toFixed(2)} z`
              )!}
              color="#3CE8FF"
            />
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx + r * 0.38).toFixed(2)} ${(cy - r * 0.34).toFixed(2)} A ${(r * 0.42).toFixed(2)} ${(r * 0.42).toFixed(2)} 0 0 1 ${(cx + r * 0.38).toFixed(2)} ${(cy + r * 0.34).toFixed(2)} M ${(cx + r * 0.62).toFixed(2)} ${(cy - r * 0.56).toFixed(2)} A ${(r * 0.72).toFixed(2)} ${(r * 0.72).toFixed(2)} 0 0 1 ${(cx + r * 0.62).toFixed(2)} ${(cy + r * 0.56).toFixed(2)}`
              )!}
              style="stroke"
              strokeWidth={Math.max(1.8, size * 0.09)}
              strokeCap="round"
              color="#FFFFFF"
            />
          </Group>
        );
      case 'music':
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.35).toFixed(2)} ${(cy + r * 0.45).toFixed(2)} V ${(cy - r * 0.56).toFixed(2)} L ${(cx + r * 0.58).toFixed(2)} ${(cy - r * 0.76).toFixed(2)} V ${(cy + r * 0.28).toFixed(2)}`
              )!}
              style="stroke"
              strokeWidth={Math.max(2, size * 0.11)}
              strokeCap="round"
              strokeJoin="round"
              color="#D999FF"
            />
            <Oval x={cx - r * 0.74} y={cy + r * 0.24} width={r * 0.5} height={r * 0.36} color="#B96BFF" />
            <Oval x={cx + r * 0.2} y={cy + r * 0.06} width={r * 0.5} height={r * 0.36} color="#B96BFF" />
          </Group>
        );
      case 'vibration':
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.38).toFixed(2)} ${(cy - r * 0.72).toFixed(2)} h ${(r * 0.76).toFixed(2)} a 3 3 0 0 1 3 3 v ${(r * 1.24).toFixed(2)} a 3 3 0 0 1 -3 3 h ${(-r * 0.76).toFixed(2)} a 3 3 0 0 1 -3 -3 v ${(-r * 1.24).toFixed(2)} a 3 3 0 0 1 3 -3 z`
              )!}
              color="#FFD84D"
            />
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.72).toFixed(2)} ${(cy - r * 0.36).toFixed(2)} Q ${(cx - r * 0.96).toFixed(2)} ${cy.toFixed(2)} ${(cx - r * 0.72).toFixed(2)} ${(cy + r * 0.36).toFixed(2)} M ${(cx + r * 0.72).toFixed(2)} ${(cy - r * 0.36).toFixed(2)} Q ${(cx + r * 0.96).toFixed(2)} ${cy.toFixed(2)} ${(cx + r * 0.72).toFixed(2)} ${(cy + r * 0.36).toFixed(2)}`
              )!}
              style="stroke"
              strokeWidth={Math.max(1.8, size * 0.09)}
              strokeCap="round"
              color="#FFFFFF"
            />
          </Group>
        );
      case 'zap':
        return (
          <Path
            path={Skia.Path.MakeFromSVGString(
              `M ${(cx + r * 0.14).toFixed(2)} ${(cy - r * 0.95).toFixed(2)} L ${(cx - r * 0.62).toFixed(2)} ${(cy + r * 0.1).toFixed(2)} H ${(cx - r * 0.04).toFixed(2)} L ${(cx - r * 0.18).toFixed(2)} ${(cy + r * 0.95).toFixed(2)} L ${(cx + r * 0.64).toFixed(2)} ${(cy - r * 0.12).toFixed(2)} H ${(cx + r * 0.06).toFixed(2)} Z`
            )!}
          >
            <LinearGradient start={vec(cx, cy - r)} end={vec(cx, cy + r)} colors={['#FFFAB8', '#FFD84D', '#FF7B00']} />
          </Path>
        );
      case 'rocket':
        return (
          <Group>
            {/* Flame */}
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.24).toFixed(2)} ${(cy + r * 0.56).toFixed(2)} L ${cx.toFixed(2)} ${(cy + r * 1.08).toFixed(2)} L ${(cx + r * 0.24).toFixed(2)} ${(cy + r * 0.56).toFixed(2)} Z`
              )!}
              color="#FF9B29"
            />
            {/* Fins */}
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.36).toFixed(2)} ${(cy + r * 0.18).toFixed(2)} L ${(cx - r * 0.78).toFixed(2)} ${(cy + r * 0.66).toFixed(2)} L ${(cx - r * 0.28).toFixed(2)} ${(cy + r * 0.56).toFixed(2)} Z M ${(cx + r * 0.36).toFixed(2)} ${(cy + r * 0.18).toFixed(2)} L ${(cx + r * 0.78).toFixed(2)} ${(cy + r * 0.66).toFixed(2)} L ${(cx + r * 0.28).toFixed(2)} ${(cy + r * 0.56).toFixed(2)} Z`
              )!}
              color="#FF4B6E"
            />
            {/* Body */}
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${cx.toFixed(2)} ${(cy - r * 1.02).toFixed(2)} C ${(cx + r * 0.56).toFixed(2)} ${(cy - r * 0.42).toFixed(2)} ${(cx + r * 0.5).toFixed(2)} ${(cy + r * 0.3).toFixed(2)} ${(cx + r * 0.36).toFixed(2)} ${(cy + r * 0.6).toFixed(2)} H ${(cx - r * 0.36).toFixed(2)} C ${(cx - r * 0.5).toFixed(2)} ${(cy + r * 0.3).toFixed(2)} ${(cx - r * 0.56).toFixed(2)} ${(cy - r * 0.42).toFixed(2)} ${cx.toFixed(2)} ${(cy - r * 1.02).toFixed(2)} Z`
              )!}
            >
              <LinearGradient start={vec(cx - r * 0.4, cy)} end={vec(cx + r * 0.4, cy)} colors={['#FFFFFF', '#DCE8FF', '#8BA8E8']} />
            </Path>
            {/* Window */}
            <Circle cx={cx} cy={cy - r * 0.18} r={r * 0.22} color="#3CE8FF" />
            <Circle cx={cx} cy={cy - r * 0.18} r={r * 0.22} style="stroke" strokeWidth={Math.max(1.2, size * 0.06)} color="#1E3A8A" />
          </Group>
        );
      case 'shuffle':
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.68).toFixed(2)} ${(cy - r * 0.12).toFixed(2)} A ${(r * 0.7).toFixed(2)} ${(r * 0.7).toFixed(2)} 0 0 1 ${(cx + r * 0.56).toFixed(2)} ${(cy - r * 0.42).toFixed(2)} M ${(cx + r * 0.68).toFixed(2)} ${(cy + r * 0.12).toFixed(2)} A ${(r * 0.7).toFixed(2)} ${(r * 0.7).toFixed(2)} 0 0 1 ${(cx - r * 0.56).toFixed(2)} ${(cy + r * 0.42).toFixed(2)}`
              )!}
              style="stroke"
              strokeWidth={Math.max(2.2, size * 0.12)}
              strokeCap="round"
              color="#3CE8FF"
            />
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx + r * 0.22).toFixed(2)} ${(cy - r * 0.72).toFixed(2)} L ${(cx + r * 0.74).toFixed(2)} ${(cy - r * 0.34).toFixed(2)} L ${(cx + r * 0.28).toFixed(2)} ${(cy - r * 0.06).toFixed(2)} Z`
              )!}
              color="#7CF3FF"
            />
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.22).toFixed(2)} ${(cy + r * 0.72).toFixed(2)} L ${(cx - r * 0.74).toFixed(2)} ${(cy + r * 0.34).toFixed(2)} L ${(cx - r * 0.28).toFixed(2)} ${(cy + r * 0.06).toFixed(2)} Z`
              )!}
              color="#7CF3FF"
            />
          </Group>
        );
      case 'trophy':
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.58).toFixed(2)} ${(cy - r * 0.72).toFixed(2)} h ${(r * 1.16).toFixed(2)} v ${(r * 0.44).toFixed(2)} a ${(r * 0.58).toFixed(2)} ${(r * 0.58).toFixed(2)} 0 0 1 ${(-r * 1.16).toFixed(2)} 0 z`
              )!}
            >
              <LinearGradient start={vec(cx, cy - r)} end={vec(cx, cy + r * 0.4)} colors={['#FFF3A6', '#FFD43B', '#D97706']} />
            </Path>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.16).toFixed(2)} ${(cy + r * 0.24).toFixed(2)} h ${(r * 0.32).toFixed(2)} v ${(r * 0.42).toFixed(2)} h ${(-r * 0.32).toFixed(2)} z M ${(cx - r * 0.48).toFixed(2)} ${(cy + r * 0.62).toFixed(2)} h ${(r * 0.96).toFixed(2)} v ${(r * 0.26).toFixed(2)} h ${(-r * 0.96).toFixed(2)} z`
              )!}
              color="#F59E0B"
            />
            <Circle cx={cx - r * 0.22} cy={cy - r * 0.38} r={r * 0.13} color="rgba(255,255,255,0.72)" />
          </Group>
        );
      case 'ice':
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.72).toFixed(2)} ${(cy - r * 0.68).toFixed(2)} h ${(r * 1.44).toFixed(2)} a 4 4 0 0 1 4 4 v ${(r * 1.12).toFixed(2)} a 4 4 0 0 1 -4 4 h ${(-r * 1.44).toFixed(2)} a 4 4 0 0 1 -4 -4 v ${(-r * 1.12).toFixed(2)} a 4 4 0 0 1 4 -4 z`
              )!}
            >
              <LinearGradient start={vec(cx - r, cy - r)} end={vec(cx + r, cy + r)} colors={['#FFFFFF', '#9BF6FF', '#0EA5E9']} />
            </Path>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.46).toFixed(2)} ${(cy - r * 0.46).toFixed(2)} L ${(cx + r * 0.18).toFixed(2)} ${(cy - r * 0.46).toFixed(2)} L ${(cx - r * 0.46).toFixed(2)} ${(cy + r * 0.18).toFixed(2)} Z`
              )!}
              color="rgba(255,255,255,0.72)"
            />
          </Group>
        );
      case 'asteroid':
        return (
          <Group>
            <Circle cx={cx} cy={cy} r={r * 0.92}>
              <RadialGradient c={vec(cx - r * 0.3, cy - r * 0.3)} r={r * 1.4} colors={['#D6D3D1', '#78716C', '#292524']} />
            </Circle>
            <Circle cx={cx - r * 0.28} cy={cy - r * 0.16} r={r * 0.22} color="rgba(15,23,42,0.5)" />
            <Circle cx={cx + r * 0.3} cy={cy + r * 0.24} r={r * 0.18} color="rgba(15,23,42,0.45)" />
            <Circle cx={cx + r * 0.22} cy={cy - r * 0.36} r={r * 0.11} color="rgba(255,255,255,0.28)" />
          </Group>
        );
      case 'ufo':
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.42).toFixed(2)} ${(cy - r * 0.04).toFixed(2)} A ${(r * 0.42).toFixed(2)} ${(r * 0.46).toFixed(2)} 0 0 1 ${(cx + r * 0.42).toFixed(2)} ${(cy - r * 0.04).toFixed(2)} Z`
              )!}
            >
              <RadialGradient c={vec(cx - r * 0.12, cy - r * 0.32)} r={r * 0.55} colors={['#FFFFFF', '#67F3FF', '#0284C7']} />
            </Path>
            <Oval x={cx - r * 0.96} y={cy - r * 0.14} width={r * 1.92} height={r * 0.62}>
              <LinearGradient start={vec(cx, cy - r * 0.14)} end={vec(cx, cy + r * 0.5)} colors={['#F1F5F9', '#94A3B8', '#334155']} />
            </Oval>
            <Circle cx={cx - r * 0.5} cy={cy + r * 0.18} r={r * 0.1} color="#FFD84D" />
            <Circle cx={cx} cy={cy + r * 0.22} r={r * 0.1} color="#36F59C" />
            <Circle cx={cx + r * 0.5} cy={cy + r * 0.18} r={r * 0.1} color="#FF5DA8" />
          </Group>
        );
      case 'map':
        return renderPlanetShape('spiral_galaxy', cx, cy, r * 0.94, {
          primaryColor: '#B55CFF',
          lightColor: '#F1D9FF',
          darkColor: '#5B1DB8',
          accentColor: '#FF85E4',
        });
      case 'astronaut':
        return (
          <Group>
            <Circle cx={cx} cy={cy} r={r * 0.96}>
              <RadialGradient c={vec(cx - r * 0.26, cy - r * 0.3)} r={r * 1.3} colors={['#FFFFFF', '#E2E8F0', '#94A3B8']} />
            </Circle>
            <Oval x={cx - r * 0.64} y={cy - r * 0.42} width={r * 1.28} height={r * 0.84}>
              <LinearGradient start={vec(cx - r * 0.4, cy - r * 0.4)} end={vec(cx + r * 0.5, cy + r * 0.4)} colors={['#5CEBFF', '#1E3A8A', '#0B1740']} />
            </Oval>
            <Oval x={cx - r * 0.44} y={cy - r * 0.3} width={r * 0.44} height={r * 0.18} color="rgba(255,255,255,0.68)" />
          </Group>
        );
      case 'comet':
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.88).toFixed(2)} ${(cy - r * 0.82).toFixed(2)} L ${(cx + r * 0.3).toFixed(2)} ${(cy - r * 0.1).toFixed(2)} L ${(cx - r * 0.1).toFixed(2)} ${(cy + r * 0.3).toFixed(2)} Z`
              )!}
            >
              <LinearGradient start={vec(cx - r, cy - r)} end={vec(cx + r * 0.3, cy + r * 0.3)} colors={['rgba(255,155,41,0)', '#FF9B29', '#FFE87A']} />
            </Path>
            <Circle cx={cx + r * 0.26} cy={cy + r * 0.26} r={r * 0.58}>
              <RadialGradient c={vec(cx + r * 0.1, cy + r * 0.1)} r={r * 0.72} colors={['#FFFFFF', '#FFD84D', '#FF4B6E']} />
            </Circle>
          </Group>
        );
      case 'rogue_planet':
        return (
          <Group>
            {/* Glowing crimson eclipse halo */}
            <Circle cx={cx} cy={cy} r={r * 1.02} color="rgba(239, 68, 68, 0.34)" />
            <Circle cx={cx} cy={cy} r={r * 0.86}>
              <RadialGradient
                c={vec(cx - r * 0.28, cy - r * 0.28)}
                r={r * 1.3}
                colors={['#475569', '#1E1B2E', '#0A0714']}
              />
            </Circle>
            <Circle cx={cx} cy={cy} r={r * 0.86} style="stroke" strokeWidth={Math.max(1.5, size * 0.08)} color="#FF4B6E" />
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.42).toFixed(2)} ${(cy - r * 0.25).toFixed(2)} L ${(cx - r * 0.05).toFixed(2)} ${(cy + r * 0.05).toFixed(2)} L ${(cx + r * 0.36).toFixed(2)} ${(cy + r * 0.38).toFixed(2)}`
              )!}
              style="stroke"
              strokeWidth={Math.max(1.6, size * 0.075)}
              strokeCap="round"
              color="#FF7849"
            />
          </Group>
        );
      case 'quasar_jet':
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.98).toFixed(2)} ${cy.toFixed(2)} L ${(cx + r * 0.98).toFixed(2)} ${cy.toFixed(2)}`
              )!}
              style="stroke"
              strokeWidth={Math.max(4, size * 0.24)}
              strokeCap="round"
              color="#38BDF8"
            />
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.98).toFixed(2)} ${cy.toFixed(2)} L ${(cx + r * 0.98).toFixed(2)} ${cy.toFixed(2)}`
              )!}
              style="stroke"
              strokeWidth={Math.max(2, size * 0.1)}
              strokeCap="round"
              color="#FFFFFF"
            />
            <Circle cx={cx} cy={cy} r={r * 0.48} color="#C084FC" />
            <Circle cx={cx} cy={cy} r={r * 0.26} color="#FFFFFF" />
          </Group>
        );
      case 'gravitational_lens':
        return (
          <Group>
            <Circle cx={cx} cy={cy} r={r * 0.84} style="stroke" strokeWidth={Math.max(2.2, size * 0.12)} color="#C084FC" />
            <Circle cx={cx} cy={cy} r={r * 0.62} style="stroke" strokeWidth={Math.max(1.8, size * 0.09)} color="#38BDF8" />
            <Circle cx={cx} cy={cy} r={r * 0.32} color="#090314" />
            <Circle cx={cx} cy={cy} r={r * 0.34} style="stroke" strokeWidth={Math.max(1.2, size * 0.06)} color="#FDE68A" />
            <Path path={starPath(cx + r * 0.6, cy - r * 0.56, 4, r * 0.28, r * 0.08)} color="#FFFFFF" />
          </Group>
        );
      case 'cme':
        return (
          <Group>
            <Path path={starPath(cx, cy, 8, r * 1.0, r * 0.58)}>
              <RadialGradient c={vec(cx, cy)} r={r} colors={['#FFF9C4', '#FF9B29', '#EF4444']} />
            </Path>
            <Circle cx={cx} cy={cy} r={r * 0.44} color="#FFFFFF" />
          </Group>
        );
      case 'clipboard':
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.68).toFixed(2)} ${(cy - r * 0.66).toFixed(2)} L ${(cx + r * 0.68).toFixed(2)} ${(cy - r * 0.66).toFixed(2)} Q ${(cx + r * 0.78).toFixed(2)} ${(cy - r * 0.66).toFixed(2)} ${(cx + r * 0.78).toFixed(2)} ${(cy - r * 0.56).toFixed(2)} L ${(cx + r * 0.78).toFixed(2)} ${(cy + r * 0.76).toFixed(2)} Q ${(cx + r * 0.78).toFixed(2)} ${(cy + r * 0.86).toFixed(2)} ${(cx + r * 0.68).toFixed(2)} ${(cy + r * 0.86).toFixed(2)} L ${(cx - r * 0.68).toFixed(2)} ${(cy + r * 0.86).toFixed(2)} Q ${(cx - r * 0.78).toFixed(2)} ${(cy + r * 0.86).toFixed(2)} ${(cx - r * 0.78).toFixed(2)} ${(cy + r * 0.76).toFixed(2)} L ${(cx - r * 0.78).toFixed(2)} ${(cy - r * 0.56).toFixed(2)} Q ${(cx - r * 0.78).toFixed(2)} ${(cy - r * 0.66).toFixed(2)} ${(cx - r * 0.68).toFixed(2)} ${(cy - r * 0.66).toFixed(2)} Z`
              )!}
            >
              <LinearGradient start={vec(cx, cy - r * 0.66)} end={vec(cx, cy + r * 0.86)} colors={['#274166', '#162742']} />
            </Path>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.68).toFixed(2)} ${(cy - r * 0.66).toFixed(2)} L ${(cx + r * 0.68).toFixed(2)} ${(cy - r * 0.66).toFixed(2)} Q ${(cx + r * 0.78).toFixed(2)} ${(cy - r * 0.66).toFixed(2)} ${(cx + r * 0.78).toFixed(2)} ${(cy - r * 0.56).toFixed(2)} L ${(cx + r * 0.78).toFixed(2)} ${(cy + r * 0.76).toFixed(2)} Q ${(cx + r * 0.78).toFixed(2)} ${(cy + r * 0.86).toFixed(2)} ${(cx + r * 0.68).toFixed(2)} ${(cy + r * 0.86).toFixed(2)} L ${(cx - r * 0.68).toFixed(2)} ${(cy + r * 0.86).toFixed(2)} Q ${(cx - r * 0.78).toFixed(2)} ${(cy + r * 0.86).toFixed(2)} ${(cx - r * 0.78).toFixed(2)} ${(cy + r * 0.76).toFixed(2)} L ${(cx - r * 0.78).toFixed(2)} ${(cy - r * 0.56).toFixed(2)} Q ${(cx - r * 0.78).toFixed(2)} ${(cy - r * 0.66).toFixed(2)} ${(cx - r * 0.68).toFixed(2)} ${(cy - r * 0.66).toFixed(2)} Z`
              )!}
              style="stroke"
              strokeWidth={Math.max(1.2, size * 0.06)}
              color="#7CE0FF"
            />
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.34).toFixed(2)} ${(cy - r * 0.86).toFixed(2)} L ${(cx + r * 0.34).toFixed(2)} ${(cy - r * 0.86).toFixed(2)} L ${(cx + r * 0.34).toFixed(2)} ${(cy - r * 0.52).toFixed(2)} L ${(cx - r * 0.34).toFixed(2)} ${(cy - r * 0.52).toFixed(2)} Z`
              )!}
              color="#F5C968"
            />
            {[-0.18, 0.16, 0.5].map((dy, idx) => (
              <Group key={idx}>
                <Circle cx={cx - r * 0.4} cy={cy + r * dy} r={r * 0.11} color={idx < 2 ? '#F5C968' : '#7CE0FF'} />
                <Path
                  path={Skia.Path.MakeFromSVGString(
                    `M ${(cx - r * 0.16).toFixed(2)} ${(cy + r * dy).toFixed(2)} L ${(cx + r * 0.46).toFixed(2)} ${(cy + r * dy).toFixed(2)}`
                  )!}
                  style="stroke"
                  strokeWidth={Math.max(1.4, size * 0.075)}
                  strokeCap="round"
                  color="#DCEEFF"
                />
              </Group>
            ))}
          </Group>
        );
      case 'crown':
      default:
        return (
          <Group>
            <Path
              path={Skia.Path.MakeFromSVGString(
                `M ${(cx - r * 0.84).toFixed(2)} ${(cy + r * 0.56).toFixed(2)} L ${(cx - r * 0.94).toFixed(2)} ${(cy - r * 0.32).toFixed(2)} L ${(cx - r * 0.34).toFixed(2)} ${(cy + r * 0.08).toFixed(2)} L ${cx.toFixed(2)} ${(cy - r * 0.68).toFixed(2)} L ${(cx + r * 0.34).toFixed(2)} ${(cy + r * 0.08).toFixed(2)} L ${(cx + r * 0.94).toFixed(2)} ${(cy - r * 0.32).toFixed(2)} L ${(cx + r * 0.84).toFixed(2)} ${(cy + r * 0.56).toFixed(2)} Z`
              )!}
            >
              <LinearGradient start={vec(cx, cy - r * 0.68)} end={vec(cx, cy + r * 0.6)} colors={['#FFF5B8', '#FFD43B', '#E07A00']} />
            </Path>
            <Circle cx={cx} cy={cy - r * 0.68} r={r * 0.14} color="#FFF9D6" />
          </Group>
        );
    }
  };

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none">
      <Canvas style={{ width: size, height: size }}>{draw()}</Canvas>
    </View>
  );
});

export const FloatingSparkle = React.memo(function FloatingSparkle({ size = 18 }: { size?: number }) {
  const pulse = useSharedValue(0.6);
  useEffect(() => {
    pulse.value = withRepeat(withTiming(1.15, { duration: 1200, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [pulse]);
  const s = useAnimatedStyle(() => ({
    opacity: pulse.value * 0.85,
    transform: [{ scale: pulse.value }],
  }));
  return (
    <Animated.View style={s} pointerEvents="none">
      <Canvas style={{ width: size, height: size }}>
        <Path path={starPath(size / 2, size / 2, 4, size * 0.48, size * 0.16)} color="#FFF6B8" />
      </Canvas>
    </Animated.View>
  );
});
